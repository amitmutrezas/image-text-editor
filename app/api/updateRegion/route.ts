import { NextRequest } from 'next/server';
import { success, errorFromCode, handleError, logRequest, parseJsonBody } from '@/lib/api';
import { supabase, StyleAttributes } from '@/lib/supabase';

export const runtime = 'edge';

interface UpdateRegionRequest {
  project_id: string;
  region_id: string;
  edited_text?: string;
  style_attributes?: Partial<StyleAttributes>;
}

export async function POST(request: NextRequest) {
  try {
    // Get current user
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return errorFromCode('UNAUTHORIZED', 'Please sign in to update regions');
    }

    logRequest('POST', '/api/updateRegion', user.id);

    // Parse request body
    const body = await parseJsonBody<UpdateRegionRequest>(request);
    if (!body) {
      return errorFromCode('INVALID_INPUT', 'Invalid JSON body');
    }

    if (!body.region_id) {
      return errorFromCode('MISSING_PARAMETER', 'region_id is required');
    }

    // Verify project ownership via region
    const { data: region, error: regionError } = await supabase
      .from('regions')
      .select('*, projects!inner(*)')
      .eq('region_id', body.region_id)
      .single();

    if (regionError || !region) {
      return errorFromCode('NOT_FOUND', 'Region not found');
    }

    // @ts-ignore - projects is joined
    if (region.projects.user_id !== user.id) {
      return errorFromCode('FORBIDDEN', 'Access denied');
    }

    // Build update object
    const updates: any = {};

    if (body.edited_text !== undefined) {
      updates.edited_text = body.edited_text;
      updates.status = body.edited_text ? 'edited' : 'detected';
    }

    if (body.style_attributes) {
      // Merge with existing style attributes
      updates.style_attributes = {
        ...region.style_attributes,
        ...body.style_attributes,
      };
    }

    // Update region
    const { data: updated, error: updateError } = await supabase
      .from('regions')
      .update(updates)
      .eq('region_id', body.region_id)
      .select()
      .single();

    if (updateError) {
      throw updateError;
    }

    return success({
      region: updated,
    });
  } catch (error) {
    return handleError(error);
  }
}
