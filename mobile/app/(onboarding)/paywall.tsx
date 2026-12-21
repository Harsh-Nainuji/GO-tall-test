import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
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
import { Lock, X, Zap } from 'lucide-react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';

import { useAppStore } from '../../lib/store';
import {
  getRevenueCatOfferings,
  initRevenueCat,
  purchaseRevenueCatPackage,
  restoreRevenueCatPurchases,
} from '../../lib/revenuecat';
import { detectUserCurrency } from '../../lib/currency';
import { mapPlansForDisplay } from '../../lib/plans-mapper';
import DynamicPlansList from '../../components/plans/DynamicPlansList';
import SkyRadialGlow from '../../components/sky/SkyRadialGlow';
import { useSafeLayout } from '../../hooks/useSafeLayout';
import { choreography, haptics } from '../../lib/animations';
import { skyColors, skyFonts } from '../../lib/theme';

export default function PaywallScreen() {
  const router = useRouter();
  const safeLayout = useSafeLayout();
  const reduceMotion = useReducedMotion();

  const pendingRegistration = useAppStore((s) => s.pendingRegistration);
  const user = useAppStore((s) => s.user);
  const liveCatalogPlans = useAppStore((s) => s.liveCatalogPlans);
  const completeSubscriptionAndCreateAccount = useAppStore(
    (s) => s.completeSubscriptionAndCreateAccount
  );

  const [storePackages, setStorePackages] = useState<any[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [paymentSuccess, setPaymentSuccess] = useState(false);

  const userCurrency = useMemo(() => detectUserCurrency(), []);

  const plans = useMemo(
    () =>
      mapPlansForDisplay({
        liveCatalogPlans,
        storePackages,
        currency: userCurrency,
      }),
    [liveCatalogPlans, storePackages, userCurrency]
  );

  useEffect(() => {
    if (!pendingRegistration?.email && !user?.isLoggedIn) {
      router.replace('/(onboarding)/details');
    }
  }, [pendingRegistration, user]);

  useEffect(() => {
    useAppStore.getState().fetchLiveContent().catch(() => {});
    initRevenueCat()
      .then(() => getRevenueCatOfferings())
      .then((offering) => {
        if (offering?.availablePackages) {
          setStorePackages(offering.availablePackages);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (plans.length > 0 && !plans.some((p) => p.id === selectedId)) {
      const preferred =
        plans.find((p) => p.interval === 'yearly') ||
        plans.find((p) => !p.isFree) ||
        plans[0];
      setSelectedId(preferred.id);
    }
  }, [plans, selectedId]);

  const selectedPlan = plans.find((p) => p.id === selectedId) || plans[0];

  const handleContinue = async () => {
    if (!selectedPlan || isProcessing) return;
    haptics.ctaPress();
    setIsProcessing(true);
    setPaymentError(null);

    try {
      if (selectedPlan.isFree) {
        await completeSubscriptionAndCreateAccount('free_starter', selectedPlan.name);
        useAppStore.getState().fetchLiveContent().catch(() => {});
        setIsProcessing(false);
        setPaymentSuccess(true);
        haptics.success();
        setTimeout(() => router.replace('/(tabs)/home'), 600);
        return;
      }

      const matchedPkg =
        storePackages.find((pkg: any) => pkg?.product?.identifier === selectedPlan.productId) ||
        storePackages[0] || {
          identifier: selectedPlan.productId,
          product: { identifier: selectedPlan.productId },
        };

      const res = await purchaseRevenueCatPackage(matchedPkg, user?.id);
      if (!res.success) {
        setIsProcessing(false);
        setPaymentError(
          typeof res.error === 'string'
            ? res.error
            : 'Payment was not completed. Select a plan when ready or choose Free Starter.'
        );
        return;
      }

      const txnId =
        res.customerInfo?.transactionId ||
        res.customerInfo?.originalAppUserId ||
        `rc_${Date.now()}`;
      await completeSubscriptionAndCreateAccount(txnId, selectedPlan.name);
      useAppStore.getState().fetchLiveContent().catch(() => {});
      setIsProcessing(false);
      setPaymentSuccess(true);
      haptics.success();
      setTimeout(() => router.replace('/(tabs)/home'), 800);
    } catch (err: any) {
      setIsProcessing(false);
      setPaymentError(
        err?.userCancelled
          ? 'Payment was cancelled. You were not charged.'
          : 'Payment could not be completed. Please try again or select Free Starter.'
      );
    }
  };

  const handleRestore = async () => {
    haptics.selection();
    setPaymentError(null);
    setIsProcessing(true);
    try {
      const res = await restoreRevenueCatPurchases(user?.id);
      if (res.success) {
        haptics.success();
        router.replace('/(tabs)/home');
      } else {
        setPaymentError(
          typeof res.error === 'string'
            ? res.error
            : 'No active App Store / Play Store subscription found to restore.'
        );
      }
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <View style={styles.root}>
      <StatusBar style="dark" />
      <SkyRadialGlow heightRatio={0.45} opacity={0.18} />

      <SafeAreaView style={{ flex: 1 }} edges={['top', 'left', 'right']}>
        {/* Top Bar */}
        <View style={[styles.topBar, { paddingHorizontal: safeLayout.horizontalPadding }]}>
          <View style={styles.pillBadge}>
            <Zap size={12} color={skyColors.primaryBlue} />
            <Text style={styles.pillBadgeText}>TALLGRAME PLANS</Text>
          </View>
          <TouchableOpacity
            onPress={() => router.back()}
            style={styles.closeBtn}
            accessibilityRole="button"
            accessibilityLabel="Close paywall"
          >
            <X size={18} color={skyColors.textNavy} />
          </TouchableOpacity>
        </View>

        <ScrollView
          contentContainerStyle={[
            styles.scrollContent,
            {
              paddingHorizontal: safeLayout.horizontalPadding,
              paddingBottom: safeLayout.sheetBottomPadding + 32,
            },
          ]}
          showsVerticalScrollIndicator={false}
        >
          {pendingRegistration?.email ? (
            <View style={styles.accountBanner}>
              <Lock size={14} color={skyColors.primaryBlue} />
              <View style={{ flex: 1 }}>
                <Text style={styles.accountLabel}>ACCOUNT READY FOR</Text>
                <Text style={styles.accountEmail} numberOfLines={1}>
                  {pendingRegistration.name} ({pendingRegistration.email})
                </Text>
              </View>
              <TouchableOpacity onPress={() => router.back()}>
                <Text style={styles.editLink}>Edit</Text>
              </TouchableOpacity>
            </View>
          ) : null}

          {paymentError ? (
            <View style={styles.errorBanner}>
              <Text style={styles.errorText}>{paymentError}</Text>
            </View>
          ) : null}

          {paymentSuccess ? (
            <View style={styles.successBanner}>
              <Text style={styles.successText}>Plan activated! Opening Tallgrame...</Text>
            </View>
          ) : null}

          <Animated.View
            entering={reduceMotion ? undefined : choreography.hero()}
            style={styles.hero}
          >
            <Text style={styles.heroTitle}>Choose Your Growth Plan</Text>
            <Text style={styles.heroSub}>
              Synced live from Tallgrame. Prices automatically reflect your region ({userCurrency === 'INR' ? '₹ INR' : '$ USD'}) or App Store / Play Store checkout.
            </Text>
          </Animated.View>

          <DynamicPlansList
            plans={plans}
            selectedId={selectedId}
            onSelect={setSelectedId}
          />

          <TouchableOpacity
            onPress={handleContinue}
            disabled={isProcessing || !selectedPlan}
            activeOpacity={0.86}
            style={styles.ctaWrap}
          >
            <LinearGradient
              colors={['#2B9BF7', '#158DF2']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.ctaPill}
            >
              {isProcessing ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.ctaText}>
                  {selectedPlan?.isFree
                    ? `Start with ${selectedPlan.name}`
                    : `Continue — ${selectedPlan?.price || ''} ${selectedPlan?.period || ''}`}
                </Text>
              )}
            </LinearGradient>
          </TouchableOpacity>

          <TouchableOpacity onPress={handleRestore} disabled={isProcessing} style={styles.restoreBtn}>
            <Text style={styles.restoreText}>Restore Purchases</Text>
          </TouchableOpacity>

          <Text style={styles.legalText}>
            Subscriptions auto-renew unless cancelled at least 24 hours before the end of the current period. Manage or cancel anytime in App Store or Google Play settings.
          </Text>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: skyColors.bgApp },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
  },
  pillBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#EBF4FE',
    borderWidth: 1,
    borderColor: '#CFE4FC',
  },
  pillBadgeText: {
    fontFamily: skyFonts.bold,
    fontSize: 11,
    color: skyColors.primaryBlue,
    letterSpacing: 0.4,
  },
  closeBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2EEFC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: { gap: 16, paddingTop: 6 },
  accountBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2EEFC',
  },
  accountLabel: {
    fontFamily: skyFonts.bold,
    fontSize: 9.5,
    color: skyColors.textTertiary,
    letterSpacing: 0.5,
  },
  accountEmail: {
    fontFamily: skyFonts.semiBold,
    fontSize: 13,
    color: skyColors.textNavy,
  },
  editLink: {
    fontFamily: skyFonts.bold,
    fontSize: 13,
    color: skyColors.primaryBlue,
  },
  errorBanner: {
    backgroundColor: '#FFE4E9',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#FDA4AF',
  },
  errorText: { fontFamily: skyFonts.medium, fontSize: 12.5, color: '#BE123C' },
  successBanner: {
    backgroundColor: '#D1FAE5',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#6EE7B7',
  },
  successText: { fontFamily: skyFonts.bold, fontSize: 13, color: '#047857', textAlign: 'center' },
  hero: { alignItems: 'center', gap: 6, marginVertical: 4 },
  heroTitle: {
    fontFamily: skyFonts.extraBold,
    fontSize: 26,
    color: skyColors.textNavy,
    textAlign: 'center',
    letterSpacing: -0.5,
  },
  heroSub: {
    fontFamily: skyFonts.regular,
    fontSize: 13,
    color: skyColors.textSecondary,
    textAlign: 'center',
    lineHeight: 19,
    maxWidth: 320,
  },
  ctaWrap: { borderRadius: 999, overflow: 'hidden', marginTop: 6 },
  ctaPill: {
    height: 54,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
  },
  ctaText: { fontFamily: skyFonts.bold, fontSize: 15, color: '#FFFFFF' },
  restoreBtn: { alignItems: 'center', paddingVertical: 6 },
  restoreText: {
    fontFamily: skyFonts.semiBold,
    fontSize: 13.5,
    color: skyColors.primaryBlue,
  },
  legalText: {
    fontFamily: skyFonts.regular,
    fontSize: 11,
    color: skyColors.textTertiary,
    textAlign: 'center',
    lineHeight: 16,
  },
});
