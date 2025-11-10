import { ImageAnnotatorClient } from '@google-cloud/vision';
import { getEnv, getGoogleCredentials, hasGoogleCloudCredentials } from './env';
import { BoundingBox, StyleAttributes } from './supabase';
import { detectTextStyle } from './style';

export interface DetectedRegion {
  bounding_box: BoundingBox;
  extracted_text: string;
  style_attributes: StyleAttributes;
  confidence?: number;
}

let visionClient: ImageAnnotatorClient | null = null;

/**
 * Get or create Vision API client
 */
function getVisionClient(): ImageAnnotatorClient {
  if (visionClient) {
    return visionClient;
  }

  if (!hasGoogleCloudCredentials()) {
    throw new Error(
      'Google Cloud credentials not configured. ' +
        'Please set GOOGLE_PROJECT_ID and GOOGLE_APPLICATION_CREDENTIALS or GOOGLE_APPLICATION_CREDENTIALS_JSON in your .env.local'
    );
  }

  const credentials = getGoogleCredentials();
  const env = getEnv();

  if (credentials && '_credentialsPath' in credentials) {
    // Use file-based credentials
    visionClient = new ImageAnnotatorClient({
      keyFilename: credentials._credentialsPath,
    });
  } else if (credentials) {
    // Use JSON credentials
    visionClient = new ImageAnnotatorClient({
      credentials,
      projectId: env.GOOGLE_PROJECT_ID,
    });
  } else {
    throw new Error('Failed to initialize Google Cloud Vision client');
  }

  return visionClient;
}

/**
 * Create mock Vision client for testing without credentials
 */
function createMockVisionClient() {
  return {
    textDetection: async (request: any) => {
      console.warn('Using mock Vision API - no real OCR performed');

      // Return mock data
      return [
        {
          textAnnotations: [
            {
              description: 'Mock Text\nLine 1\nLine 2',
              boundingPoly: {
                vertices: [
                  { x: 100, y: 100 },
                  { x: 400, y: 100 },
                  { x: 400, y: 200 },
                  { x: 100, y: 200 },
                ],
              },
            },
            {
              description: 'Mock Text',
              boundingPoly: {
                vertices: [
                  { x: 100, y: 100 },
                  { x: 250, y: 100 },
                  { x: 250, y: 150 },
                  { x: 100, y: 150 },
                ],
              },
            },
            {
              description: 'Line 1',
              boundingPoly: {
                vertices: [
                  { x: 100, y: 160 },
                  { x: 250, y: 160 },
                  { x: 250, y: 180 },
                  { x: 100, y: 180 },
                ],
              },
            },
            {
              description: 'Line 2',
              boundingPoly: {
                vertices: [
                  { x: 100, y: 190 },
                  { x: 250, y: 190 },
                  { x: 250, y: 200 },
                  { x: 100, y: 200 },
                ],
              },
            },
          ],
          fullTextAnnotation: {
            text: 'Mock Text\nLine 1\nLine 2',
          },
        },
      ];
    },
  };
}

/**
 * Detect text regions in an image using Google Cloud Vision API
 * @param imageUrl Public URL or base64-encoded image
 * @param imageBuffer Optional buffer for local images
 */
export async function detectTextRegions(
  imageUrl: string,
  imageBuffer?: Buffer
): Promise<DetectedRegion[]> {
  try {
    let client: any;

    try {
      client = getVisionClient();
    } catch (error) {
      console.warn('Vision API not configured, using mock client');
      client = createMockVisionClient();
    }

    // Prepare request
    const request: any = {
      image: imageBuffer
        ? { content: imageBuffer.toString('base64') }
        : { source: { imageUri: imageUrl } },
    };

    // Call Vision API
    const [result] = await client.textDetection(request);
    const textAnnotations = result.textAnnotations || [];

    if (textAnnotations.length === 0) {
      return [];
    }

    // First annotation is the full text, skip it
    const regions: DetectedRegion[] = [];
    const detections = textAnnotations.slice(1);

    // Group text by proximity to form logical text blocks
    const textBlocks = groupTextIntoBlocks(detections);

    // Download image for style detection (if URL)
    let imageDataBuffer: Buffer | undefined;
    if (imageUrl && !imageBuffer) {
      try {
        const response = await fetch(imageUrl);
        const arrayBuffer = await response.arrayBuffer();
        imageDataBuffer = Buffer.from(arrayBuffer);
      } catch (error) {
        console.warn('Failed to download image for style detection:', error);
      }
    } else {
      imageDataBuffer = imageBuffer;
    }

    // Process each text block
    for (const block of textBlocks) {
      const boundingBox = calculateBoundingBox(block.vertices);

      // Detect style attributes
      const styleAttributes = imageDataBuffer
        ? await detectTextStyle(imageDataBuffer, boundingBox)
        : {};

      regions.push({
        bounding_box: boundingBox,
        extracted_text: block.text,
        style_attributes: styleAttributes,
        confidence: block.confidence,
      });
    }

    return regions;
  } catch (error) {
    console.error('Error detecting text regions:', error);
    throw new Error(
      `Text detection failed: ${error instanceof Error ? error.message : 'Unknown error'}`
    );
  }
}

/**
 * Group individual character/word detections into logical text blocks
 */
function groupTextIntoBlocks(
  detections: any[]
): Array<{ text: string; vertices: any[]; confidence?: number }> {
  if (detections.length === 0) return [];

  // Simple grouping: combine all detections into one block for now
  // In production, implement more sophisticated grouping based on:
  // - Vertical proximity (same line)
  // - Horizontal alignment (same paragraph)
  // - Font size similarity

  const blocks: Array<{ text: string; vertices: any[]; confidence?: number }> = [];

  // For simplicity, treat each word/phrase detection as a separate block
  for (const detection of detections) {
    if (detection.description && detection.boundingPoly?.vertices) {
      blocks.push({
        text: detection.description,
        vertices: detection.boundingPoly.vertices,
        confidence: detection.confidence,
      });
    }
  }

  return blocks;
}

/**
 * Calculate bounding box from vertices
 */
function calculateBoundingBox(vertices: Array<{ x: number; y: number }>): BoundingBox {
  if (vertices.length === 0) {
    return { x: 0, y: 0, w: 0, h: 0 };
  }

  const xs = vertices.map((v) => v.x);
  const ys = vertices.map((v) => v.y);

  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);

  // Calculate rotation if quadrilateral is not axis-aligned
  const rotation = calculateRotation(vertices);

  return {
    x: minX,
    y: minY,
    w: maxX - minX,
    h: maxY - minY,
    rotation,
    polygon: vertices.map((v) => [v.x, v.y] as [number, number]),
  };
}

/**
 * Calculate rotation angle from vertices (in degrees)
 */
function calculateRotation(vertices: Array<{ x: number; y: number }>): number {
  if (vertices.length < 2) return 0;

  // Use first two vertices to determine rotation
  const dx = vertices[1].x - vertices[0].x;
  const dy = vertices[1].y - vertices[0].y;

  const angleRad = Math.atan2(dy, dx);
  const angleDeg = (angleRad * 180) / Math.PI;

  // Normalize to 0-360
  return angleDeg < 0 ? angleDeg + 360 : angleDeg;
}

/**
 * Validate image URL or buffer
 */
export function validateImageInput(imageUrl?: string, imageBuffer?: Buffer): boolean {
  if (!imageUrl && !imageBuffer) {
    return false;
  }

  if (imageUrl && !imageUrl.startsWith('http') && !imageUrl.startsWith('data:')) {
    return false;
  }

  return true;
}
