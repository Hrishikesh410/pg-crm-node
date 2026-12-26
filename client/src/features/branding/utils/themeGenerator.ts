import type { GeneratedThemePalette, ThemeMode } from '../types';

interface RGB {
  r: number;
  g: number;
  b: number;
}

interface HSL {
  h: number;
  s: number;
  l: number;
}

export function isValidHexColor(hex: string): boolean {
  return /^#[0-9A-Fa-f]{6}$/.test((hex ?? '').trim());
}

export function hexToRgb(hex: string): RGB {
  const clean = hex.trim().replace(/^#/, '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return { r: 37, g: 99, b: 235 };
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

export function rgbToHex({ r, g, b }: RGB): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

export function rgbToHsl({ r, g, b }: RGB): HSL {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case rn:
        h = (gn - bn) / d + (gn < bn ? 6 : 0);
        break;
      case gn:
        h = (bn - rn) / d + 2;
        break;
      default:
        h = (rn - gn) / d + 4;
        break;
    }
    h *= 60;
  }

  return { h, s, l };
}

export function hslToRgb({ h, s, l }: HSL): RGB {
  const hn = ((h % 360) + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((hn / 60) % 2) - 1));
  const m = l - c / 2;

  let r1 = 0;
  let g1 = 0;
  let b1 = 0;
  if (hn < 60) {
    r1 = c;
    g1 = x;
  } else if (hn < 120) {
    r1 = x;
    g1 = c;
  } else if (hn < 180) {
    g1 = c;
    b1 = x;
  } else if (hn < 240) {
    g1 = x;
    b1 = c;
  } else if (hn < 300) {
    r1 = x;
    b1 = c;
  } else {
    r1 = c;
    b1 = x;
  }

  return {
    r: Math.round((r1 + m) * 255),
    g: Math.round((g1 + m) * 255),
    b: Math.round((b1 + m) * 255),
  };
}

function relativeLuminance({ r, g, b }: RGB): number {
  const toLinear = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

export function getContrastRatio(hexA: string, hexB: string): number {
  const l1 = relativeLuminance(hexToRgb(hexA));
  const l2 = relativeLuminance(hexToRgb(hexB));
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * Ensures the primary button color has WCAG AA (>= 4.5:1) contrast against white text.
 */
export function ensureAccessiblePrimary(hex: string): string {
  const safeHex = isValidHexColor(hex) ? hex.toUpperCase() : '#2563EB';
  if (getContrastRatio(safeHex, '#FFFFFF') >= 4.5) {
    return safeHex;
  }
  const hsl = rgbToHsl(hexToRgb(safeHex));
  let lightness = Math.min(hsl.l, 0.48);
  const saturation = Math.max(hsl.s, 0.42);
  while (lightness > 0.2) {
    const candidate = rgbToHex(hslToRgb({ h: hsl.h, s: saturation, l: lightness }));
    if (getContrastRatio(candidate, '#FFFFFF') >= 4.6) {
      return candidate;
    }
    lightness -= 0.03;
  }
  return rgbToHex(hslToRgb({ h: hsl.h, s: saturation, l: 0.28 }));
}

function shiftHue(hex: string, degrees: number, targetS?: number, targetL?: number): string {
  const hsl = rgbToHsl(hexToRgb(hex));
  return rgbToHex(
    hslToRgb({
      h: (hsl.h + degrees + 360) % 360,
      s: targetS ?? Math.min(0.68, Math.max(0.32, hsl.s)),
      l: targetL ?? Math.min(0.45, Math.max(0.28, hsl.l)),
    })
  );
}

function mixHex(hexA: string, hexB: string, weightB: number): string {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  const w = Math.max(0, Math.min(1, weightB));
  return rgbToHex({
    r: a.r * (1 - w) + b.r * w,
    g: a.g * (1 - w) + b.g * w,
    b: a.b * (1 - w) + b.b * w,
  });
}

export function buildThemeFromColors(params: {
  preset: GeneratedThemePalette['preset'];
  name: string;
  description: string;
  primaryHex: string;
  secondaryHex?: string;
  accentHex?: string;
  mode: ThemeMode;
  extractedColors?: string[];
}): GeneratedThemePalette {
  const accessiblePrimary = ensureAccessiblePrimary(params.primaryHex);
  const primaryHover = mixHex(accessiblePrimary, '#0F172A', 0.16);

  const secondary =
    params.secondaryHex && isValidHexColor(params.secondaryHex)
      ? ensureAccessiblePrimary(params.secondaryHex)
      : shiftHue(accessiblePrimary, 165, 0.48, 0.36);

  const accent =
    params.accentHex && isValidHexColor(params.accentHex)
      ? params.accentHex.toUpperCase()
      : shiftHue(accessiblePrimary, 210, 0.52, 0.22);

  if (params.mode === 'dark') {
    const background = mixHex('#0B1120', accessiblePrimary, 0.05);
    const surface = mixHex('#111827', accessiblePrimary, 0.07);
    const surfaceMuted = mixHex('#1E293B', accessiblePrimary, 0.08);
    const border = mixHex('#243244', accessiblePrimary, 0.12);
    const sidebarBg = mixHex('#0F172A', accessiblePrimary, 0.09);
    const sidebarHover = mixHex('#1E293B', accessiblePrimary, 0.14);

    return {
      preset: params.preset,
      name: params.name,
      description: params.description,
      themeMode: 'dark',
      primaryColor: accessiblePrimary,
      secondaryColor: secondary,
      accentColor: accent,
      backgroundColor: background,
      surfaceColor: surface,
      textColor: '#F1F5F9',
      mutedColor: '#94A3B8',
      borderColor: border,
      sidebarBackground: sidebarBg,
      sidebarText: '#E2E8F0',
      themeConfiguration: {
        extractedColors: params.extractedColors,
        primaryHoverColor: primaryHover,
        sidebarHoverColor: sidebarHover,
        sidebarTitleColor: '#F8FAFC',
        sidebarBorderColor: border,
        sidebarMutedColor: '#94A3B8',
        surfaceMutedColor: surfaceMuted,
      },
    };
  }

  // Balanced, readable light dashboard palette
  const background = mixHex('#F8FAFC', accessiblePrimary, 0.025);
  const surface = '#FFFFFF';
  const surfaceMuted = mixHex('#F1F5F9', accessiblePrimary, 0.04);
  const border = mixHex('#E2E8F0', accessiblePrimary, 0.08);
  const sidebarBg = mixHex('#F8FAFC', secondary, 0.065);
  const sidebarHover = mixHex('#E2E8F0', secondary, 0.14);
  const sidebarBorder = mixHex('#DCE5EC', secondary, 0.12);
  const sidebarText = mixHex('#0F172A', secondary, 0.25);
  const sidebarTitle = mixHex('#0F172A', accessiblePrimary, 0.3);
  const sidebarMuted = '#475569';

  return {
    preset: params.preset,
    name: params.name,
    description: params.description,
    themeMode: 'light',
    primaryColor: accessiblePrimary,
    secondaryColor: secondary,
    accentColor: accent,
    backgroundColor: background,
    surfaceColor: surface,
    textColor: '#0F172A',
    mutedColor: '#64748B',
    borderColor: border,
    sidebarBackground: sidebarBg,
    sidebarText,
    themeConfiguration: {
      extractedColors: params.extractedColors,
      primaryHoverColor: primaryHover,
      sidebarHoverColor: sidebarHover,
      sidebarTitleColor: sidebarTitle,
      sidebarBorderColor: sidebarBorder,
      sidebarMutedColor: sidebarMuted,
      surfaceMutedColor: surfaceMuted,
    },
  };
}

export function generateThemeOptions(extractedColors: string[]): GeneratedThemePalette[] {
  const validExtracted = extractedColors.filter(isValidHexColor);
  const logoPrimary = validExtracted[0] ?? '#C24D33';
  const logoSecondary = validExtracted[1];
  const logoAccent = validExtracted[2];

  const suggested = buildThemeFromColors({
    preset: 'suggested',
    name: 'Suggested Theme',
    description: 'Automatically balanced from your uploaded logo colors for clarity and contrast.',
    primaryHex: logoPrimary,
    secondaryHex: logoSecondary,
    accentHex: logoAccent,
    mode: 'light',
    extractedColors: validExtracted,
  });

  const light = buildThemeFromColors({
    preset: 'light',
    name: 'Light Theme',
    description: 'Clean, bright SaaS workspace with crisp neutral surfaces and high readability.',
    primaryHex: '#2563EB',
    secondaryHex: '#0F766E',
    accentHex: '#1E293B',
    mode: 'light',
    extractedColors: validExtracted,
  });

  const dark = buildThemeFromColors({
    preset: 'dark',
    name: 'Dark Theme',
    description: 'Modern low-glare dark dashboard tuned for all-day operations.',
    primaryHex: logoPrimary,
    secondaryHex: logoSecondary ?? '#14B8A6',
    accentHex: logoAccent ?? '#38BDF8',
    mode: 'dark',
    extractedColors: validExtracted,
  });

  const custom = buildThemeFromColors({
    preset: 'custom',
    name: 'Custom Theme',
    description: 'Fine-tune your primary and accent colors to match your brand guidelines.',
    primaryHex: logoPrimary,
    secondaryHex: logoSecondary ?? '#0F766E',
    accentHex: logoAccent ?? '#1E293B',
    mode: 'light',
    extractedColors: validExtracted,
  });

  return [suggested, light, dark, custom];
}
