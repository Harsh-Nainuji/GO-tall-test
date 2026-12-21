import React, { useMemo, useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import {
  Crown,
  Droplet,
  Lock,
  Pencil,
  Trash2,
  Wheat,
  X,
  Zap,
} from 'lucide-react-native';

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
import { AnimatedNumber } from '../../components/sky/ReactiveCharts';
import { ForkKnifeGlyphIcon } from '../../components/sky/TallgramIcons';
import FoodLogModal from '../../components/FoodLogModal';

type EditableTargetKey = 'calories' | 'protein' | 'carbs' | 'fat';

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
  const customTargets = useAppStore((s) => s.customNutritionTargets);
  const setCustomNutritionTargets = useAppStore((s) => s.setCustomNutritionTargets);
  const deleteMeal = useAppStore((s) => s.deleteMeal);
  const isPremium = useAppStore((s) => s.isPremium);
  const activePlanId = useAppStore((s) => s.activePlanId);
  const subscriptionTier = useAppStore((s) => s.subscriptionTier);
  const liveCatalogPlans = useAppStore((s) => s.liveCatalogPlans);

  const baselineTargets = useMemo(() => getBaselineTargets(quizData?.gender), [quizData?.gender]);

  const targets = useMemo(
    () => ({
      calories: Math.max(100, Number(customTargets?.calories) || baselineTargets.calories),
      protein: Math.max(10, Number(customTargets?.protein) || baselineTargets.protein),
      carbs: Math.max(10, Number(customTargets?.carbs) || baselineTargets.carbs),
      fat: Math.max(10, Number(customTargets?.fat) || baselineTargets.fat),
    }),
    [customTargets, baselineTargets]
  );

  const entitlements = useMemo(
    () => resolvePlanEntitlements(activePlanId, isPremium, subscriptionTier, liveCatalogPlans),
    [activePlanId, isPremium, subscriptionTier, liveCatalogPlans]
  );

  const todayStr = getLocalTodayDateStr();
  const last7 = useMemo(() => buildLast7Days(), []);
  const [selectedDateStr, setSelectedDateStr] = useState<string>(todayStr);
  const [isFoodModalOpen, setIsFoodModalOpen] = useState(false);
  const [editingMeal, setEditingMeal] = useState<LoggedMeal | null>(null);
  const [editingTargetKey, setEditingTargetKey] = useState<EditableTargetKey | null>(null);
  const [targetInputVal, setTargetInputVal] = useState('');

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

  const calPct = Math.min(100, Math.round((totals.calories / targets.calories) * 100));
  const pPct = Math.min(100, Math.round((totals.protein / targets.protein) * 100));
  const cPct = Math.min(100, Math.round((totals.carbs / targets.carbs) * 100));
  const fPct = Math.min(100, Math.round((totals.fat / targets.fat) * 100));

  // Dynamic Daily Height Score blending calorie + macro completion (0%–100%)
  const dailyScore = Math.round((calPct + pPct + cPct + fPct) / 4);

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

  const openTargetEditor = (key: EditableTargetKey) => {
    haptics.selection();
    setEditingTargetKey(key);
    setTargetInputVal(String(targets[key]));
  };

  const saveTargetEdit = () => {
    if (!editingTargetKey) return;
    const parsed = Math.round(Number(targetInputVal));
    if (!isNaN(parsed) && parsed > 0) {
      setCustomNutritionTargets({ [editingTargetKey]: parsed });
      haptics.success();
    }
    setEditingTargetKey(null);
  };

  const targetMeta: Record<EditableTargetKey, { label: string; unit: string }> = {
    calories: { label: 'Calories', unit: 'kcal' },
    protein: { label: 'Protein', unit: 'g' },
    carbs: { label: 'Carbs', unit: 'g' },
    fat: { label: 'Fats', unit: 'g' },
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
                  <LinearGradient colors={['#2B9BF7', '#158DF2']} style={styles.ctaPill}>
                    <Lock size={16} color="#FFFFFF" />
                    <Text style={styles.ctaText}>Upgrade to Unlock</Text>
                  </LinearGradient>
                </Pressable>
              </SkyCard>
            </Animated.View>
          ) : (
            <Animated.View entering={reduceMotion ? undefined : choreography.hero()}>
              {/* Single Unified Hero Card matching reference screenshot */}
              <SkyCard radius={28} paddingHorizontal={18} paddingTop={22} paddingBottom={22} innerStyle={styles.heroCardInner}>
                {/* Week + Daily Height Score */}
                <View style={styles.scoreHeader}>
                  <Text style={styles.weekLabel}>Week 1</Text>
                  <Text style={styles.scoreSubtitle}>Daily Height Score</Text>
                  <View style={styles.scoreRow}>
                    <AnimatedNumber value={dailyScore} style={styles.scorePercent} />
                    <Text style={styles.scorePercent}>%</Text>
                  </View>
                </View>

                {/* Horizontal Score Progress Bar */}
                <View style={styles.scoreBarTrack}>
                  <View
                    style={[
                      styles.scoreBarFill,
                      { width: `${Math.max(dailyScore > 0 ? 5 : 4, dailyScore)}%` },
                    ]}
                  />
                </View>

                {/* Editable Calories Row */}
                <View style={styles.caloriesRow}>
                  <Text style={styles.caloriesLabel}>Calories</Text>
                  <TouchableOpacity
                    onPress={() => openTargetEditor('calories')}
                    style={styles.caloriesRight}
                    activeOpacity={0.75}
                    accessibilityRole="button"
                    accessibilityLabel="Edit calorie target"
                  >
                    <Text style={styles.caloriesValue}>
                      {totals.calories} / {targets.calories} kcal
                    </Text>
                    <Pencil size={14} color={skyColors.textSecondary} />
                  </TouchableOpacity>
                </View>

                {/* 3 Side-by-Side Macro Cards */}
                <View style={styles.macroGrid}>
                  {[
                    {
                      key: 'protein' as EditableTargetKey,
                      label: 'Protein',
                      val: totals.protein,
                      target: targets.protein,
                      pct: pPct,
                      icon: <Zap size={16} color={skyColors.primaryBlue} fill={skyColors.primaryBlue} />,
                    },
                    {
                      key: 'carbs' as EditableTargetKey,
                      label: 'Carbs',
                      val: totals.carbs,
                      target: targets.carbs,
                      pct: cPct,
                      icon: <Wheat size={16} color={skyColors.primaryBlue} />,
                    },
                    {
                      key: 'fat' as EditableTargetKey,
                      label: 'Fats',
                      val: totals.fat,
                      target: targets.fat,
                      pct: fPct,
                      icon: <Droplet size={16} color={skyColors.primaryBlue} fill={skyColors.primaryBlue} />,
                    },
                  ].map((m) => (
                    <View key={m.key} style={styles.macroCard}>
                      <TouchableOpacity
                        onPress={() => openTargetEditor(m.key)}
                        style={styles.macroEditIcon}
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        accessibilityLabel={`Edit ${m.label} target`}
                      >
                        <Pencil size={11} color={skyColors.textTertiary} />
                      </TouchableOpacity>
                      <View style={styles.macroIconWrap}>{m.icon}</View>
                      <Text style={styles.macroCardLabel}>{m.label}</Text>
                      <Text style={styles.macroCardValue}>
                        {Math.round(m.val)}/{m.target} <Text style={styles.macroUnit}>g</Text>
                      </Text>
                      <View style={styles.macroTrack}>
                        <View
                          style={[
                            styles.macroFill,
                            { width: `${Math.max(m.pct > 0 ? 12 : 12, m.pct)}%` },
                          ]}
                        />
                      </View>
                    </View>
                  ))}
                </View>

                {/* 7-Day Strip */}
                <View style={styles.stripWrap}>
                  <WeeklyDayStrip
                    days={dayStripData}
                    selectedKey={selectedDateStr}
                    onSelectDay={(k) => {
                      haptics.selection();
                      setSelectedDateStr(k);
                    }}
                  />
                </View>

                {/* Today's Meals Header */}
                <View style={styles.todayHead}>
                  <Text style={styles.todayTitle}>Today&apos;s meals</Text>
                  <TouchableOpacity
                    onPress={openAddMeal}
                    style={styles.todayEditBtn}
                    activeOpacity={0.8}
                    accessibilityRole="button"
                    accessibilityLabel="Add or edit meals"
                  >
                    <Pencil size={16} color={skyColors.primaryBlue} />
                  </TouchableOpacity>
                </View>

                {/* Meals List or Clean Empty State */}
                {dayMeals.length === 0 ? (
                  <View style={styles.emptyWrap}>
                    <Text style={styles.emptyTitle}>No meals added yet.</Text>
                    <Text style={styles.emptySub}>
                      Add your first meal from our catalog or custom entry to track your daily nutrition.
                    </Text>
                    <TouchableOpacity
                      onPress={() => {
                        haptics.ctaPress();
                        router.push('/meal-recommendations');
                      }}
                      style={styles.recPill}
                      activeOpacity={0.82}
                    >
                      <Text style={styles.recPillText}>Meal recommendations</Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  <View style={styles.mealsList}>
                    {dayMeals.map((meal) => (
                      <View key={meal.id} style={styles.mealRow}>
                        <View style={styles.mealLeft}>
                          <View style={styles.mealThumb}>
                            <ForkKnifeGlyphIcon size={18} color={skyColors.primaryBlue} />
                          </View>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.mealName} numberOfLines={1}>
                              {meal.name}
                            </Text>
                            <Text style={styles.mealMeta}>
                              {Math.round(meal.calories)} kcal · {meal.protein}g P · {meal.carbs}g C · {meal.fat}g F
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
                            style={styles.mealActionBtn}
                            accessibilityLabel="Edit meal"
                          >
                            <Pencil size={14} color={skyColors.textSecondary} />
                          </TouchableOpacity>
                          <TouchableOpacity
                            onPress={() => {
                              haptics.warning();
                              deleteMeal(meal.id);
                            }}
                            style={[styles.mealActionBtn, { backgroundColor: skyColors.dangerSoft }]}
                            accessibilityLabel="Delete meal"
                          >
                            <Trash2 size={14} color={skyColors.dangerRed} />
                          </TouchableOpacity>
                        </View>
                      </View>
                    ))}

                    <TouchableOpacity
                      onPress={() => {
                        haptics.ctaPress();
                        router.push('/meal-recommendations');
                      }}
                      style={[styles.recPill, { alignSelf: 'center', marginTop: 6 }]}
                      activeOpacity={0.82}
                    >
                      <Text style={styles.recPillText}>Meal recommendations</Text>
                    </TouchableOpacity>
                  </View>
                )}

                <Text style={styles.disclaimerText}>
                  {customTargets ? 'Custom daily targets' : baselineTargets.label} • {HEALTH_DISCLAIMER_SHORT}
                </Text>
              </SkyCard>
            </Animated.View>
          )}
        </ScrollView>
      </SafeAreaView>

      {/* Add / Edit Meal Modal (Form-first matching reference screenshot) */}
      <FoodLogModal
        visible={isFoodModalOpen}
        onClose={() => {
          setIsFoodModalOpen(false);
          setEditingMeal(null);
        }}
        editingMeal={editingMeal}
        targetDate={selectedDateStr}
      />

      {/* Inline Daily Target Editor Modal */}
      <Modal
        visible={Boolean(editingTargetKey)}
        transparent
        animationType="fade"
        onRequestClose={() => setEditingTargetKey(null)}
      >
        <View style={styles.targetBackdrop}>
          <View style={styles.targetModalCard}>
            <View style={styles.targetModalHeader}>
              <Text style={styles.targetModalTitle}>
                Edit {editingTargetKey ? targetMeta[editingTargetKey].label : ''} Goal
              </Text>
              <TouchableOpacity
                onPress={() => setEditingTargetKey(null)}
                style={styles.closeMiniBtn}
              >
                <X size={16} color={skyColors.textNavy} />
              </TouchableOpacity>
            </View>
            <Text style={styles.targetModalHint}>
              Set your preferred daily {editingTargetKey ? targetMeta[editingTargetKey].label.toLowerCase() : ''} target ({editingTargetKey ? targetMeta[editingTargetKey].unit : ''}).
            </Text>
            <TextInput
              value={targetInputVal}
              onChangeText={setTargetInputVal}
              keyboardType="numeric"
              autoFocus
              style={styles.targetInput}
            />
            <View style={styles.targetModalActions}>
              <TouchableOpacity
                onPress={() => {
                  setCustomNutritionTargets(null);
                  setEditingTargetKey(null);
                  haptics.selection();
                }}
                style={styles.resetTargetBtn}
              >
                <Text style={styles.resetTargetText}>Reset Default</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={saveTargetEdit} style={styles.saveTargetBtn}>
                <Text style={styles.saveTargetText}>Save Goal</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: skyColors.bgApp },
  safe: { flex: 1 },
  content: { paddingTop: 6, gap: 14 },
  heroCardInner: { gap: 16 },
  scoreHeader: { alignItems: 'center', gap: 2 },
  weekLabel: { fontFamily: skyFonts.bold, fontSize: 16, color: skyColors.textNavy },
  scoreSubtitle: { fontFamily: skyFonts.regular, fontSize: 13, color: skyColors.textSecondary },
  scoreRow: { flexDirection: 'row', alignItems: 'baseline', marginTop: 2 },
  scorePercent: {
    fontFamily: skyFonts.extraBold,
    fontSize: 40,
    color: skyColors.textNavy,
    letterSpacing: -1,
    fontVariant: ['tabular-nums'],
  },
  scoreBarTrack: {
    height: 8,
    borderRadius: 999,
    backgroundColor: '#EFF5FC',
    overflow: 'hidden',
  },
  scoreBarFill: {
    height: '100%',
    borderRadius: 999,
    backgroundColor: skyColors.primaryBlue,
  },
  caloriesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 2,
  },
  caloriesLabel: { fontFamily: skyFonts.semiBold, fontSize: 14, color: skyColors.textNavy },
  caloriesRight: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  caloriesValue: {
    fontFamily: skyFonts.bold,
    fontSize: 14,
    color: skyColors.textNavy,
    fontVariant: ['tabular-nums'],
  },
  macroGrid: { flexDirection: 'row', gap: 10 },
  macroCard: {
    flex: 1,
    backgroundColor: '#F6FAFF',
    borderRadius: 18,
    paddingVertical: 14,
    paddingHorizontal: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E8F0FA',
    position: 'relative',
  },
  macroEditIcon: {
    position: 'absolute',
    top: 8,
    right: 8,
  },
  macroIconWrap: { marginBottom: 6 },
  macroCardLabel: { fontFamily: skyFonts.medium, fontSize: 12, color: skyColors.textSecondary },
  macroCardValue: {
    fontFamily: skyFonts.bold,
    fontSize: 13.5,
    color: skyColors.textNavy,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  macroUnit: { fontFamily: skyFonts.regular, fontSize: 11, color: skyColors.textSecondary },
  macroTrack: {
    width: '100%',
    height: 4,
    borderRadius: 999,
    backgroundColor: '#E2EEFC',
    overflow: 'hidden',
    marginTop: 8,
  },
  macroFill: {
    height: '100%',
    borderRadius: 999,
    backgroundColor: skyColors.primaryBlue,
  },
  stripWrap: { paddingVertical: 4 },
  todayHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  todayTitle: { fontFamily: skyFonts.bold, fontSize: 18, color: skyColors.textNavy },
  todayEditBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#EBF4FE',
    borderWidth: 1,
    borderColor: '#D4E8FD',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyWrap: {
    alignItems: 'center',
    paddingVertical: 18,
    paddingHorizontal: 12,
    gap: 8,
  },
  emptyTitle: { fontFamily: skyFonts.bold, fontSize: 15, color: skyColors.textNavy },
  emptySub: {
    fontFamily: skyFonts.regular,
    fontSize: 13,
    color: skyColors.textSecondary,
    textAlign: 'center',
    lineHeight: 19,
    maxWidth: 260,
  },
  recPill: {
    marginTop: 8,
    backgroundColor: '#EBF4FE',
    borderWidth: 1,
    borderColor: '#CFE4FC',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 999,
  },
  recPillText: {
    fontFamily: skyFonts.semiBold,
    fontSize: 13.5,
    color: skyColors.primaryBlue,
  },
  mealsList: { gap: 10 },
  mealRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F6FAFF',
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E6EFFA',
    gap: 8,
  },
  mealLeft: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  mealThumb: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#EBF4FE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  mealName: { fontFamily: skyFonts.bold, fontSize: 14, color: skyColors.textNavy },
  mealMeta: { fontFamily: skyFonts.medium, fontSize: 11.5, color: skyColors.textSecondary, marginTop: 2 },
  mealActions: { flexDirection: 'row', gap: 6 },
  mealActionBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: '#EBF4FE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  disclaimerText: {
    fontFamily: skyFonts.regular,
    fontSize: 10.5,
    color: skyColors.textTertiary,
    textAlign: 'center',
    marginTop: 4,
  },
  lockCardInner: { alignItems: 'center', gap: 12 },
  lockIconWrap: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: skyColors.amberSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lockTitle: { fontFamily: skyFonts.bold, fontSize: 20, color: skyColors.textNavy, textAlign: 'center' },
  lockSub: { fontFamily: skyFonts.regular, fontSize: 14, color: skyColors.textSecondary, textAlign: 'center', lineHeight: 20 },
  ctaShadow: {
    width: '100%',
    borderRadius: 999,
    ...Platform.select({
      ios: { shadowColor: skyColors.primaryBlue, shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.25, shadowRadius: 16 },
      android: { elevation: 4 },
    }),
  },
  ctaPill: { height: 50, borderRadius: 999, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  ctaText: { fontFamily: skyFonts.bold, fontSize: 15, color: '#FFFFFF' },
  targetBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(4, 30, 58, 0.42)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  targetModalCard: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 20,
    borderWidth: 1,
    borderColor: '#E2EEFC',
  },
  targetModalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  targetModalTitle: { fontFamily: skyFonts.bold, fontSize: 17, color: skyColors.textNavy },
  closeMiniBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F3F8FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  targetModalHint: { fontFamily: skyFonts.regular, fontSize: 13, color: skyColors.textSecondary, marginBottom: 12 },
  targetInput: {
    height: 48,
    borderRadius: 14,
    backgroundColor: '#F3F8FF',
    borderWidth: 1.5,
    borderColor: '#DCE7F5',
    paddingHorizontal: 14,
    fontFamily: skyFonts.bold,
    fontSize: 18,
    color: skyColors.textNavy,
    marginBottom: 16,
  },
  targetModalActions: { flexDirection: 'row', gap: 10 },
  resetTargetBtn: {
    flex: 1,
    height: 44,
    borderRadius: 999,
    backgroundColor: '#EBF4FE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  resetTargetText: { fontFamily: skyFonts.semiBold, fontSize: 13, color: skyColors.primaryBlue },
  saveTargetBtn: {
    flex: 1,
    height: 44,
    borderRadius: 999,
    backgroundColor: skyColors.primaryBlue,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveTargetText: { fontFamily: skyFonts.bold, fontSize: 13, color: '#FFFFFF' },
});
