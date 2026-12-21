/// <reference types="jest" />
// Mock React Native and native modules before importing store/revenuecat
const memoryStorage: Record<string, string> = {};

// Silence real network fetch during unit/integration tests
(globalThis as any).fetch = jest.fn(async () => ({
  ok: false,
  status: 503,
  json: async () => ({}),
})) as any;

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async (key: string) => memoryStorage[key] ?? null),
    setItem: jest.fn(async (key: string, val: string) => {
      memoryStorage[key] = val;
    }),
    removeItem: jest.fn(async (key: string) => {
      delete memoryStorage[key];
    }),
  },
}));

jest.mock('react-native', () => ({
  Platform: { OS: 'android' },
}));

jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { expoConfig: { extra: {} } },
}));
jest.mock('expo-web-browser', () => ({
  maybeCompleteAuthSession: jest.fn(),
  openAuthSessionAsync: jest.fn(),
}));
jest.mock('expo-apple-authentication', () => ({
  isAvailableAsync: jest.fn(async () => false),
  signInAsync: jest.fn(),
  AppleAuthenticationScope: { FULL_NAME: 0, EMAIL: 1 },
}));
jest.mock('expo-crypto', () => ({
  digestStringAsync: jest.fn(async () => 'mock-nonce'),
  CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
}));
jest.mock('expo-auth-session', () => ({
  makeRedirectUri: jest.fn(() => 'tallgrame://auth/callback'),
}));

const mockRcLogIn = jest.fn();
const mockRcLogOut = jest.fn();
const mockRcGetCustomerInfo = jest.fn();
const mockRcRestorePurchases = jest.fn();

jest.mock('react-native-purchases', () => ({
  __esModule: true,
  LOG_LEVEL: { DEBUG: 4 },
  default: {
    setLogLevel: jest.fn(),
    configure: jest.fn(),
    getOfferings: jest.fn(async () => ({ current: null })),
    purchasePackage: jest.fn(),
    restorePurchases: mockRcRestorePurchases,
    getCustomerInfo: mockRcGetCustomerInfo,
    logIn: mockRcLogIn,
    logOut: mockRcLogOut,
    addCustomerInfoUpdateListener: jest.fn(() => jest.fn()),
    removeCustomerInfoUpdateListener: jest.fn(),
  },
}));

// Mutable fake backend state to verify persistence across logout/login cycles
const fakeDb: {
  profiles: Record<string, any>;
  payments: Array<any>;
  stretchLogs: Array<any>;
  rpcCalls: Array<{ fn: string; args: any }>;
  profileUpdates: Array<any>;
  simulateNetworkFailure: boolean;
} = {
  profiles: {},
  payments: [],
  stretchLogs: [],
  rpcCalls: [],
  profileUpdates: [],
  simulateNetworkFailure: false,
};

function makeQueryBuilder(table: string) {
  const filters: Record<string, any> = {};
  let isSingle = false;
  let pendingUpdate: any = null;
  let pendingUpsert: any = null;
  let pendingInsert: any = null;

  const exec = async () => {
    if (fakeDb.simulateNetworkFailure) {
      return { data: null, error: { message: 'Network unavailable' } };
    }

    if (table === 'profiles') {
      const targetId = filters.user_id || filters.id;
      if (pendingUpdate) {
        fakeDb.profileUpdates.push({ targetId, update: pendingUpdate });
        if (targetId && fakeDb.profiles[targetId]) {
          fakeDb.profiles[targetId] = { ...fakeDb.profiles[targetId], ...pendingUpdate };
        }
        return { data: fakeDb.profiles[targetId] || null, error: null };
      }
      if (pendingUpsert) {
        const uid = pendingUpsert.user_id || pendingUpsert.id;
        fakeDb.profiles[uid] = { ...fakeDb.profiles[uid], ...pendingUpsert };
        return { data: fakeDb.profiles[uid], error: null };
      }
      const row =
        (targetId && fakeDb.profiles[targetId]) ||
        Object.values(fakeDb.profiles).find(
          (p) => p.user_id === targetId || p.id === targetId || filters.or?.includes(p.user_id)
        ) ||
        null;
      return { data: isSingle ? row : row ? [row] : [], error: null };
    }

    if (table === 'payments') {
      if (pendingInsert) {
        fakeDb.payments.push(pendingInsert);
        return { data: [pendingInsert], error: null };
      }
      if (pendingUpdate) {
        fakeDb.payments = fakeDb.payments.map((p) => {
          const matches =
            (!filters.user_id || p.user_id === filters.user_id) &&
            (!filters.status || p.status === filters.status) &&
            (!filters.in_status || filters.in_status.includes(p.status));
          return matches ? { ...p, ...pendingUpdate } : p;
        });
        return { data: fakeDb.payments, error: null };
      }
      const rows = fakeDb.payments.filter(
        (p) =>
          (!filters.user_id || p.user_id === filters.user_id) &&
          (!filters.status || p.status === filters.status) &&
          (!filters.in_status || filters.in_status.includes(p.status))
      );
      return { data: isSingle ? rows[0] || null : rows, error: null };
    }

    if (table === 'stretch_logs') {
      if (pendingUpsert) {
        fakeDb.stretchLogs.push(pendingUpsert);
        return { data: [pendingUpsert], error: null };
      }
      const rows = fakeDb.stretchLogs.filter((l) => !filters.user_id || l.user_id === filters.user_id);
      return { data: rows, error: null };
    }

    return { data: isSingle ? null : [], error: null };
  };

  const builder: any = {
    select: () => builder,
    insert: (payload: any) => {
      pendingInsert = payload;
      return builder;
    },
    update: (payload: any) => {
      pendingUpdate = payload;
      return builder;
    },
    upsert: (payload: any) => {
      pendingUpsert = payload;
      return builder;
    },
    delete: () => builder,
    eq: (col: string, val: any) => {
      filters[col] = val;
      return builder;
    },
    in: (col: string, vals: any[]) => {
      filters[`in_${col}`] = vals;
      return builder;
    },
    or: (expr: string) => {
      filters.or = expr;
      const m = expr.match(/user_id\.eq\.([^,]+)/);
      if (m) filters.user_id = m[1];
      return builder;
    },
    order: () => builder,
    limit: () => builder,
    maybeSingle: () => {
      isSingle = true;
      return exec();
    },
    single: () => {
      isSingle = true;
      return exec();
    },
    then: (resolve: any, reject: any) => exec().then(resolve, reject),
  };
  return builder;
}

jest.mock('../lib/supabase', () => ({
  isSupabaseConfigured: () => true,
  supabase: {
    from: (table: string) => makeQueryBuilder(table),
    rpc: jest.fn(async (fn: string, args: any) => {
      if (fakeDb.simulateNetworkFailure) {
        return { data: null, error: { message: 'RPC network failure' } };
      }
      fakeDb.rpcCalls.push({ fn, args });
      if (fn === 'sync_verified_subscription' && fakeDb.profiles[args.p_user_id]) {
        fakeDb.profiles[args.p_user_id] = {
          ...fakeDb.profiles[args.p_user_id],
          is_premium: args.p_is_premium,
          subscription_tier: args.p_subscription_tier,
          active_plan_id: args.p_active_plan_id,
        };
      }
      if (fn === 'update_user_streak' && fakeDb.profiles[args.p_user_id]) {
        fakeDb.profiles[args.p_user_id] = {
          ...fakeDb.profiles[args.p_user_id],
          streak_days: args.p_streak_days,
          last_active_date: args.p_last_active_date,
        };
      }
      return { data: null, error: null };
    }),
    auth: {
      getUser: jest.fn(async () => ({ data: { user: { id: 'user-paid-123' } }, error: null })),
      getSession: jest.fn(async () => ({ data: { session: null }, error: null })),
      signOut: jest.fn(async () => ({ error: null })),
    },
  },
}));

import { useAppStore } from '../lib/store';
import { useAuthStore } from '../store/authStore';
import {
  resolveSubscriptionFromCustomerInfo,
  getRevenueCatCustomerInfo,
  restoreRevenueCatPurchases,
} from '../lib/revenuecat';
import { getLocalTodayDateStr } from '../lib/dates';

describe('Subscription persistence, RevenueCat entitlement resolution, and Stretch/Streak sync', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    fakeDb.profiles = {};
    fakeDb.payments = [];
    fakeDb.stretchLogs = [];
    fakeDb.rpcCalls = [];
    fakeDb.profileUpdates = [];
    fakeDb.simulateNetworkFailure = false;
    useAppStore.getState().resetAccountData(false);
    useAppStore.setState({
      user: null,
      isPremium: false,
      subscriptionTier: 'Free',
      activePlanId: 'plan_free',
      subscriptionSyncStatus: 'idle',
      streakDays: 0,
      lastActiveDate: null,
      lastDailyResetDate: null,
      completedStretches: [],
      completedStretchesByDate: {},
    });
  });

  test('resolveSubscriptionFromCustomerInfo maps RC product IDs accurately & detects genuine expiry', () => {
    const activeAnnual = resolveSubscriptionFromCustomerInfo({
      entitlements: {
        active: {
          testing_pro: { productIdentifier: 'tallgrame_annual', expirationDate: '2027-01-01T00:00:00Z' },
        },
        all: {
          testing_pro: { productIdentifier: 'tallgrame_annual', expirationDate: '2027-01-01T00:00:00Z' },
        },
      },
    });
    expect(activeAnnual).toEqual({
      isPremium: true,
      subscriptionTier: 'Pro Annual',
      activePlanId: 'plan_pro_annual',
      productId: 'tallgrame_annual',
      expiresAt: '2027-01-01T00:00:00Z',
      willRenew: true,
      isExpired: false,
    });

    const lifetime = resolveSubscriptionFromCustomerInfo({
      entitlements: {
        active: { testing_pro: { productIdentifier: 'tallgrame_lifetime' } },
        all: {},
      },
    });
    expect(lifetime).toEqual({
      isPremium: true,
      subscriptionTier: 'Lifetime VIP',
      activePlanId: 'plan_lifetime',
      productId: 'tallgrame_lifetime',
      expiresAt: null,
      willRenew: false,
      isExpired: false,
    });

    const expiredOnly = resolveSubscriptionFromCustomerInfo({
      entitlements: {
        active: {},
        all: {
          testing_pro: { productIdentifier: 'tallgrame_monthly', expirationDate: '2026-01-01T00:00:00Z' },
        },
      },
    });
    expect(expiredOnly).toEqual({
      isPremium: false,
      subscriptionTier: 'Free',
      activePlanId: 'plan_free',
      expiresAt: '2026-01-01T00:00:00Z',
      willRenew: false,
      isExpired: true,
    });
  });

  test('non-native / test mode never fabricates paid isActive=true for Free accounts', async () => {
    const info = await getRevenueCatCustomerInfo('user-free-1');
    expect(info).toBeNull();
    expect(resolveSubscriptionFromCustomerInfo(info).isPremium).toBe(false);
    const restored = await restoreRevenueCatPurchases('user-free-1');
    expect(restored.success).toBe(false);
  });

  test('Paid user signs out -> signs back in -> subscription persists and is never reset to Free', async () => {
    const userId = 'user-paid-123';
    fakeDb.profiles[userId] = {
      user_id: userId,
      is_premium: true,
      subscription_tier: 'Pro Annual',
      active_plan_id: 'plan_pro_annual',
      streak_days: 5,
      last_active_date: getLocalTodayDateStr(),
    };

    useAppStore.setState({
      user: { id: userId, name: 'Test Pro', email: 'pro@tallgrame.app', provider: 'email', isLoggedIn: true },
      isPremium: true,
      subscriptionTier: 'Pro Annual',
      activePlanId: 'plan_pro_annual',
      streakDays: 5,
    });

    // Sign out via authStore + appStore
    await useAuthStore.getState().signOut();
    useAppStore.getState().signOut();

    // Critical invariant: DB record must NEVER be cleared or overwritten to Free on sign-out!
    expect(fakeDb.profiles[userId].is_premium).toBe(true);
    expect(fakeDb.profiles[userId].subscription_tier).toBe('Pro Annual');
    expect(fakeDb.profiles[userId].active_plan_id).toBe('plan_pro_annual');
    expect(fakeDb.rpcCalls.filter((c) => c.fn === 'sync_verified_subscription' && !c.args.p_is_premium)).toHaveLength(0);

    // Local store is isolated & clean after logout
    expect(useAppStore.getState().user).toBeNull();
    expect(useAppStore.getState().isPremium).toBe(false);
    expect(useAppStore.getState().subscriptionTier).toBe('Free');

    // User signs back into same account
    useAppStore.getState().setUser({
      id: userId,
      name: 'Test Pro',
      email: 'pro@tallgrame.app',
      provider: 'email',
      isLoggedIn: true,
    });
    await useAppStore.getState().hydrateUserData(userId);

    const restoredState = useAppStore.getState();
    expect(restoredState.isPremium).toBe(true);
    expect(restoredState.subscriptionTier).toBe('Pro Annual');
    expect(restoredState.activePlanId).toBe('plan_pro_annual');
    expect(restoredState.subscriptionSyncStatus).toBe('synced');
    expect(restoredState.streakDays).toBe(5);
  });

  test('Paid subscription missing on profile flag still recovers from verified payments table', async () => {
    const userId = 'user-payment-recovery';
    fakeDb.profiles[userId] = {
      user_id: userId,
      is_premium: false,
      subscription_tier: 'Free',
      active_plan_id: 'plan_free',
      streak_days: 0,
    };
    fakeDb.payments.push({
      user_id: userId,
      plan_name: 'Lifetime VIP',
      amount_paise: 14999,
      currency: 'USD',
      status: 'completed',
      created_at: new Date().toISOString(),
    });

    useAppStore.getState().setUser({
      id: userId,
      name: 'Lifetime User',
      email: 'vip@tallgrame.app',
      provider: 'email',
      isLoggedIn: true,
    });
    await useAppStore.getState().hydrateUserData(userId);

    expect(useAppStore.getState().isPremium).toBe(true);
    expect(useAppStore.getState().subscriptionTier).toBe('Lifetime VIP');
    expect(useAppStore.getState().activePlanId).toBe('plan_lifetime');
    // Also repairs backend DB via RPC/update
    expect(fakeDb.profiles[userId].is_premium).toBe(true);
  });

  test('Transient network error during sync sets error status and NEVER overwrites paid entitlement', async () => {
    const userId = 'user-offline-pro';
    useAppStore.setState({
      user: { id: userId, name: 'Offline Pro', email: 'offline@tallgrame.app', provider: 'email', isLoggedIn: true },
      isPremium: true,
      subscriptionTier: 'Pro Monthly',
      activePlanId: 'plan_pro_monthly',
    });

    fakeDb.simulateNetworkFailure = true;
    await useAppStore.getState().syncSubscriptionStatus(userId);

    expect(useAppStore.getState().subscriptionSyncStatus).toBe('error');
    expect(useAppStore.getState().isPremium).toBe(true);
    expect(useAppStore.getState().subscriptionTier).toBe('Pro Monthly');
  });

  test('checkDailyReset does NOT mark lastActiveDate prematurely; stretch completion increments streak cleanly', () => {
    const userId = 'user-streak-1';
    const todayStr = getLocalTodayDateStr();
    fakeDb.profiles[userId] = {
      user_id: userId,
      is_premium: false,
      subscription_tier: 'Free',
      active_plan_id: 'plan_free',
      streak_days: 0,
      last_active_date: null,
    };
    useAppStore.setState({
      user: { id: userId, name: 'Streaker', email: 'streak@tallgrame.app', provider: 'email', isLoggedIn: true },
      streakDays: 0,
      lastActiveDate: null,
      lastDailyResetDate: null,
    });

    // Morning reset clears stale daily tasks WITHOUT granting or locking today's activity
    useAppStore.getState().checkDailyReset();
    expect(useAppStore.getState().streakDays).toBe(0);
    expect(useAppStore.getState().lastActiveDate).toBeNull();
    expect(useAppStore.getState().lastDailyResetDate).toBe(todayStr);

    // Completing stretch #1 today bumps streak to 1 and persists
    useAppStore.getState().toggleStretch(1);
    expect(useAppStore.getState().streakDays).toBe(1);
    expect(useAppStore.getState().lastActiveDate).toBe(todayStr);
    expect(useAppStore.getState().completedStretchesByDate[todayStr]).toContain(1);

    // Completing stretch #2 on the same day keeps streak at 1
    useAppStore.getState().toggleStretch(2);
    expect(useAppStore.getState().streakDays).toBe(1);
    expect(useAppStore.getState().completedStretchesByDate[todayStr]).toEqual(expect.arrayContaining([1, 2]));

    // Toggling an exercise for a different date stores separately without overwriting today's progress
    useAppStore.getState().toggleStretch(3, '2026-11-28');
    expect(useAppStore.getState().completedStretchesByDate['2026-11-28']).toContain(3);
    expect(useAppStore.getState().completedStretchesByDate[todayStr]).toEqual(expect.arrayContaining([1, 2]));
  });

  test('Upgrading and downgrading updates getAiQuota and persists downgrade cleanly across sync', async () => {
    const userId = 'user-switch-1';
    fakeDb.profiles[userId] = {
      user_id: userId,
      is_premium: true,
      subscription_tier: 'Pro Annual',
      active_plan_id: 'plan_pro_annual',
    };
    fakeDb.payments.push({
      user_id: userId,
      plan_name: 'Pro Annual',
      status: 'success',
      created_at: new Date().toISOString(),
    });

    useAppStore.getState().setUser({
      id: userId,
      name: 'Switcher',
      email: 'switch@tallgrame.app',
      provider: 'email',
      isLoggedIn: true,
    });

    // Upgrade Annual -> Lifetime VIP
    useAppStore.getState().applySubscriptionState({
      isPremium: true,
      subscriptionTier: 'Lifetime VIP',
      activePlanId: 'plan_lifetime',
    });
    expect(useAppStore.getState().getAiQuota().limit).toBe(100);

    // Downgrade Lifetime VIP -> Pro Monthly
    useAppStore.getState().applySubscriptionState({
      isPremium: true,
      subscriptionTier: 'Pro Monthly',
      activePlanId: 'plan_pro_monthly',
    });
    expect(useAppStore.getState().getAiQuota().limit).toBe(20);

    // Downgrade Pro Monthly -> Free Starter and verify syncSubscriptionStatus does NOT undo it
    useAppStore.getState().applySubscriptionState({
      isPremium: false,
      subscriptionTier: 'Free Starter',
      activePlanId: 'plan_free',
    });
    await useAppStore.getState().persistSubscriptionToBackend({
      userId,
      planId: 'plan_free',
      subscriptionTier: 'Free Starter',
      isPremium: false,
    });
    expect(useAppStore.getState().getAiQuota().limit).toBe(5);

    await useAppStore.getState().syncSubscriptionStatus(userId);
    expect(useAppStore.getState().isPremium).toBe(false);
    expect(useAppStore.getState().activePlanId).toBe('plan_free');
    expect(useAppStore.getState().getAiQuota().limit).toBe(5);
  });

  test('Onboarding Lifetime VIP activation is preserved even if DB profile read returns null (unconfirmed session / pending migration)', async () => {
    const userId = 'user-pending-vip';
    // Simulate RPC + upsert failing temporarily (e.g., email confirmation pending / missing migration)
    fakeDb.simulateNetworkFailure = true;
    useAppStore.setState({
      user: { id: userId, name: 'VIP Tester', email: 'vip@tallgrame.app', provider: 'email', isLoggedIn: true },
      pendingSubscriptionSync: null,
      isPremium: false,
      subscriptionTier: 'Free',
      activePlanId: 'plan_free',
    });

    useAppStore.getState().applySubscriptionState({
      isPremium: true,
      subscriptionTier: 'Lifetime VIP',
      activePlanId: 'plan_lifetime',
    });
    const persisted = await useAppStore.getState().persistSubscriptionToBackend({
      userId,
      planId: 'plan_lifetime',
      subscriptionTier: 'Lifetime VIP',
      isPremium: true,
      transactionId: 'rc_tx_vip_pending',
      productId: 'lifetime',
      amountPaise: 14999,
      currency: 'USD',
    });

    expect(persisted).toBe(false);
    expect(useAppStore.getState().pendingSubscriptionSync?.planId).toBe('plan_lifetime');

    // Even when backend recovers with an empty profile row (prior trigger didn't create it),
    // pendingSubscriptionSync flushes or protects the verified Lifetime VIP plan
    fakeDb.simulateNetworkFailure = false;
    const synced = await useAppStore.getState().syncSubscriptionStatus(userId);
    expect(synced.isPremium).toBe(true);
    expect(synced.subscriptionTier).toBe('Lifetime VIP');
    expect(synced.activePlanId).toBe('plan_lifetime');
    expect(useAppStore.getState().isPremium).toBe(true);
    expect(useAppStore.getState().getAiQuota().limit).toBe(100);
  });
});
