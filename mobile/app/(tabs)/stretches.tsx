import React, { useMemo, useState } from 'react';
import {
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { Image } from 'expo-image';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { useRouter } from 'expo-router';
import { Check, ChevronLeft, ChevronRight, Lock, Play, Sparkles } from 'lucide-react-native';

import {
  useAppStore,
  CLINICAL_STRETCHES,
  StretchExercise,
} from '../../lib/store';
import { getLocalTodayDateStr } from '../../lib/dates';
import { resolveDayWorkoutSession } from '../../lib/stretch-schedule';
import { resolvePlanEntitlements } from '../../lib/entitlements';
import { useSafeLayout } from '../../hooks/useSafeLayout';
import { choreography, haptics } from '../../lib/animations';
import { skyColors, skyFonts } from '../../lib/theme';

import GrowSubNav from '../../components/ui/GrowSubNav';
import WeeklyDayStrip, { DayStripItem } from '../../components/ui/WeeklyDayStrip';
import SkyCard from '../../components/sky/SkyCard';
import { TrophyGlyphIcon } from '../../components/sky/TallgramIcons';
import StretchTimerModal from '../../components/StretchTimerModal';
import BadgeModal from '../../components/BadgeModal';
import HealthDisclaimerModal from '../../components/HealthDisclaimerModal';

function buildWeekDays(): Array<DayStripItem & { fullDayName: string; dateStr: string }> {
  const now = new Date();
  const dow = now.getDay();
  const distToMon = dow === 0 ? -6 : 1 - dow;
  const mon = new Date(now);
  mon.setDate(now.getDate() + distToMon);
  const short = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];
  const full = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

  return short.map((s, idx) => {
    const d = new Date(mon);
    d.setDate(mon.getDate() + idx);
    return {
      key: full[idx],
      fullDayName: full[idx],
      shortDay: s,
      dayNumber: String(d.getDate()).padStart(2, '0'),
      dateStr: getLocalTodayDateStr(d),
    };
  });
}

export default function StretchesScreen() {
  const router = useRouter();
  const safeLayout = useSafeLayout();
  const reduceMotion = useReducedMotion();

  const completedStretches = useAppStore((s) => s.completedStretches);
  const completedStretchesByDate = useAppStore((s) => s.completedStretchesByDate) || {};
  const toggleStretch = useAppStore((s) => s.toggleStretch);
  const liveCatalogStretches = useAppStore((s) => s.liveCatalogStretches);
  const weeklyPlan = useAppStore((s) => s.weeklyPlan);
  const activePlanDay = useAppStore((s) => s.activePlanDay);
  const setActivePlanDay = useAppStore((s) => s.setActivePlanDay);
  const selectedViewingWeek = useAppStore((s) => s.selectedViewingWeek) || 1;
  const setSelectedViewingWeek = useAppStore((s) => s.setSelectedViewingWeek);
  const currentProgramWeek = useAppStore((s) => s.currentProgramWeek) || 1;
  const advanceToNextWeek = useAppStore((s) => s.advanceToNextWeek);
  const totalProgramWeeks = useAppStore((s) => s.totalProgramWeeks) || 6;
  const multiWeekPlan = useAppStore((s) => s.multiWeekPlan);
  const isPremium = useAppStore((s) => s.isPremium);
  const activePlanId = useAppStore((s) => s.activePlanId);
  const subscriptionTier = useAppStore((s) => s.subscriptionTier);
  const liveCatalogPlans = useAppStore((s) => s.liveCatalogPlans);
  const hasAcceptedHealthDisclaimer = useAppStore((s) => s.hasAcceptedHealthDisclaimer);
  const setHasAcceptedHealthDisclaimer = useAppStore((s) => s.setHasAcceptedHealthDisclaimer);
  const newlyUnlockedBadge = useAppStore((s) => s.newlyUnlockedBadge);
  const clearNewlyUnlockedBadge = useAppStore((s) => s.clearNewlyUnlockedBadge);

  const [selectedExercise, setSelectedExercise] = useState<StretchExercise | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const entitlements = useMemo(
    () => resolvePlanEntitlements(activePlanId, isPremium, subscriptionTier, liveCatalogPlans),
    [activePlanId, isPremium, subscriptionTier, liveCatalogPlans]
  );

  const weekDays = useMemo(() => buildWeekDays(), []);
  const activeDayItem =
    weekDays.find((d) => d.key === activePlanDay) || weekDays[new Date().getDay() === 0 ? 6 : new Date().getDay() - 1];

  const isPlanLocked = selectedViewingWeek > entitlements.maxProgramWeeks;
  const isProgressLocked = !isPlanLocked && selectedViewingWeek > currentProgramWeek;
  const isWeekLocked = isPlanLocked || isProgressLocked;

  const fallbackPool: StretchExercise[] =
    liveCatalogStretches && liveCatalogStretches.length > 0
      ? liveCatalogStretches
      : CLINICAL_STRETCHES;

  const rawWeekEntry = multiWeekPlan ? (multiWeekPlan[selectedViewingWeek] as any) : null;
  const activeWeekPlan = rawWeekEntry?.plan || rawWeekEntry?.days || weeklyPlan;

  const daySession = useMemo(
    () => resolveDayWorkoutSession(activeWeekPlan, activeDayItem?.fullDayName || 'Monday', fallbackPool),
    [activeWeekPlan, activeDayItem?.fullDayName, fallbackPool]
  );

  const exercises: StretchExercise[] =
    daySession.exercises.length > 0 ? daySession.exercises : fallbackPool.slice(0, 6);

  const dateCompletedIds = completedStretchesByDate[activeDayItem?.dateStr] || completedStretches;
  const doneCount = exercises.filter((ex) => dateCompletedIds.includes(Number(ex.id))).length;
  const totalCount = Math.max(1, exercises.length);
  const weekTotalTasks = Math.max(totalCount, totalCount * 7);
  const weekDoneTasks = Object.values(completedStretchesByDate).reduce(
    (sum, ids) => sum + (Array.isArray(ids) ? ids.length : 0),
    doneCount
  );
  const weekPct = Math.min(100, Math.round((Math.min(weekDoneTasks, weekTotalTasks) / weekTotalTasks) * 100));

  const dayStripData: DayStripItem[] = weekDays.map((d) => ({
    key: d.key,
    shortDay: d.shortDay,
    dayNumber: d.dayNumber,
    completed: (completedStretchesByDate[d.dateStr] || []).length > 0,
  }));

  const handleRefresh = async () => {
    setRefreshing(true);
    await useAppStore.getState().fetchLiveContent().catch(() => { });
    setRefreshing(false);
  };

  const handleStartTraining = () => {
    if (isPlanLocked) {
      haptics.warning();
      router.push('/membership');
      return;
    }
    if (isProgressLocked) {
      haptics.warning();
      setSelectedViewingWeek(currentProgramWeek);
      return;
    }
    haptics.ctaPress();
    const firstIncomplete =
      exercises.find((ex) => !dateCompletedIds.includes(Number(ex.id))) || exercises[0];
    if (firstIncomplete) setSelectedExercise(firstIncomplete);
  };

  return (
    <View style={styles.root}>
      <StatusBar style="dark" />
      <SafeAreaView edges={['top', 'left', 'right']} style={styles.safe}>
        <GrowSubNav
          activeTab="stretches"
          proLockedTabs={{
            nutrition: !entitlements.canAccessClinicalNutrition,
            sleep: !entitlements.canAccessSomatotropinSleepSync,
          }}
        />

        <ScrollView
          contentContainerStyle={[
            styles.content,
            {
              paddingHorizontal: safeLayout.horizontalPadding,
              paddingBottom: safeLayout.scrollBottomPadding,
            },
          ]}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleRefresh}
              tintColor={skyColors.primaryBlue}
            />
          }
        >
          {/* Main Program Card — exact grow.html .program-card */}
          <Animated.View entering={reduceMotion ? undefined : choreography.hero()}>
            <SkyCard radius={28} paddingHorizontal={18} paddingTop={20} paddingBottom={20} innerStyle={styles.programInner}>
              {/* Level Row */}
              <View style={styles.levelRow}>
                <View style={styles.weekSwitcher}>
                  <TouchableOpacity
                    disabled={selectedViewingWeek <= 1}
                    onPress={() => {
                      haptics.selection();
                      setSelectedViewingWeek(Math.max(1, selectedViewingWeek - 1));
                    }}
                    style={[styles.weekArrow, selectedViewingWeek <= 1 && { opacity: 0.35 }]}
                    accessibilityRole="button"
                    accessibilityLabel="Previous week"
                  >
                    <ChevronLeft size={16} color={skyColors.textNavy} />
                  </TouchableOpacity>
                  <Text style={styles.levelTitle}>Week {selectedViewingWeek}</Text>
                  <TouchableOpacity
                    disabled={selectedViewingWeek >= totalProgramWeeks}
                    onPress={() => {
                      haptics.selection();
                      setSelectedViewingWeek(Math.min(totalProgramWeeks, selectedViewingWeek + 1));
                    }}
                    style={[styles.weekArrow, selectedViewingWeek >= totalProgramWeeks && { opacity: 0.35 }]}
                    accessibilityRole="button"
                    accessibilityLabel="Next week"
                  >
                    <ChevronRight size={16} color={skyColors.textNavy} />
                  </TouchableOpacity>
                </View>

                <TouchableOpacity
                  onPress={() => {
                    haptics.selection();
                    if (isPlanLocked) router.push('/membership');
                    else if (isProgressLocked) setSelectedViewingWeek(currentProgramWeek);
                    else router.push('/workout-categories');
                  }}
                  style={styles.statusChip}
                  accessibilityRole="button"
                >
                  {isWeekLocked ? (
                    <Lock size={12} color={skyColors.primaryBlue} />
                  ) : (
                    <Sparkles size={12} color={skyColors.primaryBlue} />
                  )}
                  <Text style={styles.statusChipText}>
                    {isPlanLocked
                      ? 'Pro Locked'
                      : isProgressLocked
                        ? `Finish Week ${currentProgramWeek}`
                        : 'In progress'}
                  </Text>
                </TouchableOpacity>
              </View>

              {/* Weekly Progress */}
              <View>
                <View style={styles.progressHead}>
                  <View>
                    <Text style={styles.progressKicker}>Weekly Progress</Text>
                    <Text style={styles.progressPct}>{weekPct}%</Text>
                  </View>
                  <View style={styles.tasksMeta}>
                    <Text style={styles.tasksLabel}>tasks done</Text>
                    <Text style={styles.tasksCount}>
                      {Math.min(weekDoneTasks, weekTotalTasks)} of {weekTotalTasks}
                    </Text>
                  </View>
                </View>
                <View style={styles.weeklyBar}>
                  <View style={[styles.weeklyFill, { width: `${Math.max(weekPct > 0 ? 6 : 0, weekPct)}%` }]} />
                </View>
              </View>

              {/* 7-Day Strip */}
              <WeeklyDayStrip
                days={dayStripData}
                selectedKey={activeDayItem?.key || 'Monday'}
                onSelectDay={(k) => {
                  haptics.selection();
                  setActivePlanDay(k);
                }}
              />

              {/* Day Exercises Header */}
              <View style={styles.dayHead}>
                <Text style={styles.dayTitle}>
                  {activeDayItem?.fullDayName || 'Today'} exercises
                </Text>
                <View style={styles.dayBadge}>
                  <Text style={styles.dayBadgeText}>
                    {doneCount} of {exercises.length} done
                  </Text>
                </View>
              </View>

              {/* Primary CTA */}
              <Pressable
                onPress={handleStartTraining}
                accessibilityRole="button"
                accessibilityLabel={isWeekLocked ? 'Unlock Week with Pro' : 'Go to training'}
                style={({ pressed }) => [styles.ctaShadow, pressed && styles.pressed]}
              >
                <LinearGradient
                  colors={['#2B9BF7', '#158DF2']}
                  start={{ x: 0.5, y: 0 }}
                  end={{ x: 0.5, y: 1 }}
                  style={styles.ctaPill}
                >
                  {isWeekLocked ? (
                    <Lock size={16} color="#FFFFFF" />
                  ) : (
                    <Play size={16} color="#FFFFFF" fill="#FFFFFF" />
                  )}
                  <Text style={styles.ctaText}>
                    {isPlanLocked
                      ? 'Unlock Week with Pro'
                      : isProgressLocked
                        ? `Return to Week ${currentProgramWeek}`
                        : 'Go to training'}
                  </Text>
                </LinearGradient>
              </Pressable>

              {!isWeekLocked && selectedViewingWeek === currentProgramWeek && currentProgramWeek < totalProgramWeeks && weekPct >= 100 ? (
                <TouchableOpacity
                  onPress={() => {
                    haptics.success();
                    advanceToNextWeek();
                  }}
                  style={[styles.statusChip, { alignSelf: 'center', marginTop: 4, paddingVertical: 8, paddingHorizontal: 16 }]}
                  activeOpacity={0.84}
                >
                  <Sparkles size={13} color={skyColors.primaryBlue} />
                  <Text style={styles.statusChipText}>
                    Unlock Week {currentProgramWeek + 1} →
                  </Text>
                </TouchableOpacity>
              ) : null}

              {/* Exercise List */}
              <View style={styles.exerciseList}>
                {exercises.map((item, idx) => {
                  const isDone = dateCompletedIds.includes(Number(item.id));
                  const thumb = (item as any).imageUrl || (item as any).mediaUrl || (item as any).image_url;
                  return (
                    <Animated.View
                      key={`${item.id}-${idx}`}
                      entering={reduceMotion ? undefined : choreography.card(idx)}
                    >
                      <View style={styles.exerciseItem}>
                        <TouchableOpacity
                          activeOpacity={0.82}
                          onPress={() => {
                            if (isWeekLocked) {
                              haptics.warning();
                              router.push('/membership');
                              return;
                            }
                            haptics.ctaPress();
                            setSelectedExercise(item);
                          }}
                          style={styles.exerciseLeft}
                          accessibilityRole="button"
                          accessibilityLabel={item.title}
                        >
                          <View style={styles.exerciseThumb}>
                            {thumb ? (
                              <Image source={{ uri: thumb }} style={styles.thumbImg} contentFit="contain" />
                            ) : (
                              <TrophyGlyphIcon size={24} color={skyColors.primaryBlue} />
                            )}
                          </View>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.exerciseName} numberOfLines={1}>
                              {item.title}
                            </Text>
                            <Text style={styles.exerciseDur}>
                              {`${item.durationSeconds || 45} sec`}
                            </Text>
                          </View>
                        </TouchableOpacity>

                        <TouchableOpacity
                          onPress={() => {
                            if (isWeekLocked) {
                              haptics.warning();
                              router.push('/membership');
                              return;
                            }
                            haptics.success();
                            toggleStretch(Number(item.id));
                          }}
                          style={[styles.checkPill, isDone && styles.checkPillDone]}
                          accessibilityRole="button"
                          accessibilityLabel={isDone ? 'Mark incomplete' : 'Mark complete'}
                        >
                          {isDone ? (
                            <Check size={15} color="#FFFFFF" strokeWidth={3} />
                          ) : (
                            <ChevronRight size={18} color={skyColors.textTertiary} />
                          )}
                        </TouchableOpacity>
                      </View>
                    </Animated.View>
                  );
                })}
              </View>
            </SkyCard>
          </Animated.View>
        </ScrollView>
      </SafeAreaView>

      <StretchTimerModal
        visible={Boolean(selectedExercise)}
        exercise={selectedExercise}
        targetDateStr={activeDayItem?.dateStr}
        onClose={() => setSelectedExercise(null)}
      />

      <BadgeModal
        visible={Boolean(newlyUnlockedBadge)}
        badge={newlyUnlockedBadge}
        isUnlocked={Boolean(newlyUnlockedBadge)}
        onClose={clearNewlyUnlockedBadge}
      />

      <HealthDisclaimerModal
        visible={!hasAcceptedHealthDisclaimer}
        onAccept={() => setHasAcceptedHealthDisclaimer(true)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: skyColors.bgApp,
  },
  safe: {
    flex: 1,
  },
  content: {
    gap: 16,
  },
  programInner: {
    gap: 18,
  },
  levelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  weekSwitcher: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  weekArrow: {
    width: 30,
    height: 30,
    borderRadius: 10,
    backgroundColor: skyColors.bgApp,
    alignItems: 'center',
    justifyContent: 'center',
  },
  levelTitle: {
    fontFamily: skyFonts.extraBold,
    fontSize: 18,
    color: skyColors.textNavy,
    letterSpacing: -0.36,
  },
  statusChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: skyColors.surfaceTint,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 999,
  },
  statusChipText: {
    fontFamily: skyFonts.bold,
    fontSize: 12,
    color: skyColors.primaryBlue,
  },
  progressHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    marginBottom: 8,
  },
  progressKicker: {
    fontFamily: skyFonts.semiBold,
    fontSize: 12,
    color: skyColors.textSecondary,
    marginBottom: 2,
  },
  progressPct: {
    fontFamily: skyFonts.extraBold,
    fontSize: 34,
    lineHeight: 36,
    letterSpacing: -1,
    color: skyColors.textNavy,
    fontVariant: ['tabular-nums'],
  },
  tasksMeta: {
    alignItems: 'flex-end',
  },
  tasksLabel: {
    fontFamily: skyFonts.semiBold,
    fontSize: 11.5,
    color: skyColors.textTertiary,
  },
  tasksCount: {
    fontFamily: skyFonts.extraBold,
    fontSize: 15,
    color: skyColors.textNavy,
    fontVariant: ['tabular-nums'],
  },
  weeklyBar: {
    height: 8,
    borderRadius: 999,
    backgroundColor: skyColors.bgApp,
    overflow: 'hidden',
  },
  weeklyFill: {
    height: '100%',
    borderRadius: 999,
    backgroundColor: skyColors.primaryBlue,
  },
  dayHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 2,
  },
  dayTitle: {
    fontFamily: skyFonts.extraBold,
    fontSize: 17,
    color: skyColors.textNavy,
    letterSpacing: -0.34,
  },
  dayBadge: {
    backgroundColor: skyColors.bgApp,
    paddingVertical: 5,
    paddingHorizontal: 11,
    borderRadius: 999,
  },
  dayBadgeText: {
    fontFamily: skyFonts.bold,
    fontSize: 12,
    color: skyColors.textSecondary,
  },
  ctaShadow: {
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
    paddingVertical: 15,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  ctaText: {
    fontFamily: skyFonts.bold,
    fontSize: 15,
    color: '#FFFFFF',
  },
  pressed: {
    transform: [{ scale: 0.98 }],
    opacity: 0.94,
  },
  exerciseList: {
    gap: 10,
  },
  exerciseItem: {
    backgroundColor: skyColors.bgApp,
    borderWidth: 1,
    borderColor: 'rgba(4, 30, 58, 0.06)',
    borderRadius: 18,
    paddingVertical: 12,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  exerciseLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  exerciseThumb: {
    width: 58,
    height: 58,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(4, 30, 58, 0.06)',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  thumbImg: {
    width: '100%',
    height: '100%',
  },
  exerciseName: {
    fontFamily: skyFonts.bold,
    fontSize: 15,
    color: skyColors.textNavy,
  },
  exerciseDur: {
    fontFamily: skyFonts.medium,
    fontSize: 12.5,
    color: skyColors.textSecondary,
    marginTop: 2,
  },
  checkPill: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkPillDone: {
    backgroundColor: skyColors.primaryBlue,
  },
});
