/**
 * Lightweight client-side logo color extraction using HTML5 Canvas.
 * Samples pixels, ignores transparent/near-white/near-black neutrals,
 * clusters quantized RGB buckets, and returns distinct dominant hex colors.
 */

interface RgbBucket {
  rSum: number;
  gSum: number;
  bSum: number;
  count: number;
  saturationSum: number;
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

function computeSaturation(r: number, g: number, b: number): number {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  if (max === min) return 0;
  const l = (max + min) / 2;
  const d = max - min;
  return l > 0.5 ? d / (2 - max - min) : d / (max + min);
}

function colorDistance(a: [number, number, number], b: [number, number, number]): number {
  return Math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2);
}

export function extractColorsFromImageData(
  data: Uint8ClampedArray,
  maxColors = 5
): string[] {
  const vibrantBuckets = new Map<string, RgbBucket>();
  const fallbackBuckets = new Map<string, RgbBucket>();

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const a = data[i + 3];

    // Skip transparent or near-transparent pixels
    if (a < 128) continue;

    // Skip pure/near-white background pixels
    const brightness = (r * 299 + g * 587 + b * 114) / 1000;
    if (brightness > 242) continue;

    const sat = computeSaturation(r, g, b);
    // Quantize into 24-unit buckets for fast clustering
    const key = `${Math.floor(r / 24)}-${Math.floor(g / 24)}-${Math.floor(b / 24)}`;

    const targetMap = sat >= 0.16 && brightness >= 24 ? vibrantBuckets : fallbackBuckets;
    const existing = targetMap.get(key);
    if (existing) {
      existing.rSum += r;
      existing.gSum += g;
      existing.bSum += b;
      existing.count += 1;
      existing.saturationSum += sat;
    } else {
      targetMap.set(key, { rSum: r, gSum: g, bSum: b, count: 1, saturationSum: sat });
    }
  }

  const sourceMap = vibrantBuckets.size > 0 ? vibrantBuckets : fallbackBuckets;
  if (sourceMap.size === 0) {
    return ['#2563EB', '#0F766E', '#1E293B'];
  }

  const ranked = Array.from(sourceMap.values())
    .map((bucket) => {
      const avgR = bucket.rSum / bucket.count;
      const avgG = bucket.gSum / bucket.count;
      const avgB = bucket.bSum / bucket.count;
      const avgSat = bucket.saturationSum / bucket.count;
      // Favor both frequency and saturation so brand accents beat dull grays
      const score = bucket.count * (0.45 + avgSat * 1.35);
      return { rgb: [avgR, avgG, avgB] as [number, number, number], score };
    })
    .sort((a, b) => b.score - a.score);

  const selected: Array<[number, number, number]> = [];
  for (const candidate of ranked) {
    if (selected.length >= maxColors) break;
    const tooClose = selected.some((existing) => colorDistance(existing, candidate.rgb) < 48);
    if (!tooClose) {
      selected.push(candidate.rgb);
    }
  }

  if (selected.length === 0 && ranked.length > 0) {
    selected.push(ranked[0].rgb);
  }

  return selected.map(([r, g, b]) => rgbToHex(r, g, b));
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to decode logo image for color extraction'));
    img.src = src;
  });
}

export async function extractDominantColorsFromImageUrl(
  imageUrl: string,
  maxColors = 5
): Promise<string[]> {
  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    return ['#2563EB', '#0F766E', '#1E293B'];
  }

  try {
    const img = await loadImageElement(imageUrl);
    const sampleSize = 64;
    const canvas = document.createElement('canvas');
    canvas.width = sampleSize;
    canvas.height = sampleSize;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      return ['#2563EB', '#0F766E', '#1E293B'];
    }
    ctx.clearRect(0, 0, sampleSize, sampleSize);
    ctx.drawImage(img, 0, 0, sampleSize, sampleSize);
    const imageData = ctx.getImageData(0, 0, sampleSize, sampleSize);
    return extractColorsFromImageData(imageData.data, maxColors);
  } catch {
    return ['#2563EB', '#0F766E', '#1E293B'];
  }
}

export async function extractDominantColorsFromFile(
  file: File,
  maxColors = 5
): Promise<string[]> {
  if (typeof URL === 'undefined' || !URL.createObjectURL) {
    return ['#2563EB', '#0F766E', '#1E293B'];
  }
  const objectUrl = URL.createObjectURL(file);
  try {
    return await extractDominantColorsFromImageUrl(objectUrl, maxColors);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
