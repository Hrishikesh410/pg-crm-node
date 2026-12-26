import React, { useRef, useState } from 'react';
import { ImagePlus, RefreshCw, Trash2, UploadCloud } from 'lucide-react';
import { Button } from '@/components/ui';

const ALLOWED_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/svg+xml',
]);
const MAX_SIZE_BYTES = 2 * 1024 * 1024; // 2 MB

export interface LogoUploaderProps {
  logoUrl: string | null;
  brandName: string;
  uploading?: boolean;
  removing?: boolean;
  onSelectFile: (file: File) => void | Promise<void>;
  onRemove?: () => void | Promise<void>;
  error?: string | null;
}

export function LogoUploader({
  logoUrl,
  brandName,
  uploading = false,
  removing = false,
  onSelectFile,
  onRemove,
  error,
}: LogoUploaderProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  const validateAndEmit = (file: File | undefined) => {
    setLocalError(null);
    if (!file) return;

    if (!ALLOWED_TYPES.has(file.type.toLowerCase())) {
      setLocalError('Unsupported format. Please upload a PNG, JPG, WEBP, or SVG logo.');
      return;
    }
    if (file.size > MAX_SIZE_BYTES) {
      setLocalError('Logo is too large. Please choose an image under 2 MB.');
      return;
    }
    onSelectFile(file);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    validateAndEmit(file);
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    validateAndEmit(file);
  };

  const displayError = localError || error;

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between">
        <label className="block text-sm font-medium text-slate-700 dark:text-slate-200">
          Brand Logo
        </label>
        <span className="text-xs text-slate-500 dark:text-slate-400">
          PNG, JPG, WEBP, or SVG • Max 2 MB
        </span>
      </div>

      <input
        ref={inputRef}
        type="file"
        accept=".png,.jpg,.jpeg,.webp,.svg,image/png,image/jpeg,image/webp,image/svg+xml"
        onChange={handleFileChange}
        className="hidden"
        aria-label="Upload brand logo"
      />

      {logoUrl ? (
        <div className="flex flex-col gap-4 rounded-card border border-theme-border bg-surface-muted/60 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-theme-border bg-white p-2 shadow-sm">
              <img
                src={logoUrl}
                alt={`${brandName || 'Brand'} logo preview`}
                className="h-full w-full object-contain"
              />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                Logo uploaded
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Colors are automatically analyzed to suggest matching themes.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              loading={uploading}
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
              onClick={() => inputRef.current?.click()}
            >
              Replace
            </Button>
            {onRemove && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                loading={removing}
                leftIcon={<Trash2 className="h-3.5 w-3.5 text-rose-500" />}
                onClick={onRemove}
                className="text-rose-600 dark:text-rose-400"
              >
                Remove
              </Button>
            )}
          </div>
        </div>
      ) : (
        <div
          role="button"
          tabIndex={0}
          onClick={() => inputRef.current?.click()}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          className={`flex cursor-pointer flex-col items-center justify-center rounded-card border-2 border-dashed px-6 py-8 text-center transition ${
            dragging
              ? 'border-brand-500 bg-brand-50/60 dark:bg-brand-950/30'
              : 'border-theme-border bg-surface-muted/40 hover:border-brand-400 hover:bg-surface-muted/80'
          }`}
        >
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 dark:bg-brand-950/60 dark:text-brand-300">
            {uploading ? (
              <ImagePlus className="h-6 w-6 animate-pulse" aria-hidden="true" />
            ) : (
              <UploadCloud className="h-6 w-6" aria-hidden="true" />
            )}
          </div>
          <p className="text-sm font-semibold text-slate-900 dark:text-white">
            {uploading ? 'Uploading logo...' : 'Click to upload or drag & drop your logo'}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Square or horizontal transparent PNG / SVG works best
          </p>
        </div>
      )}

      {displayError && (
        <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
          {displayError}
        </p>
      )}
    </div>
  );
}
