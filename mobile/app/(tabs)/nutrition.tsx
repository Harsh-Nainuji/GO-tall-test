import React, { useMemo, useState } from 'react';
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
import { useRouter } from 'expo-router';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { Crown, Lock, Pencil, Plus, Sparkles, Trash2 } from 'lucide-react-native';

import { useAppStore, LoggedMeal } from '../../lib/store';
import { getLocalTodayDateStr } from '../../lib/dates';
import { resolvePlanEntitlements } from '../../lib/entitlements';
import { getBaselineTargets, HEALTH_DISCLAIMER_SHORT } from '../../lib/nutrition-targets';
import { useSafeLayout } from '../../hooks/useSafeLayout';
import { choreography, haptics } from '../../lib/animations';
import { skyColors, skyFonts } from '../../lib/theme';

import GrowSubNav from '../../components/ui/GrowSubNav';
import WeeklyDayStrip, { DayStripItem } from '../../components/ui/WeeklyDayStrip';
import SkyCard from '../../components/sky/SkyCard';
import { AnimatedNumber, AnimatedRingGauge } from '../../components/sky/ReactiveCharts';
import { ForkKnifeGlyphIcon } from '../../components/sky/TallgramIcons';
import FoodLogModal from '../../components/FoodLogModal';

function buildLast7Days(): Array<DayStripItem & { dateStr: string }> {
  const arr: Array<DayStripItem & { dateStr: string }> = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const dateStr = getLocalTodayDateStr(d);
    arr.push({
      key: dateStr,
      dateStr,
      shortDay: d.toLocaleDateString('en-US', { weekday: 'short' }).slice(0, 2).toUpperCase(),
      dayNumber: String(d.getDate()).padStart(2, '0'),
    });
  }
  return arr;
}

export default function NutritionScreen() {
  const router = useRouter();
  const safeLayout = useSafeLayout();
  const reduceMotion = useReducedMotion();

  const meals = useAppStore((s) => s.meals);
  const quizData = useAppStore((s) => s.quizData);
  const deleteMeal = useAppStore((s) => s.deleteMeal);
  const baselineTargets = useMemo(() => getBaselineTargets(quizData?.gender), [quizData?.gender]);
  const isPremium = useAppStore((s) => s.isPremium);
  const activePlanId = useAppStore((s) => s.activePlanId);
  const subscriptionTier = useAppStore((s) => s.subscriptionTier);
  const liveCatalogPlans = useAppStore((s) => s.liveCatalogPlans);

  const entitlements = useMemo(
    () => resolvePlanEntitlements(activePlanId, isPremium, subscriptionTier, liveCatalogPlans),
    [activePlanId, isPremium, subscriptionTier, liveCatalogPlans]
  );

  const todayStr = getLocalTodayDateStr();
  const last7 = useMemo(() => buildLast7Days(), []);
  const [selectedDateStr, setSelectedDateStr] = useState<string>(todayStr);
  const [isFoodModalOpen, setIsFoodModalOpen] = useState(false);
  const [editingMeal, setEditingMeal] = useState<LoggedMeal | null>(null);

  const dayMeals = useMemo(
    () =>
      meals.filter(
        (m) => m.date === selectedDateStr || (selectedDateStr === todayStr && !m.date && Boolean(m.time))
      ),
    [meals, selectedDateStr, todayStr]
  );

  const totals = useMemo(
    () => ({
      calories: Math.round(dayMeals.reduce((s, m) => s + (Number(m.calories) || 0), 0)),
      protein: Math.round(dayMeals.reduce((s, m) => s + (Number(m.protein) || 0), 0) * 10) / 10,
      carbs: Math.round(dayMeals.reduce((s, m) => s + (Number(m.carbs) || 0), 0) * 10) / 10,
      fat: Math.round(dayMeals.reduce((s, m) => s + (Number(m.fat) || 0), 0) * 10) / 10,
    }),
    [dayMeals]
  );

  const calPct = Math.min(100, Math.round((totals.calories / baselineTargets.calories) * 100));
  const pPct = Math.min(100, Math.round((totals.protein / baselineTargets.protein) * 100));
  const cPct = Math.min(100, Math.round((totals.carbs / baselineTargets.carbs) * 100));
  const fPct = Math.min(100, Math.round((totals.fat / baselineTargets.fat) * 100));

  const dayStripData: DayStripItem[] = last7.map((d) => ({
    key: d.key,
    shortDay: d.shortDay,
    dayNumber: d.dayNumber,
    completed: meals.some((m) => m.date === d.dateStr),
  }));

  const openAddMeal = () => {
    if (!entitlements.canAccessClinicalNutrition) {
      haptics.warning();
      router.push('/membership');
      return;
    }
    haptics.ctaPress();
    setEditingMeal(null);
    setIsFoodModalOpen(true);
  };

  return (
    <View style={styles.root}>
      <StatusBar style="dark" />
      <SafeAreaView edges={['top', 'left', 'right']} style={styles.safe}>
        <GrowSubNav
          activeTab="nutrition"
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
        >
          {!entitlements.canAccessClinicalNutrition ? (
            <Animated.View entering={reduceMotion ? undefined : choreography.hero()}>
              <SkyCard radius={28} padding={24} innerStyle={styles.lockCardInner}>
                <View style={styles.lockIconWrap}>
                  <Crown size={28} color={skyColors.amber} />
                </View>
                <Text style={styles.lockTitle}>Clinical Nutrition Protocol</Text>
                <Text style={styles.lockSub}>
                  Unlock full macro tracking, shared food catalog logging, AI nutrition estimates, and personalized meal picks.
                </Text>
                <Pressable
                  onPress={() => {
                    haptics.ctaPress();
                    router.push('/membership');
                  }}
                  style={styles.ctaShadow}
                >
                  <LinearGradient
                    colors={['#2B9BF7', '#158DF2']}
                    style={styles.ctaPill}
                  >
                    <Lock size={16} color="#FFFFFF" />
                    <Text style={styles.ctaText}>Upgrade to Unlock</Text>
                  </LinearGradient>
                </Pressable>
              </SkyCard>
            </Animated.View>
          ) : (
            <>
              {/* Hero Calorie & Macro Summary Card — exact nutrition.html */}
              <Animated.View entering={reduceMotion ? undefined : choreography.hero()}>
                <SkyCard radius={28} paddingHorizontal={18} paddingTop={22} paddingBottom={20} innerStyle={styles.heroInner}>
                  <AnimatedRingGauge progress={calPct / 100} size={172} strokeWidth={12}>
                    <AnimatedNumber
                      value={totals.calories}
                      style={{ fontFamily: skyFonts.extraBold, fontSize: 30, color: skyColors.textNavy, fontVariant: ['tabular-nums'] }}
                    />
                    <Text style={{ fontFamily: skyFonts.medium, fontSize: 12, color: skyColors.textSecondary, marginTop: 2 }}>
                      of {baselineTargets.calories.toLocaleString('en-US')} kcal
                    </Text>
                  </AnimatedRingGauge>

                  <Text style={{ fontFamily: skyFonts.medium, fontSize: 11, color: skyColors.textTertiary, textAlign: 'center' }}>
                    {baselineTargets.label} • Not medical advice
                  </Text>

                  <View style={styles.macroRow}>
                    {[
                      { label: 'Protein', val: `${totals.protein}g`, target: `${baselineTargets.protein}g`, pct: pPct },
                      { label: 'Carbs', val: `${totals.carbs}g`, target: `${baselineTargets.carbs}g`, pct: cPct },
                      { label: 'Fats', val: `${totals.fat}g`, target: `${baselineTargets.fat}g`, pct: fPct },
                    ].map((m) => (
                      <View key={m.label} style={styles.macroCol}>
                        <Text style={styles.macroLabel}>{m.label}</Text>
                        <Text style={styles.macroValue}>{m.val}</Text>
                        <View style={styles.macroTrack}>
                          <View style={[styles.macroFill, { width: `${Math.max(m.pct > 0 ? 6 : 0, m.pct)}%` }]} />
                        </View>
                        <Text style={styles.macroTarget}>/ {m.target}</Text>
                      </View>
                    ))}
                  </View>

                  <WeeklyDayStrip
                    days={dayStripData}
                    selectedKey={selectedDateStr}
                    onSelectDay={(k) => {
                      haptics.selection();
                      setSelectedDateStr(k);
                    }}
                  />
                </SkyCard>
              </Animated.View>

              {/* Meal Recommendations CTA — exact nutrition.html */}
              <Animated.View entering={reduceMotion ? undefined : choreography.cta()} style={styles.ctaRow}>
                <Pressable
                  onPress={() => {
                    haptics.ctaPress();
                    router.push('/meal-recommendations');
                  }}
                  style={[styles.ctaShadow, { flex: 1 }]}
                  accessibilityRole="button"
                >
                  <LinearGradient
                    colors={['#2B9BF7', '#158DF2']}
                    start={{ x: 0.5, y: 0 }}
                    end={{ x: 0.5, y: 1 }}
                    style={styles.ctaPill}
                  >
                    <Sparkles size={16} color="#FFFFFF" />
                    <Text style={styles.ctaText}>Meal recommendations</Text>
                  </LinearGradient>
                </Pressable>

                <TouchableOpacity
                  onPress={openAddMeal}
                  style={styles.addBtn}
                  accessibilityRole="button"
                  accessibilityLabel="Add Meal"
                >
                  <Plus size={22} color={skyColors.primaryBlue} strokeWidth={2.6} />
                </TouchableOpacity>
              </Animated.View>

              {/* Logged Meals List */}
              <View style={styles.secHead}>
                <Text style={styles.secTitle}>Logged Meals</Text>
                <View style={styles.secPill}>
                  <Text style={styles.secPillText}>{dayMeals.length} items</Text>
                </View>
              </View>

              {dayMeals.length === 0 ? (
                <SkyCard radius={24} padding={22} innerStyle={styles.emptyInner}>
                  <ForkKnifeGlyphIcon size={28} color={skyColors.primaryBlue} />
                  <Text style={styles.emptyTitle}>No meals logged yet</Text>
                  <Text style={styles.emptySub}>Tap + to search foods, scale quantities, or add a missing item.</Text>
                </SkyCard>
              ) : (
                dayMeals.map((meal, idx) => (
                  <Animated.View
                    key={meal.id}
                    entering={reduceMotion ? undefined : choreography.card(idx)}
                  >
                    <SkyCard radius={20} padding={14} innerStyle={styles.mealRow}>
                      <View style={styles.mealLeft}>
                        <View style={styles.mealThumb}>
                          <ForkKnifeGlyphIcon size={20} color={skyColors.primaryBlue} />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.mealName} numberOfLines={1}>{meal.name}</Text>
                          <Text style={styles.mealMeta}>
                            {Math.round(meal.calories)} kcal • {meal.protein}g P • {meal.carbs}g C • {meal.fat}g F
                          </Text>
                        </View>
                      </View>
                      <View style={styles.mealActions}>
                        <TouchableOpacity
                          onPress={() => {
                            haptics.selection();
                            setEditingMeal(meal);
                            setIsFoodModalOpen(true);
                          }}
                          style={styles.iconBtn}
                          accessibilityRole="button"
                          accessibilityLabel={`Edit ${meal.name}`}
                        >
                          <Pencil size={15} color={skyColors.primaryBlue} />
                        </TouchableOpacity>
                        <TouchableOpacity
                          onPress={() => {
                            haptics.warning();
                            deleteMeal(meal.id);
                          }}
                          style={styles.iconBtn}
                          accessibilityRole="button"
                          accessibilityLabel={`Delete ${meal.name}`}
                        >
                          <Trash2 size={15} color={skyColors.dangerRed} />
                        </TouchableOpacity>
                      </View>
                    </SkyCard>
                  </Animated.View>
                ))
              )}

              <Text style={{ fontFamily: skyFonts.regular, fontSize: 11, color: skyColors.textTertiary, lineHeight: 16, textAlign: 'center', marginTop: 4 }}>
                {HEALTH_DISCLAIMER_SHORT}
              </Text>
            </>
          )}
        </ScrollView>
      </SafeAreaView>

      <FoodLogModal
        visible={isFoodModalOpen}
        editingMeal={editingMeal}
        onClose={() => {
          setIsFoodModalOpen(false);
          setEditingMeal(null);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: skyColors.bgApp },
  safe: { flex: 1 },
  content: { gap: 16 },
  heroInner: { alignItems: 'center', gap: 18 },
  macroRow: { flexDirection: 'row', width: '100%', gap: 12 },
  macroCol: { flex: 1, alignItems: 'center', gap: 4 },
  macroLabel: { fontFamily: skyFonts.semiBold, fontSize: 12, color: skyColors.textSecondary },
  macroValue: { fontFamily: skyFonts.extraBold, fontSize: 16, color: skyColors.textNavy, fontVariant: ['tabular-nums'] },
  macroTrack: { width: '100%', height: 6, borderRadius: 3, backgroundColor: skyColors.bgApp, overflow: 'hidden' },
  macroFill: { height: '100%', borderRadius: 3, backgroundColor: skyColors.primaryBlue },
  macroTarget: { fontFamily: skyFonts.medium, fontSize: 11, color: skyColors.textTertiary },
  ctaRow: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  ctaShadow: {
    borderRadius: 999,
    ...Platform.select({
      ios: { shadowColor: '#158DF2', shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.24, shadowRadius: 20 },
      android: { elevation: 4 },
      default: {},
    }),
  },
  ctaPill: {
    borderRadius: 999,
    paddingVertical: 15,
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  ctaText: { fontFamily: skyFonts.bold, fontSize: 14.5, color: '#FFFFFF' },
  addBtn: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(4, 30, 58, 0.06)',
    alignItems: 'center',
    justifyContent: 'center',
    ...Platform.select({ android: { elevation: 2 }, default: {} }),
  },
  secHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 2 },
  secTitle: { fontFamily: skyFonts.extraBold, fontSize: 18, color: skyColors.textNavy },
  secPill: { backgroundColor: '#FFFFFF', paddingVertical: 5, paddingHorizontal: 12, borderRadius: 999 },
  secPillText: { fontFamily: skyFonts.bold, fontSize: 12, color: skyColors.textSecondary },
  emptyInner: { alignItems: 'center', gap: 8 },
  emptyTitle: { fontFamily: skyFonts.bold, fontSize: 16, color: skyColors.textNavy },
  emptySub: { fontFamily: skyFonts.medium, fontSize: 13, color: skyColors.textSecondary, textAlign: 'center', lineHeight: 19 },
  mealRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  mealLeft: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
  mealThumb: { width: 42, height: 42, borderRadius: 13, backgroundColor: skyColors.surfaceTint, alignItems: 'center', justifyContent: 'center' },
  mealName: { fontFamily: skyFonts.bold, fontSize: 14.5, color: skyColors.textNavy },
  mealMeta: { fontFamily: skyFonts.medium, fontSize: 12, color: skyColors.textSecondary, marginTop: 2 },
  mealActions: { flexDirection: 'row', gap: 6 },
  iconBtn: { width: 34, height: 34, borderRadius: 17, backgroundColor: skyColors.bgApp, alignItems: 'center', justifyContent: 'center' },
  lockCardInner: { alignItems: 'center', gap: 12 },
  lockIconWrap: { width: 56, height: 56, borderRadius: 28, backgroundColor: '#FEF3C7', alignItems: 'center', justifyContent: 'center' },
  lockTitle: { fontFamily: skyFonts.extraBold, fontSize: 19, color: skyColors.textNavy },
  lockSub: { fontFamily: skyFonts.medium, fontSize: 13.5, color: skyColors.textSecondary, textAlign: 'center', lineHeight: 20 },
});
