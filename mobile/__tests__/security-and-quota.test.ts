declare const require: any;
declare const __dirname: string;
const fs = require('fs');
const path = require('path');

jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { expoConfig: { extra: {} } },
}));

jest.mock('react-native', () => ({
  Platform: { OS: 'ios' },
}));

jest.mock('react-native-purchases', () => ({
  __esModule: true,
  default: {
    setLogLevel: jest.fn(),
    configure: jest.fn(),
    logIn: jest.fn(),
    purchasePackage: jest.fn(),
    restorePurchases: jest.fn(),
  },
  LOG_LEVEL: { DEBUG: 'DEBUG', ERROR: 'ERROR' },
}));

jest.mock('../lib/supabase', () => ({
  isSupabaseConfigured: () => true,
  supabase: {
    auth: {
      getSession: jest.fn(async () => ({ data: { session: null } })),
    },
  },
}));

describe('Phase 2 Security & Quota Hardening', () => {
  it('mobile Gemini and AI program generator files never embed keys or call Google Gemini directly', () => {
    const geminiSrc = fs.readFileSync(path.join(__dirname, '../lib/gemini.ts'), 'utf8');
    const progSrc = fs.readFileSync(path.join(__dirname, '../lib/ai-program-generator.ts'), 'utf8');

    expect(geminiSrc).not.toMatch(/EXPO_PUBLIC_GEMINI_API_KEY/);
    expect(geminiSrc).not.toMatch(/generativelanguage\.googleapis\.com/);
    expect(progSrc).not.toMatch(/GEMINI_API_KEY/);
    expect(progSrc).not.toMatch(/generativelanguage\.googleapis\.com/);
  });

  it('queryGeminiAdvisor fails safely when EXPO_PUBLIC_API_URL is missing and never calls Gemini directly', async () => {
    const fetchSpy = jest.fn();
    (globalThis as any).fetch = fetchSpy;

    const { queryGeminiAdvisor, estimateMealMacros } = require('../lib/gemini');
    const chatRes = await queryGeminiAdvisor('How do I improve posture?');
    expect(chatRes.error).toBe(true);
    expect(chatRes.citation).toMatch(/Unavailable/i);
    expect(fetchSpy).not.toHaveBeenCalled();

    const macroRes = await estimateMealMacros('Spring Rolls');
    expect(macroRes.isEstimate).toBe(true);
    expect(macroRes.serverUnavailable).toBe(true);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('purchaseRevenueCatPackage blocks simulated/mock purchases in production builds', async () => {
    const prevDev = (globalThis as any).__DEV__;
    (globalThis as any).__DEV__ = false;
    try {
      const { purchaseRevenueCatPackage } = require('../lib/revenuecat');
      const result = await purchaseRevenueCatPackage(
        {
          identifier: '$rc_monthly',
          isMock: true,
          product: { identifier: 'monthly' },
        } as any,
        'user-123'
      );
      expect(result.success).toBe(false);
      expect(String(result.error)).toMatch(/native RevenueCat SDK key/i);
    } finally {
      (globalThis as any).__DEV__ = prevDev;
    }
  });
});
