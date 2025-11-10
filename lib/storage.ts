import { supabase, supabaseAdmin } from './supabase';
import { v4 as uuidv4 } from 'uuid';

export interface UploadResult {
  path: string;
  publicUrl: string;
}

/**
 * Upload a file to Supabase storage
 * @param file File or Blob to upload
 * @param bucket Storage bucket name ('uploads' or 'outputs')
 * @param userId User ID for organizing files
 * @param folder Optional subfolder
 */
export async function uploadFile(
  file: File | Blob,
  bucket: 'uploads' | 'outputs',
  userId: string,
  folder?: string
): Promise<UploadResult> {
  const fileExt = file instanceof File ? file.name.split('.').pop() : 'png';
  const fileName = `${uuidv4()}.${fileExt}`;
  const filePath = folder
    ? `${userId}/${folder}/${fileName}`
    : `${userId}/${fileName}`;

  const { data, error } = await supabase.storage
    .from(bucket)
    .upload(filePath, file, {
      cacheControl: '3600',
      upsert: false,
    });

  if (error) {
    throw new Error(`Upload failed: ${error.message}`);
  }

  // Get public URL (signed URL for security)
  const { data: urlData } = await supabase.storage
    .from(bucket)
    .createSignedUrl(data.path, 60 * 60 * 24 * 7); // 7 days

  if (!urlData) {
    throw new Error('Failed to generate signed URL');
  }

  return {
    path: data.path,
    publicUrl: urlData.signedUrl,
  };
}

/**
 * Get a signed URL for a file in storage
 * @param bucket Storage bucket name
 * @param path File path in bucket
 * @param expiresIn Expiration time in seconds (default: 1 hour)
 */
export async function getSignedUrl(
  bucket: 'uploads' | 'outputs',
  path: string,
  expiresIn: number = 3600
): Promise<string> {
  const { data, error } = await supabase.storage
    .from(bucket)
    .createSignedUrl(path, expiresIn);

  if (error) {
    throw new Error(`Failed to get signed URL: ${error.message}`);
  }

  return data.signedUrl;
}

/**
 * Get signed URLs for multiple files
 */
export async function getSignedUrls(
  bucket: 'uploads' | 'outputs',
  paths: string[],
  expiresIn: number = 3600
): Promise<string[]> {
  const urls = await Promise.all(
    paths.map((path) => getSignedUrl(bucket, path, expiresIn))
  );
  return urls;
}

/**
 * Delete a file from storage
 */
export async function deleteFile(
  bucket: 'uploads' | 'outputs',
  path: string
): Promise<void> {
  const client = supabaseAdmin || supabase;
  const { error } = await client.storage.from(bucket).remove([path]);

  if (error) {
    throw new Error(`Delete failed: ${error.message}`);
  }
}

/**
 * Delete multiple files from storage
 */
export async function deleteFiles(
  bucket: 'uploads' | 'outputs',
  paths: string[]
): Promise<void> {
  const client = supabaseAdmin || supabase;
  const { error } = await client.storage.from(bucket).remove(paths);

  if (error) {
    throw new Error(`Batch delete failed: ${error.message}`);
  }
}

/**
 * Download a file as a buffer
 */
export async function downloadFile(
  bucket: 'uploads' | 'outputs',
  path: string
): Promise<Blob> {
  const { data, error } = await supabase.storage.from(bucket).download(path);

  if (error) {
    throw new Error(`Download failed: ${error.message}`);
  }

  return data;
}

/**
 * Get public URL for a file (non-signed, only works if bucket is public)
 */
export function getPublicUrl(bucket: 'uploads' | 'outputs', path: string): string {
  const { data } = supabase.storage.from(bucket).getPublicUrl(path);
  return data.publicUrl;
}

/**
 * Validate file before upload
 */
export function validateImageFile(file: File): { valid: boolean; error?: string } {
  const maxSize = 10 * 1024 * 1024; // 10MB
  const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

  if (file.size > maxSize) {
    return {
      valid: false,
      error: 'File size must be less than 10MB',
    };
  }

  if (!allowedTypes.includes(file.type)) {
    return {
      valid: false,
      error: 'File must be a JPEG, PNG, WebP, or GIF image',
    };
  }

  return { valid: true };
}
