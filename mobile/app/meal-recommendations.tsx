import React, { useMemo } from 'react';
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
import { useRouter } from 'expo-router';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { ArrowLeft, Plus } from 'lucide-react-native';

import { useAppStore } from '../lib/store';
import { getLocalTodayDateStr } from '../lib/dates';
import { recommendMealsFromCatalog } from '../lib/meal-recommendations';
import { useSafeLayout } from '../hooks/useSafeLayout';
import { choreography, haptics } from '../lib/animations';
import { skyColors, skyFonts } from '../lib/theme';
import SkyCard from '../components/sky/SkyCard';

export default function MealRecommendationsScreen() {
  const router = useRouter();
  const safeLayout = useSafeLayout();
  const reduceMotion = useReducedMotion();

  const livePresetMeals = useAppStore((s) => s.livePresetMeals);
  const meals = useAppStore((s) => s.meals);
  const quizData = useAppStore((s) => s.quizData);
  const addMeal = useAppStore((s) => s.addMeal);

  const todayStr = getLocalTodayDateStr();
  const todayMeals = useMemo(
    () => meals.filter((m) => m.date === todayStr || (!m.date && Boolean(m.time))),
    [meals, todayStr]
  );

  const loggedToday = useMemo(
    () => ({
      calories: todayMeals.reduce((s, m) => s + (Number(m.calories) || 0), 0),
      protein: todayMeals.reduce((s, m) => s + (Number(m.protein) || 0), 0),
      carbs: todayMeals.reduce((s, m) => s + (Number(m.carbs) || 0), 0),
      fat: todayMeals.reduce((s, m) => s + (Number(m.fat) || 0), 0),
    }),
    [todayMeals]
  );

  const { recommendations, remaining, targetsMet, usedNameFilterForVegetarian } = useMemo(
    () =>
      recommendMealsFromCatalog({
        catalog: livePresetMeals.map((f) => ({
          id: f.id,
          name: f.name,
          calories: f.calories,
          protein: f.protein,
          carbs: f.carbs,
          fat: f.fat,
          servingSize: f.servingSize,
          category: f.category,
          clinicalRationale: f.clinicalRationale,
          isVerified: f.isVerified,
        })),
        loggedToday,
        loggedNamesToday: todayMeals.map((m) => m.name),
        dietType: quizData?.dietType,
        gender: quizData?.gender,
        limit: 6,
      }),
    [livePresetMeals, loggedToday, todayMeals, quizData?.dietType]
  );

  const handleLog = (food: any) => {
    haptics.success();
    addMeal({
      name: food.name,
      calories: Math.round(food.calories),
      protein: Number(food.protein) || 0,
      carbs: Number(food.carbs) || 0,
      fat: Number(food.fat) || 0,
      servingSize: food.servingSize || '1 serving',
      date: todayStr,
      time: new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }),
      category: food.category || 'High Protein',
    });
    router.back();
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
            accessibilityLabel="Back to Nutrition"
          >
            <ArrowLeft size={20} color={skyColors.textNavy} strokeWidth={2.4} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Meal recommendations</Text>
          <View style={{ width: 42 }} />
        </View>

        <ScrollView
          contentContainerStyle={[
            styles.content,
            {
              paddingHorizontal: safeLayout.horizontalPadding,
              paddingBottom: safeLayout.sheetBottomPadding + 24,
            },
          ]}
          showsVerticalScrollIndicator={false}
        >
          <Text style={styles.subtitle}>
            {targetsMet
              ? 'All daily calorie and macro targets have been met for today.'
              : `Picks ranked for your remaining ${remaining.calories} kcal • ${Math.round(remaining.protein)}g P • ${Math.round(remaining.carbs)}g C • ${Math.round(remaining.fat)}g F. Tap any meal to log it.`}
          </Text>

          {usedNameFilterForVegetarian ? (
            <View style={styles.noticePill}>
              <Text style={styles.noticeText}>
                Filtered by food name keywords only — community foods are not formally certified vegetarian.
              </Text>
            </View>
          ) : null}

          {recommendations.map((rec, idx) => (
            <Animated.View
              key={rec.food.id}
              entering={reduceMotion ? undefined : choreography.card(idx)}
            >
              <Pressable
                onPress={() => handleLog(rec.food)}
                style={({ pressed }) => [pressed && { transform: [{ scale: 0.985 }] }]}
                accessibilityRole="button"
                accessibilityLabel={`Log ${rec.food.name}`}
              >
                <SkyCard radius={24} padding={18} innerStyle={styles.cardInner}>
                  <View style={styles.cardTop}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.mealName}>{rec.food.name}</Text>
                      <View style={styles.badgeRow}>
                        <View style={styles.catBadge}>
                          <Text style={styles.catBadgeText}>
                            {rec.food.category || 'Balanced'}
                          </Text>
                        </View>
                        {rec.food.isVerified === false ? (
                          <View style={styles.communityBadge}>
                            <Text style={styles.communityBadgeText}>Community</Text>
                          </View>
                        ) : null}
                      </View>
                    </View>
                    <View style={styles.addCircle}>
                      <Plus size={18} color={skyColors.primaryBlue} strokeWidth={2.6} />
                    </View>
                  </View>

                  <Text style={styles.gapText}>{rec.gapSummary}</Text>

                  <View style={styles.macroGrid}>
                    <View style={styles.macroChip}>
                      <Text style={styles.macroVal}>{Math.round(rec.food.calories)}</Text>
                      <Text style={styles.macroLbl}>kcal</Text>
                    </View>
                    <View style={styles.macroChip}>
                      <Text style={styles.macroVal}>{Math.round(rec.food.protein)}g</Text>
                      <Text style={styles.macroLbl}>Protein</Text>
                    </View>
                    <View style={styles.macroChip}>
                      <Text style={styles.macroVal}>{Math.round(rec.food.carbs)}g</Text>
                      <Text style={styles.macroLbl}>Carbs</Text>
                    </View>
                    <View style={styles.macroChip}>
                      <Text style={styles.macroVal}>{Math.round(rec.food.fat)}g</Text>
                      <Text style={styles.macroLbl}>Fat</Text>
                    </View>
                  </View>
                </SkyCard>
              </Pressable>
            </Animated.View>
          ))}
        </ScrollView>
      </SafeAreaView>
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
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 6,
    paddingHorizontal: 18,
    paddingBottom: 12,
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
    ...Platform.select({ android: { elevation: 1 }, default: {} }),
  },
  headerTitle: {
    fontFamily: skyFonts.extraBold,
    fontSize: 18,
    color: skyColors.textNavy,
    letterSpacing: -0.36,
  },
  content: {
    gap: 14,
  },
  subtitle: {
    fontFamily: skyFonts.medium,
    fontSize: 13.5,
    color: skyColors.textSecondary,
    lineHeight: 20,
    paddingHorizontal: 2,
  },
  noticePill: {
    backgroundColor: skyColors.surfaceTint,
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  noticeText: {
    fontFamily: skyFonts.medium,
    fontSize: 12,
    color: skyColors.primaryBlue,
    lineHeight: 17,
  },
  cardInner: {
    gap: 12,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  mealName: {
    fontFamily: skyFonts.extraBold,
    fontSize: 16.5,
    color: skyColors.textNavy,
  },
  badgeRow: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 6,
  },
  catBadge: {
    backgroundColor: skyColors.surfaceTint,
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 999,
  },
  catBadgeText: {
    fontFamily: skyFonts.bold,
    fontSize: 11,
    color: skyColors.primaryBlue,
  },
  communityBadge: {
    backgroundColor: '#FEF3C7',
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 999,
  },
  communityBadgeText: {
    fontFamily: skyFonts.bold,
    fontSize: 11,
    color: '#B45309',
  },
  addCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: skyColors.surfaceTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gapText: {
    fontFamily: skyFonts.medium,
    fontSize: 13,
    color: skyColors.textSecondary,
    lineHeight: 18,
  },
  macroGrid: {
    flexDirection: 'row',
    gap: 8,
  },
  macroChip: {
    flex: 1,
    backgroundColor: skyColors.bgApp,
    borderRadius: 12,
    paddingVertical: 8,
    alignItems: 'center',
  },
  macroVal: {
    fontFamily: skyFonts.extraBold,
    fontSize: 14,
    color: skyColors.textNavy,
    fontVariant: ['tabular-nums'],
  },
  macroLbl: {
    fontFamily: skyFonts.medium,
    fontSize: 10.5,
    color: skyColors.textTertiary,
    marginTop: 1,
  },
});
