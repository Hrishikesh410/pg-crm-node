export type ThemeMode = 'light' | 'dark';
export type ThemePreset = 'default' | 'suggested' | 'light' | 'dark' | 'custom';

export interface ThemeConfigurationJson {
  extractedColors?: string[];
  primaryHoverColor?: string;
  sidebarHoverColor?: string;
  sidebarTitleColor?: string;
  sidebarBorderColor?: string;
  sidebarMutedColor?: string;
  surfaceMutedColor?: string;
}

export interface TenantBranding {
  id: number | null;
  tenantId: number;
  brandName: string;
  logoUrl: string | null;
  themeMode: ThemeMode;
  themePreset: ThemePreset;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  backgroundColor: string;
  surfaceColor: string;
  textColor: string;
  mutedColor: string;
  borderColor: string;
  sidebarBackground: string;
  sidebarText: string;
  themeConfiguration: ThemeConfigurationJson;
  onboardingCompleted: boolean;
  needsOnboarding: boolean;
  hasCustomBranding: boolean;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface UpdateBrandingPayload {
  brandName: string;
  themeMode: ThemeMode;
  themePreset: ThemePreset;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  backgroundColor: string;
  surfaceColor: string;
  textColor: string;
  mutedColor: string;
  borderColor: string;
  sidebarBackground: string;
  sidebarText: string;
  themeConfiguration?: ThemeConfigurationJson;
  onboardingCompleted?: boolean;
}

export interface GeneratedThemePalette {
  preset: ThemePreset;
  name: string;
  description: string;
  themeMode: ThemeMode;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  backgroundColor: string;
  surfaceColor: string;
  textColor: string;
  mutedColor: string;
  borderColor: string;
  sidebarBackground: string;
  sidebarText: string;
  themeConfiguration: ThemeConfigurationJson;
}

export interface TeamMember {
  id: number;
  tenantId: number;
  name: string;
  email: string;
  phone: string | null;
  role: string;
  canManageBranding: boolean;
}
