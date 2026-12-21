import {
  detectUserCurrency,
  formatMonthlyEquivalent,
  formatPlanPrice,
} from '../lib/currency';

describe('Currency detection and plan pricing', () => {
  it('detects INR for India timezone (Asia/Kolkata & Asia/Calcutta) and -IN locales', () => {
    expect(detectUserCurrency('Asia/Kolkata', 'en-US')).toBe('INR');
    expect(detectUserCurrency('Asia/Calcutta', 'en-GB')).toBe('INR');
    expect(detectUserCurrency('UTC', 'en-IN')).toBe('INR');
    expect(detectUserCurrency('UTC', 'hi-IN')).toBe('INR');
  });

  it('defaults to USD for non-India timezone and locale', () => {
    expect(detectUserCurrency('America/New_York', 'en-US')).toBe('USD');
    expect(detectUserCurrency('Europe/London', 'en-GB')).toBe('USD');
  });

  it('prioritizes real store localized priceString from RevenueCat when present', () => {
    const res = formatPlanPrice({
      priceUsd: 9.99,
      priceInr: 799,
      storePriceString: '₹749.00',
      currency: 'INR',
    });
    expect(res.display).toBe('₹749.00');
  });

  it('formats admin INR and USD fallback prices accurately', () => {
    expect(formatPlanPrice({ priceUsd: 9.99, priceInr: 799, currency: 'INR' }).display).toBe('₹799');
    expect(formatPlanPrice({ priceUsd: 59.99, priceInr: 4999, currency: 'INR' }).display).toBe('₹4,999');
    expect(formatPlanPrice({ priceUsd: 9.99, priceInr: 799, currency: 'USD' }).display).toBe('$9.99');
    expect(formatMonthlyEquivalent({ priceUsd: 59.99, priceInr: 4999, interval: 'yearly', currency: 'INR' })).toBe('₹417/mo');
    expect(formatMonthlyEquivalent({ priceUsd: 59.99, priceInr: 4999, interval: 'yearly', currency: 'USD' })).toBe('$5.00/mo');
  });
});
