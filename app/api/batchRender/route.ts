import { NextRequest } from 'next/server';
import { success, errorFromCode, handleError, logRequest, parseJsonBody, validateRequired } from '@/lib/api';
import { supabase, StyleAttributes } from '@/lib/supabase';
import { isProUser } from '@/lib/quota';

export const runtime = 'edge';

interface BatchRenderRequest {
  project_id: string;
  apply: {
    text?: string;
    style_attributes?: Partial<StyleAttributes>;
  };
  scope: 'all' | 'selected';
  region_ids?: string[];
}

export async function POST(request: NextRequest) {
  try {
    // Get current user
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return errorFromCode('UNAUTHORIZED', 'Please sign in to use batch render');
    }

    logRequest('POST', '/api/batchRender', user.id);

    // Check if user is pro
    const isPro = await isProUser(user.id);
    if (!isPro) {
      return errorFromCode(
        'FORBIDDEN',
        'Batch render is a Pro feature',
        'Upgrade to Pro to use batch rendering'
      );
    }

    // Parse request body
    const body = await parseJsonBody<BatchRenderRequest>(request);
    if (!body) {
      return errorFromCode('INVALID_INPUT', 'Invalid JSON body');
    }

    const validation = validateRequired(body, ['project_id', 'apply', 'scope']);
    if (!validation.valid) {
      return errorFromCode('MISSING_PARAMETER', `Missing fields: ${validation.missing?.join(', ')}`);
    }

    if (body.scope === 'selected' && (!body.region_ids || body.region_ids.length === 0)) {
      return errorFromCode(
        'INVALID_INPUT',
        'region_ids required when scope is "selected"'
      );
    }

    // Verify project ownership
    const { data: project, error: projectError } = await supabase
      .from('projects')
      .select('project_id')
      .eq('project_id', body.project_id)
      .eq('user_id', user.id)
      .single();

    if (projectError || !project) {
      return errorFromCode('NOT_FOUND', 'Project not found or access denied');
    }

    // Build query
    let query = supabase
      .from('regions')
      .select('*')
      .eq('project_id', body.project_id);

    if (body.scope === 'selected' && body.region_ids) {
      query = query.in('region_id', body.region_ids);
    }

    const { data: regions, error: regionsError } = await query;

    if (regionsError) {
      throw regionsError;
    }

    if (!regions || regions.length === 0) {
      return errorFromCode('NOT_FOUND', 'No regions found to update');
    }

    // Apply updates to all selected regions
    const updates: any = {};

    if (body.apply.text !== undefined) {
      updates.edited_text = body.apply.text;
      updates.status = 'edited';
    }

    if (body.apply.style_attributes) {
      // For batch update, we need to update each region individually
      // to merge with existing style attributes
      const updatePromises = regions.map((region) => {
        const newStyle = {
          ...region.style_attributes,
          ...body.apply.style_attributes,
        };

        return supabase
          .from('regions')
          .update({
            ...(body.apply.text !== undefined && {
              edited_text: body.apply.text,
              status: 'edited',
            }),
            style_attributes: newStyle,
          })
          .eq('region_id', region.region_id);
      });

      await Promise.all(updatePromises);

      return success({
        updated_count: regions.length,
        region_ids: regions.map((r) => r.region_id),
      });
    } else {
      // Simple update without style merge
      const regionIds = regions.map((r) => r.region_id);

      const { error: updateError } = await supabase
        .from('regions')
        .update(updates)
        .in('region_id', regionIds);

      if (updateError) {
        throw updateError;
      }

      return success({
        updated_count: regions.length,
        region_ids: regionIds,
      });
    }
  } catch (error) {
    return handleError(error);
  }
}
