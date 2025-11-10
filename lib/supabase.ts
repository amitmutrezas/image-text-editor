import { createClient } from '@supabase/supabase-js';
import { getEnv } from './env';

const env = getEnv();

// Client for browser/client-side usage (with anon key)
export const supabase = createClient(
  env.NEXT_PUBLIC_SUPABASE_URL,
  env.NEXT_PUBLIC_SUPABASE_ANON_KEY
);

// Admin client for server-side usage (with service role key)
export const supabaseAdmin = env.SUPABASE_SERVICE_ROLE_KEY
  ? createClient(
      env.NEXT_PUBLIC_SUPABASE_URL,
      env.SUPABASE_SERVICE_ROLE_KEY,
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
      }
    )
  : null;

// Type definitions for database tables
export interface Project {
  project_id: string;
  user_id: string | null;
  name: string;
  status: 'new' | 'processing' | 'ready' | 'rendering' | 'completed' | 'failed';
  input_images: string[];
  output_images: string[];
  created_at: string;
  updated_at: string;
  metadata: Record<string, any>;
}

export interface Region {
  region_id: string;
  project_id: string;
  image_url: string;
  bounding_box: BoundingBox;
  extracted_text: string | null;
  style_attributes: StyleAttributes;
  edited_text: string | null;
  status: 'detected' | 'edited' | 'skipped';
  created_at: string;
  updated_at: string;
  confidence?: number;
}

export interface BoundingBox {
  x: number;
  y: number;
  w: number;
  h: number;
  rotation?: number;
  polygon?: [number, number][];
}

export interface StyleAttributes {
  font_family?: string;
  size_pt?: number;
  color_hex?: string;
  alignment?: 'left' | 'center' | 'right';
  rotation?: number;
  bold?: boolean;
  italic?: boolean;
}

export interface UserQuota {
  user_id: string;
  plan: 'free' | 'pro';
  renders_used: number;
  renders_limit: number;
  period_start: string;
  period_end: string;
  created_at: string;
  updated_at: string;
}

// Helper to get current user
export async function getCurrentUser() {
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error) throw error;
  return user;
}

// Helper to ensure user is authenticated
export async function requireAuth() {
  const user = await getCurrentUser();
  if (!user) {
    throw new Error('Authentication required');
  }
  return user;
}
