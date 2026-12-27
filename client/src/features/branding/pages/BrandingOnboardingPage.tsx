import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  Eye,
  Palette,
  Sparkles,
} from 'lucide-react';
import { useAuth, useBranding } from '@/contexts';
import { getErrorMessage } from '@/services/api';
import { Banner, Button, Card, Input } from '@/components/ui';
import type { ThemeMode, ThemePreset } from '../types';
import { extractDominantColorsFromFile } from '../utils/colorExtractor';
import { buildThemeFromColors, generateThemeOptions } from '../utils/themeGenerator';
import { LogoUploader } from '../components/LogoUploader';
import { BrandIdentityPreview } from '../components/BrandIdentityPreview';
import { ThemePaletteSelector } from '../components/ThemePaletteSelector';
import { LiveCrmPreview } from '../components/LiveCrmPreview';

const STEPS = [
  { id: 1, title: 'Welcome' },
  { id: 2, title: 'Brand Identity' },
  { id: 3, title: 'Theme' },
  { id: 4, title: 'Live Preview' },
  { id: 5, title: 'Ready' },
];

export function BrandingOnboardingPage() {
  const { user } = useAuth();
  const { branding, saveBranding, uploadLogo, removeLogo } = useBranding();
  const navigate = useNavigate();

  const [step, setStep] = useState(1);
  const [brandName, setBrandName] = useState(
    branding?.brandName && branding.brandName !== 'PG CRM' && branding.brandName !== 'AWAAS'
      ? branding.brandName
      : ''
  );
  const [logoUrl, setLogoUrl] = useState<string | null>(branding?.logoUrl ?? null);
  const [extractedColors, setExtractedColors] = useState<string[]>(
    branding?.themeConfiguration?.extractedColors ?? []
  );
  const [selectedPreset, setSelectedPreset] = useState<ThemePreset>(
    branding?.themePreset && branding.themePreset !== 'default' ? branding.themePreset : 'suggested'
  );
  const [customPrimary, setCustomPrimary] = useState(branding?.primaryColor || '#2563EB');
  const [customAccent, setCustomAccent] = useState(branding?.accentColor || '#0F766E');
  const [customMode, setCustomMode] = useState<ThemeMode>(branding?.themeMode || 'light');

  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [removingLogo, setRemovingLogo] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);

  useEffect(() => {
    if (branding?.logoUrl) {
      setLogoUrl(branding.logoUrl);
    }
  }, [branding?.logoUrl]);

  const themeOptions = useMemo(() => {
    const baseOptions = generateThemeOptions(extractedColors);
    return baseOptions.map((opt) =>
      opt.preset === 'custom'
        ? buildThemeFromColors({
            preset: 'custom',
            name: opt.name,
            description: opt.description,
            primaryHex: customPrimary,
            secondaryHex: customAccent,
            accentHex: customAccent,
            mode: customMode,
            extractedColors,
          })
        : opt
    );
  }, [extractedColors, customPrimary, customAccent, customMode]);

  const activePalette = useMemo(
    () => themeOptions.find((t) => t.preset === selectedPreset) ?? themeOptions[0],
    [themeOptions, selectedPreset]
  );

  const handleLogoFileSelected = async (file: File) => {
    setError(null);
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
        setSelectedPreset('suggested');
      }
    } catch (e) {
      setError(getErrorMessage(e));
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleRemoveLogo = async () => {
    setError(null);
    setRemovingLogo(true);
    try {
      await removeLogo();
      setLogoUrl(null);
      setExtractedColors([]);
    } catch (e) {
      setError(getErrorMessage(e));
    } finally {
      setRemovingLogo(false);
    }
  };

  const handleNextFromIdentity = () => {
    const trimmed = brandName.trim();
    if (trimmed.length < 2) {
      setNameError('Please enter your PG or brand name (at least 2 characters).');
      return;
    }
    if (trimmed.length > 80) {
      setNameError('Brand name must be 80 characters or fewer.');
      return;
    }
    setNameError(null);
    setStep(3);
  };

  const handleCompleteOnboarding = async () => {
    setError(null);
    setSaving(true);
    try {
      await saveBranding({
        brandName: brandName.trim(),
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
      navigate('/', { replace: true });
    } catch (e) {
      setError(getErrorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const progressPercent = ((step - 1) / (STEPS.length - 1)) * 100;

  return (
    <div className="min-h-[100dvh] bg-gradient-to-br from-brand-50/70 via-canvas to-sage-100/60 px-4 py-8 dark:from-sage-800/40 dark:via-canvas dark:to-brand-950/30 sm:px-6 lg:px-8">
      <div className="mx-auto w-full max-w-5xl">
        {/* Progress Header */}
        <div className="mb-6">
          <div className="mb-3 flex items-center justify-between text-xs font-medium text-slate-600 dark:text-slate-400">
            <span>
              Step {step} of {STEPS.length}:{' '}
              <strong className="text-slate-900 dark:text-white">{STEPS[step - 1].title}</strong>
            </span>
            {user?.name && <span>Workspace Setup • {user.name}</span>}
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
            <div
              className="h-full rounded-full bg-brand-500 transition-all duration-300"
              style={{ width: `${Math.max(10, progressPercent)}%` }}
            />
          </div>
          <div className="mt-3 hidden grid-cols-5 gap-2 sm:grid">
            {STEPS.map((s) => {
              const done = s.id < step;
              const current = s.id === step;
              return (
                <div
                  key={s.id}
                  className={`flex items-center gap-1.5 text-xs ${
                    current
                      ? 'font-semibold text-brand-600 dark:text-brand-300'
                      : done
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-slate-400'
                  }`}
                >
                  <span
                    className={`flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold ${
                      current
                        ? 'bg-brand-500 text-white'
                        : done
                        ? 'bg-emerald-500 text-white'
                        : 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                    }`}
                  >
                    {done ? '✓' : s.id}
                  </span>
                  <span className="truncate">{s.title}</span>
                </div>
              );
            })}
          </div>
        </div>

        {error && (
          <div className="mb-4">
            <Banner type="error" message={error} onClose={() => setError(null)} />
          </div>
        )}

        <Card padding="lg" className="shadow-xl sm:p-8">
          {/* STEP 1: WELCOME */}
          {step === 1 && (
            <div className="mx-auto max-w-2xl py-6 text-center">
              <div className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-3xl bg-gradient-to-br from-brand-500 to-sage-600 text-white shadow-lg">
                <Sparkles className="h-10 w-10" aria-hidden="true" />
              </div>

              <h1 className="font-serif text-3xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-4xl">
                Let&apos;s personalize your PG CRM
              </h1>
              <p className="mx-auto mt-3 max-w-lg text-base text-slate-600 dark:text-slate-300">
                Set up your property brand to give your team a personalized workspace.
              </p>

              <div className="mt-8 grid grid-cols-1 gap-4 text-left sm:grid-cols-3">
                {[
                  {
                    icon: Building2,
                    title: 'Your Brand Identity',
                    desc: 'Add your PG name and upload your logo for the sidebar and login.',
                  },
                  {
                    icon: Palette,
                    title: 'Smart Color Palettes',
                    desc: 'We automatically extract colors from your logo and build balanced themes.',
                  },
                  {
                    icon: Eye,
                    title: 'Instant Live Preview',
                    desc: 'Preview your branded CRM before saving it for your entire team.',
                  },
                ].map((feat) => {
                  const Icon = feat.icon;
                  return (
                    <div
                      key={feat.title}
                      className="rounded-card border border-theme-border bg-surface-muted/50 p-4"
                    >
                      <Icon className="mb-2.5 h-5 w-5 text-brand-500" aria-hidden="true" />
                      <div className="text-sm font-semibold text-slate-900 dark:text-white">
                        {feat.title}
                      </div>
                      <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">{feat.desc}</p>
                    </div>
                  );
                })}
              </div>

              <div className="mt-8 flex justify-center">
                <Button
                  size="lg"
                  rightIcon={<ArrowRight className="h-4 w-4" />}
                  onClick={() => setStep(2)}
                >
                  Continue
                </Button>
              </div>
            </div>
          )}

          {/* STEP 2: BRAND IDENTITY */}
          {step === 2 && (
            <div className="space-y-6">
              <div>
                <h2 className="font-serif text-2xl font-bold text-slate-900 dark:text-white">
                  Tell us about your PG brand
                </h2>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                  Enter your property management name and upload your logo. You can update these
                  anytime in Settings.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
                <div className="space-y-6 lg:col-span-7">
                  <Input
                    label="PG / Brand Name"
                    required
                    maxLength={80}
                    placeholder="e.g. Skyline Coliving & PG"
                    value={brandName}
                    onChange={(e) => {
                      setBrandName(e.target.value);
                      if (nameError) setNameError(null);
                    }}
                    error={nameError ?? undefined}
                    hint={`${brandName.trim().length}/80 characters`}
                  />

                  <LogoUploader
                    logoUrl={logoUrl}
                    brandName={brandName}
                    uploading={uploadingLogo}
                    removing={removingLogo}
                    onSelectFile={handleLogoFileSelected}
                    onRemove={handleRemoveLogo}
                  />
                </div>

                <div className="lg:col-span-5">
                  <BrandIdentityPreview
                    brandName={brandName}
                    logoUrl={logoUrl}
                    primaryColor={activePalette.primaryColor}
                  />
                </div>
              </div>

              <div className="flex items-center justify-between border-t border-theme-border pt-5">
                <Button
                  variant="secondary"
                  leftIcon={<ArrowLeft className="h-4 w-4" />}
                  onClick={() => setStep(1)}
                >
                  Back
                </Button>
                <Button
                  rightIcon={<ArrowRight className="h-4 w-4" />}
                  disabled={uploadingLogo}
                  onClick={handleNextFromIdentity}
                >
                  Continue
                </Button>
              </div>
            </div>
          )}

          {/* STEP 3: AUTOMATIC THEME GENERATION */}
          {step === 3 && (
            <div className="space-y-6">
              <div>
                <h2 className="font-serif text-2xl font-bold text-slate-900 dark:text-white">
                  Choose your workspace theme
                </h2>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                  Select an auto-generated palette from your logo, pick a classic Light or Dark
                  workspace, or customize your colors.
                </p>
              </div>

              <ThemePaletteSelector
                options={themeOptions}
                selectedPreset={selectedPreset}
                extractedColors={extractedColors}
                customPrimary={customPrimary}
                customAccent={customAccent}
                customMode={customMode}
                onSelectPreset={setSelectedPreset}
                onChangeCustomPrimary={setCustomPrimary}
                onChangeCustomAccent={setCustomAccent}
                onChangeCustomMode={setCustomMode}
              />

              <div className="flex items-center justify-between border-t border-theme-border pt-5">
                <Button
                  variant="secondary"
                  leftIcon={<ArrowLeft className="h-4 w-4" />}
                  onClick={() => setStep(2)}
                >
                  Back
                </Button>
                <Button
                  rightIcon={<ArrowRight className="h-4 w-4" />}
                  onClick={() => setStep(4)}
                >
                  Preview Theme
                </Button>
              </div>
            </div>
          )}

          {/* STEP 4: LIVE THEME PREVIEW */}
          {step === 4 && (
            <div className="space-y-5">
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div>
                  <h2 className="font-serif text-2xl font-bold text-slate-900 dark:text-white">
                    Live workspace preview
                  </h2>
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                    See how <strong>{brandName.trim()}</strong> looks with the{' '}
                    <strong>{activePalette.name}</strong> applied across your CRM.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {themeOptions.map((opt) => (
                    <button
                      key={opt.preset}
                      type="button"
                      onClick={() => setSelectedPreset(opt.preset)}
                      className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${
                        selectedPreset === opt.preset
                          ? 'border-brand-500 bg-brand-500 text-white shadow-sm'
                          : 'border-theme-border bg-surface text-slate-700 hover:bg-surface-muted dark:text-slate-200'
                      }`}
                    >
                      {opt.name.replace(' Theme', '')}
                    </button>
                  ))}
                </div>
              </div>

              <LiveCrmPreview
                brandName={brandName}
                logoUrl={logoUrl}
                palette={activePalette}
              />

              <div className="flex items-center justify-between border-t border-theme-border pt-5">
                <Button
                  variant="secondary"
                  leftIcon={<ArrowLeft className="h-4 w-4" />}
                  onClick={() => setStep(3)}
                >
                  Back
                </Button>
                <Button
                  rightIcon={<ArrowRight className="h-4 w-4" />}
                  onClick={() => setStep(5)}
                >
                  Continue
                </Button>
              </div>
            </div>
          )}

          {/* STEP 5: CONFIRMATION */}
          {step === 5 && (
            <div className="mx-auto max-w-xl py-6 text-center">
              <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
                <CheckCircle2 className="h-9 w-9" aria-hidden="true" />
              </div>

              <h2 className="font-serif text-3xl font-bold text-slate-900 dark:text-white">
                Your workspace is ready!
              </h2>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                Everyone in your PG organization will automatically see this personalized branding
                when they sign in.
              </p>

              <div className="mt-6 rounded-card border border-theme-border bg-surface-muted/50 p-5 text-left">
                <div className="flex items-center gap-4">
                  {logoUrl ? (
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-theme-border bg-white p-2 shadow-sm">
                      <img src={logoUrl} alt="" className="h-full w-full object-contain" />
                    </div>
                  ) : (
                    <div
                      className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl text-xl font-bold text-white shadow-sm"
                      style={{ backgroundColor: activePalette.primaryColor }}
                    >
                      {(brandName.trim().charAt(0) || 'P').toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-serif text-lg font-bold text-slate-900 dark:text-white">
                      {brandName.trim()}
                    </div>
                    <div className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                      {activePalette.name} • {activePalette.themeMode === 'dark' ? 'Dark' : 'Light'} Mode
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {[
                      activePalette.primaryColor,
                      activePalette.secondaryColor,
                      activePalette.accentColor,
                    ].map((hex) => (
                      <span
                        key={hex}
                        className="h-5 w-5 rounded-full border border-black/10"
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                </div>
              </div>

              <div className="mt-8 flex flex-col-reverse items-center justify-center gap-3 sm:flex-row">
                <Button
                  variant="secondary"
                  leftIcon={<ArrowLeft className="h-4 w-4" />}
                  onClick={() => setStep(4)}
                  disabled={saving}
                >
                  Back to Preview
                </Button>
                <Button
                  size="lg"
                  loading={saving}
                  rightIcon={<ArrowRight className="h-4 w-4" />}
                  onClick={handleCompleteOnboarding}
                >
                  Go to Dashboard
                </Button>
              </div>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
