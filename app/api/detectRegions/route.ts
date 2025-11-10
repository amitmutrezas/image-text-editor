import { NextRequest } from 'next/server';
import { success, errorFromCode, handleError, logRequest, parseJsonBody, validateRequired } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import { detectTextRegions } from '@/lib/vision';
import { downloadFile } from '@/lib/storage';

export const runtime = 'nodejs';
export const maxDuration = 60;

interface DetectRegionsRequest {
  project_id: string;
  image_url: string;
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
      return errorFromCode('UNAUTHORIZED', 'Please sign in to detect regions');
    }

    logRequest('POST', '/api/detectRegions', user.id);

    // Parse request body
    const body = await parseJsonBody<DetectRegionsRequest>(request);
    if (!body) {
      return errorFromCode('INVALID_INPUT', 'Invalid JSON body');
    }

    // Validate required fields
    const validation = validateRequired(body, ['project_id', 'image_url']);
    if (!validation.valid) {
      return errorFromCode(
        'MISSING_PARAMETER',
        `Missing required fields: ${validation.missing?.join(', ')}`
      );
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

    // Update project status
    await supabase
      .from('projects')
      .update({ status: 'processing' })
      .eq('project_id', body.project_id);

    try {
      // Download image for processing
      let imageBuffer: Buffer | undefined;
      try {
        if (body.image_url.includes('supabase')) {
          // Extract path from URL
          const url = new URL(body.image_url);
          const pathMatch = url.pathname.match(/\/object\/sign\/uploads\/(.+)\?/);
          if (pathMatch) {
            const blob = await downloadFile('uploads', pathMatch[1]);
            imageBuffer = Buffer.from(await blob.arrayBuffer());
          }
        }
      } catch (downloadError) {
        console.warn('Failed to download image, using URL:', downloadError);
      }

      // Detect text regions using Google Vision
      const regions = await detectTextRegions(body.image_url, imageBuffer);

      if (regions.length === 0) {
        await supabase
          .from('projects')
          .update({
            status: 'ready',
            metadata: {
              ...project.metadata,
              low_confidence_regions: [],
              region_count: 0,
            },
          })
          .eq('project_id', body.project_id);

        return success({
          regions: [],
          message: 'No text detected in image',
        });
      }

      // Insert regions into database
      const regionRecords = regions.map((region) => ({
        project_id: body.project_id,
        image_url: body.image_url,
        bounding_box: region.bounding_box,
        extracted_text: region.extracted_text,
        style_attributes: region.style_attributes,
        status: 'detected' as const,
      }));

      const { data: insertedRegions, error: insertError } = await supabase
        .from('regions')
        .insert(regionRecords)
        .select();

      if (insertError) {
        throw insertError;
      }

      // Identify low confidence regions
      const lowConfidenceRegions = regions
        .map((r, i) => ({ ...r, index: i }))
        .filter((r) => r.confidence && r.confidence < 0.7)
        .map((r) => r.index);

      // Update project status to ready
      await supabase
        .from('projects')
        .update({
          status: 'ready',
          metadata: {
            ...project.metadata,
            low_confidence_regions: lowConfidenceRegions,
            region_count: regions.length,
          },
        })
        .eq('project_id', body.project_id);

      const duration = Date.now() - startTime;
      logRequest('POST', '/api/detectRegions', user.id, duration);

      return success({
        regions: insertedRegions,
        region_count: insertedRegions?.length || 0,
        low_confidence_count: lowConfidenceRegions.length,
      });
    } catch (ocrError) {
      // Update project status to failed
      await supabase
        .from('projects')
        .update({ status: 'failed' })
        .eq('project_id', body.project_id);

      throw ocrError;
    }
  } catch (error) {
    return handleError(error);
  }
}
