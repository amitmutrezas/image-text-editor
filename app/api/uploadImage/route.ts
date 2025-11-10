import { NextRequest } from 'next/server';
import { success, errorFromCode, handleError, logRequest } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import { uploadFile, validateImageFile } from '@/lib/storage';
import { v4 as uuidv4 } from 'uuid';

export const runtime = 'nodejs';
export const maxDuration = 60;

export async function POST(request: NextRequest) {
  const startTime = Date.now();

  try {
    // Get current user
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return errorFromCode('UNAUTHORIZED', 'Please sign in to upload images');
    }

    logRequest('POST', '/api/uploadImage', user.id);

    // Parse form data
    const formData = await request.formData();
    const file = formData.get('file') as File;
    const projectName = formData.get('name') as string | null;

    if (!file) {
      return errorFromCode(
        'MISSING_PARAMETER',
        'No file provided',
        'Please select an image file to upload'
      );
    }

    // Validate file
    const validation = validateImageFile(file);
    if (!validation.valid) {
      return errorFromCode('INVALID_FILE', validation.error);
    }

    // Upload file to Supabase storage
    const uploadResult = await uploadFile(file, 'uploads', user.id);

    // Create project record
    const projectId = uuidv4();
    const { data: project, error: dbError } = await supabase
      .from('projects')
      .insert({
        project_id: projectId,
        user_id: user.id,
        name: projectName || `Project ${new Date().toLocaleDateString()}`,
        status: 'new',
        input_images: [uploadResult.publicUrl],
        metadata: {
          original_filename: file.name,
          file_size: file.size,
          mime_type: file.type,
          storage_path: uploadResult.path,
        },
      })
      .select()
      .single();

    if (dbError) {
      throw dbError;
    }

    const duration = Date.now() - startTime;
    logRequest('POST', '/api/uploadImage', user.id, duration);

    return success(
      {
        project_id: project.project_id,
        image_url: uploadResult.publicUrl,
        storage_path: uploadResult.path,
      },
      201
    );
  } catch (error) {
    return handleError(error);
  }
}
