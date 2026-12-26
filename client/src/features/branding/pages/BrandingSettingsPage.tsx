import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Moon, RotateCcw, Save, ShieldAlert, Sparkles, Sun, Wand2 } from 'lucide-react';
import { useBranding } from '@/contexts';
import { getErrorMessage } from '@/services/api';
import { ConfirmDialog } from '@/components/shared';
import { Banner, Button, Card, Input } from '@/components/ui';
import type { ThemeMode, ThemePreset } from '../types';
import { extractDominantColorsFromFile } from '../utils/colorExtractor';
import { buildThemeFromColors, generateThemeOptions } from '../utils/themeGenerator';
import { LogoUploader } from '../components/LogoUploader';
import { ThemePaletteSelector } from '../components/ThemePaletteSelector';
import { LiveCrmPreview } from '../components/LiveCrmPreview';

export function BrandingSettingsPage() {
  const {
    branding,
    canManageBranding,
    saveBranding,
    uploadLogo,
    removeLogo,
    resetBranding,
  } = useBranding();
  const navigate = useNavigate();

  const [brandName, setBrandName] = useState(branding?.brandName || '');
  const [logoUrl, setLogoUrl] = useState<string | null>(branding?.logoUrl ?? null);
  const [extractedColors, setExtractedColors] = useState<string[]>(
    branding?.themeConfiguration?.extractedColors ?? []
  );
  const [selectedPreset, setSelectedPreset] = useState<ThemePreset>(
    branding?.themePreset && branding.themePreset !== 'default' ? branding.themePreset : 'suggested'
  );
  const [customPrimary, setCustomPrimary] = useState(branding?.primaryColor || '#C24D33');
  const [customAccent, setCustomAccent] = useState(branding?.accentColor || '#0F3941');
  const [themeMode, setThemeMode] = useState<ThemeMode>(branding?.themeMode || 'light');

  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [removingLogo, setRemovingLogo] = useState(false);
  const [saving, setSaving] = useState(false);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (!branding) return;
    setBrandName(branding.brandName || '');
    setLogoUrl(branding.logoUrl ?? null);
    setExtractedColors(branding.themeConfiguration?.extractedColors ?? []);
    setSelectedPreset(
      branding.themePreset && branding.themePreset !== 'default'
        ? branding.themePreset
        : 'suggested'
    );
    setCustomPrimary(branding.primaryColor || '#C24D33');
    setCustomAccent(branding.accentColor || '#0F3941');
    setThemeMode(branding.themeMode || 'light');
  }, [branding]);

  const themeOptions = useMemo(() => {
    const baseOptions = generateThemeOptions(extractedColors);
    return baseOptions.map((opt) => {
      if (opt.preset === 'custom') {
        return buildThemeFromColors({
          preset: 'custom',
          name: opt.name,
          description: opt.description,
          primaryHex: customPrimary,
          secondaryHex: customAccent,
          accentHex: customAccent,
          mode: themeMode,
          extractedColors,
        });
      }
      if (opt.preset === 'suggested') {
        return buildThemeFromColors({
          preset: 'suggested',
          name: opt.name,
          description: opt.description,
          primaryHex: opt.primaryColor,
          secondaryHex: opt.secondaryColor,
          accentHex: opt.accentColor,
          mode: themeMode,
          extractedColors,
        });
      }
      return opt;
    });
  }, [extractedColors, customPrimary, customAccent, themeMode]);

  const activePalette = useMemo(
    () => themeOptions.find((t) => t.preset === selectedPreset) ?? themeOptions[0],
    [themeOptions, selectedPreset]
  );

  if (!canManageBranding) {
    return (
      <div className="mx-auto max-w-2xl py-8">
        <Card padding="lg" className="text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
            <ShieldAlert className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="font-serif text-xl font-bold text-slate-900 dark:text-white">
            Administrator Access Required
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            Only PG administrators can update workspace branding, logos, and themes. Contact your
            PG owner if you need changes to workspace appearance.
          </p>
          <div className="mt-6">
            <Button variant="secondary" onClick={() => navigate('/')}>
              Back to Dashboard
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  const handleSelectPreset = (preset: ThemePreset) => {
    setSelectedPreset(preset);
    if (preset === 'dark') setThemeMode('dark');
    if (preset === 'light') setThemeMode('light');
  };

  const handleUploadLogo = async (file: File) => {
    setError(null);
    setSuccess(null);
    setUploadingLogo(true);
    try {
      const [colors, updated] = await Promise.all([
        extractDominantColorsFromFile(file),
        uploadLogo(file),
      ]);
      setLogoUrl(updated.logoUrl);
      if (colors.length > 0) {
        setExtractedColors(colors);
        setCustomPrimary(colors[0]);
        if (colors[1]) setCustomAccent(colors[1]);
      }
      setSuccess('Logo updated and dominant colors extracted.');
    } catch (e) {
      setError(getErrorMessage(e));
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleRemoveLogo = async () => {
    setError(null);
    setSuccess(null);
    setRemovingLogo(true);
    try {
      await removeLogo();
      setLogoUrl(null);
      setSuccess('Brand logo removed.');
    } catch (e) {
      setError(getErrorMessage(e));
    } finally {
      setRemovingLogo(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    const trimmed = brandName.trim();
    if (trimmed.length < 2 || trimmed.length > 80) {
      setError('Brand name must be between 2 and 80 characters.');
      return;
    }

    setSaving(true);
    try {
      await saveBranding({
        brandName: trimmed,
        themeMode: activePalette.themeMode,
        themePreset: activePalette.preset,
        primaryColor: activePalette.primaryColor,
        secondaryColor: activePalette.secondaryColor,
        accentColor: activePalette.accentColor,
        backgroundColor: activePalette.backgroundColor,
        surfaceColor: activePalette.surfaceColor,
        textColor: activePalette.textColor,
        mutedColor: activePalette.mutedColor,
        borderColor: activePalette.borderColor,
        sidebarBackground: activePalette.sidebarBackground,
        sidebarText: activePalette.sidebarText,
        themeConfiguration: {
          ...activePalette.themeConfiguration,
          extractedColors,
        },
        onboardingCompleted: true,
      });
      setSuccess('Workspace branding saved and applied across your organization.');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleResetConfirm = async () => {
    setResetConfirmOpen(false);
    setError(null);
    setSuccess(null);
    try {
      await resetBranding(false);
      setSuccess('Default workspace branding restored.');
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-brand-600 dark:text-brand-300">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Settings → Branding</span>
          </div>
          <h1 className="mt-1 font-serif text-2xl font-bold text-slate-900 dark:text-white">
            Workspace Branding &amp; Theme
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Customize your PG logo, name, and color palette. Changes apply automatically to all
            admins and staff in your organization.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            leftIcon={<Wand2 className="h-4 w-4" />}
            onClick={() => navigate('/onboarding/branding')}
          >
            Setup Wizard
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            leftIcon={<RotateCcw className="h-4 w-4" />}
            onClick={() => setResetConfirmOpen(true)}
          >
            Restore Default
          </Button>
        </div>
      </div>

      {error && <Banner type="error" message={error} onClose={() => setError(null)} />}
      {success && <Banner type="success" message={success} onClose={() => setSuccess(null)} />}

      <form onSubmit={handleSave} className="space-y-6">
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          {/* Left Column: Controls */}
          <div className="space-y-6 xl:col-span-7">
            <Card padding="lg" className="space-y-5">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Brand Identity
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Displayed in the sidebar, browser title, and workspace header.
                </p>
              </div>

              <Input
                label="PG / Brand Name"
                required
                maxLength={80}
                value={brandName}
                onChange={(e) => setBrandName(e.target.value)}
                placeholder="e.g. Skyline Coliving & PG"
                hint={`${brandName.trim().length}/80 characters`}
              />

              <LogoUploader
                logoUrl={logoUrl}
                brandName={brandName}
                uploading={uploadingLogo}
                removing={removingLogo}
                onSelectFile={handleUploadLogo}
                onRemove={handleRemoveLogo}
              />
            </Card>

            <Card padding="lg" className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    Theme &amp; Palette
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Choose a suggested palette or customize your primary and accent colors.
                  </p>
                </div>

                <div className="inline-flex rounded-button border border-theme-border bg-surface-muted p-1">
                  <button
                    type="button"
                    onClick={() => setThemeMode('light')}
                    className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      themeMode === 'light'
                        ? 'bg-surface text-slate-900 shadow-sm dark:text-white'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    <Sun className="h-3.5 w-3.5" aria-hidden="true" />
                    Light
                  </button>
                  <button
                    type="button"
                    onClick={() => setThemeMode('dark')}
                    className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      themeMode === 'dark'
                        ? 'bg-surface text-slate-900 shadow-sm dark:text-white'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    <Moon className="h-3.5 w-3.5" aria-hidden="true" />
                    Dark
                  </button>
                </div>
              </div>

              <ThemePaletteSelector
                options={themeOptions}
                selectedPreset={selectedPreset}
                extractedColors={extractedColors}
                customPrimary={customPrimary}
                customAccent={customAccent}
                customMode={themeMode}
                onSelectPreset={handleSelectPreset}
                onChangeCustomPrimary={setCustomPrimary}
                onChangeCustomAccent={setCustomAccent}
                onChangeCustomMode={setThemeMode}
              />
            </Card>
          </div>

          {/* Right Column: Sticky Live Preview */}
          <div className="space-y-4 xl:col-span-5">
            <div className="xl:sticky xl:top-24 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Live Workspace Preview
                </h2>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {activePalette.name} ({activePalette.themeMode})
                </span>
              </div>

              <LiveCrmPreview
                brandName={brandName}
                logoUrl={logoUrl}
                palette={activePalette}
              />

              <div className="flex items-center justify-end gap-3 pt-2">
                <Button
                  type="submit"
                  size="lg"
                  fullWidth
                  loading={saving}
                  leftIcon={<Save className="h-4 w-4" />}
                >
                  {saving ? 'Saving Branding...' : 'Save & Apply Branding'}
                </Button>
              </div>
            </div>
          </div>
        </div>
      </form>

      <ConfirmDialog
        open={resetConfirmOpen}
        title="Restore Default Theme"
        message="This will remove your custom logo and reset your workspace colors and brand name back to the default CRM theme. Continue?"
        confirmLabel="Restore Default"
        onConfirm={handleResetConfirm}
        onCancel={() => setResetConfirmOpen(false)}
      />
    </div>
  );
}
