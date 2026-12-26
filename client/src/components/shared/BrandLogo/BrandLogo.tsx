import React, { useEffect, useState } from 'react';
import { Building2 } from 'lucide-react';
import { useAppConfig } from '@/contexts/AppConfigContext';

export interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  variant?: 'mark' | 'icon';
  /** Set true when rendered adjacent to visible app name text to avoid duplicate screen-reader labels */
  decorative?: boolean;
}

const SIZE_CLASSES = {
  sm: 'h-8 w-8 rounded-lg text-sm',
  md: 'h-9 w-9 rounded-xl text-base',
  lg: 'h-12 w-12 rounded-2xl text-lg',
};

export function BrandLogo({ size = 'md', variant = 'mark', decorative = false }: BrandLogoProps) {
  const { config } = useAppConfig();
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [config.logo]);

  const hasCustomLogo = Boolean(config.logo) && !imgFailed;
  const fallbackLetter = (config.logoMark || config.appName.charAt(0) || 'P').toUpperCase();

  if (hasCustomLogo && variant === 'mark') {
    return (
      <div
        className={`flex shrink-0 items-center justify-center overflow-hidden bg-white p-1 shadow-sm ring-1 ring-black/5 ${SIZE_CLASSES[size]}`}
      >
        <img
          src={config.logo}
          alt={decorative ? '' : config.appName}
          aria-hidden={decorative || undefined}
          onError={() => setImgFailed(true)}
          className="h-full w-full object-contain"
        />
      </div>
    );
  }

  return (
    <div
      aria-hidden={decorative || undefined}
      aria-label={decorative ? undefined : config.appName}
      className={`flex shrink-0 items-center justify-center bg-brand-500 font-bold text-white shadow-sm ${SIZE_CLASSES[size]}`}
    >
      {variant === 'icon' ? <Building2 className="h-5 w-5" aria-hidden="true" /> : fallbackLetter}
    </div>
  );
}
