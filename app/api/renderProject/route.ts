import { NextRequest } from 'next/server';
import { success, errorFromCode, handleError, logRequest, parseJsonBody, validateRequired } from '@/lib/api';
import { supabase, Region } from '@/lib/supabase';
import { renderEditedImage } from '@/lib/geminiImage';
import { uploadFile, downloadFile } from '@/lib/storage';
import { enforceQuota, incrementRenderCount } from '@/lib/quota';

export const runtime = 'nodejs';
export const maxDuration = 300; // 5 minutes for rendering

interface RenderProjectRequest {
  project_id: string;
}

export async function POST(request: NextRequest) {
  const startTime = Date.now();

  try {
    // Get current user
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return errorFromCode('UNAUTHORIZED', 'Please sign in to render projects');
    }

    logRequest('POST', '/api/renderProject', user.id);

    // Parse request body
    const body = await parseJsonBody<RenderProjectRequest>(request);
    if (!body) {
      return errorFromCode('INVALID_INPUT', 'Invalid JSON body');
    }

    const validation = validateRequired(body, ['project_id']);
    if (!validation.valid) {
      return errorFromCode('MISSING_PARAMETER', 'project_id is required');
    }

    // Check quota
    try {
      await enforceQuota(user.id);
    } catch (error) {
      if (error instanceof Error && error.name === 'QuotaExceededError') {
        return errorFromCode(
          'QUOTA_EXCEEDED',
          error.message,
          'Upgrade to Pro for unlimited renders'
        );
      }
      throw error;
    }

    // Verify project ownership
    const { data: project, error: projectError } = await supabase
      .from('projects')
      .select('*')
      .eq('project_id', body.project_id)
      .eq('user_id', user.id)
      .single();

    if (projectError || !project) {
      return errorFromCode('NOT_FOUND', 'Project not found or access denied');
    }

    // Get regions
    const { data: regions, error: regionsError } = await supabase
      .from('regions')
      .select('*')
      .eq('project_id', body.project_id);

    if (regionsError) {
      throw regionsError;
    }

    if (!regions || regions.length === 0) {
      return errorFromCode(
        'INVALID_INPUT',
        'No regions found',
        'Please detect text regions first'
      );
    }

    // Check if any regions are edited
    const editedRegions = regions.filter((r) => r.status === 'edited' && r.edited_text);
    if (editedRegions.length === 0) {
      return errorFromCode(
        'INVALID_INPUT',
        'No edited regions found',
        'Please edit at least one text region'
      );
    }

    // Update project status
    await supabase
      .from('projects')
      .update({ status: 'rendering' })
      .eq('project_id', body.project_id);

    try {
      // Get original image
      const imageUrl = project.input_images[0];

      // Download image buffer for processing
      let imageBuffer: Buffer | undefined;
      try {
        if (imageUrl.includes('supabase')) {
          const url = new URL(imageUrl);
          const pathMatch = url.pathname.match(/\/object\/sign\/uploads\/(.+)\?/);
          if (pathMatch) {
            const blob = await downloadFile('uploads', pathMatch[1]);
            imageBuffer = Buffer.from(await blob.arrayBuffer());
          }
        } else {
          const response = await fetch(imageUrl);
          const arrayBuffer = await response.arrayBuffer();
          imageBuffer = Buffer.from(arrayBuffer);
        }
      } catch (downloadError) {
        console.warn('Failed to download image buffer:', downloadError);
      }

      // Render edited image
      const renderResult = await renderEditedImage({
        imageUrl,
        imageBuffer,
        regions: regions as Region[],
      });

      if (!renderResult.success || !renderResult.outputBuffer) {
        throw new Error(renderResult.error || 'Render failed');
      }

      // Upload rendered image
      const outputFile = new Blob([new Uint8Array(renderResult.outputBuffer)], { type: 'image/png' });
      const uploadResult = await uploadFile(outputFile, 'outputs', user.id, body.project_id);

      // Update project with output
      await supabase
        .from('projects')
        .update({
          status: 'completed',
          output_images: [uploadResult.publicUrl],
          metadata: {
            ...project.metadata,
            output_storage_path: uploadResult.path,
            render_duration_ms: Date.now() - startTime,
            edited_region_count: editedRegions.length,
          },
        })
        .eq('project_id', body.project_id);

      // Increment render count
      await incrementRenderCount(user.id);

      const duration = Date.now() - startTime;
      logRequest('POST', '/api/renderProject', user.id, duration);

      return success({
        output_url: uploadResult.publicUrl,
        render_duration_ms: duration,
        edited_regions: editedRegions.length,
      });
    } catch (renderError) {
      // Update project status to failed
      await supabase
        .from('projects')
        .update({
          status: 'failed',
          metadata: {
            ...project.metadata,
            error: renderError instanceof Error ? renderError.message : 'Render failed',
          },
        })
        .eq('project_id', body.project_id);

      throw renderError;
    }
  } catch (error) {
    return handleError(error);
  }
}
