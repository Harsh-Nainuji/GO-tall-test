import React, { useEffect, useState } from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Line, Path, Rect } from 'react-native-svg';
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  useReducedMotion,
} from 'react-native-reanimated';
import { useRouter } from 'expo-router';

import { useAppStore } from '../lib/store';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { useSafeLayout } from '../hooks/useSafeLayout';
import { CLINICAL_EASE, haptics } from '../lib/animations';
import { skyColors, skyFonts } from '../lib/theme';
import {
  DropletGlyphIcon,
  ForkKnifeGlyphIcon,
  MoonGlyphIcon,
  SparkleCoachIcon,
  TrophyGlyphIcon,
} from '../components/sky/TallgramIcons';
import AuthModal from '../components/AuthModal';
import MultilingualWelcomeSplash from '../components/MultilingualWelcomeSplash';
import AuthLoadingOverlay from '../components/AuthLoadingOverlay';

function TallgrameBrandMark({ size = 56 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100" fill="none">
      <Rect x={14} y={18} width={64} height={16} rx={4} fill="#041E3A" />
      <Line x1={34} y1={18} x2={34} y2={34} stroke="#FFFFFF" strokeWidth={3.5} />
      <Line x1={60} y1={18} x2={60} y2={34} stroke="#FFFFFF" strokeWidth={3.5} />
      <Rect x={38} y={36} width={16} height={50} rx={4} fill="#041E3A" />
      <Line x1={38} y1={53} x2={54} y2={53} stroke="#FFFFFF" strokeWidth={3.5} />
      <Line x1={38} y1={70} x2={54} y2={70} stroke="#FFFFFF" strokeWidth={3.5} />
      <Path d="M78 20C84 13 92 11 94 12C92 17 86 22 78 24Z" fill="#041E3A" />
      <Path d="M54 58C60 52 67 50 69 51C67 55 61 59 54 61Z" fill="#041E3A" />
    </Svg>
  );
}

export default function WelcomeScreen() {
  const router = useRouter();
  const safeLayout = useSafeLayout();
  const reduceMotion = useReducedMotion();

  const user = useAppStore((state) => state.user);
  const isPremium = useAppStore((state) => state.isPremium);
  const [showSplash, setShowSplash] = useState(true);
  const [destinationRoute, setDestinationRoute] = useState<string | null>(null);
  const [isCheckingSession, setIsCheckingSession] = useState(true);
  const [isAuthModalVisible, setIsAuthModalVisible] = useState(false);

  // Preserve persistent session check & auto-hydration
  useEffect(() => {
    let isMounted = true;
    const withTimeout = <T,>(promise: Promise<T>, ms: number): Promise<T> =>
      new Promise<T>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('timeout')), ms);
        promise.then(
          (val) => {
            clearTimeout(timer);
            resolve(val);
          },
          (err) => {
            clearTimeout(timer);
            reject(err);
          }
        );
      });

    const checkExistingAccount = async () => {
      const state = useAppStore.getState();
      const hasLocalAccount = Boolean(
        state.user?.isLoggedIn && (state.user?.email || state.user?.id)
      );

      if (hasLocalAccount) {
        if (state.user?.id) {
          await withTimeout(useAppStore.getState().hydrateUserData(state.user.id), 10000).catch(
            () => { }
          );
        }
        if (isMounted) {
          setDestinationRoute('/(tabs)/home');
          setIsCheckingSession(false);
        }
        return;
      }

      if (isSupabaseConfigured()) {
        try {
          const { data } = await withTimeout(supabase.auth.getSession(), 8000);
          if (data?.session?.user && isMounted) {
            const uid = data.session.user.id;
            useAppStore.getState().setUser({
              id: uid,
              email: data.session.user.email || '',
              name:
                data.session.user.user_metadata?.display_name ||
                data.session.user.email?.split('@')[0] ||
                'User',
              provider: 'supabase',
              isLoggedIn: true,
            });
            await withTimeout(useAppStore.getState().hydrateUserData(uid), 10000).catch(() => { });
            if (isMounted) {
              setDestinationRoute('/(tabs)/home');
              setIsCheckingSession(false);
            }
            return;
          }
        } catch { }
      }

      const unsubscribe = useAppStore.persist.onFinishHydration(async (hydrated) => {
        const hasHydratedAccount = Boolean(
          hydrated.user?.isLoggedIn && (hydrated.user?.email || hydrated.user?.id)
        );
        if (hasHydratedAccount && hydrated.user?.id) {
          await withTimeout(useAppStore.getState().hydrateUserData(hydrated.user.id), 10000).catch(
            () => { }
          );
        }
        if (isMounted) {
          setDestinationRoute(hasHydratedAccount ? '/(tabs)/home' : '/welcome');
          setIsCheckingSession(false);
        }
      });

      const timer = setTimeout(() => {
        if (isMounted) {
          setIsCheckingSession(false);
          setDestinationRoute((prev) => prev || '/welcome');
        }
      }, 2500);

      return () => {
        clearTimeout(timer);
        unsubscribe();
      };
    };

    checkExistingAccount();
    return () => {
      isMounted = false;
    };
  }, [user?.id, isPremium]);

  useEffect(() => {
    if (!showSplash && !isCheckingSession && destinationRoute === '/(tabs)/home') {
      router.replace('/(tabs)/home');
    }
  }, [showSplash, isCheckingSession, destinationRoute, router]);

  const handleSplashFinish = () => {
    setShowSplash(false);
    if (!isCheckingSession && destinationRoute === '/(tabs)/home') {
      router.replace('/(tabs)/home');
    }
  };

  if (showSplash) {
    return <MultilingualWelcomeSplash onFinish={handleSplashFinish} />;
  }

  if (isCheckingSession && destinationRoute === null) {
    return (
      <AuthLoadingOverlay
        visible={true}
        subtitle="Restoring your Tallgrame profile..."
      />
    );
  }

  const tileWidth = Math.min(148, Math.max(122, Math.round(safeLayout.width * 0.36)));
  const tileHeight = Math.round(tileWidth * 1.05);
  const collageHeight = Math.min(460, Math.round(safeLayout.height * 0.54));

  return (
    <View style={styles.root}>
      <StatusBar style="dark" />

      {/* Top Tilted Bento Collage — exact welcome.html */}
      <Animated.View
        entering={reduceMotion ? undefined : FadeIn.duration(520).easing(CLINICAL_EASE)}
        style={[styles.collageWrap, { height: collageHeight }]}
      >
        <View style={styles.collageGrid}>
          {/* Row 1 */}
          <View style={styles.collageRow}>
            <View style={[styles.tile, styles.tileTint, { width: tileWidth, height: tileHeight }]}>
              <DropletGlyphIcon size={32} color={skyColors.primaryBlue} />
              <Text style={[styles.tileLabel, { color: skyColors.primaryBlue }]}>Hydration</Text>
            </View>

            <LinearGradient
              colors={['#2B9BF7', '#158DF2']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={[styles.tile, styles.tileNoBorder, { width: tileWidth, height: tileHeight }]}
            >
              <Text style={[styles.tileMetric, { color: '#FFFFFF' }]}>5'11"</Text>
              <Text style={[styles.tileLabel, { color: 'rgba(255,255,255,0.88)' }]}>Projected</Text>
            </LinearGradient>

            <View style={[styles.tile, styles.tileWhite, { width: tileWidth, height: tileHeight }]}>
              <MoonGlyphIcon size={30} color={skyColors.primaryBlue} />
              <Text style={[styles.tileLabel, { color: skyColors.textNavy }]}>8h 40m</Text>
            </View>
          </View>

          {/* Row 2 */}
          <View style={styles.collageRow}>
            <View style={[styles.tile, styles.tileNavy, { width: tileWidth, height: tileHeight }]}>
              <TrophyGlyphIcon size={30} color="#FFFFFF" />
              <Text style={[styles.tileLabel, { color: 'rgba(255,255,255,0.9)' }]}>6-Week Plan</Text>
            </View>

            <View style={[styles.tile, styles.tileWhite, { width: tileWidth, height: tileHeight }]}>
              <TallgrameBrandMark size={64} />
            </View>

            <View style={[styles.tile, styles.tileTint, { width: tileWidth, height: tileHeight }]}>
              <SparkleCoachIcon size={30} color={skyColors.primaryBlue} />
              <Text style={[styles.tileLabel, { color: skyColors.primaryBlue }]}>AI Coach</Text>
            </View>
          </View>

          {/* Row 3 */}
          <View style={styles.collageRow}>
            <View style={[styles.tile, styles.tileWhite, { width: tileWidth, height: tileHeight }]}>
              <Text style={[styles.tileMetric, { color: skyColors.primaryBlue }]}>87%</Text>
              <Text style={[styles.tileLabel, { color: skyColors.textNavy }]}>Accuracy</Text>
            </View>

            <LinearGradient
              colors={['#2B9BF7', '#158DF2']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={[styles.tile, styles.tileNoBorder, { width: tileWidth, height: tileHeight }]}
            >
              <ForkKnifeGlyphIcon size={30} color="#FFFFFF" />
              <Text style={[styles.tileLabel, { color: 'rgba(255,255,255,0.9)' }]}>Nutrition</Text>
            </LinearGradient>

            <View style={[styles.tile, styles.tileWhite, { width: tileWidth, height: tileHeight }]}>
              <Text style={[styles.tileLabel, { color: skyColors.textSecondary }]}>Daily Habits</Text>
            </View>
          </View>
        </View>

        {/* Smooth Ice-White Fade Overlay */}
        <LinearGradient
          colors={[
            'rgba(243, 248, 255, 0)',
            'rgba(243, 248, 255, 0.88)',
            '#F3F8FF',
          ]}
          locations={[0.42, 0.78, 0.96]}
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
        />
      </Animated.View>

      {/* Bottom Copy & CTA — Safe Area Protected */}
      <SafeAreaView
        edges={['bottom', 'left', 'right']}
        style={[
          styles.bottomStage,
          { paddingBottom: Math.max(safeLayout.bottomInset, 22) + 10 },
        ]}
      >
        <Animated.Text
          entering={reduceMotion ? undefined : FadeInDown.delay(80).duration(420).easing(CLINICAL_EASE)}
          style={styles.welcomeTitle}
          maxFontSizeMultiplier={1.15}
        >
          {'Welcome to\nTallgrame'}
        </Animated.Text>

        <Animated.Text
          entering={reduceMotion ? undefined : FadeInDown.delay(150).duration(400).easing(CLINICAL_EASE)}
          style={styles.welcomeSub}
        >
          Stand taller with confidence—build daily habits that unlock your true potential.
        </Animated.Text>

        <Animated.View
          entering={reduceMotion ? undefined : FadeInDown.delay(220).duration(380).easing(CLINICAL_EASE)}
          style={styles.ctaWrap}
        >
          <Pressable
            onPress={() => {
              haptics.ctaPress();
              router.push('/(onboarding)/quiz');
            }}
            accessibilityRole="button"
            accessibilityLabel="Get Started"
            style={({ pressed }) => [styles.ctaShadow, pressed && styles.pressed]}
          >
            <LinearGradient
              colors={['#2B9BF7', '#158DF2']}
              start={{ x: 0.5, y: 0 }}
              end={{ x: 0.5, y: 1 }}
              style={styles.ctaPill}
            >
              <Text style={styles.ctaText} maxFontSizeMultiplier={1.2}>
                Get Started
              </Text>
            </LinearGradient>
          </Pressable>

          <TouchableOpacity
            activeOpacity={0.75}
            onPress={() => {
              haptics.selection();
              setIsAuthModalVisible(true);
            }}
            style={styles.signInBtn}
            accessibilityRole="button"
            accessibilityLabel="Sign in to existing account"
          >
            <Text style={styles.signInText}>
              Already have an account?{' '}
              <Text style={styles.signInAccent}>Sign In</Text>
            </Text>
          </TouchableOpacity>
        </Animated.View>
      </SafeAreaView>

      <AuthModal
        visible={isAuthModalVisible}
        onClose={() => setIsAuthModalVisible(false)}
        onSuccess={() => {
          setIsAuthModalVisible(false);
          router.replace('/(tabs)/home');
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: skyColors.bgApp,
    justifyContent: 'space-between',
  },
  collageWrap: {
    width: '100%',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -24,
  },
  collageGrid: {
    gap: 14,
    transform: [{ rotate: '-18deg' }, { translateX: -6 }, { translateY: -8 }],
  },
  collageRow: {
    flexDirection: 'row',
    gap: 14,
  },
  tile: {
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    padding: 16,
    ...Platform.select({
      ios: {
        shadowColor: '#041E3A',
        shadowOffset: { width: 0, height: 14 },
        shadowOpacity: 0.07,
        shadowRadius: 36,
      },
      android: {
        elevation: 3,
      },
      default: {},
    }),
  },
  tileWhite: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(4, 30, 58, 0.06)',
  },
  tileTint: {
    backgroundColor: skyColors.surfaceTint,
    borderWidth: 1,
    borderColor: 'rgba(4, 30, 58, 0.05)',
  },
  tileNavy: {
    backgroundColor: skyColors.textNavy,
  },
  tileNoBorder: {},
  tileMetric: {
    fontFamily: skyFonts.extraBold,
    fontSize: 26,
    letterSpacing: -0.78,
    fontVariant: ['tabular-nums'],
  },
  tileLabel: {
    fontFamily: skyFonts.bold,
    fontSize: 12,
  },
  bottomStage: {
    paddingHorizontal: 24,
    alignItems: 'center',
  },
  welcomeTitle: {
    fontFamily: skyFonts.extraBold,
    fontSize: 36,
    color: skyColors.textNavy,
    letterSpacing: -1.08,
    lineHeight: 39,
    textAlign: 'center',
    marginBottom: 14,
  },
  welcomeSub: {
    fontFamily: skyFonts.medium,
    fontSize: 14.5,
    color: skyColors.textSecondary,
    lineHeight: 22,
    textAlign: 'center',
    maxWidth: 290,
    marginBottom: 26,
  },
  ctaWrap: {
    width: '100%',
    gap: 12,
  },
  ctaShadow: {
    borderRadius: 999,
    ...Platform.select({
      ios: {
        shadowColor: '#158DF2',
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.28,
        shadowRadius: 24,
      },
      android: {
        elevation: 5,
      },
      default: {},
    }),
  },
  ctaPill: {
    width: '100%',
    borderRadius: 999,
    paddingVertical: 17,
    paddingHorizontal: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaText: {
    fontFamily: skyFonts.bold,
    fontSize: 16,
    color: '#FFFFFF',
  },
  pressed: {
    transform: [{ scale: 0.98 }],
    opacity: 0.94,
  },
  signInBtn: {
    alignItems: 'center',
    paddingVertical: 6,
  },
  signInText: {
    fontFamily: skyFonts.medium,
    fontSize: 13.5,
    color: skyColors.textSecondary,
  },
  signInAccent: {
    fontFamily: skyFonts.bold,
    color: skyColors.primaryBlue,
  },
});
