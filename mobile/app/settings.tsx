import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Modal,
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
  BookOpen,
  Bug,
  ChevronRight,
  Download,
  ExternalLink,
  FileText,
  LogOut,
  Mail,
  MessageSquare,
  Shield,
  Trash2,
} from 'lucide-react-native';

import { useAppStore } from '../lib/store';
import { useAuthStore } from '../store/authStore';
import { useWaterStore } from '../store/waterStore';
import { calculateTarget } from '../lib/growth-calc';
import { exportUserDataAsPdf } from '../lib/pdf-export';
import { HEALTH_DISCLAIMER_FULL, OFFICIAL_HEALTH_SOURCES } from '../lib/nutrition-targets';
import { useSafeLayout } from '../hooks/useSafeLayout';
import { choreography, haptics } from '../lib/animations';
import { skyColors, skyFonts } from '../lib/theme';
import SkyCard from '../components/sky/SkyCard';
import BottomSheet from '../components/ui/BottomSheet';
import PrimaryPillButton from '../components/ui/PrimaryPillButton';

export default function SettingsScreen() {
  const router = useRouter();
  const safeLayout = useSafeLayout();
  const reduceMotion = useReducedMotion();

  const user = useAppStore((s) => s.user);
  const quizData = useAppStore((s) => s.quizData);
  const subscriptionTier = useAppStore((s) => s.subscriptionTier);
  const activePlanId = useAppStore((s) => s.activePlanId);
  const streakDays = useAppStore((s) => s.streakDays);
  const completedStretches = useAppStore((s) => s.completedStretches);
  const workoutDaysPerWeek = useAppStore((s) => s.workoutDaysPerWeek);
  const meals = useAppStore((s) => s.meals);
  const sleepTargetHours = useAppStore((s) => s.sleepTargetHours);
  const sleepLogs = useAppStore((s) => s.sleepLogs);
  const todos = useAppStore((s) => s.todos);
  const unlockedBadgeIds = useAppStore((s) => s.unlockedBadgeIds);
  const badges = useAppStore((s) => s.badges);
  const chatMessages = useAppStore((s) => s.chatMessages);
  const signOutApp = useAppStore((s) => s.signOut);
  const deleteAccount = useAppStore((s) => s.deleteAccount);

  const waterLogs = useWaterStore((s) => s.todayLogs);
  const waterGoal = useWaterStore((s) => s.goal) || 2500;
  const resetWaterData = useWaterStore((s) => s.resetWaterData);
  const signOutAuth = useAuthStore((s) => s.signOut);

  const [exporting, setExporting] = useState(false);
  const [disclaimerOpen, setDisclaimerOpen] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const handleExportPdf = async () => {
    if (exporting) return;
    setExporting(true);
    haptics.ctaPress();
    try {
      const projection = quizData ? calculateTarget(quizData) : null;
      const res = await exportUserDataAsPdf({
        exportDate: new Date().toLocaleString(),
        user: user ? { id: user.id, name: user.name, email: user.email, provider: user.provider } : null,
        subscriptionTier,
        activePlanId,
        biometrics: quizData as any,
        projection,
        streakDays,
        completedStretches,
        workoutDaysPerWeek,
        meals: meals.map((m) => ({
          name: m.name,
          date: m.date,
          time: m.time,
          servingSize: m.servingSize,
          calories: m.calories,
          protein: m.protein,
          carbs: m.carbs,
          fat: m.fat,
        })),
        sleepTargetHours: sleepTargetHours || 8,
        sleepLogs,
        waterGoalMl: waterGoal,
        waterLogs,
        todos: todos.map((t) => ({ title: t.title, category: t.category, completed: t.completed })),
        unlockedBadgesCount: unlockedBadgeIds.length,
        totalBadgesCount: badges.length,
        chatMessagesCount: chatMessages.length,
      });
      if (res.success) {
        haptics.success();
      } else {
        haptics.error();
        Alert.alert('Export Failed', res.error || 'Could not generate PDF export.');
      }
    } finally {
      setExporting(false);
    }
  };

  const handleSignOut = async () => {
    haptics.warning();
    await signOutAuth().catch(() => {});
    signOutApp();
    router.replace('/');
  };

  const handleDeleteAccount = async () => {
    setDeleting(true);
    haptics.error();
    try {
      resetWaterData();
      await deleteAccount();
      setConfirmDeleteOpen(false);
      router.replace('/');
    } catch {
      Alert.alert('Delete Failed', 'Unable to delete your account right now. Please try again.');
    } finally {
      setDeleting(false);
    }
  };

  const supportRows = [
    { label: 'Contact support', Icon: Mail, onPress: () => Linking.openURL('mailto:support@tallgrame.app?subject=Support%20Request').catch(() => {}) },
    { label: 'Send feedback', Icon: MessageSquare, onPress: () => Linking.openURL('mailto:support@tallgrame.app?subject=App%20Feedback').catch(() => {}) },
    { label: 'Report a bug', Icon: Bug, onPress: () => Linking.openURL('mailto:support@tallgrame.app?subject=Bug%20Report').catch(() => {}) },
  ];

  const legalRows = [
    { label: 'Privacy Policy', Icon: Shield, onPress: () => Linking.openURL('https://tallgrame.app/privacy').catch(() => {}) },
    { label: 'Health & Nutrition Disclaimer', Icon: BookOpen, onPress: () => setDisclaimerOpen(true) },
    { label: exporting ? 'Generating PDF...' : 'Download my data (PDF)', Icon: Download, onPress: handleExportPdf },
    { label: 'Terms of Use', Icon: FileText, onPress: () => Linking.openURL('https://tallgrame.app/terms').catch(() => {}) },
  ];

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
            accessibilityLabel="Back to Home"
          >
            <ArrowLeft size={20} color={skyColors.textNavy} strokeWidth={2.4} />
          </TouchableOpacity>
          <Text style={styles.pageTitle}>Settings</Text>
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
          <Text style={styles.secLabel}>Support</Text>
          <Animated.View entering={reduceMotion ? undefined : choreography.card(0)}>
            <SkyCard radius={24} paddingHorizontal={18} paddingTop={4} paddingBottom={4}>
              {supportRows.map((row, idx) => (
                <TouchableOpacity
                  key={row.label}
                  onPress={() => {
                    haptics.selection();
                    row.onPress();
                  }}
                  style={[styles.row, idx < supportRows.length - 1 && styles.rowBorder]}
                  accessibilityRole="button"
                >
                  <View style={styles.rowLeft}>
                    <row.Icon size={18} color={skyColors.primaryBlue} />
                    <Text style={styles.rowText}>{row.label}</Text>
                  </View>
                  <ChevronRight size={17} color={skyColors.textTertiary} />
                </TouchableOpacity>
              ))}
            </SkyCard>
          </Animated.View>

          <Text style={styles.secLabel}>Legal & Info</Text>
          <Animated.View entering={reduceMotion ? undefined : choreography.card(1)}>
            <SkyCard radius={24} paddingHorizontal={18} paddingTop={4} paddingBottom={4}>
              {legalRows.map((row, idx) => (
                <TouchableOpacity
                  key={row.label}
                  disabled={exporting && row.label.includes('PDF')}
                  onPress={() => {
                    haptics.selection();
                    row.onPress();
                  }}
                  style={[styles.row, idx < legalRows.length - 1 && styles.rowBorder]}
                  accessibilityRole="button"
                >
                  <View style={styles.rowLeft}>
                    {exporting && row.label.includes('PDF') ? (
                      <ActivityIndicator size="small" color={skyColors.primaryBlue} />
                    ) : (
                      <row.Icon size={18} color={skyColors.primaryBlue} />
                    )}
                    <Text style={styles.rowText}>{row.label}</Text>
                  </View>
                  <ChevronRight size={17} color={skyColors.textTertiary} />
                </TouchableOpacity>
              ))}
            </SkyCard>
          </Animated.View>

          <Text style={styles.secLabel}>Account</Text>
          <Animated.View entering={reduceMotion ? undefined : choreography.card(2)}>
            <SkyCard radius={24} paddingHorizontal={18} paddingTop={4} paddingBottom={4}>
              <TouchableOpacity
                onPress={handleSignOut}
                style={[styles.row, styles.rowBorder]}
                accessibilityRole="button"
              >
                <View style={styles.rowLeft}>
                  <LogOut size={18} color={skyColors.textNavy} />
                  <Text style={styles.rowText}>Sign Out</Text>
                </View>
                <ChevronRight size={17} color={skyColors.textTertiary} />
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => {
                  haptics.warning();
                  setConfirmDeleteOpen(true);
                }}
                style={styles.row}
                accessibilityRole="button"
              >
                <View style={styles.rowLeft}>
                  <Trash2 size={18} color={skyColors.dangerRed} />
                  <Text style={[styles.rowText, { color: skyColors.dangerRed }]}>
                    Delete Account
                  </Text>
                </View>
                <ChevronRight size={17} color={skyColors.dangerRed} />
              </TouchableOpacity>
            </SkyCard>
          </Animated.View>
        </ScrollView>
      </SafeAreaView>

      {/* Full Health & Nutrition Disclaimer + Official Source Links */}
      <BottomSheet
        visible={disclaimerOpen}
        variant="sky"
        title="Health & Nutrition Disclaimer"
        onClose={() => setDisclaimerOpen(false)}
      >
        <View style={{ gap: 12, paddingBottom: safeLayout.sheetBottomPadding }}>
          <Text style={styles.disclaimerText}>{HEALTH_DISCLAIMER_FULL}</Text>
          <Text style={styles.sourcesTitle}>Official Sources</Text>
          {OFFICIAL_HEALTH_SOURCES.map((src) => (
            <TouchableOpacity
              key={src.metric}
              onPress={() => Linking.openURL(src.url).catch(() => {})}
              style={styles.sourceCard}
              accessibilityRole="link"
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.sourceMetric}>{src.metric} — {src.source}</Text>
                <Text style={styles.sourceNote}>{src.note}</Text>
              </View>
              <ExternalLink size={16} color={skyColors.primaryBlue} />
            </TouchableOpacity>
          ))}
        </View>
      </BottomSheet>

      <Modal visible={confirmDeleteOpen} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Delete Account & All Data?</Text>
            <Text style={styles.modalBody}>
              This permanently removes your Supabase account, logs, streaks, water history, AI messages, RevenueCat session, and all locally cached PDF exports from this device. This cannot be undone.
            </Text>
            <View style={{ gap: 10, width: '100%' }}>
              <PrimaryPillButton
                title={deleting ? 'Deleting...' : 'Permanently Delete'}
                loading={deleting}
                onPress={handleDeleteAccount}
              />
              <PrimaryPillButton
                title="Cancel"
                variant="secondary"
                onPress={() => setConfirmDeleteOpen(false)}
              />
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
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 6,
    paddingHorizontal: 20,
    paddingBottom: 14,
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
  pageTitle: { fontFamily: skyFonts.extraBold, fontSize: 18, color: skyColors.textNavy },
  content: { gap: 12 },
  secLabel: {
    fontFamily: skyFonts.bold,
    fontSize: 12,
    color: skyColors.textTertiary,
    textTransform: 'uppercase',
    paddingHorizontal: 4,
    marginTop: 6,
  },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 16 },
  rowBorder: { borderBottomWidth: 1, borderBottomColor: 'rgba(4, 30, 58, 0.05)' },
  rowLeft: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 },
  rowText: { fontFamily: skyFonts.semiBold, fontSize: 15, color: skyColors.textNavy },
  disclaimerText: { fontFamily: skyFonts.regular, fontSize: 13.5, color: skyColors.textSecondary, lineHeight: 20 },
  sourcesTitle: { fontFamily: skyFonts.extraBold, fontSize: 14.5, color: skyColors.textNavy, marginTop: 4 },
  sourceCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: skyColors.bgApp,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: 'rgba(4, 30, 58, 0.05)',
  },
  sourceMetric: { fontFamily: skyFonts.bold, fontSize: 12.5, color: skyColors.textNavy },
  sourceNote: { fontFamily: skyFonts.regular, fontSize: 11.5, color: skyColors.textSecondary, marginTop: 2 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(4, 30, 58, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  modalCard: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    borderRadius: 28,
    padding: 22,
    gap: 14,
    alignItems: 'center',
  },
  modalTitle: { fontFamily: skyFonts.extraBold, fontSize: 20, color: skyColors.textNavy, textAlign: 'center' },
  modalBody: {
    fontFamily: skyFonts.medium,
    fontSize: 13.5,
    color: skyColors.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
  },
});
