import React from 'react';
import { Check, Moon, Palette, Sparkles, Sun } from 'lucide-react';
import type { GeneratedThemePalette, ThemeMode, ThemePreset } from '../types';
import { isValidHexColor } from '../utils/themeGenerator';

export interface ThemePaletteSelectorProps {
  options: GeneratedThemePalette[];
  selectedPreset: ThemePreset;
  extractedColors: string[];
  customPrimary: string;
  customAccent: string;
  customMode: ThemeMode;
  onSelectPreset: (preset: ThemePreset) => void;
  onChangeCustomPrimary: (hex: string) => void;
  onChangeCustomAccent: (hex: string) => void;
  onChangeCustomMode: (mode: ThemeMode) => void;
}

export function ThemePaletteSelector({
  options,
  selectedPreset,
  extractedColors,
  customPrimary,
  customAccent,
  customMode,
  onSelectPreset,
  onChangeCustomPrimary,
  onChangeCustomAccent,
  onChangeCustomMode,
}: ThemePaletteSelectorProps) {
  return (
    <div className="space-y-5">
      {extractedColors.length > 0 && (
        <div className="flex flex-wrap items-center gap-3 rounded-card border border-theme-border bg-surface-muted/60 px-4 py-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
            <Sparkles className="h-4 w-4 text-brand-500" aria-hidden="true" />
            <span>Extracted from your logo:</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {extractedColors.map((hex) => (
              <button
                key={hex}
                type="button"
                title={`Use ${hex} as custom primary`}
                onClick={() => {
                  onChangeCustomPrimary(hex);
                  onSelectPreset('custom');
                }}
                className="flex items-center gap-1.5 rounded-full border border-theme-border bg-surface px-2.5 py-1 text-xs font-mono text-slate-700 shadow-sm transition hover:scale-105 dark:text-slate-200"
              >
                <span
                  className="h-3.5 w-3.5 rounded-full ring-1 ring-black/10"
                  style={{ backgroundColor: hex }}
                />
                <span>{hex}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {options.map((option) => {
          const isSelected = selectedPreset === option.preset;
          return (
            <button
              key={option.preset}
              type="button"
              onClick={() => onSelectPreset(option.preset)}
              aria-pressed={isSelected}
              className={`group relative flex flex-col rounded-card border-2 p-4 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 ${
                isSelected
                  ? 'border-brand-500 bg-brand-50/40 shadow-md dark:bg-brand-950/25'
                  : 'border-theme-border bg-surface hover:border-brand-300 hover:shadow-sm'
              }`}
            >
              <div className="mb-3 flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-slate-900 dark:text-white">
                      {option.name}
                    </span>
                    {option.preset === 'suggested' && (
                      <span className="rounded-full bg-brand-100 px-2 py-0.5 text-[10px] font-semibold text-brand-700 dark:bg-brand-900/60 dark:text-brand-200">
                        Recommended
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                    {option.description}
                  </p>
                </div>
                <div
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition ${
                    isSelected
                      ? 'border-brand-500 bg-brand-500 text-white'
                      : 'border-theme-border bg-surface'
                  }`}
                >
                  {isSelected && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                </div>
              </div>

              {/* Mini layout swatch strip */}
              <div
                className="mb-3 flex h-12 overflow-hidden rounded-lg border"
                style={{
                  backgroundColor: option.backgroundColor,
                  borderColor: option.borderColor,
                }}
              >
                <div
                  className="w-1/4 border-r p-1.5"
                  style={{
                    backgroundColor: option.sidebarBackground,
                    borderColor: option.borderColor,
                  }}
                >
                  <div
                    className="h-2 w-full rounded-sm"
                    style={{ backgroundColor: option.primaryColor }}
                  />
                  <div
                    className="mt-1.5 h-1.5 w-3/4 rounded-sm opacity-40"
                    style={{ backgroundColor: option.sidebarText }}
                  />
                </div>
                <div className="flex flex-1 items-center justify-between gap-2 p-2">
                  <div
                    className="h-7 flex-1 rounded-md border"
                    style={{
                      backgroundColor: option.surfaceColor,
                      borderColor: option.borderColor,
                    }}
                  />
                  <div
                    className="h-5 w-12 rounded-md"
                    style={{ backgroundColor: option.primaryColor }}
                  />
                </div>
              </div>

              {/* Swatches */}
              <div className="flex items-center gap-2">
                {[
                  { label: 'Primary', hex: option.primaryColor },
                  { label: 'Secondary', hex: option.secondaryColor },
                  { label: 'Accent', hex: option.accentColor },
                  { label: 'Surface', hex: option.surfaceColor },
                  { label: 'Sidebar', hex: option.sidebarBackground },
                ].map((swatch) => (
                  <div
                    key={swatch.label}
                    title={`${swatch.label}: ${swatch.hex}`}
                    className="h-5 w-5 rounded-full border border-black/10 shadow-sm"
                    style={{ backgroundColor: swatch.hex }}
                  />
                ))}
                <span className="ml-auto text-[11px] font-medium capitalize text-slate-500 dark:text-slate-400">
                  {option.themeMode} mode
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Custom Theme Controls */}
      {selectedPreset === 'custom' && (
        <div className="rounded-card border border-theme-border bg-surface p-4 shadow-sm">
          <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
            <Palette className="h-4 w-4 text-brand-500" aria-hidden="true" />
            <span>Customize Your Palette</span>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label
                htmlFor="custom-primary-color"
                className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Primary Color
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="custom-primary-color"
                  type="color"
                  value={isValidHexColor(customPrimary) ? customPrimary : '#2563EB'}
                  onChange={(e) => onChangeCustomPrimary(e.target.value.toUpperCase())}
                  className="h-10 w-12 cursor-pointer rounded-lg border border-theme-border bg-surface p-1"
                />
                <input
                  type="text"
                  value={customPrimary}
                  onChange={(e) => onChangeCustomPrimary(e.target.value.toUpperCase())}
                  placeholder="#2563EB"
                  aria-label="Primary color hex"
                  className="input-field font-mono text-xs uppercase"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="custom-accent-color"
                className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Accent Color
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="custom-accent-color"
                  type="color"
                  value={isValidHexColor(customAccent) ? customAccent : '#0F766E'}
                  onChange={(e) => onChangeCustomAccent(e.target.value.toUpperCase())}
                  className="h-10 w-12 cursor-pointer rounded-lg border border-theme-border bg-surface p-1"
                />
                <input
                  type="text"
                  value={customAccent}
                  onChange={(e) => onChangeCustomAccent(e.target.value.toUpperCase())}
                  placeholder="#0F766E"
                  aria-label="Accent color hex"
                  className="input-field font-mono text-xs uppercase"
                />
              </div>
            </div>

            <div>
              <span className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Appearance Mode
              </span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onChangeCustomMode('light')}
                  className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-button border text-xs font-semibold transition ${
                    customMode === 'light'
                      ? 'border-brand-500 bg-brand-50 text-brand-700 dark:bg-brand-950/40 dark:text-brand-300'
                      : 'border-theme-border bg-surface text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <Sun className="h-3.5 w-3.5" aria-hidden="true" />
                  Light
                </button>
                <button
                  type="button"
                  onClick={() => onChangeCustomMode('dark')}
                  className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-button border text-xs font-semibold transition ${
                    customMode === 'dark'
                      ? 'border-brand-500 bg-brand-50 text-brand-700 dark:bg-brand-950/40 dark:text-brand-300'
                      : 'border-theme-border bg-surface text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <Moon className="h-3.5 w-3.5" aria-hidden="true" />
                  Dark
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
