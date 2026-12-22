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
import { Crown, Sun } from 'lucide-react-native';

import { useAppStore } from '../../lib/store';
import { getLocalTodayDateStr } from '../../lib/dates';
import { resolvePlanEntitlements } from '../../lib/entitlements';
import { SLEEP_GOAL_HOURS } from '../../lib/constants';
import { HEALTH_DISCLAIMER_SHORT } from '../../lib/nutrition-targets';
import { useSafeLayout } from '../../hooks/useSafeLayout';
import { choreography, haptics } from '../../lib/animations';
import { skyColors, skyFonts } from '../../lib/theme';

import { AnimatedBarColumn } from '../../components/sky/ReactiveCharts';
import GrowSubNav from '../../components/ui/GrowSubNav';
import SkyCard from '../../components/sky/SkyCard';
import { MoonGlyphIcon } from '../../components/sky/TallgramIcons';
import SleepSchedulerModal from '../../components/SleepSchedulerModal';

function formatHM(hours: number): string {
  if (!hours || hours <= 0) return '0h 0m';
  const mins = Math.round(hours * 60);
  return `${Math.floor(mins / 60)} hr ${mins % 60} min`;
}

export default function SleepScreen() {
  const router = useRouter();
  const safeLayout = useSafeLayout();
  const reduceMotion = useReducedMotion();

  const [schedulerVisible, setSchedulerVisible] = useState(false);

  const sleepLogs = useAppStore((s) => s.sleepLogs);
  const sleepTargetHours = useAppStore((s) => s.sleepTargetHours) || SLEEP_GOAL_HOURS;
  const isPremium = useAppStore((s) => s.isPremium);
  const activePlanId = useAppStore((s) => s.activePlanId);
  const subscriptionTier = useAppStore((s) => s.subscriptionTier);
  const liveCatalogPlans = useAppStore((s) => s.liveCatalogPlans);

  const entitlements = useMemo(
    () => resolvePlanEntitlements(activePlanId, isPremium, subscriptionTier, liveCatalogPlans),
    [activePlanId, isPremium, subscriptionTier, liveCatalogPlans]
  );

  const weekData = useMemo(() => {
    const out = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const dateStr = getLocalTodayDateStr(d);
      const match = sleepLogs.find((l) => l.date === dateStr);
      out.push({
        day: d.toLocaleDateString('en-US', { weekday: 'short' }).slice(0, 2).toUpperCase(),
        date: dateStr,
        hours: match ? match.hours : 0,
        bedtime: match?.bedtime || '10:30 PM',
        wakeup: match?.wakeupTime || '7:10 AM',
      });
    }
    return out;
  }, [sleepLogs]);

  const latest = sleepLogs.length > 0 ? sleepLogs[sleepLogs.length - 1] : null;
  const loggedHours = latest ? latest.hours : 0;
  const meetsGoal = loggedHours >= sleepTargetHours;
  const validDays = weekData.filter((d) => d.hours > 0);
  const avgHours =
    validDays.length > 0
      ? validDays.reduce((s, d) => s + d.hours, 0) / validDays.length
      : 0;

  return (
    <View style={styles.root}>
      <StatusBar style="dark" />
      <SafeAreaView edges={['top', 'left', 'right']} style={styles.safe}>
        <GrowSubNav
          activeTab="sleep"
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
          {/* Main Sleep Card — exact sleep.html */}
          <Animated.View entering={reduceMotion ? undefined : choreography.hero()}>
            <SkyCard radius={28} paddingHorizontal={18} paddingTop={20} paddingBottom={22} innerStyle={styles.cardInner}>
              <View style={styles.timeRow}>
                <TouchableOpacity
                  onPress={() => {
                    haptics.selection();
                    setSchedulerVisible(true);
                  }}
                  style={styles.timeTile}
                  accessibilityRole="button"
                >
                  <View style={styles.tileHead}>
                    <MoonGlyphIcon size={16} color={skyColors.primaryBlue} />
                    <Text style={styles.tileLabel}>Bedtime</Text>
                  </View>
                  <Text style={styles.tileVal}>{latest?.bedtime || '10:30 PM'}</Text>
                  <Text style={styles.tileSub}>Yesterday</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => {
                    haptics.selection();
                    setSchedulerVisible(true);
                  }}
                  style={styles.timeTile}
                  accessibilityRole="button"
                >
                  <View style={styles.tileHead}>
                    <Sun size={16} color={skyColors.amber} />
                    <Text style={styles.tileLabel}>Wake Up</Text>
                  </View>
                  <Text style={styles.tileVal}>{latest?.wakeupTime || '7:10 AM'}</Text>
                  <Text style={styles.tileSub}>Today</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.durationBox}>
                <Text style={styles.durationVal}>{formatHM(loggedHours)}</Text>
                <Text style={styles.durationSub}>
                  {meetsGoal
                    ? `Meets your ${sleepTargetHours} hr daily sleep goal`
                    : `Target: ${sleepTargetHours} hr daily sleep goal`}
                </Text>
              </View>

              <Pressable
                onPress={() => {
                  haptics.ctaPress();
                  setSchedulerVisible(true);
                }}
                style={({ pressed }) => [styles.ctaShadow, pressed && { transform: [{ scale: 0.98 }] }]}
                accessibilityRole="button"
                accessibilityLabel="Save Sleep Log"
              >
                <LinearGradient
                  colors={['#2B9BF7', '#158DF2']}
                  start={{ x: 0.5, y: 0 }}
                  end={{ x: 0.5, y: 1 }}
                  style={styles.ctaPill}
                >
                  <Text style={styles.ctaText}>Save Sleep Log</Text>
                </LinearGradient>
              </Pressable>
            </SkyCard>
          </Animated.View>

          {/* 7-Day Sleep History — exact sleep.html */}
          <Animated.View entering={reduceMotion ? undefined : choreography.card(0)}>
            <SkyCard radius={26} padding={18} innerStyle={styles.historyInner}>
              <View style={styles.historyHead}>
                <Text style={styles.historyTitle}>7-Day Sleep History</Text>
                <View style={styles.avgPill}>
                  <Text style={styles.avgText}>
                    Avg {Math.floor(avgHours)}h {Math.round((avgHours % 1) * 60)}m
                  </Text>
                </View>
              </View>

              <View style={styles.barChart}>
                {weekData.map((d, idx) => {
                  const hPct = Math.min(100, Math.round((d.hours / 10) * 100));
                  return <AnimatedBarColumn key={d.date} day={d.day} pct={hPct} index={idx} />;
                })}
              </View>
              <Text style={{ fontFamily: skyFonts.regular, fontSize: 11, color: skyColors.textTertiary, textAlign: 'center' }}>
                CDC / AASM adult reference: 7–9 hours/night • {HEALTH_DISCLAIMER_SHORT}
              </Text>
            </SkyCard>
          </Animated.View>

          {/* Preserved Pro Somatotropin Insight Gate */}
          {!entitlements.canAccessSomatotropinSleepSync ? (
            <TouchableOpacity
              onPress={() => {
                haptics.warning();
                router.push('/membership');
              }}
              activeOpacity={0.85}
            >
              <SkyCard radius={22} padding={16} innerStyle={styles.proRow}>
                <View style={styles.proIcon}>
                  <Crown size={18} color={skyColors.amber} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.proTitle}>Unlock hGH Sleep Analytics</Text>
                  <Text style={styles.proSub}>Upgrade to Pro for nocturnal somatotropin sync.</Text>
                </View>
              </SkyCard>
            </TouchableOpacity>
          ) : null}
        </ScrollView>
      </SafeAreaView>

      <SleepSchedulerModal
        visible={schedulerVisible}
        onClose={() => setSchedulerVisible(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: skyColors.bgApp },
  safe: { flex: 1 },
  content: { gap: 16 },
  cardInner: { gap: 16 },
  timeRow: { flexDirection: 'row', gap: 12 },
  timeTile: {
    flex: 1,
    backgroundColor: skyColors.bgApp,
    borderRadius: 18,
    padding: 14,
    gap: 4,
    borderWidth: 1,
    borderColor: 'rgba(4, 30, 58, 0.05)',
  },
  tileHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  tileLabel: { fontFamily: skyFonts.semiBold, fontSize: 12, color: skyColors.textSecondary },
  tileVal: { fontFamily: skyFonts.extraBold, fontSize: 20, color: skyColors.textNavy, fontVariant: ['tabular-nums'], marginTop: 2 },
  tileSub: { fontFamily: skyFonts.medium, fontSize: 11.5, color: skyColors.textTertiary },
  durationBox: { alignItems: 'center', paddingVertical: 6 },
  durationVal: { fontFamily: skyFonts.extraBold, fontSize: 26, color: skyColors.textNavy, fontVariant: ['tabular-nums'] },
  durationSub: { fontFamily: skyFonts.medium, fontSize: 13, color: skyColors.textSecondary, marginTop: 4 },
  ctaShadow: {
    borderRadius: 999,
    ...Platform.select({
      ios: { shadowColor: '#158DF2', shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.24, shadowRadius: 20 },
      android: { elevation: 4 },
      default: {},
    }),
  },
  ctaPill: { borderRadius: 999, paddingVertical: 15, alignItems: 'center', justifyContent: 'center' },
  ctaText: { fontFamily: skyFonts.bold, fontSize: 15, color: '#FFFFFF' },
  historyInner: { gap: 16 },
  historyHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  historyTitle: { fontFamily: skyFonts.extraBold, fontSize: 16.5, color: skyColors.textNavy },
  avgPill: { backgroundColor: skyColors.surfaceTint, paddingVertical: 4, paddingHorizontal: 10, borderRadius: 999 },
  avgText: { fontFamily: skyFonts.bold, fontSize: 12, color: skyColors.primaryBlue },
  barChart: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', height: 120, gap: 8 },
  barCol: { flex: 1, alignItems: 'center', gap: 6 },
  barWell: { width: '100%', height: 96, backgroundColor: skyColors.bgApp, borderRadius: 8, justifyContent: 'flex-end', overflow: 'hidden' },
  barFill: { width: '100%', borderTopLeftRadius: 8, borderTopRightRadius: 8 },
  barDay: { fontFamily: skyFonts.bold, fontSize: 11, color: skyColors.textTertiary },
  proRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  proIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: '#FEF3C7', alignItems: 'center', justifyContent: 'center' },
  proTitle: { fontFamily: skyFonts.bold, fontSize: 14.5, color: skyColors.textNavy },
  proSub: { fontFamily: skyFonts.medium, fontSize: 12, color: skyColors.textSecondary, marginTop: 2 },
});
