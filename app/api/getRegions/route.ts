import { NextRequest } from 'next/server';
import { success, errorFromCode, handleError, logRequest } from '@/lib/api';
import { supabase } from '@/lib/supabase';

export const runtime = 'edge';

export async function GET(request: NextRequest) {
  try {
    // Get current user
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return errorFromCode('UNAUTHORIZED', 'Please sign in to view regions');
    }

    logRequest('GET', '/api/getRegions', user.id);

    // Get project_id from query params
    const { searchParams } = new URL(request.url);
    const projectId = searchParams.get('project_id');

    if (!projectId) {
      return errorFromCode('MISSING_PARAMETER', 'project_id is required');
    }

    // Verify project ownership
    const { data: project, error: projectError } = await supabase
      .from('projects')
      .select('project_id')
      .eq('project_id', projectId)
      .eq('user_id', user.id)
      .single();

    if (projectError || !project) {
      return errorFromCode('NOT_FOUND', 'Project not found or access denied');
    }

    // Fetch regions
    const { data: regions, error: regionsError } = await supabase
      .from('regions')
      .select('*')
      .eq('project_id', projectId)
      .order('created_at', { ascending: true });

    if (regionsError) {
      throw regionsError;
    }

    return success({
      regions: regions || [],
    });
  } catch (error) {
    return handleError(error);
  }
}
