import React, { useEffect, useMemo, useState } from 'react';
import {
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
import Svg, {
  Circle,
  Defs,
  G,
  Line,
  LinearGradient as SvgLinearGradient,
  Path,
  Stop,
} from 'react-native-svg';
import Animated, {
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import { useRouter } from 'expo-router';

import { useAppStore, CLINICAL_STRETCHES, StretchExercise } from '../../lib/store';
import { useWaterStore } from '../../store/waterStore';
import { resolveDayWorkoutSession } from '../../lib/stretch-schedule';
import { calculateTarget, cmToFtIn } from '../../lib/growth-calc';
import { getLocalTodayDateStr } from '../../lib/dates';
import { choreography, haptics } from '../../lib/animations';
import { skyColors, skyFonts } from '../../lib/theme';

import {
  AnimatedNumber,
  AnimatedSegmentedGauge,
  AnimatedTrajectoryChart,
  SpringPressable,
} from '../../components/sky/ReactiveCharts';
import SkyCard from '../../components/sky/SkyCard';
import SkyRadialGlow from '../../components/sky/SkyRadialGlow';
import {
  ArrowRightIcon,
  DropletGlyphIcon,
  FlagIcon,
  ForkKnifeGlyphIcon,
  GearIcon,
  GradCapIcon,
  LockIcon,
  MoonGlyphIcon,
  ProfileIcon,
  TrophyGlyphIcon,
} from '../../components/sky/TallgramIcons';
import { useSafeLayout } from '../../hooks/useSafeLayout';
import BadgeModal from '../../components/BadgeModal';
import AppSpotlightTour from '../../components/AppSpotlightTour';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

function formatSleepDuration(hours: number): string {
  if (!hours || hours <= 0) return '0h 0m';
  const totalMinutes = Math.round(hours * 60);
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${h}h ${m}m`;
}

function formatNumber(n: number): string {
  return Math.round(n).toLocaleString('en-US');
}

function AnimatedStatBar({
  pct,
  emptyLabel,
  delayMs,
  reduceMotion,
}: {
  pct: number;
  emptyLabel: string;
  delayMs: number;
  reduceMotion: boolean;
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(pct)));
  const fillVal = useSharedValue(reduceMotion ? clamped : 0);

  useEffect(() => {
    if (reduceMotion) {
      fillVal.value = clamped;
    } else {
      fillVal.value = withDelay(
        delayMs,
        withTiming(clamped, {
          duration: choreography.barFillDuration,
          easing: choreography.ease,
        })
      );
    }
  }, [clamped, delayMs, reduceMotion, fillVal]);

  const fillStyle = useAnimatedStyle(() => ({
    width: `${Math.max(clamped > 0 ? 18 : 0, fillVal.value)}%`,
  }));

  return (
    <View style={styles.barTrack}>
      {clamped > 0 ? (
        <Animated.View style={[styles.barFillWrap, fillStyle]}>
          <LinearGradient
            colors={['#158DF2', '#3EA4FA']}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={styles.barFillGradient}
          >
            <Text style={styles.barFillText} maxFontSizeMultiplier={1.2}>
              {clamped}%
            </Text>
          </LinearGradient>
        </Animated.View>
      ) : (
        <Text style={styles.barEmptyText} maxFontSizeMultiplier={1.2}>
          {emptyLabel}
        </Text>
      )}
    </View>
  );
}

export default function HomeScreen() {
  const router = useRouter();
  const reduceMotion = useReducedMotion();
  const safeLayout = useSafeLayout();

  const quizData = useAppStore((s) => s.quizData);
  const streakDays = useAppStore((s) => s.streakDays);
  const completedStretches = useAppStore((s) => s.completedStretches);
  const meals = useAppStore((s) => s.meals);
  const sleepLogs = useAppStore((s) => s.sleepLogs);
  const sleepTargetHours = useAppStore((s) => s.sleepTargetHours);
  const newlyUnlockedBadge = useAppStore((s) => s.newlyUnlockedBadge);
  const clearNewlyUnlockedBadge = useAppStore((s) => s.clearNewlyUnlockedBadge);
  const liveCatalogStretches = useAppStore((s) => s.liveCatalogStretches);
  const weeklyPlan = useAppStore((s) => s.weeklyPlan);
  const activePlanDay = useAppStore((s) => s.activePlanDay);
  const hasSeenAppTour = useAppStore((s) => s.hasSeenAppTour);
  const setHasSeenAppTour = useAppStore((s) => s.setHasSeenAppTour);
  const user = useAppStore((s) => s.user);
  const hasHydrated = useAppStore((s) => s.hasHydrated);

  const loadWaterToday = useWaterStore((s) => s.loadToday);
  const todayWaterLogs = useWaterStore((s) => s.todayLogs);
  const waterGoal = useWaterStore((s) => s.goal) || 2500;

  const [isTourOpen, setIsTourOpen] = useState(false);

  // Protected route guard (unchanged)
  useEffect(() => {
    const isLoggedIn = Boolean(user?.isLoggedIn && (user?.id || user?.email));
    if (hasHydrated && !isLoggedIn) {
      router.replace('/');
    }
  }, [hasHydrated, user?.isLoggedIn, user?.email, user?.id, router]);

  // Refresh live cloud data on mount (unchanged)
  useEffect(() => {
    useAppStore.getState().fetchLiveContent().catch(() => { });
    loadWaterToday().catch(() => { });
  }, [loadWaterToday]);

  // Auto-launch spotlight tour on first visit after onboarding
  useEffect(() => {
    if (!hasSeenAppTour) {
      const timer = setTimeout(() => setIsTourOpen(true), 700);
      return () => clearTimeout(timer);
    }
  }, [hasSeenAppTour]);

  const safeData = quizData || {
    gender: 'male' as const,
    age: 17,
    ethnicity: 'Global Population Standard',
    currentHeight: 172.4,
    fatherHeight: 178.0,
    motherHeight: 164.5,
    growthRate: '2 – 5 cm / year',
    shoeSize: 9,
    sleepHours: '8 – 10 hours',
    dietType: 'High protein balanced',
    smokeDrink: 'No, never',
    sittingHours: '4 – 8 hrs',
    motivation: 'Maximize my genetic height potential',
    dreamHeight: 182,
    activityLevel: 'Moderate Active',
  };

  const result = useMemo(() => calculateTarget(safeData), [safeData]);
  const projectedHeightCm = result?.target || safeData.currentHeight + 6.2;
  const projectedFtIn = cmToFtIn(projectedHeightCm).replace(/\s+/g, '');

  // Accuracy & Goal Progress derived from existing profile data
  const accuracyPct = useMemo(() => {
    let score = 62;
    if (quizData?.fatherHeight && quizData?.motherHeight) score += 15;
    if (quizData?.age) score += 5;
    if (quizData?.shoeSize) score += 5;
    return Math.min(95, score);
  }, [quizData]);

  const goalPct = useMemo(() => {
    const startBaseline = Math.max(100, projectedHeightCm - 18);
    const ratio = (safeData.currentHeight - startBaseline) / Math.max(1, projectedHeightCm - startBaseline);
    return Math.max(10, Math.min(99, Math.round(ratio * 100)));
  }, [safeData.currentHeight, projectedHeightCm]);

  // Days until weekly height update (7-day rolling cycle)
  const dayOfWeek = new Date().getDay();
  const daysRemaining = Math.max(1, 7 - (dayOfWeek === 0 ? 6 : dayOfWeek));

  // Real daily statistics
  const todayStr = getLocalTodayDateStr();
  const todayMeals = useMemo(
    () => meals.filter((m) => m.date === todayStr || (!m.date && Boolean(m.time))),
    [meals, todayStr]
  );
  const mealsCount = todayMeals.length;
  const nutritionPct = Math.min(100, Math.round((mealsCount / 2) * 100));

  const sleepTarget = sleepTargetHours || 8;
  const latestSleepHours = sleepLogs.length > 0 ? sleepLogs[sleepLogs.length - 1].hours : 0;
  const sleepPct =
    sleepTarget > 0 && latestSleepHours > 0
      ? Math.min(100, Math.round((latestSleepHours / sleepTarget) * 100))
      : 0;

  const fallbackPool: StretchExercise[] =
    liveCatalogStretches && liveCatalogStretches.length > 0
      ? liveCatalogStretches
      : CLINICAL_STRETCHES;
  const homeDaySession = resolveDayWorkoutSession(weeklyPlan, activePlanDay, fallbackPool);
  const dailyRoutinePool =
    homeDaySession.exercises.length > 0 ? homeDaySession.exercises : fallbackPool;
  const stretchDone = completedStretches.length;
  const stretchTotal = Math.max(1, dailyRoutinePool.length);
  const stretchPct = Math.min(100, Math.round((stretchDone / stretchTotal) * 100));

  const waterTotalMl = todayWaterLogs.reduce((sum, l) => sum + (l.amount_ml || 0), 0);
  const waterPct = waterGoal > 0 ? Math.min(100, Math.round((waterTotalMl / waterGoal) * 100)) : 0;

  // 8-Segment SVG Gauge animation (circumference = 515.22, 8 slots = 64.4px each: 45 dash + 19.4 gap)
  const activeSegments = Math.max(1, Math.min(8, Math.round((accuracyPct / 100) * 8)));
  const activeDashPattern = useMemo(() => {
    const parts: string[] = [];
    for (let i = 0; i < activeSegments; i++) {
      parts.push('45', '19.4');
    }
    parts.push('520');
    return parts.join(' ');
  }, [activeSegments]);

  const gaugeOpacity = useSharedValue(reduceMotion ? 1 : 0);
  useEffect(() => {
    gaugeOpacity.value = reduceMotion
      ? 1
      : withDelay(180, withTiming(1, { duration: choreography.ringSweepDuration, easing: choreography.ease }));
  }, [reduceMotion, gaugeOpacity]);

  const animatedGaugeProps = useAnimatedProps(() => ({
    opacity: gaugeOpacity.value,
  }));

  const navigateWithHaptic = (path: string) => {
    haptics.ctaPress();
    router.push(path as any);
  };

  const statItems = [
    {
      key: 'sleep',
      title: 'Sleep',
      delta: sleepPct > 0 ? `+${Math.min(10, Math.round(sleepPct / 20))}%` : '+0%',
      subtitle: `Hours Slept: ${formatSleepDuration(latestSleepHours)}`,
      pct: sleepPct,
      emptyLabel: 'Log tonight’s sleep to start',
      route: '/(tabs)/sleep',
      Glyph: MoonGlyphIcon,
      accessibilityLabel: 'Open Sleep',
    },
    {
      key: 'nutrition',
      title: 'Nutrition',
      delta: mealsCount > 0 ? `+${Math.min(10, mealsCount)}%` : '+0%',
      subtitle: `Meals Logged: ${mealsCount}`,
      pct: nutritionPct,
      emptyLabel: 'Log a meal to start',
      route: '/(tabs)/nutrition',
      Glyph: ForkKnifeGlyphIcon,
      accessibilityLabel: 'Open Nutrition',
    },
    {
      key: 'stretches',
      title: 'Stretches',
      delta: stretchDone > 0 ? `+${Math.min(10, stretchDone)}%` : '+0%',
      subtitle: `Exercises Completed: ${stretchDone}`,
      pct: stretchPct,
      emptyLabel: 'Complete a stretch to start',
      route: '/(tabs)/stretches',
      Glyph: TrophyGlyphIcon,
      accessibilityLabel: 'Open Stretches',
    },
    {
      key: 'hydration',
      title: 'Hydration',
      delta: waterPct >= 50 ? `+${Math.min(5, Math.round(waterPct / 25))}%` : '+0%',
      subtitle: `Water Intake: ${formatNumber(waterTotalMl)} / ${formatNumber(waterGoal)} ml`,
      pct: waterPct,
      emptyLabel: 'Log water to start',
      route: '/(tabs)/hydration',
      Glyph: DropletGlyphIcon,
      accessibilityLabel: 'Open Hydration',
    },
  ] as const;

  return (
    <View style={styles.root}>
      <StatusBar style="dark" />
      <SafeAreaView edges={['top', 'left', 'right']} style={styles.safeArea}>
        {/* Top Header — matches index.html .top-bar */}
        <Animated.View
          entering={reduceMotion ? undefined : choreography.header()}
          style={styles.topBar}
        >
          <TouchableOpacity
            activeOpacity={0.8}
            onPress={() => navigateWithHaptic('/(tabs)/profile')}
            accessibilityRole="button"
            accessibilityLabel="Profile"
            style={styles.headerBtn}
          >
            <ProfileIcon size={20} color={skyColors.textNavy} />
          </TouchableOpacity>

          <Text style={styles.brandName} maxFontSizeMultiplier={1.2}>
            Tallgrame
          </Text>

          <TouchableOpacity
            activeOpacity={0.8}
            onPress={() => navigateWithHaptic('/settings')}
            accessibilityRole="button"
            accessibilityLabel="Settings"
            style={styles.headerBtn}
          >
            <GearIcon size={20} color={skyColors.textNavy} />
          </TouchableOpacity>
        </Animated.View>

        <ScrollView
          contentContainerStyle={[
            styles.content,
            {
              paddingHorizontal: safeLayout.horizontalPadding,
              paddingBottom: safeLayout.scrollBottomPadding,
            },
          ]}
          showsVerticalScrollIndicator={false}
        >
          {/* Hero Projected Height Card — exact index.html .hero-card */}
          <Animated.View entering={reduceMotion ? undefined : choreography.hero()}>
            <SkyCard
              radius={28}
              paddingTop={22}
              paddingHorizontal={20}
              paddingBottom={20}
              innerStyle={styles.heroInner}
            >
              <SkyRadialGlow opacity={0.13} heightRatio={0.7} borderRadius={28} />

              <Text style={styles.heroKicker}>Height update in</Text>

              <View style={styles.updatePill}>
                <LockIcon size={12} color={skyColors.primaryBlue} />
                <Text style={styles.updatePillText}>
                  {daysRemaining} {daysRemaining === 1 ? 'day' : 'days'} remaining
                </Text>
              </View>

              {/* Live Reactive 8-Segment Circular Gauge */}
              <AnimatedSegmentedGauge activeSegments={activeSegments} size={204}>
                <Text style={styles.gaugeLabel}>Projected Height</Text>
                <Text style={styles.gaugeHeight} maxFontSizeMultiplier={1.15}>
                  {projectedFtIn}
                </Text>
                <View style={styles.accuracyRow}>
                  <Text style={styles.accuracyLabel}>Accuracy</Text>
                  <AnimatedNumber
                    value={accuracyPct}
                    suffix="%"
                    duration={780}
                    style={styles.accuracyVal}
                  />
                </View>
              </AnimatedSegmentedGauge>

              <Text style={styles.disclaimerText}>
                Estimated projection • Not a medical diagnosis
              </Text>
            </SkyCard>
          </Animated.View>

          {/* Primary Action CTA Pill — exact index.html .cta-pill */}
          <Animated.View entering={reduceMotion ? undefined : choreography.cta()}>
            <Pressable
              onPress={() => {
                haptics.ctaPress();
                setIsTourOpen(true);
              }}
              accessibilityRole="button"
              accessibilityLabel="How Do I Use The App?"
              style={({ pressed }) => [
                styles.ctaShadowHost,
                pressed && styles.pressedScale,
              ]}
            >
              <LinearGradient
                colors={['#2B9BF7', '#158DF2']}
                start={{ x: 0.5, y: 0 }}
                end={{ x: 0.5, y: 1 }}
                style={styles.ctaPill}
              >
                <GradCapIcon size={18} color="#FFFFFF" />
                <Text style={styles.ctaText} maxFontSizeMultiplier={1.2}>
                  How Do I Use The App?
                </Text>
              </LinearGradient>
            </Pressable>
          </Animated.View>

          {/* Projected Height Graph Section */}
          <Animated.View
            entering={reduceMotion ? undefined : choreography.sectionHeader(0)}
            style={styles.secHead}
          >
            <Text style={styles.secTitle}>Projected Height</Text>
            <View style={styles.secPill}>
              <Text style={styles.secPillText}>
                <Text style={styles.secPillBold}>{goalPct}%</Text> of goal done
              </Text>
            </View>
          </Animated.View>

          <Animated.View entering={reduceMotion ? undefined : choreography.card(0)}>
            <SkyCard
              radius={26}
              paddingTop={18}
              paddingHorizontal={18}
              paddingBottom={14}
            >
              <AnimatedTrajectoryChart goalPct={goalPct} goalLabel={projectedFtIn} />
            </SkyCard>
          </Animated.View>

          {/* Statistics Section */}
          <Animated.View
            entering={reduceMotion ? undefined : choreography.sectionHeader(1)}
            style={styles.secHead}
          >
            <Text style={styles.secTitle}>Statistics</Text>
            <View style={styles.secPill}>
              <Text style={styles.secPillText}>
                <Text style={styles.secPillBold}>
                  {streakDays} {streakDays === 1 ? 'day' : 'days'}
                </Text>{' '}
                Login streak
              </Text>
            </View>
          </Animated.View>

          {/* 4 Statistic Cards — exact index.html .stat-card */}
          {statItems.map((item, idx) => {
            const Glyph = item.Glyph;
            return (
              <Animated.View
                key={item.key}
                entering={reduceMotion ? undefined : choreography.card(idx + 1)}
              >
                <SpringPressable
                  onPress={() => navigateWithHaptic(item.route)}
                  accessibilityRole="button"
                  accessibilityLabel={item.accessibilityLabel}
                  scaleTo={0.975}
                >
                  <SkyCard radius={24} padding={16} innerStyle={styles.statCardInner}>
                    <View style={styles.statHeader}>
                      <View style={styles.statInfo}>
                        <View style={styles.statGlyph}>
                          <Glyph size={26} color={skyColors.primaryBlue} />
                        </View>
                        <View>
                          <View style={styles.statTitleRow}>
                            <Text style={styles.statTitle}>{item.title}</Text>
                            <View style={styles.deltaChip}>
                              <Text style={styles.deltaChipText}>{item.delta}</Text>
                            </View>
                          </View>
                          <Text style={styles.statSub}>{item.subtitle}</Text>
                        </View>
                      </View>

                      <View style={styles.statAction}>
                        <ArrowRightIcon size={16} color={skyColors.textNavy} />
                      </View>
                    </View>

                    <AnimatedStatBar
                      pct={item.pct}
                      emptyLabel={item.emptyLabel}
                      delayMs={260 + idx * 75}
                      reduceMotion={Boolean(reduceMotion)}
                    />
                  </SkyCard>
                </SpringPressable>
              </Animated.View>
            );
          })}
        </ScrollView>
      </SafeAreaView>

      {/* Preserved Achievement Badge Modal */}
      <BadgeModal
        visible={Boolean(newlyUnlockedBadge)}
        badge={newlyUnlockedBadge}
        isUnlocked={Boolean(newlyUnlockedBadge)}
        onClose={clearNewlyUnlockedBadge}
      />

      {/* Preserved Interactive App Spotlight Tour */}
      <AppSpotlightTour
        visible={isTourOpen}
        onClose={() => {
          setIsTourOpen(false);
          setHasSeenAppTour(true);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: skyColors.bgApp,
  },
  safeArea: {
    flex: 1,
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 6,
    paddingHorizontal: 20,
    paddingBottom: 16,
  },
  headerBtn: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    ...Platform.select({
      ios: {
        borderWidth: 1,
        borderColor: 'rgba(4, 30, 58, 0.06)',
        shadowColor: '#041E3A',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.035,
        shadowRadius: 10,
      },
      android: {
        elevation: 1,
        borderWidth: 1,
        borderColor: 'rgba(4, 30, 58, 0.045)',
      },
      default: {
        borderWidth: 1,
        borderColor: 'rgba(4, 30, 58, 0.06)',
      },
    }),
  },
  brandName: {
    fontFamily: skyFonts.extraBold,
    fontSize: 22,
    letterSpacing: -0.66,
    color: skyColors.textNavy,
  },
  content: {
    paddingHorizontal: 18,
    paddingBottom: 116,
    gap: 18,
  },
  heroInner: {
    alignItems: 'center',
  },
  heroKicker: {
    fontFamily: skyFonts.semiBold,
    fontSize: 12,
    color: skyColors.textSecondary,
    marginBottom: 8,
  },
  updatePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: skyColors.surfaceTint,
    paddingVertical: 6,
    paddingHorizontal: 14,
    borderRadius: 999,
    marginBottom: 20,
  },
  updatePillText: {
    fontFamily: skyFonts.bold,
    fontSize: 12,
    color: skyColors.primaryBlue,
  },
  gaugeWrap: {
    width: 204,
    height: 204,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gaugeSvg: {
    position: 'absolute',
    top: 0,
    left: 0,
  },
  gaugeInner: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  gaugeLabel: {
    fontFamily: skyFonts.semiBold,
    fontSize: 12,
    color: skyColors.textSecondary,
    marginBottom: 2,
  },
  gaugeHeight: {
    fontFamily: skyFonts.extraBold,
    fontSize: 42,
    letterSpacing: -1.26,
    color: skyColors.textNavy,
    lineHeight: 44,
    fontVariant: ['tabular-nums'],
  },
  accuracyRow: {
    marginTop: 8,
    alignItems: 'center',
    gap: 1,
  },
  accuracyLabel: {
    fontFamily: skyFonts.semiBold,
    fontSize: 11,
    color: skyColors.textTertiary,
  },
  accuracyVal: {
    fontFamily: skyFonts.extraBold,
    fontSize: 16,
    color: skyColors.primaryBlue,
    fontVariant: ['tabular-nums'],
  },
  disclaimerText: {
    marginTop: 16,
    fontFamily: skyFonts.medium,
    fontSize: 11,
    color: skyColors.textTertiary,
  },
  ctaShadowHost: {
    borderRadius: 999,
    ...Platform.select({
      ios: {
        shadowColor: '#158DF2',
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.26,
        shadowRadius: 24,
      },
      android: {
        elevation: 4,
      },
      default: {},
    }),
  },
  ctaPill: {
    borderRadius: 999,
    paddingVertical: 16,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  ctaText: {
    fontFamily: skyFonts.bold,
    fontSize: 15,
    color: '#FFFFFF',
  },
  pressedScale: {
    transform: [{ scale: 0.98 }],
    opacity: 0.94,
  },
  pressedCard: {
    transform: [{ scale: 0.985 }],
  },
  secHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 2,
    paddingTop: 2,
  },
  secTitle: {
    fontFamily: skyFonts.extraBold,
    fontSize: 19,
    letterSpacing: -0.38,
    color: skyColors.textNavy,
  },
  secPill: {
    backgroundColor: '#FFFFFF',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 999,
    ...Platform.select({
      ios: {
        borderWidth: 1,
        borderColor: 'rgba(4, 30, 58, 0.06)',
        shadowColor: '#041E3A',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.035,
        shadowRadius: 10,
      },
      android: {
        borderWidth: 1,
        borderColor: 'rgba(4, 30, 58, 0.045)',
        elevation: 1,
      },
      default: {
        borderWidth: 1,
        borderColor: 'rgba(4, 30, 58, 0.06)',
      },
    }),
  },
  secPillText: {
    fontFamily: skyFonts.semiBold,
    fontSize: 12,
    color: skyColors.textSecondary,
  },
  secPillBold: {
    fontFamily: skyFonts.extraBold,
    color: skyColors.textNavy,
  },
  graphArea: {
    height: 170,
    width: '100%',
    position: 'relative',
  },
  goalBadge: {
    position: 'absolute',
    top: 4,
    right: 4,
    zIndex: 5,
    backgroundColor: skyColors.surfaceTint,
    borderRadius: 999,
    paddingVertical: 5,
    paddingHorizontal: 11,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  goalBadgeText: {
    fontFamily: skyFonts.bold,
    fontSize: 11,
    color: skyColors.primaryBlue,
  },
  nowBadge: {
    position: 'absolute',
    top: 64,
    left: '34%',
    transform: [{ translateX: -20 }],
    zIndex: 5,
    backgroundColor: skyColors.textNavy,
    borderRadius: 999,
    paddingVertical: 4,
    paddingHorizontal: 11,
  },
  nowBadgeText: {
    fontFamily: skyFonts.bold,
    fontSize: 11,
    color: '#FFFFFF',
  },
  statCardInner: {
    gap: 14,
  },
  statHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  statInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
    paddingRight: 8,
  },
  statGlyph: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  statTitle: {
    fontFamily: skyFonts.bold,
    fontSize: 16,
    color: skyColors.textNavy,
  },
  deltaChip: {
    backgroundColor: skyColors.surfaceTint,
    paddingVertical: 2,
    paddingHorizontal: 8,
    borderRadius: 999,
  },
  deltaChipText: {
    fontFamily: skyFonts.bold,
    fontSize: 11,
    color: skyColors.primaryBlue,
  },
  statSub: {
    fontFamily: skyFonts.medium,
    fontSize: 12.5,
    color: skyColors.textSecondary,
    marginTop: 2,
  },
  statAction: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: skyColors.bgApp,
    borderWidth: 1,
    borderColor: 'rgba(4, 30, 58, 0.06)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  barTrack: {
    height: 34,
    borderRadius: 12,
    backgroundColor: skyColors.bgApp,
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
  },
  barFillWrap: {
    height: '100%',
    borderRadius: 12,
    overflow: 'hidden',
  },
  barFillGradient: {
    flex: 1,
    justifyContent: 'center',
    paddingLeft: 14,
  },
  barFillText: {
    fontFamily: skyFonts.bold,
    fontSize: 12.5,
    color: '#FFFFFF',
    fontVariant: ['tabular-nums'],
  },
  barEmptyText: {
    width: '100%',
    textAlign: 'center',
    fontFamily: skyFonts.semiBold,
    fontSize: 12.5,
    color: skyColors.textTertiary,
  },
});
