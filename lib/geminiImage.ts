// Note: @google-cloud/aiplatform may not have VertexAI as a named export
// Using dynamic import or any type for compatibility
import { getEnv, getGoogleCredentials, hasVertexAICredentials } from './env';
import { Region } from './supabase';
import sharp from 'sharp';

export interface RenderRequest {
  imageUrl: string;
  imageBuffer?: Buffer;
  regions: Region[];
}

export interface RenderResult {
  outputBuffer: Buffer;
  success: boolean;
  error?: string;
}

let vertexAI: any = null;

/**
 * Get or create Vertex AI client
 */
function getVertexAIClient() {
  if (vertexAI) {
    return vertexAI;
  }

  if (!hasVertexAICredentials()) {
    throw new Error(
      'Vertex AI not configured. ' +
        'Please set VERTEX_PROJECT_ID and Google credentials in your .env.local'
    );
  }

  const credentials = getGoogleCredentials();
  const env = getEnv();

  try {
    // Dynamic import to handle different package versions
    const { VertexAI } = require('@google-cloud/aiplatform');

    if (credentials && '_credentialsPath' in credentials) {
      // Use file-based credentials
      vertexAI = new VertexAI({
        project: env.VERTEX_PROJECT_ID,
        location: env.VERTEX_LOCATION,
        googleAuthOptions: {
          keyFilename: credentials._credentialsPath,
        },
      });
    } else if (credentials) {
      // Use JSON credentials
      vertexAI = new VertexAI({
        project: env.VERTEX_PROJECT_ID,
        location: env.VERTEX_LOCATION,
        googleAuthOptions: {
          credentials,
        },
      });
    }

    return vertexAI;
  } catch (error) {
    console.error('Failed to initialize Vertex AI:', error);
    throw error;
  }
}

/**
 * Render edited image using Gemini 2.5 Flash Image model
 */
export async function renderEditedImage(request: RenderRequest): Promise<RenderResult> {
  try {
    // Check if we have credentials
    let useMock = false;
    let client: any;

    try {
      client = getVertexAIClient();
    } catch (error) {
      console.warn('Vertex AI not configured, using mock renderer');
      useMock = true;
    }

    if (useMock) {
      return await mockRenderEditedImage(request);
    }

    // Get image buffer
    let imageBuffer = request.imageBuffer;
    if (!imageBuffer) {
      const response = await fetch(request.imageUrl);
      const arrayBuffer = await response.arrayBuffer();
      imageBuffer = Buffer.from(arrayBuffer);
    }

    // Build prompt with all region edits
    const prompt = buildRenderPrompt(request.regions);

    // Convert image to base64
    const imageBase64 = imageBuffer.toString('base64');

    // Call Gemini API
    const env = getEnv();
    const model = client.preview.getGenerativeModel({
      model: env.VERTEX_GEMINI_IMAGE_MODEL,
    });

    const result = await model.generateContent({
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: prompt,
            },
            {
              inlineData: {
                mimeType: 'image/png',
                data: imageBase64,
              },
            },
          ],
        },
      ],
      generationConfig: {
        maxOutputTokens: 4096,
        temperature: 0.2,
        topP: 0.8,
      },
    });

    // Extract image from response
    const response = await result.response;
    const candidates = response.candidates;

    if (!candidates || candidates.length === 0) {
      throw new Error('No response from Gemini model');
    }

    // Note: The actual image extraction depends on how Gemini returns image data
    // This is a placeholder implementation
    const imageData = extractImageFromResponse(candidates[0]);

    if (!imageData) {
      throw new Error('No image data in response');
    }

    return {
      outputBuffer: imageData,
      success: true,
    };
  } catch (error) {
    console.error('Error rendering image:', error);
    return {
      outputBuffer: Buffer.from([]),
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

/**
 * Build detailed prompt for Gemini with all region edits
 */
function buildRenderPrompt(regions: Region[]): string {
  const editedRegions = regions.filter(
    (r) => r.edited_text && r.status === 'edited'
  );

  if (editedRegions.length === 0) {
    return 'Return the image unchanged.';
  }

  const regionInstructions = editedRegions.map((region, index) => {
    const box = region.bounding_box;
    const style = region.style_attributes;

    return `
Region ${index + 1}:
- Location: x=${box.x}, y=${box.y}, width=${box.w}, height=${box.h}${
      box.rotation ? `, rotation=${box.rotation}°` : ''
    }
- Original text: "${region.extracted_text}"
- New text: "${region.edited_text}"
- Style:
  * Font: ${style.font_family || 'Arial'}
  * Size: ${style.size_pt || 16}pt
  * Color: ${style.color_hex || '#000000'}
  * Alignment: ${style.alignment || 'left'}
  ${style.bold ? '* Weight: bold' : ''}
  ${style.italic ? '* Style: italic' : ''}
    `.trim();
  });

  return `
SYSTEM:
You are an expert image editor specializing in precise text replacement.

TASK:
Edit the provided image by replacing text in specific regions while maintaining perfect visual quality.

INSTRUCTIONS:
${regionInstructions.join('\n\n')}

REQUIREMENTS:
1. Remove the original text in each region and seamlessly reconstruct the background
2. Insert the new text with the exact style specified
3. Match the original image quality, sharpness, and color profile
4. Preserve perspective and rotation where applicable
5. Keep all non-edited areas of the image completely unchanged
6. Ensure proper text kerning, anti-aliasing, and readability
7. Do not add watermarks, borders, or any decorative elements

OUTPUT:
Return the edited image at the original resolution with all text replacements applied.
  `.trim();
}

/**
 * Extract image buffer from Gemini response
 * Note: This is a placeholder - actual implementation depends on API response format
 */
function extractImageFromResponse(candidate: any): Buffer | null {
  try {
    // Check for image in different possible response formats
    if (candidate.content?.parts) {
      for (const part of candidate.content.parts) {
        if (part.inlineData?.data) {
          // Base64 encoded image
          return Buffer.from(part.inlineData.data, 'base64');
        }
        if (part.fileData?.fileUri) {
          // Would need to download from URI
          // For now, return null and handle separately
          console.warn('Image returned as URI, download not implemented');
          return null;
        }
      }
    }

    return null;
  } catch (error) {
    console.error('Error extracting image from response:', error);
    return null;
  }
}

/**
 * Mock renderer for testing without Vertex AI credentials
 * Generates a placeholder image with text overlays
 */
async function mockRenderEditedImage(request: RenderRequest): Promise<RenderResult> {
  console.log('Using mock renderer - generating placeholder image');

  try {
    // Get original image buffer
    let imageBuffer = request.imageBuffer;
    if (!imageBuffer) {
      const response = await fetch(request.imageUrl);
      const arrayBuffer = await response.arrayBuffer();
      imageBuffer = Buffer.from(arrayBuffer);
    }

    // Get image metadata
    const image = sharp(imageBuffer);
    const metadata = await image.metadata();

    // Create a copy of the original image
    let outputImage = sharp(imageBuffer);

    // For mock purposes, just overlay text on the regions
    // In reality, this would need proper text rendering with fonts
    const editedRegions = request.regions.filter(
      (r) => r.edited_text && r.status === 'edited'
    );

    // Add a watermark indicating this is a mock render
    const svgOverlay = `
      <svg width="${metadata.width}" height="${metadata.height}">
        <rect width="100%" height="40" fill="rgba(255,0,0,0.7)" />
        <text x="10" y="25" font-size="16" fill="white" font-family="Arial">
          MOCK RENDER - ${editedRegions.length} regions edited (Vertex AI not configured)
        </text>
      </svg>
    `;

    outputImage = outputImage.composite([
      {
        input: Buffer.from(svgOverlay),
        top: 0,
        left: 0,
      },
    ]);

    const outputBuffer = await outputImage.png().toBuffer();

    return {
      outputBuffer,
      success: true,
    };
  } catch (error) {
    console.error('Error in mock renderer:', error);
    return {
      outputBuffer: Buffer.from([]),
      success: false,
      error: error instanceof Error ? error.message : 'Mock render failed',
    };
  }
}

/**
 * Validate render request
 */
export function validateRenderRequest(request: RenderRequest): {
  valid: boolean;
  error?: string;
} {
  if (!request.imageUrl && !request.imageBuffer) {
    return { valid: false, error: 'Image URL or buffer required' };
  }

  if (!request.regions || request.regions.length === 0) {
    return { valid: false, error: 'No regions to render' };
  }

  const editedRegions = request.regions.filter(
    (r) => r.edited_text && r.status === 'edited'
  );

  if (editedRegions.length === 0) {
    return { valid: false, error: 'No edited regions found' };
  }

  return { valid: true };
}
