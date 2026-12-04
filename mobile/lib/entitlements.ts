import { SubscriptionPlanItem } from './store';

export interface PlanEntitlements {
  planId: string;
  planName: string;
  isPremium: boolean;
  canAccessClinicalNutrition: boolean;
  canAccessSomatotropinSleepSync: boolean;
  canAccessAdvancedStretches: boolean;
  canAccessAiBiomechanicalCalibration: boolean;
  canAccessPrioritySupport: boolean;
  maxProgramWeeks: number;
  aiChatDailyLimit: number;
}

export type CanonicalTierKey = 'free' | 'monthly' | 'annual' | 'lifetime';

const DEFAULT_TIER_CONFIG: Record<
  CanonicalTierKey,
  {
    planId: string;
    planName: string;
    isPremium: boolean;
    canAccessPrioritySupport: boolean;
    maxProgramWeeks: number;
    aiChatDailyLimit: number;
  }
> = {
  free: {
    planId: 'plan_free',
    planName: 'Free Starter',
    isPremium: false,
    canAccessPrioritySupport: false,
    maxProgramWeeks: 2,
    aiChatDailyLimit: 5,
  },
  monthly: {
    planId: 'plan_pro_monthly',
    planName: 'Tallgrame Pro Monthly',
    isPremium: true,
    canAccessPrioritySupport: false,
    maxProgramWeeks: 6,
    aiChatDailyLimit: 20,
  },
  annual: {
    planId: 'plan_pro_annual',
    planName: 'Tallgrame Pro Annual',
    isPremium: true,
    canAccessPrioritySupport: true,
    maxProgramWeeks: 6,
    aiChatDailyLimit: 50,
  },
  lifetime: {
    planId: 'plan_lifetime',
    planName: 'Tallgrame Lifetime VIP',
    isPremium: true,
    canAccessPrioritySupport: true,
    maxProgramWeeks: 6,
    aiChatDailyLimit: 100,
  },
};

export function inferCanonicalTierKey(
  activePlanId: string | undefined | null,
  isPremium: boolean,
  subscriptionTier: string | undefined | null
): CanonicalTierKey {
  if (!isPremium) {
    return 'free';
  }

  // Prefer explicit subscriptionTier if activePlanId is stale/default ('plan_free')
  const combined = `${subscriptionTier || ''} ${
    activePlanId && !activePlanId.toLowerCase().includes('free') ? activePlanId : ''
  }`.toLowerCase();

  if (combined.includes('lifetime')) return 'lifetime';
  if (combined.includes('annual') || combined.includes('yearly')) return 'annual';
  if (combined.includes('monthly')) return 'monthly';
  return 'monthly';
}

function matchesTierPlan(plan: SubscriptionPlanItem, tierKey: CanonicalTierKey): boolean {
  const idLower = (plan.id || '').toLowerCase();
  const intervalLower = (plan.interval || '').toLowerCase();
  const productLower = (plan.revenuecatProductId || '').toLowerCase();
  const nameLower = (plan.name || '').toLowerCase();

  if (tierKey === 'free') {
    return idLower.includes('free') || intervalLower === 'free' || plan.priceUsd === 0;
  }
  if (tierKey === 'lifetime') {
    return (
      idLower.includes('lifetime') ||
      intervalLower === 'lifetime' ||
      productLower.includes('lifetime') ||
      nameLower.includes('lifetime')
    );
  }
  if (tierKey === 'annual') {
    return (
      idLower.includes('annual') ||
      intervalLower === 'yearly' ||
      productLower.includes('annual') ||
      productLower.includes('yearly') ||
      nameLower.includes('annual')
    );
  }
  return (
    idLower.includes('monthly') ||
    intervalLower === 'monthly' ||
    productLower.includes('monthly') ||
    nameLower.includes('monthly')
  );
}

export function resolvePlanEntitlements(
  activePlanId: string | undefined,
  isPremium: boolean,
  subscriptionTier: string | undefined,
  catalogPlans: SubscriptionPlanItem[] = []
): PlanEntitlements {
  const tierKey = inferCanonicalTierKey(activePlanId, isPremium, subscriptionTier);
  const defaults = DEFAULT_TIER_CONFIG[tierKey];

  // Match exact tier cleanly — never accidentally lock a paid user onto plan_free or mismatch Monthly <-> Annual
  const matchedPlan =
    catalogPlans.find(
      (p) =>
        p.id === activePlanId &&
        !(isPremium && (p.id.toLowerCase().includes('free') || p.priceUsd === 0))
    ) || catalogPlans.find((p) => matchesTierPlan(p, tierKey));

  if (tierKey === 'free') {
    return {
      planId: matchedPlan?.id || defaults.planId,
      planName: matchedPlan?.name || defaults.planName,
      isPremium: false,
      canAccessClinicalNutrition: Boolean(matchedPlan?.canAccessClinicalNutrition),
      canAccessSomatotropinSleepSync: Boolean(matchedPlan?.canAccessSomatotropinSleepSync),
      canAccessAdvancedStretches: Boolean(matchedPlan?.canAccessAdvancedStretches),
      canAccessAiBiomechanicalCalibration: Boolean(matchedPlan?.canAccessAiBiomechanicalCalibration),
      canAccessPrioritySupport: Boolean(matchedPlan?.canAccessPrioritySupport),
      maxProgramWeeks: matchedPlan?.maxProgramWeeks ?? defaults.maxProgramWeeks,
      aiChatDailyLimit: matchedPlan?.aiChatDailyLimit ?? defaults.aiChatDailyLimit,
    };
  }

  return {
    planId: matchedPlan?.id || defaults.planId,
    planName: matchedPlan?.name || subscriptionTier || defaults.planName,
    isPremium: true,
    canAccessClinicalNutrition: matchedPlan ? (matchedPlan.canAccessClinicalNutrition ?? true) : true,
    canAccessSomatotropinSleepSync: matchedPlan ? (matchedPlan.canAccessSomatotropinSleepSync ?? true) : true,
    canAccessAdvancedStretches: matchedPlan ? (matchedPlan.canAccessAdvancedStretches ?? true) : true,
    canAccessAiBiomechanicalCalibration: matchedPlan
      ? (matchedPlan.canAccessAiBiomechanicalCalibration ?? true)
      : true,
    canAccessPrioritySupport: matchedPlan
      ? Boolean(matchedPlan.canAccessPrioritySupport ?? defaults.canAccessPrioritySupport)
      : defaults.canAccessPrioritySupport,
    maxProgramWeeks: Math.max(matchedPlan?.maxProgramWeeks ?? defaults.maxProgramWeeks, 6),
    aiChatDailyLimit: matchedPlan?.aiChatDailyLimit ?? defaults.aiChatDailyLimit,
  };
}
