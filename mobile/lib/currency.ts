export type SupportedDisplayCurrency = 'INR' | 'USD';

/**
 * Detects whether the user's device is likely in India using timezone & locale.
 * Works across iOS, Android, Expo Go, and Web with zero extra native modules.
 */
export function detectUserCurrency(
  overrideTimeZone?: string,
  overrideLocale?: string
): SupportedDisplayCurrency {
  try {
    const resolved = Intl.DateTimeFormat().resolvedOptions();
    const tz = (overrideTimeZone ?? resolved?.timeZone ?? '').toLowerCase();
    const locale = (overrideLocale ?? resolved?.locale ?? '').toLowerCase();

    if (
      tz === 'asia/kolkata' ||
      tz === 'asia/calcutta' ||
      tz.includes('india') ||
      locale.endsWith('-in') ||
      locale.includes('_in') ||
      locale === 'hi' ||
      locale.startsWith('hi-')
    ) {
      return 'INR';
    }
  } catch {
    // Default safely to USD when Intl is unavailable
  }
  return 'USD';
}

export interface FormatPlanPriceInput {
  priceUsd?: number;
  priceInr?: number;
  /** Exact localized price returned by App Store / Google Play via RevenueCat (highest priority) */
  storePriceString?: string | null;
  currency?: SupportedDisplayCurrency;
}

/**
 * Formats a subscription plan price cleanly:
 * 1. If RevenueCat / App Store / Google Play provided a real localized `storePriceString`, use it.
 * 2. Otherwise format the admin-configured INR (₹) or USD ($) price based on device currency.
 */
export function formatPlanPrice({
  priceUsd = 0,
  priceInr = 0,
  storePriceString,
  currency,
}: FormatPlanPriceInput): { display: string; currency: SupportedDisplayCurrency; symbol: string } {
  const activeCurrency = currency ?? detectUserCurrency();
  const symbol = activeCurrency === 'INR' ? '₹' : '$';

  if (storePriceString && storePriceString.trim().length > 0) {
    return { display: storePriceString.trim(), currency: activeCurrency, symbol };
  }

  if (activeCurrency === 'INR') {
    const inrVal = Number(priceInr) > 0 ? Math.round(Number(priceInr)) : Math.round(Number(priceUsd || 0) * 84);
    if (inrVal <= 0) return { display: '₹0', currency: 'INR', symbol: '₹' };
    return {
      display: `₹${inrVal.toLocaleString('en-IN')}`,
      currency: 'INR',
      symbol: '₹',
    };
  }

  const usdVal = Number(priceUsd) || 0;
  if (usdVal <= 0) return { display: '$0', currency: 'USD', symbol: '$' };
  const formatted = Number.isInteger(usdVal) ? String(usdVal) : usdVal.toFixed(2);
  return { display: `$${formatted}`, currency: 'USD', symbol: '$' };
}

export function formatMonthlyEquivalent({
  priceUsd = 0,
  priceInr = 0,
  interval,
  currency,
}: {
  priceUsd?: number;
  priceInr?: number;
  interval?: string;
  currency?: SupportedDisplayCurrency;
}): string {
  const activeCurrency = currency ?? detectUserCurrency();
  if (interval === 'free' || (priceUsd <= 0 && priceInr <= 0)) return 'Forever';
  if (interval === 'lifetime') return 'One-time';
  if (interval === 'yearly') {
    if (activeCurrency === 'INR') {
      const inr = Number(priceInr) > 0 ? Number(priceInr) : Math.round(priceUsd * 84);
      return `₹${Math.round(inr / 12).toLocaleString('en-IN')}/mo`;
    }
    return `$${(priceUsd / 12).toFixed(2)}/mo`;
  }
  const { display } = formatPlanPrice({ priceUsd, priceInr, currency: activeCurrency });
  return `${display}/mo`;
}
