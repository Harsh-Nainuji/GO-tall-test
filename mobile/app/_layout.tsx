import '../global.css';
import React, { useEffect } from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import {
  useFonts,
  Outfit_400Regular,
  Outfit_500Medium,
  Outfit_600SemiBold,
  Outfit_700Bold,
  Outfit_800ExtraBold,
} from '@expo-google-fonts/outfit';
import { useAppStore } from '../lib/store';
import { useAuthStore } from '../store/authStore';

SplashScreen.preventAutoHideAsync().catch(() => {});
import {
  setupRevenueCatCustomerInfoListener,
  isNativeStoreKey,
  REVENUECAT_API_KEY,
  resolveSubscriptionFromCustomerInfo,
} from '../lib/revenuecat';

export default function RootLayout() {
  const fetchLiveContent = useAppStore((state) => state.fetchLiveContent);
  const [fontsLoaded, fontError] = useFonts({
    Outfit_400Regular,
    Outfit_500Medium,
    Outfit_600SemiBold,
    Outfit_700Bold,
    Outfit_800ExtraBold,
  });

  useEffect(() => {
    if (fontsLoaded || fontError) {
      SplashScreen.hideAsync().catch(() => {});
    }
  }, [fontsLoaded, fontError]);

  useEffect(() => {
    // Hydrate Supabase auth session & listen for refreshes globally
    useAuthStore.getState().initialize().catch(() => {});

    // Fetch live content from connected Supabase backend on app mount
    fetchLiveContent().catch(() => {});

    // Sync subscription status with RevenueCat in real-time (native store builds only)
    const unsubscribeRC = setupRevenueCatCustomerInfoListener((isPro, customerInfo) => {
      const state = useAppStore.getState();
      if (!state.user?.isLoggedIn || !isNativeStoreKey(REVENUECAT_API_KEY)) {
        return;
      }

      const resolved = resolveSubscriptionFromCustomerInfo(customerInfo);
      if (resolved.isPremium) {
        state.applySubscriptionState({
          isPremium: true,
          subscriptionTier: resolved.subscriptionTier,
          activePlanId: resolved.activePlanId,
        });
        if (state.user?.id) {
          state.persistSubscriptionToBackend({
            userId: state.user.id,
            planId: resolved.activePlanId,
            subscriptionTier: resolved.subscriptionTier,
            isPremium: true,
            transactionId: (customerInfo as any)?.originalAppUserId,
            productId: resolved.productId,
          }).catch(() => {});
        }
      } else if (!isPro && resolved.isExpired && state.activePlanId !== 'plan_lifetime') {
        state.applySubscriptionState({
          isPremium: false,
          subscriptionTier: 'Free',
          activePlanId: 'plan_free',
        });
        if (state.user?.id) {
          state.persistSubscriptionToBackend({
            userId: state.user.id,
            planId: 'plan_free',
            subscriptionTier: 'Free',
            isPremium: false,
          }).catch(() => {});
        }
      }
    });

    return () => {
      if (typeof unsubscribeRC === 'function') {
        unsubscribeRC();
      }
    };
  }, [fetchLiveContent]);

  if (!fontsLoaded && !fontError) {
    return null;
  }

  return (
    <SafeAreaProvider>
      <StatusBar style="auto" />
      <Stack
        screenOptions={{
          headerShown: false,
          animation: 'slide_from_right',
          animationDuration: 280,
        }}
      />
    </SafeAreaProvider>
  );
}

