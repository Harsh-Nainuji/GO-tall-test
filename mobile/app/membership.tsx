import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { ArrowLeft, Check } from 'lucide-react-native';

import { useAppStore } from '../lib/store';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import {
  DEFAULT_PLAN_FEATURES,
  getRevenueCatOfferings,
  loginRevenueCat,
  PRODUCT_IDS,
  purchaseRevenueCatPackage,
  restoreRevenueCatPurchases,
} from '../lib/revenuecat';
import { detectUserCurrency, formatMonthlyEquivalent, formatPlanPrice } from '../lib/currency';
import { useSafeLayout } from '../hooks/useSafeLayout';
import { choreography, haptics } from '../lib/animations';
import { skyColors, skyFonts } from '../lib/theme';
import SkyCard from '../components/sky/SkyCard';

interface PaymentHistoryItem {
  id: string;
  plan_name: string;
  amount_paise: number;
  currency: string;
  status: string;
  created_at: string;
}

const FALLBACK_TIERS = [
  {
    id: 'plan_free',
    tier: 'Free',
    productId: 'free',
    name: 'Free Starter',
    desc: 'Essential stature estimation and basic daily logging',
    price: '$0',
    period: '/ forever',
    badge: null as string | null,
    savePill: null as string | null,
    features: DEFAULT_PLAN_FEATURES.free,
  },
  {
    id: 'plan_pro_monthly',
    tier: 'Pro Monthly',
    productId: PRODUCT_IDS.MONTHLY,
    name: 'Tallgrame Pro Monthly',
    desc: 'Full progressive protocol with daily AI coaching',
    price: '$9.99',
    period: '/ per month',
    badge: 'FLEXIBLE',
    savePill: null,
    features: DEFAULT_PLAN_FEATURES.monthly,
  },
  {
    id: 'plan_pro_annual',
    tier: 'Pro Annual',
    productId: PRODUCT_IDS.YEARLY,
    name: 'Tallgrame Pro Annual',
    desc: 'Maximum stature optimization with 50% savings',
    price: '$59.99',
    period: '/ year ($4.99/mo)',
    badge: 'BEST VALUE',
    savePill: 'SAVE 50%',
    features: DEFAULT_PLAN_FEATURES.yearly,
  },
  {
    id: 'plan_lifetime',
    tier: 'Lifetime VIP',
    productId: PRODUCT_IDS.LIFETIME,
    name: 'Tallgrame Lifetime VIP',
    desc: 'Permanent lifetime access with zero recurring fees',
    price: '$149.99',
    period: '/ one-time',
    badge: 'VIP PERMANENT',
    savePill: 'LIFETIME',
    features: DEFAULT_PLAN_FEATURES.lifetime,
  },
];

export default function MembershipScreen() {
  const router = useRouter();
  const safeLayout = useSafeLayout();
  const reduceMotion = useReducedMotion();

  const user = useAppStore((s) => s.user);
  const activePlanId = useAppStore((s) => s.activePlanId) || 'plan_free';
  const liveCatalogPlans = useAppStore((s) => s.liveCatalogPlans);
  const applySubscriptionState = useAppStore((s) => s.applySubscriptionState);
  const persistSubscriptionToBackend = useAppStore((s) => s.persistSubscriptionToBackend);

  const [selectedId, setSelectedId] = useState<string>(activePlanId);
  const [packages, setPackages] = useState<any[]>([]);
  const [payments, setPayments] = useState<PaymentHistoryItem[]>([]);
  const [busy, setBusy] = useState(false);

  const FALLBACK_PRICE_NUMS: Record<string, { usd: number; inr: number; interval: string }> = {
    plan_free: { usd: 0, inr: 0, interval: 'free' },
    plan_pro_monthly: { usd: 9.99, inr: 799, interval: 'monthly' },
    plan_pro_annual: { usd: 59.99, inr: 4999, interval: 'yearly' },
    plan_lifetime: { usd: 149.99, inr: 12499, interval: 'lifetime' },
  };

  const userCurrency = useMemo(() => detectUserCurrency(), []);

  const plans = useMemo(() => {
    // 1. Start from live Supabase plans (includes any custom plans created in Admin!)
    if (Array.isArray(liveCatalogPlans) && liveCatalogPlans.length > 0) {
      const sortedActive = [...liveCatalogPlans]
        .filter((p) => p.active !== false)
        .sort((a, b) => (a.sortOrder ?? 99) - (b.sortOrder ?? 99));

      if (sortedActive.length > 0) {
        return sortedActive.map((live) => {
          const fb = FALLBACK_TIERS.find((f) => f.id === live.id);
          const productId = live.revenuecatProductId || fb?.productId || live.interval || 'monthly';
          const matchedPkg = packages.find((pkg) => pkg.product?.identifier === productId);
          const storePriceString = matchedPkg?.product?.priceString || null;

          const { display } = formatPlanPrice({
            priceUsd: live.priceUsd,
            priceInr: live.priceInr,
            storePriceString,
            currency: userCurrency,
          });

          const equiv = formatMonthlyEquivalent({
            priceUsd: live.priceUsd,
            priceInr: live.priceInr,
            interval: live.interval,
            currency: userCurrency,
          });

          const period =
            live.interval === 'free'
              ? '/ forever'
              : live.interval === 'lifetime'
                ? '/ one-time'
                : live.interval === 'yearly'
                  ? `/ year (${equiv})`
                  : live.interval === 'quarterly'
                    ? '/ quarter'
                    : '/ per month';

          const aiQuota =
            live.aiChatDailyLimit === -1
              ? 'Unlimited daily AI Coach queries'
              : `${live.aiChatDailyLimit} daily AI Coach queries`;
          const baseFeatures =
            Array.isArray(live.marketingFeatures) && live.marketingFeatures.length > 0
              ? live.marketingFeatures
              : fb?.features || DEFAULT_PLAN_FEATURES.monthly;

          return {
            id: live.id,
            tier: fb?.tier || live.name,
            productId,
            name: live.name,
            desc: live.tagline || fb?.desc || 'Personalized stature optimization plan',
            price: display,
            period,
            badge: live.badgeLabel || fb?.badge || null,
            savePill: fb?.savePill || null,
            features: baseFeatures.some((f: string) => /AI/i.test(f))
              ? baseFeatures
              : [...baseFeatures, aiQuota],
          };
        });
      }
    }

    // 2. Offline / initial fallback with automatic INR/USD formatting
    return FALLBACK_TIERS.map((fb) => {
      const nums = FALLBACK_PRICE_NUMS[fb.id] || { usd: 0, inr: 0, interval: 'monthly' };
      const matchedPkg = packages.find((pkg) => pkg.product?.identifier === fb.productId);
      const { display } = formatPlanPrice({
        priceUsd: nums.usd,
        priceInr: nums.inr,
        storePriceString: matchedPkg?.product?.priceString || null,
        currency: userCurrency,
      });
      return {
        ...fb,
        price: display,
        period:
          nums.interval === 'yearly'
            ? `/ year (${formatMonthlyEquivalent({ priceUsd: nums.usd, priceInr: nums.inr, interval: 'yearly', currency: userCurrency })})`
            : fb.period,
      };
    });
  }, [liveCatalogPlans, packages, userCurrency]);

  useEffect(() => {
    getRevenueCatOfferings()
      .then((offering) => {
        if (offering?.availablePackages) setPackages(offering.availablePackages);
      })
      .catch(() => { });

    if (isSupabaseConfigured() && user?.id) {
      supabase
        .from('payments')
        .select('id,plan_name,amount_paise,currency,status,created_at')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(10)
        .then(({ data }) => {
          if (data) setPayments(data as PaymentHistoryItem[]);
        });
    }
  }, [user?.id]);

  const handleActivate = async () => {
    const plan = plans.find((p) => p.id === selectedId) || plans[0];
    if (!plan) return;
    haptics.ctaPress();

    if (plan.id === 'plan_free') {
      applySubscriptionState({ isPremium: false, subscriptionTier: 'Free', activePlanId: 'plan_free' });
      if (user?.id) {
        await persistSubscriptionToBackend({
          userId: user.id,
          planId: 'plan_free',
          subscriptionTier: 'Free',
          isPremium: false,
        }).catch(() => { });
      }
      haptics.success();
      Alert.alert('Plan Updated', 'Switched to Free Starter.');
      return;
    }

    setBusy(true);
    try {
      if (user?.id) await loginRevenueCat(user.id).catch(() => { });
      const matchedPkg =
        packages.find((p) => p.product?.identifier === plan.productId) ||
        packages[0] ||
        ({ identifier: plan.productId, product: { identifier: plan.productId } } as any);

      const res = await purchaseRevenueCatPackage(matchedPkg, user?.id);
      if (!res.success) {
        haptics.warning();
        Alert.alert('Purchase Unavailable', String(res.error || 'Could not complete purchase.'));
        return;
      }

      applySubscriptionState({
        isPremium: true,
        subscriptionTier: plan.tier,
        activePlanId: plan.id,
      });

      if (user?.id) {
        await persistSubscriptionToBackend({
          userId: user.id,
          planId: plan.id,
          subscriptionTier: plan.tier,
          isPremium: true,
          productId: plan.productId,
        }).catch(() => { });
      }

      haptics.success();
      Alert.alert('Plan Activated', `Welcome to ${plan.name}!`);
    } finally {
      setBusy(false);
    }
  };

  const handleRestore = async () => {
    setBusy(true);
    haptics.selection();
    try {
      const res = await restoreRevenueCatPurchases(user?.id);
      if (res.success) {
        haptics.success();
        Alert.alert('Restored', 'Your active subscription has been restored.');
      } else {
        haptics.warning();
        Alert.alert('Restore Purchases', String(res.error || 'No previous store purchase found.'));
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.root}>
      <StatusBar style="dark" />
      <SafeAreaView edges={['top', 'left', 'right']} style={styles.safe}>
        <View style={styles.topBar}>
          <TouchableOpacity
            onPress={() => {
              haptics.selection();
              router.back();
            }}
            style={styles.backBtn}
            accessibilityRole="button"
            accessibilityLabel="Back"
          >
            <ArrowLeft size={20} color={skyColors.textNavy} strokeWidth={2.4} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Upgrade or Change Plan</Text>
          <View style={{ width: 42 }} />
        </View>

        <ScrollView
          contentContainerStyle={[
            styles.content,
            {
              paddingHorizontal: safeLayout.horizontalPadding,
              paddingBottom: safeLayout.sheetBottomPadding + 28,
            },
          ]}
          showsVerticalScrollIndicator={false}
        >
          <Text style={styles.introSub}>
            Select your preferred tier and tap activate to apply immediately.
          </Text>

          {plans.map((plan, idx) => {
            const isSelected = selectedId === plan.id;
            const isCurrent = activePlanId === plan.id;
            return (
              <Animated.View
                key={plan.id}
                entering={reduceMotion ? undefined : choreography.card(idx)}
              >
                <TouchableOpacity
                  activeOpacity={0.85}
                  onPress={() => {
                    haptics.selection();
                    setSelectedId(plan.id);
                  }}
                  style={[styles.planCard, isSelected && styles.planCardSelected]}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: isSelected }}
                >
                  {plan.badge ? (
                    <View style={styles.planBadge}>
                      <Text style={styles.planBadgeText}>{plan.badge}</Text>
                    </View>
                  ) : null}

                  <View style={styles.planHead}>
                    <View style={{ flex: 1 }}>
                      <View style={styles.nameRow}>
                        <Text style={styles.planName}>{plan.name}</Text>
                        {isCurrent ? (
                          <View style={styles.currentPill}>
                            <Text style={styles.currentText}>ACTIVE</Text>
                          </View>
                        ) : null}
                      </View>
                      <Text style={styles.planDesc}>{plan.desc}</Text>
                    </View>
                    <View style={[styles.radio, isSelected && styles.radioActive]}>
                      {isSelected ? <Check size={13} color="#FFFFFF" strokeWidth={3} /> : null}
                    </View>
                  </View>

                  <View style={styles.priceRow}>
                    <Text style={styles.planPrice}>{plan.price}</Text>
                    <Text style={styles.planPeriod}> {plan.period}</Text>
                    {plan.savePill ? (
                      <View style={styles.savePill}>
                        <Text style={styles.saveText}>{plan.savePill}</Text>
                      </View>
                    ) : null}
                  </View>

                  <View style={styles.featList}>
                    {plan.features.slice(0, 4).map((feat: string) => (
                      <View key={feat} style={styles.featRow}>
                        <Check size={14} color={skyColors.primaryBlue} strokeWidth={2.6} />
                        <Text style={styles.featText}>{feat}</Text>
                      </View>
                    ))}
                  </View>
                </TouchableOpacity>
              </Animated.View>
            );
          })}

          {payments.length > 0 ? (
            <SkyCard radius={24} padding={16} innerStyle={{ gap: 10 }}>
              <Text style={styles.histTitle}>Payment History</Text>
              {payments.map((pay) => (
                <View key={pay.id} style={styles.histRow}>
                  <Text style={styles.histPlan}>{pay.plan_name}</Text>
                  <Text style={styles.histAmt}>
                    {(pay.amount_paise / 100).toFixed(2)} {pay.currency}
                  </Text>
                </View>
              ))}
            </SkyCard>
          ) : null}

          <Pressable
            disabled={busy}
            onPress={handleActivate}
            style={({ pressed }) => [styles.ctaShadow, pressed && { transform: [{ scale: 0.98 }] }]}
            accessibilityRole="button"
          >
            <LinearGradient
              colors={['#2B9BF7', '#158DF2']}
              start={{ x: 0.5, y: 0 }}
              end={{ x: 0.5, y: 1 }}
              style={styles.ctaPill}
            >
              {busy ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.ctaText}>Activate Selected Plan</Text>
              )}
            </LinearGradient>
          </Pressable>

          <TouchableOpacity onPress={handleRestore} style={styles.restoreBtn} disabled={busy}>
            <Text style={styles.restoreText}>Restore Purchases</Text>
          </TouchableOpacity>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: skyColors.bgApp },
  safe: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 6,
    paddingHorizontal: 18,
    paddingBottom: 10,
  },
  backBtn: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(4, 30, 58, 0.06)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { fontFamily: skyFonts.extraBold, fontSize: 17, color: skyColors.textNavy },
  content: { gap: 14 },
  introSub: { fontFamily: skyFonts.medium, fontSize: 13.5, color: skyColors.textSecondary, textAlign: 'center', marginBottom: 4 },
  planCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 18,
    borderWidth: 1.5,
    borderColor: 'rgba(4, 30, 58, 0.06)',
    gap: 10,
    position: 'relative',
  },
  planCardSelected: {
    borderColor: skyColors.primaryBlue,
  },
  planBadge: {
    alignSelf: 'flex-start',
    backgroundColor: skyColors.surfaceTint,
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 999,
  },
  planBadgeText: { fontFamily: skyFonts.extraBold, fontSize: 10.5, color: skyColors.primaryBlue },
  planHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  planName: { fontFamily: skyFonts.extraBold, fontSize: 16.5, color: skyColors.textNavy },
  currentPill: { backgroundColor: '#D1FAE5', paddingVertical: 2, paddingHorizontal: 7, borderRadius: 999 },
  currentText: { fontFamily: skyFonts.extraBold, fontSize: 9.5, color: '#047857' },
  planDesc: { fontFamily: skyFonts.medium, fontSize: 12.5, color: skyColors.textSecondary, marginTop: 2 },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: '#CBD9EA', alignItems: 'center', justifyContent: 'center' },
  radioActive: { backgroundColor: skyColors.primaryBlue, borderColor: skyColors.primaryBlue },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', gap: 4 },
  planPrice: { fontFamily: skyFonts.extraBold, fontSize: 28, color: skyColors.textNavy, fontVariant: ['tabular-nums'] },
  planPeriod: { fontFamily: skyFonts.medium, fontSize: 13, color: skyColors.textSecondary },
  savePill: { backgroundColor: skyColors.surfaceTint, paddingVertical: 3, paddingHorizontal: 8, borderRadius: 999, marginLeft: 4 },
  saveText: { fontFamily: skyFonts.extraBold, fontSize: 10, color: skyColors.primaryBlue },
  featList: { gap: 6, marginTop: 2 },
  featRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  featText: { fontFamily: skyFonts.medium, fontSize: 13, color: skyColors.textNavy, flex: 1 },
  histTitle: { fontFamily: skyFonts.extraBold, fontSize: 15, color: skyColors.textNavy },
  histRow: { flexDirection: 'row', justifyContent: 'space-between' },
  histPlan: { fontFamily: skyFonts.medium, fontSize: 13, color: skyColors.textNavy },
  histAmt: { fontFamily: skyFonts.bold, fontSize: 13, color: skyColors.primaryBlue },
  ctaShadow: {
    borderRadius: 999,
    marginTop: 6,
    ...Platform.select({
      ios: { shadowColor: '#158DF2', shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.26, shadowRadius: 20 },
      android: { elevation: 4 },
      default: {},
    }),
  },
  ctaPill: { borderRadius: 999, paddingVertical: 16, alignItems: 'center', justifyContent: 'center' },
  ctaText: { fontFamily: skyFonts.bold, fontSize: 15.5, color: '#FFFFFF' },
  restoreBtn: { alignItems: 'center', paddingVertical: 8 },
  restoreText: { fontFamily: skyFonts.semiBold, fontSize: 13.5, color: skyColors.textSecondary },
});
