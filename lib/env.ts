import { z } from 'zod';

// Environment variable schema
const envSchema = z.object({
  // Supabase - use placeholder defaults for build time
  NEXT_PUBLIC_SUPABASE_URL: z.string().url().default('https://placeholder.supabase.co'),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(1).default('placeholder-anon-key'),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1).optional(),

  // Google Cloud
  GOOGLE_PROJECT_ID: z.string().min(1).optional(),
  GOOGLE_APPLICATION_CREDENTIALS: z.string().optional(),
  GOOGLE_APPLICATION_CREDENTIALS_JSON: z.string().optional(),
  GOOGLE_VISION_LOCATION: z.string().default('us'),

  // Vertex AI
  VERTEX_PROJECT_ID: z.string().min(1).optional(),
  VERTEX_LOCATION: z.string().default('us-central1'),
  VERTEX_GEMINI_IMAGE_MODEL: z.string().default('gemini-2.5-flash-image'),

  // Stripe (optional)
  STRIPE_SECRET_KEY: z.string().optional(),
  STRIPE_WEBHOOK_SECRET: z.string().optional(),

  // App config
  NEXT_PUBLIC_APP_URL: z.string().url().default('http://localhost:3000'),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),

  // Rate limiting
  MAX_FREE_RENDERS_PER_MONTH: z.string().default('5'),
  MAX_PRO_RENDERS_PER_MONTH: z.string().default('1000'),
});

export type Env = z.infer<typeof envSchema>;

// Cache the validated environment
let cachedEnv: Env | null = null;

/**
 * Validates and returns environment variables
 * Throws an error if required variables are missing
 */
export function getEnv(): Env {
  if (cachedEnv) {
    return cachedEnv;
  }

  try {
    cachedEnv = envSchema.parse(process.env);
    return cachedEnv;
  } catch (error) {
    if (error instanceof z.ZodError) {
      const missingVars = error.errors.map((e) => e.path.join('.')).join(', ');
      throw new Error(
        `Missing or invalid environment variables: ${missingVars}\n` +
        `Please check your .env.local file and ensure all required variables are set.\n` +
        `See .env.local.example for reference.`
      );
    }
    throw error;
  }
}

/**
 * Check if Google Cloud credentials are configured
 */
export function hasGoogleCloudCredentials(): boolean {
  const env = getEnv();
  return !!(
    env.GOOGLE_PROJECT_ID &&
    (env.GOOGLE_APPLICATION_CREDENTIALS || env.GOOGLE_APPLICATION_CREDENTIALS_JSON)
  );
}

/**
 * Check if Vertex AI is configured
 */
export function hasVertexAICredentials(): boolean {
  const env = getEnv();
  return !!(env.VERTEX_PROJECT_ID && hasGoogleCloudCredentials());
}

/**
 * Get Google Cloud credentials
 * Returns parsed credentials object or null if not configured
 */
export function getGoogleCredentials(): Record<string, any> | null {
  const env = getEnv();

  if (!hasGoogleCloudCredentials()) {
    return null;
  }

  // If JSON is provided directly (base64 or raw)
  if (env.GOOGLE_APPLICATION_CREDENTIALS_JSON) {
    try {
      // Try parsing as raw JSON first
      return JSON.parse(env.GOOGLE_APPLICATION_CREDENTIALS_JSON);
    } catch {
      // If that fails, try base64 decode
      try {
        const decoded = Buffer.from(
          env.GOOGLE_APPLICATION_CREDENTIALS_JSON,
          'base64'
        ).toString('utf-8');
        return JSON.parse(decoded);
      } catch (error) {
        console.error('Failed to parse GOOGLE_APPLICATION_CREDENTIALS_JSON:', error);
        return null;
      }
    }
  }

  // If file path is provided, return path (Google client libraries will read it)
  if (env.GOOGLE_APPLICATION_CREDENTIALS) {
    // For file-based credentials, we return a marker that the path is set
    return { _credentialsPath: env.GOOGLE_APPLICATION_CREDENTIALS };
  }

  return null;
}

/**
 * Get rate limits based on plan
 */
export function getRateLimits(plan: 'free' | 'pro'): number {
  const env = getEnv();
  if (plan === 'pro') {
    return parseInt(env.MAX_PRO_RENDERS_PER_MONTH, 10);
  }
  return parseInt(env.MAX_FREE_RENDERS_PER_MONTH, 10);
}

// Validate environment on module load in server context
if (typeof window === 'undefined') {
  try {
    getEnv();
    console.log('✓ Environment variables validated successfully');
  } catch (error) {
    console.error('✗ Environment validation failed:', error);
    // Don't throw in production to allow build to proceed
    if (process.env.NODE_ENV === 'development') {
      throw error;
    }
  }
}
