/// <reference types="jest" />
import { resolvePlanEntitlements, inferCanonicalTierKey } from '../lib/entitlements';
import type { SubscriptionPlanItem } from '../lib/store';

const FIXTURE_PLANS: SubscriptionPlanItem[] = [
  {
    id: 'plan_pro_annual',
    name: 'Tallgrame Pro Annual',
    tagline: 'Yearly',
    priceUsd: 59.99,
    priceInr: 4999,
    interval: 'yearly',
    revenuecatProductId: 'yearly',
    sortOrder: 1,
    active: true,
    aiChatDailyLimit: 50,
    maxProgramWeeks: 6,
    canAccessAdvancedStretches: true,
    canAccessAiBiomechanicalCalibration: true,
    canAccessSomatotropinSleepSync: true,
    canAccessClinicalNutrition: true,
    canAccessPrioritySupport: true,
    marketingFeatures: [],
  },
  {
    id: 'plan_pro_monthly',
    name: 'Tallgrame Pro Monthly',
    tagline: 'Monthly',
    priceUsd: 9.99,
    priceInr: 899,
    interval: 'monthly',
    revenuecatProductId: 'monthly',
    sortOrder: 2,
    active: true,
    aiChatDailyLimit: 20,
    maxProgramWeeks: 6,
    canAccessAdvancedStretches: true,
    canAccessAiBiomechanicalCalibration: true,
    canAccessSomatotropinSleepSync: true,
    canAccessClinicalNutrition: true,
    canAccessPrioritySupport: false,
    marketingFeatures: [],
  },
  {
    id: 'plan_lifetime',
    name: 'Tallgrame Lifetime VIP',
    tagline: 'Lifetime',
    priceUsd: 149.99,
    priceInr: 12999,
    interval: 'lifetime',
    revenuecatProductId: 'lifetime',
    sortOrder: 3,
    active: true,
    aiChatDailyLimit: 100,
    maxProgramWeeks: 6,
    canAccessAdvancedStretches: true,
    canAccessAiBiomechanicalCalibration: true,
    canAccessSomatotropinSleepSync: true,
    canAccessClinicalNutrition: true,
    canAccessPrioritySupport: true,
    marketingFeatures: [],
  },
  {
    id: 'plan_free',
    name: 'Free Starter',
    tagline: 'Free',
    priceUsd: 0,
    priceInr: 0,
    interval: 'free',
    sortOrder: 4,
    active: true,
    aiChatDailyLimit: 5,
    maxProgramWeeks: 2,
    canAccessAdvancedStretches: false,
    canAccessAiBiomechanicalCalibration: false,
    canAccessSomatotropinSleepSync: false,
    canAccessClinicalNutrition: false,
    canAccessPrioritySupport: false,
    marketingFeatures: [],
  },
];

describe('Subscription upgrades, downgrades, and feature entitlements', () => {
  test('unlocks all Pro features when upgrading from Free -> Pro Monthly -> Pro Annual -> Lifetime VIP', () => {
    const free = resolvePlanEntitlements('plan_free', false, 'Free', FIXTURE_PLANS);
    expect(free.isPremium).toBe(false);
    expect(free.canAccessClinicalNutrition).toBe(false);
    expect(free.canAccessSomatotropinSleepSync).toBe(false);
    expect(free.canAccessAdvancedStretches).toBe(false);
    expect(free.maxProgramWeeks).toBe(2);
    expect(free.aiChatDailyLimit).toBe(5);

    const monthly = resolvePlanEntitlements('plan_pro_monthly', true, 'Pro Monthly', FIXTURE_PLANS);
    expect(monthly.isPremium).toBe(true);
    expect(monthly.canAccessClinicalNutrition).toBe(true);
    expect(monthly.canAccessSomatotropinSleepSync).toBe(true);
    expect(monthly.canAccessAdvancedStretches).toBe(true);
    expect(monthly.canAccessAiBiomechanicalCalibration).toBe(true);
    expect(monthly.canAccessPrioritySupport).toBe(false);
    expect(monthly.maxProgramWeeks).toBe(6);
    expect(monthly.aiChatDailyLimit).toBe(20);

    const annual = resolvePlanEntitlements('plan_pro_annual', true, 'Pro Annual', FIXTURE_PLANS);
    expect(annual.isPremium).toBe(true);
    expect(annual.canAccessPrioritySupport).toBe(true);
    expect(annual.aiChatDailyLimit).toBe(50);

    const lifetime = resolvePlanEntitlements('plan_lifetime', true, 'Lifetime VIP', FIXTURE_PLANS);
    expect(lifetime.isPremium).toBe(true);
    expect(lifetime.canAccessPrioritySupport).toBe(true);
    expect(lifetime.maxProgramWeeks).toBe(6);
    expect(lifetime.aiChatDailyLimit).toBe(100);
  });

  test('never locks paid users onto plan_free when activePlanId lags as plan_free', () => {
    const resolved = resolvePlanEntitlements('plan_free', true, 'Pro Annual', FIXTURE_PLANS);
    expect(inferCanonicalTierKey('plan_free', true, 'Pro Annual')).toBe('annual');
    expect(resolved.isPremium).toBe(true);
    expect(resolved.planId).toBe('plan_pro_annual');
    expect(resolved.canAccessClinicalNutrition).toBe(true);
    expect(resolved.canAccessSomatotropinSleepSync).toBe(true);
    expect(resolved.canAccessAdvancedStretches).toBe(true);
    expect(resolved.maxProgramWeeks).toBe(6);
    expect(resolved.aiChatDailyLimit).toBe(50);
  });

  test('downgrading from Pro Annual -> Pro Monthly -> Free immediately updates feature limits & locks', () => {
    const downgradedMonthly = resolvePlanEntitlements(
      'plan_pro_monthly',
      true,
      'Pro Monthly',
      FIXTURE_PLANS
    );
    expect(downgradedMonthly.aiChatDailyLimit).toBe(20);
    expect(downgradedMonthly.canAccessPrioritySupport).toBe(false);
    expect(downgradedMonthly.canAccessClinicalNutrition).toBe(true);

    const downgradedFree = resolvePlanEntitlements('plan_free', false, 'Free Starter', FIXTURE_PLANS);
    expect(downgradedFree.isPremium).toBe(false);
    expect(downgradedFree.canAccessClinicalNutrition).toBe(false);
    expect(downgradedFree.canAccessSomatotropinSleepSync).toBe(false);
    expect(downgradedFree.canAccessAdvancedStretches).toBe(false);
    expect(downgradedFree.maxProgramWeeks).toBe(2);
    expect(downgradedFree.aiChatDailyLimit).toBe(5);
  });
});
