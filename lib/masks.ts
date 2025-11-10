import sharp from 'sharp';
import { BoundingBox } from './supabase';

/**
 * Generate a binary mask for a bounding box region
 * White (255) = area to edit, Black (0) = area to preserve
 */
export async function generateMaskFromBox(
  imageWidth: number,
  imageHeight: number,
  boundingBox: BoundingBox
): Promise<Buffer> {
  // Create black canvas
  const canvas = Buffer.alloc(imageWidth * imageHeight * 4, 0);

  // Fill bounding box with white
  const { x, y, w, h } = boundingBox;

  for (let py = Math.floor(y); py < Math.ceil(y + h); py++) {
    for (let px = Math.floor(x); px < Math.ceil(x + w); px++) {
      if (px >= 0 && px < imageWidth && py >= 0 && py < imageHeight) {
        const offset = (py * imageWidth + px) * 4;
        canvas[offset] = 255; // R
        canvas[offset + 1] = 255; // G
        canvas[offset + 2] = 255; // B
        canvas[offset + 3] = 255; // A
      }
    }
  }

  // Convert to PNG
  return sharp(canvas, {
    raw: {
      width: imageWidth,
      height: imageHeight,
      channels: 4,
    },
  })
    .png()
    .toBuffer();
}

/**
 * Generate a mask from polygon vertices
 */
export async function generateMaskFromPolygon(
  imageWidth: number,
  imageHeight: number,
  polygon: [number, number][]
): Promise<Buffer> {
  // Create SVG with polygon
  const points = polygon.map((p) => p.join(',')).join(' ');

  const svg = `
    <svg width="${imageWidth}" height="${imageHeight}">
      <rect width="100%" height="100%" fill="black" />
      <polygon points="${points}" fill="white" />
    </svg>
  `;

  // Render SVG to buffer
  return sharp(Buffer.from(svg))
    .resize(imageWidth, imageHeight)
    .png()
    .toBuffer();
}

/**
 * Generate masks for multiple bounding boxes
 */
export async function generateMasksForRegions(
  imageWidth: number,
  imageHeight: number,
  boundingBoxes: BoundingBox[]
): Promise<Buffer[]> {
  return Promise.all(
    boundingBoxes.map((box) =>
      box.polygon
        ? generateMaskFromPolygon(imageWidth, imageHeight, box.polygon)
        : generateMaskFromBox(imageWidth, imageHeight, box)
    )
  );
}

/**
 * Combine multiple masks into one
 */
export async function combineMasks(masks: Buffer[]): Promise<Buffer> {
  if (masks.length === 0) {
    throw new Error('No masks to combine');
  }

  if (masks.length === 1) {
    return masks[0];
  }

  // Start with first mask
  let combined = sharp(masks[0]);

  // Composite remaining masks
  const composites = masks.slice(1).map((mask) => ({
    input: mask,
    blend: 'lighten' as const,
  }));

  return combined.composite(composites).png().toBuffer();
}

/**
 * Apply feathering/blur to mask edges for smoother blending
 */
export async function featherMask(mask: Buffer, radius: number = 2): Promise<Buffer> {
  return sharp(mask).blur(radius).png().toBuffer();
}

/**
 * Dilate mask (expand white regions)
 */
export async function dilateMask(mask: Buffer, pixels: number = 2): Promise<Buffer> {
  // Simple dilation using blur and threshold
  return sharp(mask)
    .blur(pixels / 2)
    .normalise()
    .png()
    .toBuffer();
}

/**
 * Erode mask (shrink white regions)
 */
export async function erodeMask(mask: Buffer, pixels: number = 2): Promise<Buffer> {
  // Simple erosion using threshold and blur
  return sharp(mask)
    .threshold(128 + pixels * 10)
    .blur(1)
    .png()
    .toBuffer();
}

/**
 * Generate a preview of the mask overlay
 */
export async function generateMaskPreview(
  originalImage: Buffer,
  mask: Buffer,
  overlayColor: { r: number; g: number; b: number } = { r: 255, g: 0, b: 0 }
): Promise<Buffer> {
  // Create colored overlay from mask
  const metadata = await sharp(mask).metadata();

  if (!metadata.width || !metadata.height) {
    throw new Error('Invalid mask dimensions');
  }

  // Convert mask to colored overlay with transparency
  const colorOverlay = await sharp({
    create: {
      width: metadata.width,
      height: metadata.height,
      channels: 4,
      background: {
        r: overlayColor.r,
        g: overlayColor.g,
        b: overlayColor.b,
        alpha: 0.5,
      },
    },
  })
    .png()
    .toBuffer();

  // Composite onto original image
  return sharp(originalImage)
    .composite([
      {
        input: mask,
        blend: 'multiply',
      },
      {
        input: colorOverlay,
        blend: 'over',
      },
    ])
    .png()
    .toBuffer();
}

/**
 * Export mask as base64 for API transmission
 */
export async function maskToBase64(mask: Buffer): Promise<string> {
  return mask.toString('base64');
}

/**
 * Import mask from base64
 */
export function maskFromBase64(base64: string): Buffer {
  return Buffer.from(base64, 'base64');
}
