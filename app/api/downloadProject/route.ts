import { NextRequest } from 'next/server';
import { success, errorFromCode, handleError, logRequest } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import { getSignedUrls } from '@/lib/storage';

export const runtime = 'edge';

export async function GET(request: NextRequest) {
  try {
    // Get current user
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return errorFromCode('UNAUTHORIZED', 'Please sign in to download projects');
    }

    logRequest('GET', '/api/downloadProject', user.id);

    // Get project_id from query params
    const { searchParams } = new URL(request.url);
    const projectId = searchParams.get('project_id');

    if (!projectId) {
      return errorFromCode('MISSING_PARAMETER', 'project_id is required');
    }

    // Verify project ownership
    const { data: project, error: projectError } = await supabase
      .from('projects')
      .select('*')
      .eq('project_id', projectId)
      .eq('user_id', user.id)
      .single();

    if (projectError || !project) {
      return errorFromCode('NOT_FOUND', 'Project not found or access denied');
    }

    if (project.status !== 'completed') {
      return errorFromCode(
        'INVALID_INPUT',
        'Project not completed',
        `Current status: ${project.status}`
      );
    }

    if (!project.output_images || project.output_images.length === 0) {
      return errorFromCode('NOT_FOUND', 'No output images found');
    }

    // Output images are already signed URLs from render
    // Return them directly
    return success({
      output_images: project.output_images,
      project_name: project.name,
      completed_at: project.updated_at,
    });
  } catch (error) {
    return handleError(error);
  }
}
