import { supabase, supabaseAdmin, UserQuota } from './supabase';
import { getRateLimits } from './env';

export interface QuotaCheckResult {
  allowed: boolean;
  remaining: number;
  limit: number;
  plan: 'free' | 'pro';
  resetsAt?: Date;
  error?: string;
}

/**
 * Check if user has available quota
 */
export async function checkQuota(userId: string): Promise<QuotaCheckResult> {
  try {
    const client = supabaseAdmin || supabase;

    // Get or create user quota record
    let { data: quota, error } = await client
      .from('user_quotas')
      .select('*')
      .eq('user_id', userId)
      .single();

    if (error && error.code === 'PGRST116') {
      // No quota record exists, create one
      const newQuota: Partial<UserQuota> = {
        user_id: userId,
        plan: 'free',
        renders_used: 0,
        renders_limit: getRateLimits('free'),
        period_start: new Date().toISOString(),
        period_end: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
      };

      const { data: created, error: createError } = await client
        .from('user_quotas')
        .insert(newQuota)
        .select()
        .single();

      if (createError) {
        throw createError;
      }

      quota = created;
    } else if (error) {
      throw error;
    }

    if (!quota) {
      return {
        allowed: false,
        remaining: 0,
        limit: 0,
        plan: 'free',
        error: 'Failed to load quota information',
      };
    }

    // Check if quota period has expired and needs reset
    const periodEnd = new Date(quota.period_end);
    if (periodEnd < new Date()) {
      // Reset quota
      const { data: reset, error: resetError } = await client
        .from('user_quotas')
        .update({
          renders_used: 0,
          period_start: new Date().toISOString(),
          period_end: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
        })
        .eq('user_id', userId)
        .select()
        .single();

      if (resetError) {
        throw resetError;
      }

      quota = reset!;
    }

    const remaining = quota.renders_limit - quota.renders_used;
    const allowed = remaining > 0;

    return {
      allowed,
      remaining,
      limit: quota.renders_limit,
      plan: quota.plan,
      resetsAt: new Date(quota.period_end),
    };
  } catch (error) {
    console.error('Error checking quota:', error);
    return {
      allowed: false,
      remaining: 0,
      limit: 0,
      plan: 'free',
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

/**
 * Increment user's render count
 */
export async function incrementRenderCount(
  userId: string,
  amount: number = 1
): Promise<void> {
  const client = supabaseAdmin || supabase;

  const { error } = await client.rpc('increment_render_count', {
    p_user_id: userId,
    p_amount: amount,
  });

  // If RPC doesn't exist, fall back to manual update
  if (error) {
    const { data: quota } = await client
      .from('user_quotas')
      .select('renders_used')
      .eq('user_id', userId)
      .single();

    if (quota) {
      await client
        .from('user_quotas')
        .update({ renders_used: quota.renders_used + amount })
        .eq('user_id', userId);
    }
  }
}

/**
 * Upgrade user to pro plan
 */
export async function upgradeToPro(userId: string): Promise<void> {
  const client = supabaseAdmin || supabase;

  await client
    .from('user_quotas')
    .update({
      plan: 'pro',
      renders_limit: getRateLimits('pro'),
    })
    .eq('user_id', userId);
}

/**
 * Get user's current plan and usage
 */
export async function getUserQuota(userId: string): Promise<UserQuota | null> {
  const client = supabaseAdmin || supabase;

  const { data, error } = await client
    .from('user_quotas')
    .select('*')
    .eq('user_id', userId)
    .single();

  if (error) {
    console.error('Error fetching user quota:', error);
    return null;
  }

  return data;
}

/**
 * Middleware to enforce quota limits
 */
export async function enforceQuota(userId: string): Promise<void> {
  const result = await checkQuota(userId);

  if (!result.allowed) {
    throw new QuotaExceededError(
      `Render quota exceeded. ${result.remaining} of ${result.limit} renders remaining. ` +
        `Resets on ${result.resetsAt?.toLocaleDateString()}.`,
      result
    );
  }
}

/**
 * Custom error for quota exceeded
 */
export class QuotaExceededError extends Error {
  constructor(message: string, public quotaInfo: QuotaCheckResult) {
    super(message);
    this.name = 'QuotaExceededError';
  }
}

/**
 * Check if user has pro plan
 */
export async function isProUser(userId: string): Promise<boolean> {
  const quota = await getUserQuota(userId);
  return quota?.plan === 'pro';
}
