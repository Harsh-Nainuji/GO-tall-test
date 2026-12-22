import React, { useEffect, useMemo } from 'react';
import { Tabs, useRouter } from 'expo-router';
import { useAppStore } from '../../lib/store';
import { resolvePlanEntitlements } from '../../lib/entitlements';
import FloatingBottomNav from '../../components/ui/FloatingBottomNav';

export default function TabLayout() {
  const router = useRouter();
  const user = useAppStore((state) => state.user);
  const isPremium = useAppStore((state) => state.isPremium);
  const activePlanId = useAppStore((state) => state.activePlanId);
  const subscriptionTier = useAppStore((state) => state.subscriptionTier);
  const liveCatalogPlans = useAppStore((state) => state.liveCatalogPlans);
  const hasHydrated = useAppStore((state) => state.hasHydrated);

  useMemo(() => {
    return resolvePlanEntitlements(activePlanId, isPremium, subscriptionTier, liveCatalogPlans);
  }, [activePlanId, isPremium, subscriptionTier, liveCatalogPlans]);

  // Protected route guard: if user has no account at all, redirect to landing page
  useEffect(() => {
    const isLoggedIn = Boolean(user?.isLoggedIn && (user?.id || user?.email));
    if (hasHydrated && !isLoggedIn) {
      router.replace('/');
    }
  }, [hasHydrated, user?.isLoggedIn, user?.email, user?.id, router]);

  return (
    <Tabs
      tabBar={(props) => <FloatingBottomNav {...props} />}
      screenOptions={{
        headerShown: false,
        animation: 'fade',
        sceneStyle: { backgroundColor: '#F3F8FF' },
      }}
    >
      {/* 3 Primary Visible Tabs */}
      <Tabs.Screen name="home" options={{ title: 'Home' }} />
      <Tabs.Screen name="stretches" options={{ title: 'Grow' }} />
      <Tabs.Screen name="ai-coach" options={{ title: 'AI Coach' }} />

      {/* Hidden Grow Sub-Routes (kept registered for Expo Router web/native deep links; FloatingBottomNav renders only 3 visible tabs) */}
      <Tabs.Screen name="nutrition" options={{ title: 'Nutrition', tabBarItemStyle: { display: 'none' } }} />
      <Tabs.Screen name="sleep" options={{ title: 'Sleep', tabBarItemStyle: { display: 'none' } }} />
      <Tabs.Screen name="hydration" options={{ title: 'Hydration', tabBarItemStyle: { display: 'none' } }} />
      <Tabs.Screen name="todos" options={{ title: 'To-Do', tabBarItemStyle: { display: 'none' } }} />

      {/* Canonical Hidden Profile Route (preserves /(tabs)/profile deep links) */}
      <Tabs.Screen name="profile" options={{ title: 'Profile', tabBarItemStyle: { display: 'none' } }} />
    </Tabs>
  );
}
