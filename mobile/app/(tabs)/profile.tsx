import React, { useMemo, useState } from 'react';
import {
  Platform,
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
import {
  ArrowLeft,
  Award,
  ChevronRight,
  Crown,
  Pencil,
  ShieldCheck,
} from 'lucide-react-native';

import { useAppStore } from '../../lib/store';
import { calculateTarget, cmToFtIn } from '../../lib/growth-calc';
import { useSafeLayout } from '../../hooks/useSafeLayout';
import { choreography, haptics } from '../../lib/animations';
import { skyColors, skyFonts } from '../../lib/theme';

import SkyCard from '../../components/sky/SkyCard';
import SkyRadialGlow from '../../components/sky/SkyRadialGlow';
import BottomSheet from '../../components/ui/BottomSheet';
import SkyInput from '../../components/ui/SkyInput';
import PrimaryPillButton from '../../components/ui/PrimaryPillButton';
import BadgeModal from '../../components/BadgeModal';

export default function ProfileScreen() {
  const router = useRouter();
  const safeLayout = useSafeLayout();
  const reduceMotion = useReducedMotion();

  const user = useAppStore((s) => s.user);
  const quizData = useAppStore((s) => s.quizData);
  const setUser = useAppStore((s) => s.setUser);
  const setQuizData = useAppStore((s) => s.setQuizData);
  const badges = useAppStore((s) => s.badges);
  const unlockedBadgeIds = useAppStore((s) => s.unlockedBadgeIds);
  const subscriptionTier = useAppStore((s) => s.subscriptionTier);
  const getAiQuota = useAppStore((s) => s.getAiQuota);

  const [editOpen, setEditOpen] = useState(false);
  const [editName, setEditName] = useState(user?.name || '');
  const [editHeight, setEditHeight] = useState(String(quizData?.currentHeight || 172.4));
  const [editAge, setEditAge] = useState(String(quizData?.age || 17));
  const [selectedBadge, setSelectedBadge] = useState<any | null>(null);

  const safeData = quizData || {
    gender: 'male' as const,
    age: 17,
    ethnicity: 'Global Population Standard',
    currentHeight: 172.4,
    fatherHeight: 178,
    motherHeight: 164,
    growthRate: '2 – 5 cm / year',
    shoeSize: 9,
    sleepHours: '8 – 10 hours',
    dietType: 'High protein balanced',
    smokeDrink: 'No, never',
    sittingHours: '4 – 8 hrs',
    motivation: 'Maximize my genetic height potential',
    dreamHeight: 183,
    activityLevel: 'Moderate Active',
  };

  const result = useMemo(() => calculateTarget(safeData), [safeData]);
  const ceilingCm = Number((result?.target || safeData.currentHeight + 6.2).toFixed(1));
  const gainCm = Number(Math.max(0, ceilingCm - safeData.currentHeight).toFixed(1));
  const displayName = user?.name || 'Tallgrame Member';
  const initial = displayName.trim().charAt(0).toUpperCase() || 'T';
  const quota = getAiQuota();

  const handleSaveProfile = () => {
    const cleanName = editName.trim() || displayName;
    const h = parseFloat(editHeight) || safeData.currentHeight;
    const a = parseInt(editAge, 10) || safeData.age;
    if (user) {
      setUser({ ...user, name: cleanName });
    }
    setQuizData({ ...safeData, currentHeight: h, age: a });
    haptics.success();
    setEditOpen(false);
  };

  const baselineRows = [
    { label: 'Current Height', value: `${safeData.currentHeight} cm (${cmToFtIn(safeData.currentHeight)})` },
    { label: 'Biological Age', value: `${safeData.age} Years` },
    { label: 'Biological Sex', value: safeData.gender === 'female' ? 'Female' : 'Male' },
    { label: 'Shoe Size', value: `${safeData.shoeSize || 9} US` },
    { label: 'Dream Height', value: `${safeData.dreamHeight || 183} cm (${cmToFtIn(safeData.dreamHeight || 183)})` },
  ];

  return (
    <View style={styles.root}>
      <StatusBar style="dark" />
      <SkyRadialGlow opacity={0.12} heightRatio={0.45} />

      <SafeAreaView edges={['top', 'left', 'right']} style={styles.safe}>
        {/* Top Bar — exact profile.html */}
        <View style={styles.topBar}>
          <TouchableOpacity
            onPress={() => {
              haptics.selection();
              router.replace('/(tabs)/home');
            }}
            style={styles.headerBtn}
            accessibilityRole="button"
            accessibilityLabel="Back to Home"
          >
            <ArrowLeft size={20} color={skyColors.textNavy} strokeWidth={2.4} />
          </TouchableOpacity>
          <Text style={styles.pageTitle}>Profile</Text>
          <TouchableOpacity
            onPress={() => {
              haptics.selection();
              setEditName(displayName);
              setEditHeight(String(safeData.currentHeight));
              setEditAge(String(safeData.age));
              setEditOpen(true);
            }}
            style={styles.headerBtn}
            accessibilityRole="button"
            accessibilityLabel="Edit Profile"
          >
            <Pencil size={17} color={skyColors.textNavy} />
          </TouchableOpacity>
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
          {/* Identity Card */}
          <Animated.View entering={reduceMotion ? undefined : choreography.hero()}>
            <SkyCard radius={26} padding={18} innerStyle={styles.bioRow}>
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>{initial}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.userName}>{displayName}</Text>
                <Text style={styles.userMeta}>
                  {safeData.age} yo • {safeData.gender === 'female' ? 'Female' : 'Male'}
                </Text>
              </View>
              <View style={styles.calibratedPill}>
                <ShieldCheck size={13} color={skyColors.primaryBlue} />
                <Text style={styles.calibratedText}>Calibrated</Text>
              </View>
            </SkyCard>
          </Animated.View>

          {/* Subscription Plan Entry Tile (links to plans.html -> /membership) */}
          <Animated.View entering={reduceMotion ? undefined : choreography.cta()}>
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => {
                haptics.ctaPress();
                router.push('/membership');
              }}
              accessibilityRole="button"
              accessibilityLabel="Manage Subscription Plan"
            >
              <SkyCard radius={24} padding={16} innerStyle={styles.planTile}>
                <View style={styles.planIcon}>
                  <Crown size={20} color={skyColors.primaryBlue} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.planTitle}>{subscriptionTier || 'Free Starter'} Plan</Text>
                  <Text style={styles.planSub}>
                    AI Quota: {quota.remaining === 9999 ? 'Unlimited' : `${quota.remaining}/${quota.limit} left today`}
                  </Text>
                </View>
                <ChevronRight size={18} color={skyColors.textTertiary} />
              </SkyCard>
            </TouchableOpacity>
          </Animated.View>

          {/* Biological Baseline Card */}
          <Text style={styles.secTitle}>Your Biological Baseline</Text>
          <Animated.View entering={reduceMotion ? undefined : choreography.card(0)}>
            <SkyCard radius={24} padding={18} innerStyle={styles.rowsCard}>
              {baselineRows.map((row, idx) => (
                <View
                  key={row.label}
                  style={[styles.kvRow, idx < baselineRows.length - 1 && styles.kvBorder]}
                >
                  <Text style={styles.kvLabel}>{row.label}</Text>
                  <Text style={styles.kvValue}>{row.value}</Text>
                </View>
              ))}
            </SkyCard>
          </Animated.View>

          {/* Parental Genetics & Ceiling */}
          <Text style={styles.secTitle}>Parental Genetics & Ceiling</Text>
          <Animated.View entering={reduceMotion ? undefined : choreography.card(1)}>
            <SkyCard radius={24} padding={18} innerStyle={styles.rowsCard}>
              <View style={[styles.kvRow, styles.kvBorder]}>
                <Text style={styles.kvLabel}>Father’s Height</Text>
                <Text style={styles.kvValue}>
                  {safeData.fatherHeight} cm ({cmToFtIn(safeData.fatherHeight)})
                </Text>
              </View>
              <View style={[styles.kvRow, styles.kvBorder]}>
                <Text style={styles.kvLabel}>Mother’s Height</Text>
                <Text style={styles.kvValue}>
                  {safeData.motherHeight} cm ({cmToFtIn(safeData.motherHeight)})
                </Text>
              </View>
              <View style={styles.kvRow}>
                <Text style={styles.kvLabel}>Genetics Ceiling</Text>
                <View style={styles.ceilingRight}>
                  <Text style={styles.ceilingVal}>{ceilingCm} cm</Text>
                  <View style={styles.gainPill}>
                    <Text style={styles.gainText}>+{gainCm} cm</Text>
                  </View>
                </View>
              </View>
            </SkyCard>
          </Animated.View>

          {/* Achievement Badges (Preserved) */}
          <Text style={styles.secTitle}>
            Achievements ({unlockedBadgeIds.length}/{badges.length})
          </Text>
          <View style={styles.badgesGrid}>
            {badges.slice(0, 6).map((b) => {
              const unlocked = unlockedBadgeIds.includes(b.id);
              return (
                <TouchableOpacity
                  key={b.id}
                  onPress={() => {
                    haptics.selection();
                    setSelectedBadge(b);
                  }}
                  style={[styles.badgeCell, !unlocked && { opacity: 0.5 }]}
                  accessibilityRole="button"
                >
                  <Award size={20} color={unlocked ? skyColors.primaryBlue : skyColors.textTertiary} />
                  <Text style={styles.badgeLabel} numberOfLines={1}>{b.title}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </ScrollView>
      </SafeAreaView>

      <BottomSheet
        visible={editOpen}
        variant="sky"
        title="Edit Profile"
        onClose={() => setEditOpen(false)}
      >
        <View style={{ gap: 12, paddingBottom: safeLayout.sheetBottomPadding }}>
          <SkyInput label="Full Name" value={editName} onChangeText={setEditName} />
          <SkyInput label="Current Height (cm)" value={editHeight} onChangeText={setEditHeight} keyboardType="numeric" />
          <SkyInput label="Age (years)" value={editAge} onChangeText={setEditAge} keyboardType="numeric" />
          <PrimaryPillButton title="Save Changes" onPress={handleSaveProfile} />
        </View>
      </BottomSheet>

      <BadgeModal
        visible={Boolean(selectedBadge)}
        badge={selectedBadge}
        isUnlocked={Boolean(selectedBadge && unlockedBadgeIds.includes(selectedBadge.id))}
        onClose={() => setSelectedBadge(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: skyColors.bgApp },
  safe: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 6,
    paddingHorizontal: 20,
    paddingBottom: 14,
  },
  headerBtn: {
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
  pageTitle: { fontFamily: skyFonts.extraBold, fontSize: 18, color: skyColors.textNavy },
  content: { gap: 14 },
  bioRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: skyColors.primaryBlue,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontFamily: skyFonts.extraBold, fontSize: 22, color: '#FFFFFF' },
  userName: { fontFamily: skyFonts.extraBold, fontSize: 17, color: skyColors.textNavy },
  userMeta: { fontFamily: skyFonts.medium, fontSize: 13, color: skyColors.textSecondary, marginTop: 2 },
  calibratedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: skyColors.surfaceTint,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 999,
  },
  calibratedText: { fontFamily: skyFonts.bold, fontSize: 11.5, color: skyColors.primaryBlue },
  planTile: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  planIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: skyColors.surfaceTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  planTitle: { fontFamily: skyFonts.bold, fontSize: 15, color: skyColors.textNavy },
  planSub: { fontFamily: skyFonts.medium, fontSize: 12.5, color: skyColors.textSecondary, marginTop: 2 },
  secTitle: { fontFamily: skyFonts.extraBold, fontSize: 16, color: skyColors.textNavy, paddingHorizontal: 4, marginTop: 4 },
  rowsCard: { gap: 0 },
  kvRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 11 },
  kvBorder: { borderBottomWidth: 1, borderBottomColor: 'rgba(4, 30, 58, 0.05)' },
  kvLabel: { fontFamily: skyFonts.medium, fontSize: 13.5, color: skyColors.textSecondary },
  kvValue: { fontFamily: skyFonts.bold, fontSize: 13.5, color: skyColors.textNavy },
  ceilingRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  ceilingVal: { fontFamily: skyFonts.extraBold, fontSize: 15, color: skyColors.primaryBlue },
  gainPill: { backgroundColor: skyColors.surfaceTint, paddingVertical: 3, paddingHorizontal: 8, borderRadius: 999 },
  gainText: { fontFamily: skyFonts.bold, fontSize: 11.5, color: skyColors.primaryBlue },
  badgesGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  badgeCell: {
    width: '31%',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 12,
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: 'rgba(4, 30, 58, 0.06)',
  },
  badgeLabel: { fontFamily: skyFonts.semiBold, fontSize: 11.5, color: skyColors.textNavy, textAlign: 'center' },
});
