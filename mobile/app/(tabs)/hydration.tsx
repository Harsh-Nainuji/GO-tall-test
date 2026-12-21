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
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { Calendar, Plus, RotateCcw } from 'lucide-react-native';

import { useAppStore } from '../../lib/store';
import { useWaterStore } from '../../store/waterStore';
import { resolvePlanEntitlements } from '../../lib/entitlements';
import { useSafeLayout } from '../../hooks/useSafeLayout';
import { choreography, haptics } from '../../lib/animations';
import { skyColors, skyFonts } from '../../lib/theme';

import { getBaselineTargets, HEALTH_DISCLAIMER_SHORT } from '../../lib/nutrition-targets';
import GrowSubNav from '../../components/ui/GrowSubNav';
import SkyCard from '../../components/sky/SkyCard';
import { AnimatedNumber, AnimatedRingGauge } from '../../components/sky/ReactiveCharts';
import { DropletGlyphIcon } from '../../components/sky/TallgramIcons';
import WaterSizePicker from '../../components/water/WaterSizePicker';
import MonthlyWater from '../../components/water/MonthlyWater';

export default function HydrationScreen() {
  const safeLayout = useSafeLayout();
  const reduceMotion = useReducedMotion();

  const isPremium = useAppStore((s) => s.isPremium);
  const quizData = useAppStore((s) => s.quizData);
  const activePlanId = useAppStore((s) => s.activePlanId);
  const subscriptionTier = useAppStore((s) => s.subscriptionTier);
  const liveCatalogPlans = useAppStore((s) => s.liveCatalogPlans);

  const baselineWaterMl = useMemo(() => getBaselineTargets(quizData?.gender).waterMl, [quizData?.gender]);
  const todayLogs = useWaterStore((s) => s.todayLogs);
  const goal = useWaterStore((s) => s.goal) || baselineWaterMl;
  const loadToday = useWaterStore((s) => s.loadToday);
  const addLog = useWaterStore((s) => s.addLog);
  const undoLast = useWaterStore((s) => s.undoLast);
  const getStreak = useWaterStore((s) => s.getStreak);

  const [pickerVisible, setPickerVisible] = useState(false);
  const [calendarVisible, setCalendarVisible] = useState(false);

  useEffect(() => {
    loadToday().catch(() => {});
  }, [loadToday]);

  const entitlements = useMemo(
    () => resolvePlanEntitlements(activePlanId, isPremium, subscriptionTier, liveCatalogPlans),
    [activePlanId, isPremium, subscriptionTier, liveCatalogPlans]
  );

  const totalMl = todayLogs.reduce((sum, l) => sum + (l.amount_ml || 0), 0);
  const pct = Math.min(100, Math.round((totalMl / Math.max(1, goal)) * 100));
  const streak = getStreak();

  return (
    <View style={styles.root}>
      <StatusBar style="dark" />
      <SafeAreaView edges={['top', 'left', 'right']} style={styles.safe}>
        <GrowSubNav
          activeTab="hydration"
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
          {/* Main Hydration Card — exact hydration.html */}
          <Animated.View entering={reduceMotion ? undefined : choreography.hero()}>
            <SkyCard radius={28} paddingHorizontal={18} paddingTop={20} paddingBottom={22} innerStyle={styles.heroInner}>
              <View style={styles.topRow}>
                <View style={styles.dayChip}>
                  <Text style={styles.dayChipText}>
                    {streak > 0 ? `${streak}d streak` : 'Day 1'}
                  </Text>
                </View>

                <View style={styles.topActions}>
                  {todayLogs.length > 0 ? (
                    <TouchableOpacity
                      onPress={async () => {
                        haptics.selection();
                        await undoLast();
                      }}
                      style={styles.smallBtn}
                      accessibilityRole="button"
                      accessibilityLabel="Undo last water log"
                    >
                      <RotateCcw size={16} color={skyColors.textSecondary} />
                    </TouchableOpacity>
                  ) : null}
                  <TouchableOpacity
                    onPress={() => {
                      haptics.selection();
                      setCalendarVisible(true);
                    }}
                    style={styles.smallBtn}
                    accessibilityRole="button"
                    accessibilityLabel="Monthly Hydration Calendar"
                  >
                    <Calendar size={16} color={skyColors.primaryBlue} />
                  </TouchableOpacity>
                </View>
              </View>

              <Text style={styles.kicker}>Daily Hydration Score</Text>

              <AnimatedRingGauge progress={pct / 100} size={196} strokeWidth={14}>
                <AnimatedNumber
                  value={pct}
                  suffix="%"
                  style={{ fontFamily: skyFonts.extraBold, fontSize: 36, color: skyColors.textNavy, fontVariant: ['tabular-nums'] }}
                />
                <Text style={{ fontFamily: skyFonts.medium, fontSize: 12.5, color: skyColors.textSecondary, marginTop: 2 }}>
                  {totalMl.toLocaleString('en-US')} / {goal.toLocaleString('en-US')} ml
                </Text>
              </AnimatedRingGauge>

              <Text style={styles.caption}>Total water baseline (food + fluids, NASEM AI)</Text>

              <Pressable
                onPress={() => {
                  haptics.ctaPress();
                  setPickerVisible(true);
                }}
                style={({ pressed }) => [styles.ctaShadow, pressed && { transform: [{ scale: 0.98 }] }]}
                accessibilityRole="button"
                accessibilityLabel="Add Water"
              >
                <LinearGradient
                  colors={['#2B9BF7', '#158DF2']}
                  start={{ x: 0.5, y: 0 }}
                  end={{ x: 0.5, y: 1 }}
                  style={styles.ctaPill}
                >
                  <Plus size={18} color="#FFFFFF" strokeWidth={2.6} />
                  <Text style={styles.ctaText}>Add Water</Text>
                </LinearGradient>
              </Pressable>
            </SkyCard>
          </Animated.View>

          {/* Today's Water Logs */}
          {todayLogs.length > 0 ? (
            <Animated.View entering={reduceMotion ? undefined : choreography.card(0)}>
              <SkyCard radius={24} padding={16} innerStyle={styles.logsInner}>
                <Text style={styles.logsTitle}>Today’s Logs ({todayLogs.length})</Text>
                {[...todayLogs].reverse().map((entry) => (
                  <View key={entry.id} style={styles.logRow}>
                    <View style={styles.logLeft}>
                      <View style={styles.dropWell}>
                        <DropletGlyphIcon size={16} color={skyColors.primaryBlue} />
                      </View>
                      <Text style={styles.logLabel}>{entry.size_label || 'Water'}</Text>
                    </View>
                    <Text style={styles.logAmount}>+{entry.amount_ml} ml</Text>
                  </View>
                ))}
              </SkyCard>
            </Animated.View>
          ) : null}

          <Text style={{ fontFamily: skyFonts.regular, fontSize: 11, color: skyColors.textTertiary, lineHeight: 16, textAlign: 'center', paddingHorizontal: 4 }}>
            {HEALTH_DISCLAIMER_SHORT}
          </Text>
        </ScrollView>
      </SafeAreaView>

      <WaterSizePicker
        visible={pickerVisible}
        onClose={() => setPickerVisible(false)}
        onSelectAmount={async (amountMl, label) => {
          setPickerVisible(false);
          const ok = await addLog(amountMl, label);
          if (ok) haptics.success();
        }}
      />

      <MonthlyWater
        visible={calendarVisible}
        onClose={() => setCalendarVisible(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: skyColors.bgApp },
  safe: { flex: 1 },
  content: { gap: 16 },
  heroInner: { alignItems: 'center', gap: 16 },
  topRow: { width: '100%', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  dayChip: { backgroundColor: skyColors.surfaceTint, paddingVertical: 6, paddingHorizontal: 14, borderRadius: 999 },
  dayChipText: { fontFamily: skyFonts.bold, fontSize: 12, color: skyColors.primaryBlue },
  topActions: { flexDirection: 'row', gap: 8 },
  smallBtn: { width: 36, height: 36, borderRadius: 12, backgroundColor: skyColors.bgApp, alignItems: 'center', justifyContent: 'center' },
  kicker: { fontFamily: skyFonts.extraBold, fontSize: 18, color: skyColors.textNavy },
  caption: { fontFamily: skyFonts.medium, fontSize: 13.5, color: skyColors.textSecondary },
  ctaShadow: {
    width: '100%',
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
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  ctaText: { fontFamily: skyFonts.bold, fontSize: 15, color: '#FFFFFF' },
  logsInner: { gap: 10 },
  logsTitle: { fontFamily: skyFonts.extraBold, fontSize: 15.5, color: skyColors.textNavy },
  logRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 4 },
  logLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dropWell: { width: 30, height: 30, borderRadius: 10, backgroundColor: skyColors.surfaceTint, alignItems: 'center', justifyContent: 'center' },
  logLabel: { fontFamily: skyFonts.semiBold, fontSize: 14, color: skyColors.textNavy },
  logAmount: { fontFamily: skyFonts.bold, fontSize: 14, color: skyColors.primaryBlue, fontVariant: ['tabular-nums'] },
});
