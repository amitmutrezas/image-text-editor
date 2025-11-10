import sharp from 'sharp';
import { BoundingBox, StyleAttributes } from './supabase';

/**
 * Detect text style attributes from image region
 * This uses heuristics and sampling to infer font properties
 */
export async function detectTextStyle(
  imageBuffer: Buffer,
  boundingBox: BoundingBox
): Promise<StyleAttributes> {
  try {
    const image = sharp(imageBuffer);
    const metadata = await image.metadata();

    if (!metadata.width || !metadata.height) {
      return getDefaultStyle(boundingBox);
    }

    // Extract region
    const regionBuffer = await image
      .extract({
        left: Math.max(0, Math.floor(boundingBox.x)),
        top: Math.max(0, Math.floor(boundingBox.y)),
        width: Math.min(metadata.width - boundingBox.x, Math.ceil(boundingBox.w)),
        height: Math.min(metadata.height - boundingBox.y, Math.ceil(boundingBox.h)),
      })
      .raw()
      .toBuffer({ resolveWithObject: true });

    // Detect dominant color
    const color = await detectTextColor(regionBuffer.data, regionBuffer.info);

    // Estimate font size from bounding box height
    const fontSize = estimateFontSize(boundingBox);

    // Detect text alignment
    const alignment = detectAlignment(boundingBox, metadata.width);

    return {
      font_family: 'Arial', // Default, hard to detect without ML
      size_pt: fontSize,
      color_hex: color,
      alignment,
      rotation: boundingBox.rotation || 0,
    };
  } catch (error) {
    console.error('Error detecting text style:', error);
    return getDefaultStyle(boundingBox);
  }
}

/**
 * Detect dominant text color from region
 */
async function detectTextColor(
  pixels: Buffer,
  info: { width: number; height: number; channels: number }
): Promise<string> {
  try {
    // Sample pixels and find dominant color
    const { width, height, channels } = info;
    const pixelCount = width * height;

    if (pixelCount === 0) return '#000000';

    // Collect all colors
    const colorCounts = new Map<string, number>();

    for (let i = 0; i < pixels.length; i += channels * 10) {
      // Sample every 10th pixel
      const r = pixels[i];
      const g = pixels[i + 1];
      const b = pixels[i + 2];

      // Skip near-white colors (likely background)
      if (r > 240 && g > 240 && b > 240) continue;

      const hex = rgbToHex(r, g, b);
      colorCounts.set(hex, (colorCounts.get(hex) || 0) + 1);
    }

    if (colorCounts.size === 0) return '#000000';

    // Find most common color
    let maxCount = 0;
    let dominantColor = '#000000';

    for (const [color, count] of colorCounts) {
      if (count > maxCount) {
        maxCount = count;
        dominantColor = color;
      }
    }

    return dominantColor;
  } catch (error) {
    console.error('Error detecting color:', error);
    return '#000000';
  }
}

/**
 * Convert RGB to hex color
 */
function rgbToHex(r: number, g: number, b: number): string {
  return '#' + [r, g, b].map((x) => x.toString(16).padStart(2, '0')).join('');
}

/**
 * Estimate font size from bounding box height
 * Heuristic: font size ≈ box height * 0.75 (converted to points)
 */
function estimateFontSize(boundingBox: BoundingBox): number {
  const heightPx = boundingBox.h;

  // Convert pixels to points (assuming 96 DPI)
  // 1 point = 1/72 inch, 1 inch = 96 pixels (standard screen DPI)
  // Therefore: 1 point = 96/72 = 1.333 pixels
  // Or: pixels / 1.333 = points

  const K = 0.75; // Adjustment factor (text doesn't fill entire box)
  const heightPt = (heightPx * K) / 1.333;

  // Round to nearest even number for common font sizes
  return Math.round(heightPt / 2) * 2;
}

/**
 * Detect text alignment based on position in image
 */
function detectAlignment(
  boundingBox: BoundingBox,
  imageWidth: number
): 'left' | 'center' | 'right' {
  const centerX = boundingBox.x + boundingBox.w / 2;
  const imageCenter = imageWidth / 2;
  const leftThreshold = imageWidth * 0.33;
  const rightThreshold = imageWidth * 0.67;

  if (centerX < leftThreshold) {
    return 'left';
  } else if (centerX > rightThreshold) {
    return 'right';
  } else {
    return 'center';
  }
}

/**
 * Get default style when detection fails
 */
function getDefaultStyle(boundingBox: BoundingBox): StyleAttributes {
  return {
    font_family: 'Arial',
    size_pt: estimateFontSize(boundingBox),
    color_hex: '#000000',
    alignment: 'left',
    rotation: boundingBox.rotation || 0,
  };
}

/**
 * Merge style attributes, with override taking precedence
 */
export function mergeStyles(
  base: StyleAttributes,
  override: Partial<StyleAttributes>
): StyleAttributes {
  return {
    ...base,
    ...override,
  };
}

/**
 * Convert style attributes to CSS
 */
export function styleToCss(style: StyleAttributes): Record<string, string> {
  return {
    fontFamily: style.font_family || 'Arial',
    fontSize: `${style.size_pt || 16}pt`,
    color: style.color_hex || '#000000',
    textAlign: style.alignment || 'left',
    transform: style.rotation ? `rotate(${style.rotation}deg)` : 'none',
    fontWeight: style.bold ? 'bold' : 'normal',
    fontStyle: style.italic ? 'italic' : 'normal',
  };
}

/**
 * Generate CSS class for style
 */
export function generateStyleClass(style: StyleAttributes): string {
  const css = styleToCss(style);
  return Object.entries(css)
    .map(([key, value]) => `${key}: ${value};`)
    .join(' ');
}

/**
 * Re-export constants from styleConstants.ts
 * This keeps backward compatibility while allowing client components to import constants separately
 */
export { FONT_FAMILIES, FONT_SIZES } from './styleConstants';
