export interface ThemeBrandingConfig {
  /** Primary action color (maps to --color-primary / --brand-500) */
  primaryColor: string;
  /** Hover state for primary action (maps to --color-primary-hover / --brand-600) */
  primaryHoverColor: string;
  /** Highlight / default brand accent (maps to --brand-default / --brand-400) */
  brandDefaultColor: string;
  /** Secondary structural tone (maps to --color-secondary / --sage-500) */
  secondaryColor: string;
  /** Deep accent / dark surface tone (maps to --color-accent / --sage-800) */
  accentColor: string;
  /** Page canvas background in light mode (--color-background) */
  backgroundColor: string;
  /** Card / panel surface background in light mode (--color-surface) */
  surfaceColor: string;
  /** Default border color (--color-border) */
  borderColor: string;
  /** Primary body text color (--brand-text) */
  textColor?: string;
  /** Muted secondary text color (--brand-muted) */
  mutedColor?: string;
  /** Sidebar background (--color-sidebar) */
  sidebarColor: string;
  /** Sidebar item hover background (--color-sidebar-hover) */
  sidebarHoverColor: string;
  /** Sidebar text color (--color-sidebar-text) */
  sidebarTextColor?: string;
  /** Sidebar title color (--color-sidebar-title) */
  sidebarTitleColor?: string;
  /** Sidebar border color (--color-sidebar-border) */
  sidebarBorderColor?: string;
  /** Sidebar muted text color (--color-sidebar-muted) */
  sidebarMutedColor?: string;
  /** Muted surface background (--color-surface-muted) */
  surfaceMutedColor?: string;
  /** Semantic status colors */
  successColor: string;
  warningColor: string;
  dangerColor: string;
  /** Typography stacks */
  fontFamily: string;
  serifFontFamily: string;
  monoFontFamily: string;
  /** Component radii */
  radiusCard: string;
  radiusButton: string;
  /** Chart color sequence */
  chartColors: string[];
}

export const defaultTheme: ThemeBrandingConfig = {
  primaryColor: '#C24D33',
  primaryHoverColor: '#A33D26',
  brandDefaultColor: '#F1886F',
  secondaryColor: '#1E8393',
  accentColor: '#0F3941',
  backgroundColor: '#FAF7F2',
  surfaceColor: '#FFFFFF',
  borderColor: '#E2E8E9',
  sidebarColor: '#F0F8F9',
  sidebarHoverColor: '#DCEFF2',
  successColor: '#059669',
  warningColor: '#D97706',
  dangerColor: '#E11D48',
  fontFamily: '"Plus Jakarta Sans", system-ui, -apple-system, sans-serif',
  serifFontFamily: '"Playfair Display", Georgia, serif',
  monoFontFamily: '"JetBrains Mono", ui-monospace, SFMono-Regular, monospace',
  radiusCard: '16px',
  radiusButton: '12px',
  chartColors: ['#1E8393', '#C24D33', '#579EA8', '#D97706'],
};

const CURATED_DEFAULT_BRAND_HEX: Record<string, string> = {
  50: '#FEF6F4',
  100: '#FDEAE5',
  200: '#FAD2C7',
  300: '#F5AF9D',
  400: '#E87A60',
  500: '#C24D33',
  600: '#A33D26',
  700: '#87311E',
  800: '#6E2718',
  900: '#561E13',
  950: '#36120B',
};

interface RGB {
  r: number;
  g: number;
  b: number;
}

export function hexToRgb(hex: string): RGB | null {
  const cleaned = hex.trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{3}$|^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return null;
  }
  const full =
    cleaned.length === 3
      ? cleaned
          .split('')
          .map((c) => c + c)
          .join('')
      : cleaned;
  const num = parseInt(full, 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

function rgbToHex(rgb: RGB): string {
  const toHex = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${toHex(rgb.r)}${toHex(rgb.g)}${toHex(rgb.b)}`.toUpperCase();
}

function mixRgb(base: RGB, target: RGB, weight: number): RGB {
  const w = Math.max(0, Math.min(1, weight));
  return {
    r: Math.round(base.r * (1 - w) + target.r * w),
    g: Math.round(base.g * (1 - w) + target.g * w),
    b: Math.round(base.b * (1 - w) + target.b * w),
  };
}

function toCssRgbTriplet(rgb: RGB): string {
  return `${rgb.r} ${rgb.g} ${rgb.b}`;
}

export function generateBrandPalette(primaryHex: string): Record<string, string> {
  const normalized = primaryHex.trim().toUpperCase();
  if (normalized === defaultTheme.primaryColor.toUpperCase()) {
    const triplets: Record<string, string> = {};
    for (const [shade, hex] of Object.entries(CURATED_DEFAULT_BRAND_HEX)) {
      triplets[shade] = toCssRgbTriplet(hexToRgb(hex)!);
    }
    return triplets;
  }

  const base = hexToRgb(primaryHex) ?? hexToRgb(defaultTheme.primaryColor)!;
  const white: RGB = { r: 255, g: 255, b: 255 };
  const dark: RGB = { r: 15, g: 20, b: 18 };

  return {
    50: toCssRgbTriplet(mixRgb(base, white, 0.94)),
    100: toCssRgbTriplet(mixRgb(base, white, 0.85)),
    200: toCssRgbTriplet(mixRgb(base, white, 0.7)),
    300: toCssRgbTriplet(mixRgb(base, white, 0.48)),
    400: toCssRgbTriplet(mixRgb(base, white, 0.22)),
    500: toCssRgbTriplet(base),
    600: toCssRgbTriplet(mixRgb(base, dark, 0.14)),
    700: toCssRgbTriplet(mixRgb(base, dark, 0.28)),
    800: toCssRgbTriplet(mixRgb(base, dark, 0.44)),
    900: toCssRgbTriplet(mixRgb(base, dark, 0.6)),
    950: toCssRgbTriplet(mixRgb(base, dark, 0.76)),
  };
}

function generateBrandHexPalette(primaryHex: string): Record<string, string> {
  const normalized = primaryHex.trim().toUpperCase();
  if (normalized === defaultTheme.primaryColor.toUpperCase()) {
    return CURATED_DEFAULT_BRAND_HEX;
  }
  const base = hexToRgb(primaryHex) ?? hexToRgb(defaultTheme.primaryColor)!;
  const white: RGB = { r: 255, g: 255, b: 255 };
  const dark: RGB = { r: 15, g: 20, b: 18 };
  return {
    50: rgbToHex(mixRgb(base, white, 0.94)),
    100: rgbToHex(mixRgb(base, white, 0.85)),
    200: rgbToHex(mixRgb(base, white, 0.7)),
    300: rgbToHex(mixRgb(base, white, 0.48)),
    400: rgbToHex(mixRgb(base, white, 0.22)),
    500: rgbToHex(base),
    600: rgbToHex(mixRgb(base, dark, 0.14)),
    700: rgbToHex(mixRgb(base, dark, 0.28)),
    800: rgbToHex(mixRgb(base, dark, 0.44)),
    900: rgbToHex(mixRgb(base, dark, 0.6)),
    950: rgbToHex(mixRgb(base, dark, 0.76)),
  };
}

export function applyThemeToDocument(branding: ThemeBrandingConfig): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const primary = branding.primaryColor || defaultTheme.primaryColor;
  const isCustomPrimary = primary.trim().toUpperCase() !== defaultTheme.primaryColor.toUpperCase();

  const rgbPalette = generateBrandPalette(primary);
  const hexPalette = generateBrandHexPalette(primary);

  Object.entries(rgbPalette).forEach(([shade, triplet]) => {
    root.style.setProperty(`--color-brand-${shade}`, triplet);
  });
  Object.entries(hexPalette).forEach(([shade, hex]) => {
    root.style.setProperty(`--brand-${shade}`, hex);
  });

  const resolvedHover =
    isCustomPrimary && branding.primaryHoverColor === defaultTheme.primaryHoverColor
      ? hexPalette[600]
      : branding.primaryHoverColor || hexPalette[600];

  const resolvedBrandDefault =
    isCustomPrimary && branding.brandDefaultColor === defaultTheme.brandDefaultColor
      ? hexPalette[400]
      : branding.brandDefaultColor || hexPalette[400];

  root.style.setProperty('--brand-default', resolvedBrandDefault);
  root.style.setProperty('--color-primary', primary);
  root.style.setProperty('--color-primary-hover', resolvedHover);
  root.style.setProperty('--color-secondary', branding.secondaryColor || defaultTheme.secondaryColor);
  root.style.setProperty('--color-accent', branding.accentColor || defaultTheme.accentColor);
  root.style.setProperty('--color-success', branding.successColor || defaultTheme.successColor);
  root.style.setProperty('--color-warning', branding.warningColor || defaultTheme.warningColor);
  root.style.setProperty('--color-danger', branding.dangerColor || defaultTheme.dangerColor);

  // Only override light/dark-mode-aware surface tokens when explicitly customized from defaults
  if (branding.backgroundColor && branding.backgroundColor !== defaultTheme.backgroundColor) {
    root.style.setProperty('--color-background', branding.backgroundColor);
  } else {
    root.style.removeProperty('--color-background');
  }
  if (branding.surfaceColor && branding.surfaceColor !== defaultTheme.surfaceColor) {
    root.style.setProperty('--color-surface', branding.surfaceColor);
  } else {
    root.style.removeProperty('--color-surface');
  }
  if (branding.borderColor && branding.borderColor !== defaultTheme.borderColor) {
    root.style.setProperty('--color-border', branding.borderColor);
  } else {
    root.style.removeProperty('--color-border');
  }
  if (branding.sidebarColor && branding.sidebarColor !== defaultTheme.sidebarColor) {
    root.style.setProperty('--color-sidebar', branding.sidebarColor);
  } else {
    root.style.removeProperty('--color-sidebar');
  }
  if (branding.sidebarHoverColor && branding.sidebarHoverColor !== defaultTheme.sidebarHoverColor) {
    root.style.setProperty('--color-sidebar-hover', branding.sidebarHoverColor);
  } else {
    root.style.removeProperty('--color-sidebar-hover');
  }
  if (branding.textColor) {
    root.style.setProperty('--color-text', branding.textColor);
  } else {
    root.style.removeProperty('--color-text');
  }
  if (branding.mutedColor) {
    root.style.setProperty('--color-muted', branding.mutedColor);
  } else {
    root.style.removeProperty('--color-muted');
  }
  if (branding.sidebarTextColor) {
    root.style.setProperty('--color-sidebar-text', branding.sidebarTextColor);
  } else {
    root.style.removeProperty('--color-sidebar-text');
  }
  if (branding.sidebarTitleColor) {
    root.style.setProperty('--color-sidebar-title', branding.sidebarTitleColor);
  } else {
    root.style.removeProperty('--color-sidebar-title');
  }
  if (branding.sidebarBorderColor) {
    root.style.setProperty('--color-sidebar-border', branding.sidebarBorderColor);
  } else {
    root.style.removeProperty('--color-sidebar-border');
  }
  if (branding.sidebarMutedColor) {
    root.style.setProperty('--color-sidebar-muted', branding.sidebarMutedColor);
  } else {
    root.style.removeProperty('--color-sidebar-muted');
  }
  if (branding.surfaceMutedColor) {
    root.style.setProperty('--color-surface-muted', branding.surfaceMutedColor);
  } else {
    root.style.removeProperty('--color-surface-muted');
  }

  // Keep standardized --brand-* CSS variables explicitly synchronized
  root.style.setProperty('--brand-primary', primary);
  root.style.setProperty('--brand-secondary', branding.secondaryColor || defaultTheme.secondaryColor);
  root.style.setProperty('--brand-accent', branding.accentColor || defaultTheme.accentColor);
  if (branding.backgroundColor && branding.backgroundColor !== defaultTheme.backgroundColor) {
    root.style.setProperty('--brand-background', branding.backgroundColor);
  } else {
    root.style.removeProperty('--brand-background');
  }
  if (branding.surfaceColor && branding.surfaceColor !== defaultTheme.surfaceColor) {
    root.style.setProperty('--brand-surface', branding.surfaceColor);
  } else {
    root.style.removeProperty('--brand-surface');
  }
  if (branding.textColor) {
    root.style.setProperty('--brand-text', branding.textColor);
  } else {
    root.style.removeProperty('--brand-text');
  }
  if (branding.mutedColor) {
    root.style.setProperty('--brand-muted', branding.mutedColor);
  } else {
    root.style.removeProperty('--brand-muted');
  }
  if (branding.borderColor && branding.borderColor !== defaultTheme.borderColor) {
    root.style.setProperty('--brand-border', branding.borderColor);
  } else {
    root.style.removeProperty('--brand-border');
  }
  if (branding.sidebarColor && branding.sidebarColor !== defaultTheme.sidebarColor) {
    root.style.setProperty('--brand-sidebar-background', branding.sidebarColor);
  } else {
    root.style.removeProperty('--brand-sidebar-background');
  }
  if (branding.sidebarTextColor) {
    root.style.setProperty('--brand-sidebar-text', branding.sidebarTextColor);
  } else {
    root.style.removeProperty('--brand-sidebar-text');
  }

  root.style.setProperty('--font-sans', branding.fontFamily || defaultTheme.fontFamily);
  root.style.setProperty('--font-serif', branding.serifFontFamily || defaultTheme.serifFontFamily);
  root.style.setProperty('--font-mono', branding.monoFontFamily || defaultTheme.monoFontFamily);
  root.style.setProperty('--radius-card', branding.radiusCard || defaultTheme.radiusCard);
  root.style.setProperty('--radius-button', branding.radiusButton || defaultTheme.radiusButton);
}
