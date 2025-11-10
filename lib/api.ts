import { NextResponse } from 'next/server';

export interface ApiResponse<T = any> {
  ok: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
    hint?: string;
  };
}

/**
 * Create a successful API response
 */
export function success<T>(data: T, status: number = 200): NextResponse<ApiResponse<T>> {
  return NextResponse.json(
    {
      ok: true,
      data,
    },
    { status }
  );
}

/**
 * Create an error API response
 */
export function error(
  message: string,
  code: string = 'INTERNAL_ERROR',
  hint?: string,
  status: number = 500
): NextResponse<ApiResponse> {
  return NextResponse.json(
    {
      ok: false,
      error: {
        code,
        message,
        hint,
      },
    },
    { status }
  );
}

/**
 * Error codes and their default messages
 */
export const ErrorCodes = {
  // Authentication
  UNAUTHORIZED: {
    code: 'UNAUTHORIZED',
    message: 'Authentication required',
    status: 401,
  },
  FORBIDDEN: {
    code: 'FORBIDDEN',
    message: 'Access forbidden',
    status: 403,
  },

  // Validation
  INVALID_INPUT: {
    code: 'INVALID_INPUT',
    message: 'Invalid input data',
    status: 400,
  },
  MISSING_PARAMETER: {
    code: 'MISSING_PARAMETER',
    message: 'Required parameter missing',
    status: 400,
  },
  INVALID_FILE: {
    code: 'INVALID_FILE',
    message: 'Invalid file format or size',
    status: 400,
  },

  // Resource
  NOT_FOUND: {
    code: 'NOT_FOUND',
    message: 'Resource not found',
    status: 404,
  },
  ALREADY_EXISTS: {
    code: 'ALREADY_EXISTS',
    message: 'Resource already exists',
    status: 409,
  },

  // Rate limiting
  QUOTA_EXCEEDED: {
    code: 'QUOTA_EXCEEDED',
    message: 'Render quota exceeded',
    status: 429,
  },
  RATE_LIMIT: {
    code: 'RATE_LIMIT',
    message: 'Rate limit exceeded',
    status: 429,
  },

  // Processing
  OCR_FAILED: {
    code: 'OCR_FAILED',
    message: 'Text detection failed',
    status: 500,
  },
  RENDER_FAILED: {
    code: 'RENDER_FAILED',
    message: 'Image rendering failed',
    status: 500,
  },
  UPLOAD_FAILED: {
    code: 'UPLOAD_FAILED',
    message: 'File upload failed',
    status: 500,
  },

  // External services
  EXTERNAL_SERVICE_ERROR: {
    code: 'EXTERNAL_SERVICE_ERROR',
    message: 'External service error',
    status: 502,
  },
  TIMEOUT: {
    code: 'TIMEOUT',
    message: 'Request timeout',
    status: 504,
  },

  // Generic
  INTERNAL_ERROR: {
    code: 'INTERNAL_ERROR',
    message: 'Internal server error',
    status: 500,
  },
};

/**
 * Create error response from error code
 */
export function errorFromCode(
  errorCode: keyof typeof ErrorCodes,
  customMessage?: string,
  hint?: string
): NextResponse<ApiResponse> {
  const errorInfo = ErrorCodes[errorCode];
  return error(
    customMessage || errorInfo.message,
    errorInfo.code,
    hint,
    errorInfo.status
  );
}

/**
 * Handle errors in API routes
 */
export function handleError(err: unknown): NextResponse<ApiResponse> {
  console.error('API Error:', err);

  if (err instanceof Error) {
    // Check for specific error types
    if (err.name === 'QuotaExceededError') {
      return errorFromCode('QUOTA_EXCEEDED', err.message);
    }

    // Check error message for common patterns
    if (err.message.includes('not found')) {
      return errorFromCode('NOT_FOUND', err.message);
    }

    if (err.message.includes('unauthorized') || err.message.includes('authentication')) {
      return errorFromCode('UNAUTHORIZED', err.message);
    }

    if (err.message.includes('quota') || err.message.includes('limit')) {
      return errorFromCode('QUOTA_EXCEEDED', err.message);
    }

    if (err.message.includes('timeout')) {
      return errorFromCode('TIMEOUT', err.message);
    }

    // Generic error with message
    return error(err.message, 'INTERNAL_ERROR');
  }

  // Unknown error
  return errorFromCode('INTERNAL_ERROR');
}

/**
 * Validate required fields in request body
 */
export function validateRequired<T extends Record<string, any>>(
  body: T,
  fields: (keyof T)[]
): { valid: boolean; missing?: string[] } {
  const missing = fields.filter((field) => !body[field]);

  if (missing.length > 0) {
    return { valid: false, missing: missing as string[] };
  }

  return { valid: true };
}

/**
 * Parse JSON body safely
 */
export async function parseJsonBody<T>(request: Request): Promise<T | null> {
  try {
    const body = await request.json();
    return body as T;
  } catch (error) {
    return null;
  }
}

/**
 * Parse form data safely
 */
export async function parseFormData(request: Request): Promise<FormData | null> {
  try {
    return await request.formData();
  } catch (error) {
    return null;
  }
}

/**
 * Log API request
 */
export function logRequest(
  method: string,
  path: string,
  userId?: string,
  duration?: number
) {
  console.log(
    `[API] ${method} ${path}`,
    userId ? `user=${userId}` : 'anonymous',
    duration ? `duration=${duration}ms` : ''
  );
}

/**
 * Measure request duration
 */
export function measureDuration(startTime: number): number {
  return Date.now() - startTime;
}
