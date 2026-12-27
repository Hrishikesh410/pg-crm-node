import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import {
  extractColorsFromImageData,
  generateThemeOptions,
  ensureAccessiblePrimary,
  getContrastRatio,
  BrandingOnboardingPage,
  BrandingSettingsPage,
  type TenantBranding,
} from '@/features/branding';
import { AppConfigProvider, ThemeProvider, BrandingProvider } from '@/contexts';
import { ProtectedRoute } from '@/app/router/ProtectedRoute';

const mockAuthState: {
  user: any;
  loading: boolean;
} = {
  user: null,
  loading: false,
};

vi.mock('@/contexts/AuthContext', () => ({
  AuthProvider: ({ children }: { children: React.ReactNode }) => children,
  useAuth: () => ({
    user: mockAuthState.user,
    loading: mockAuthState.loading,
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
    refresh: vi.fn(),
  }),
}));

const mockSaveBranding = vi.fn();
const mockUploadLogo = vi.fn();
const mockRemoveLogo = vi.fn();
const mockResetBranding = vi.fn();

vi.mock('@/features/branding/services/brandingService', () => ({
  brandingService: {
    fetchBranding: vi.fn(),
    saveBranding: (...args: any[]) => mockSaveBranding(...args),
    uploadLogo: (...args: any[]) => mockUploadLogo(...args),
    removeLogo: (...args: any[]) => mockRemoveLogo(...args),
    resetBranding: (...args: any[]) => mockResetBranding(...args),
  },
}));

function makeBranding(overrides: Partial<TenantBranding> = {}): TenantBranding {
  return {
    id: 1,
    tenantId: 101,
    brandName: 'PG CRM',
    logoUrl: null,
    themeMode: 'light',
    themePreset: 'default',
    primaryColor: '#C24D33',
    secondaryColor: '#1E8393',
    accentColor: '#0F3941',
    backgroundColor: '#FAF7F2',
    surfaceColor: '#FFFFFF',
    textColor: '#0F172A',
    mutedColor: '#64748B',
    borderColor: '#E2E8E9',
    sidebarBackground: '#F0F8F9',
    sidebarText: '#16444D',
    themeConfiguration: {},
    onboardingCompleted: false,
    needsOnboarding: true,
    hasCustomBranding: false,
    createdAt: null,
    updatedAt: null,
    ...overrides,
  };
}

describe('Dynamic Multi-Tenant Branding & White-Label System', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAuthState.user = null;
    mockAuthState.loading = false;
  });

  it('extracts vibrant dominant colors from RGBA pixel data while ignoring white and transparent pixels', () => {
    // 4 pixels: transparent, near-white, royal blue (#2563EB), emerald (#059669)
    const pixels = new Uint8ClampedArray([
      0, 0, 0, 0,
      252, 252, 252, 255,
      37, 99, 235, 255,
      37, 99, 235, 255,
      5, 150, 105, 255,
    ]);
    const colors = extractColorsFromImageData(pixels, 3);
    expect(colors.length).toBe(2);
    expect(colors[0]).toBe('#2563EB');
    expect(colors[1]).toBe('#059669');
  });

  it('generates 4 balanced, WCAG-accessible theme palettes from extracted logo colors', () => {
    // Even if logo color is very bright yellow (#FACC15), ensureAccessiblePrimary darkens it for contrast
    const accessible = ensureAccessiblePrimary('#FACC15');
    expect(getContrastRatio(accessible, '#FFFFFF')).toBeGreaterThanOrEqual(4.5);

    const options = generateThemeOptions(['#2563EB', '#0F766E']);
    expect(options.map((o) => o.preset)).toEqual(['suggested', 'light', 'dark', 'custom']);
    expect(options.find((o) => o.preset === 'dark')?.themeMode).toBe('dark');
    expect(options.find((o) => o.preset === 'suggested')?.themeMode).toBe('light');
    for (const opt of options) {
      expect(getContrastRatio(opt.primaryColor, '#FFFFFF')).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('guides a newly registered PG admin through the 5-step Branding Setup Wizard and saves configuration', async () => {
    const initialBranding = makeBranding({ needsOnboarding: true, onboardingCompleted: false });
    mockAuthState.user = {
      id: 101,
      tenantId: 101,
      name: 'Rajesh Sharma',
      email: 'rajesh@skylinepg.in',
      role: 'ADMIN',
      canManageBranding: true,
      branding: initialBranding,
    };

    mockSaveBranding.mockImplementation(async (payload) =>
      makeBranding({
        ...payload,
        onboardingCompleted: true,
        needsOnboarding: false,
        hasCustomBranding: true,
      })
    );

    render(
      <AppConfigProvider>
        <ThemeProvider>
          <BrandingProvider>
            <MemoryRouter initialEntries={['/onboarding/branding']}>
              <Routes>
                <Route path="/onboarding/branding" element={<BrandingOnboardingPage />} />
                <Route path="/" element={<div>Dashboard Loaded</div>} />
              </Routes>
            </MemoryRouter>
          </BrandingProvider>
        </ThemeProvider>
      </AppConfigProvider>
    );

    // Step 1: Welcome
    expect(screen.getByText(/let's personalize your pg crm/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /continue/i }));

    // Step 2: Brand Identity validation & input
    fireEvent.click(screen.getByRole('button', { name: /continue/i }));
    expect(await screen.findByText(/at least 2 characters/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/pg \/ brand name/i), {
      target: { value: 'Skyline Coliving' },
    });
    fireEvent.click(screen.getByRole('button', { name: /continue/i }));

    // Step 3: Theme selection
    expect(screen.getByText(/choose your workspace theme/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /dark theme/i }));
    fireEvent.click(screen.getByRole('button', { name: /preview theme/i }));

    // Step 4: Live Theme Preview
    expect(screen.getByTestId('live-crm-preview')).toBeInTheDocument();
    expect(screen.getAllByText('Skyline Coliving').length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: /continue/i }));

    // Step 5: Confirmation
    expect(screen.getByText(/your workspace is ready!/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /go to dashboard/i }));

    await waitFor(() => {
      expect(mockSaveBranding).toHaveBeenCalledWith(
        expect.objectContaining({
          brandName: 'Skyline Coliving',
          themePreset: 'dark',
          themeMode: 'dark',
          onboardingCompleted: true,
        })
      );
    });
    expect(await screen.findByText('Dashboard Loaded')).toBeInTheDocument();
  });

  it('redirects new admin with incomplete onboarding to /onboarding/branding, while legacy accounts access dashboard directly', () => {
    // 1. New PG admin with needsOnboarding = true
    mockAuthState.user = {
      id: 201,
      tenantId: 201,
      name: 'New Owner',
      email: 'new@pg.in',
      role: 'ADMIN',
      canManageBranding: true,
      branding: makeBranding({ tenantId: 201, needsOnboarding: true, onboardingCompleted: false }),
    };

    const { unmount } = render(
      <AppConfigProvider>
        <ThemeProvider>
          <BrandingProvider>
            <MemoryRouter initialEntries={['/']}>
              <Routes>
                <Route path="/onboarding/branding" element={<div>Onboarding Wizard Route</div>} />
                <Route element={<ProtectedRoute />}>
                  <Route path="/" element={<div>Main Dashboard</div>} />
                </Route>
              </Routes>
            </MemoryRouter>
          </BrandingProvider>
        </ThemeProvider>
      </AppConfigProvider>
    );

    expect(screen.getByText('Onboarding Wizard Route')).toBeInTheDocument();
    unmount();

    // 2. Existing legacy account without branding record (needsOnboarding = false)
    mockAuthState.user = {
      id: 1,
      tenantId: 1,
      name: 'Legacy Owner',
      email: 'legacy@pg.in',
      role: 'ADMIN',
      canManageBranding: true,
      branding: makeBranding({
        id: null,
        tenantId: 1,
        needsOnboarding: false,
        onboardingCompleted: false,
        hasCustomBranding: false,
      }),
    };

    const queryClient = new QueryClient();
    render(
      <QueryClientProvider client={queryClient}>
        <AppConfigProvider>
          <ThemeProvider>
            <BrandingProvider>
              <MemoryRouter initialEntries={['/']}>
                <Routes>
                  <Route path="/onboarding/branding" element={<div>Onboarding Wizard Route</div>} />
                  <Route element={<ProtectedRoute />}>
                    <Route path="/" element={<div>Main Dashboard</div>} />
                  </Route>
                </Routes>
              </MemoryRouter>
            </BrandingProvider>
          </ThemeProvider>
        </AppConfigProvider>
      </QueryClientProvider>
    );

    expect(screen.getByText('Main Dashboard')).toBeInTheDocument();
  });

  it('applies tenant branding CSS variables for staff users and blocks them from editing Settings → Branding', () => {
    const tenantBranding = makeBranding({
      tenantId: 101,
      brandName: 'Emerald Stays',
      primaryColor: '#059669',
      sidebarBackground: '#ECFDF5',
      themePreset: 'suggested',
      onboardingCompleted: true,
      needsOnboarding: false,
      hasCustomBranding: true,
    });

    mockAuthState.user = {
      id: 102,
      tenantId: 101,
      name: 'Warden User',
      email: 'warden@emeraldstays.in',
      role: 'WARDEN',
      canManageBranding: false,
      branding: tenantBranding,
    };

    render(
      <AppConfigProvider>
        <ThemeProvider>
          <BrandingProvider>
            <MemoryRouter initialEntries={['/settings/branding']}>
              <BrandingSettingsPage />
            </MemoryRouter>
          </BrandingProvider>
        </ThemeProvider>
      </AppConfigProvider>
    );

    expect(document.documentElement.style.getPropertyValue('--brand-primary')).toBe('#059669');
    expect(document.documentElement.style.getPropertyValue('--brand-sidebar-background')).toBe('#ECFDF5');
    expect(screen.getByText(/administrator access required/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /save & apply branding/i })).not.toBeInTheDocument();
  });
});
