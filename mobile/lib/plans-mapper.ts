import { SubscriptionPlanItem } from './store';
import { DEFAULT_PLAN_FEATURES, PRODUCT_IDS } from './revenuecat';
import {
  SupportedDisplayCurrency,
  detectUserCurrency,
  formatMonthlyEquivalent,
  formatPlanPrice,
} from './currency';

export interface MappedDisplayPlan {
  id: string;
  tier: string;
  productId: string;
  name: string;
  desc: string;
  interval: string;
  price: string;
  period: string;
  badge: string | null;
  badgeColor: string;
  isFree: boolean;
  aiChatDailyLimit: number;
  features: string[];
}

export const OFFLINE_FALLBACK_PLANS: SubscriptionPlanItem[] = [
  {
    id: 'plan_free',
    name: 'Free Starter',
    tagline: 'Essential stature estimation and basic daily logging',
    priceUsd: 0,
    priceInr: 0,
    interval: 'free',
    revenuecatProductId: 'free',
    sortOrder: 1,
    active: true,
    aiChatDailyLimit: 5,
    maxProgramWeeks: 1,
    canAccessAdvancedStretches: false,
    canAccessAiBiomechanicalCalibration: false,
    canAccessSomatotropinSleepSync: false,
    canAccessClinicalNutrition: false,
    canAccessPrioritySupport: false,
    marketingFeatures: DEFAULT_PLAN_FEATURES.free,
  },
  {
    id: 'plan_pro_monthly',
    name: 'Tallgrame Pro Monthly',
    tagline: 'Full progressive protocol with daily AI coaching',
    priceUsd: 9.99,
    priceInr: 799,
    interval: 'monthly',
    revenuecatProductId: PRODUCT_IDS.MONTHLY,
    badgeLabel: 'FLEXIBLE',
    badgeColor: '#158DF2',
    sortOrder: 2,
    active: true,
    aiChatDailyLimit: 20,
    maxProgramWeeks: 6,
    canAccessAdvancedStretches: true,
    canAccessAiBiomechanicalCalibration: true,
    canAccessSomatotropinSleepSync: true,
    canAccessClinicalNutrition: true,
    canAccessPrioritySupport: false,
    marketingFeatures: DEFAULT_PLAN_FEATURES.monthly,
  },
  {
    id: 'plan_pro_annual',
    name: 'Tallgrame Pro Annual',
    tagline: 'Maximum stature optimization with 50% savings',
    priceUsd: 59.99,
    priceInr: 4999,
    interval: 'yearly',
    revenuecatProductId: PRODUCT_IDS.YEARLY,
    badgeLabel: 'BEST VALUE',
    badgeColor: '#10B981',
    sortOrder: 3,
    active: true,
    aiChatDailyLimit: 50,
    maxProgramWeeks: 6,
    canAccessAdvancedStretches: true,
    canAccessAiBiomechanicalCalibration: true,
    canAccessSomatotropinSleepSync: true,
    canAccessClinicalNutrition: true,
    canAccessPrioritySupport: true,
    marketingFeatures: DEFAULT_PLAN_FEATURES.yearly,
  },
  {
    id: 'plan_lifetime',
    name: 'Tallgrame Lifetime VIP',
    tagline: 'Permanent lifetime access with zero recurring fees',
    priceUsd: 149.99,
    priceInr: 12499,
    interval: 'lifetime',
    revenuecatProductId: PRODUCT_IDS.LIFETIME,
    badgeLabel: 'VIP PERMANENT',
    badgeColor: '#0E7AE0',
    sortOrder: 4,
    active: true,
    aiChatDailyLimit: 100,
    maxProgramWeeks: 6,
    canAccessAdvancedStretches: true,
    canAccessAiBiomechanicalCalibration: true,
    canAccessSomatotropinSleepSync: true,
    canAccessClinicalNutrition: true,
    canAccessPrioritySupport: true,
    marketingFeatures: DEFAULT_PLAN_FEATURES.lifetime,
  },
];

/**
 * Single source-of-truth mapper shared by BOTH paywall.tsx and membership.tsx.
 * Any active custom plan created in Tallgrame Admin (e.g. ₹400 custom plan) automatically
 * appears on both screens with device currency (₹ INR in India) or RevenueCat store price.
 */
export function mapPlansForDisplay({
  liveCatalogPlans,
  storePackages = [],
  currency,
}: {
  liveCatalogPlans?: SubscriptionPlanItem[] | null;
  storePackages?: any[];
  currency?: SupportedDisplayCurrency;
}): MappedDisplayPlan[] {
  const activeCurrency = currency ?? detectUserCurrency();
  const sourceList =
    Array.isArray(liveCatalogPlans) && liveCatalogPlans.length > 0
      ? liveCatalogPlans.filter((p) => p.active !== false)
      : OFFLINE_FALLBACK_PLANS;

  const finalList = sourceList.length > 0 ? sourceList : OFFLINE_FALLBACK_PLANS;

  return [...finalList]
    .sort((a, b) => (a.sortOrder ?? 99) - (b.sortOrder ?? 99))
    .map((plan) => {
      const productId = plan.revenuecatProductId || plan.interval || plan.id;
      const matchedPkg = storePackages.find(
        (pkg) => pkg?.product?.identifier === productId
      );
      const storePriceString: string | null = matchedPkg?.product?.priceString || null;
      const isFree =
        plan.interval === 'free' ||
        ((Number(plan.priceUsd) || 0) <= 0 && (Number(plan.priceInr) || 0) <= 0);

      const { display } = formatPlanPrice({
        priceUsd: plan.priceUsd,
        priceInr: plan.priceInr,
        storePriceString,
        currency: activeCurrency,
      });

      const equiv = formatMonthlyEquivalent({
        priceUsd: plan.priceUsd,
        priceInr: plan.priceInr,
        interval: plan.interval,
        currency: activeCurrency,
      });

      const period = isFree
        ? '/ forever'
        : plan.interval === 'lifetime'
          ? '/ one-time'
          : plan.interval === 'yearly'
            ? `/ year (${equiv})`
            : plan.interval === 'quarterly'
              ? '/ quarter'
              : '/ month';

      const aiLine =
        plan.aiChatDailyLimit === -1
          ? 'Unlimited daily AI Coach queries'
          : `${plan.aiChatDailyLimit ?? 5} daily AI Coach queries`;

      const baseFeatures =
        Array.isArray(plan.marketingFeatures) && plan.marketingFeatures.length > 0
          ? plan.marketingFeatures
          : isFree
            ? DEFAULT_PLAN_FEATURES.free
            : DEFAULT_PLAN_FEATURES.monthly;

      const features = baseFeatures.some((f) => /AI/i.test(f))
        ? baseFeatures
        : [...baseFeatures, aiLine];

      return {
        id: plan.id,
        tier: plan.name,
        productId,
        name: plan.name,
        desc: plan.tagline || 'Personalized stature optimization plan',
        interval: plan.interval,
        price: display,
        period,
        badge: plan.badgeLabel || null,
        badgeColor: plan.badgeColor || '#158DF2',
        isFree,
        aiChatDailyLimit: plan.aiChatDailyLimit ?? 5,
        features,
      };
    });
}
