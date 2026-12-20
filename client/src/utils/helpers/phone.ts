import { appConfig } from '@/config';

export function cleanPhone(mobile: string): string {
  return mobile.replace(/\D/g, '').slice(-10);
}

export function buildWhatsAppUrl(
  mobile: string,
  message: string,
  countryCode = appConfig.locale.phoneCountryCode
): string {
  return `https://wa.me/${countryCode}${cleanPhone(mobile)}?text=${encodeURIComponent(message)}`;
}
