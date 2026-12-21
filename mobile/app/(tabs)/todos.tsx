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
import { Check, Plus, Trash2 } from 'lucide-react-native';

import { useAppStore } from '../../lib/store';
import { resolvePlanEntitlements } from '../../lib/entitlements';
import { useSafeLayout } from '../../hooks/useSafeLayout';
import { choreography, haptics } from '../../lib/animations';
import { skyColors, skyFonts } from '../../lib/theme';

import GrowSubNav from '../../components/ui/GrowSubNav';
import SkyCard from '../../components/sky/SkyCard';
import BottomSheet from '../../components/ui/BottomSheet';
import SkyInput from '../../components/ui/SkyInput';
import PrimaryPillButton from '../../components/ui/PrimaryPillButton';

export default function TodosScreen() {
  const router = useRouter();
  const safeLayout = useSafeLayout();
  const reduceMotion = useReducedMotion();

  const todos = useAppStore((s) => s.todos);
  const toggleTodo = useAppStore((s) => s.toggleTodo);
  const addTodo = useAppStore((s) => s.addTodo);
  const deleteTodo = useAppStore((s) => s.deleteTodo);
  const streakDays = useAppStore((s) => s.streakDays);
  const isPremium = useAppStore((s) => s.isPremium);
  const activePlanId = useAppStore((s) => s.activePlanId);
  const subscriptionTier = useAppStore((s) => s.subscriptionTier);
  const liveCatalogPlans = useAppStore((s) => s.liveCatalogPlans);

  const [addOpen, setAddOpen] = useState(false);
  const [newTask, setNewTask] = useState('');

  const entitlements = useMemo(
    () => resolvePlanEntitlements(activePlanId, isPremium, subscriptionTier, liveCatalogPlans),
    [activePlanId, isPremium, subscriptionTier, liveCatalogPlans]
  );

  const doneCount = todos.filter((t) => t.completed).length;
  const FREE_CAP = 6;
  const isCapped = !isPremium && todos.length >= FREE_CAP;

  const dayDots = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
  const todayIdx = new Date().getDay();

  const handleOpenAdd = () => {
    if (isCapped) {
      haptics.warning();
      router.push('/membership');
      return;
    }
    haptics.ctaPress();
    setAddOpen(true);
  };

  const handleSaveTask = () => {
    const clean = newTask.trim();
    if (!clean) {
      haptics.error();
      return;
    }
    addTodo({ title: clean, category: 'Habit' });
    haptics.success();
    setNewTask('');
    setAddOpen(false);
  };

  return (
    <View style={styles.root}>
      <StatusBar style="dark" />
      <SafeAreaView edges={['top', 'left', 'right']} style={styles.safe}>
        <GrowSubNav
          activeTab="todos"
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
          {/* Header — exact todo.html */}
          <Animated.View entering={reduceMotion ? undefined : choreography.hero()} style={styles.titleRow}>
            <Text style={styles.pageTitle}>Today’s Goals</Text>
            <View style={styles.streakPill}>
              <Text style={styles.streakText}>{streakDays} day streak</Text>
            </View>
          </Animated.View>

          {/* 7-Day Dots */}
          <Animated.View entering={reduceMotion ? undefined : choreography.cta()} style={styles.dotsRow}>
            {dayDots.map((letter, idx) => {
              const isToday = idx === todayIdx;
              return (
                <View key={`${letter}-${idx}`} style={[styles.dotCell, isToday && styles.dotCellActive]}>
                  <Text style={[styles.dotLetter, isToday && styles.dotLetterActive]}>{letter}</Text>
                </View>
              );
            })}
          </Animated.View>

          {/* Checklist Card */}
          <SkyCard radius={26} padding={16} innerStyle={styles.listInner}>
            {todos.map((item, idx) => (
              <Animated.View
                key={item.id}
                entering={reduceMotion ? undefined : choreography.card(idx)}
              >
                <View style={styles.todoRow}>
                  <TouchableOpacity
                    onPress={() => {
                      haptics.success();
                      toggleTodo(item.id);
                    }}
                    style={[styles.checkBox, item.completed && styles.checkBoxDone]}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: item.completed }}
                    accessibilityLabel={item.title}
                  >
                    {item.completed ? <Check size={14} color="#FFFFFF" strokeWidth={3} /> : null}
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={{ flex: 1 }}
                    onPress={() => {
                      haptics.selection();
                      toggleTodo(item.id);
                    }}
                  >
                    <Text style={[styles.todoText, item.completed && styles.todoTextDone]}>
                      {item.title}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => {
                      haptics.warning();
                      deleteTodo(item.id);
                    }}
                    style={styles.delBtn}
                    accessibilityRole="button"
                    accessibilityLabel={`Delete ${item.title}`}
                  >
                    <Trash2 size={14} color={skyColors.textTertiary} />
                  </TouchableOpacity>
                </View>
              </Animated.View>
            ))}

            <Text style={styles.doneSummary}>
              {doneCount}/{todos.length} done today
            </Text>
          </SkyCard>

          <Pressable
            onPress={handleOpenAdd}
            style={({ pressed }) => [styles.ctaShadow, pressed && { transform: [{ scale: 0.98 }] }]}
            accessibilityRole="button"
            accessibilityLabel="Add Task"
          >
            <LinearGradient
              colors={['#2B9BF7', '#158DF2']}
              start={{ x: 0.5, y: 0 }}
              end={{ x: 0.5, y: 1 }}
              style={styles.ctaPill}
            >
              <Plus size={18} color="#FFFFFF" strokeWidth={2.6} />
              <Text style={styles.ctaText}>
                {isCapped ? 'Upgrade to Add More Tasks' : 'Add Task'}
              </Text>
            </LinearGradient>
          </Pressable>
        </ScrollView>
      </SafeAreaView>

      <BottomSheet
        visible={addOpen}
        variant="sky"
        title="Add Task"
        onClose={() => setAddOpen(false)}
      >
        <View style={{ gap: 14, paddingBottom: safeLayout.sheetBottomPadding }}>
          <SkyInput
            label="Habit or Goal"
            placeholder="e.g., 10 min morning stretch"
            value={newTask}
            onChangeText={setNewTask}
            autoFocus
          />
          <PrimaryPillButton title="Save Task" onPress={handleSaveTask} />
        </View>
      </BottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: skyColors.bgApp },
  safe: { flex: 1 },
  content: { gap: 16 },
  titleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 2 },
  pageTitle: { fontFamily: skyFonts.extraBold, fontSize: 24, color: skyColors.textNavy, letterSpacing: -0.5 },
  streakPill: { backgroundColor: skyColors.surfaceTint, paddingVertical: 6, paddingHorizontal: 12, borderRadius: 999 },
  streakText: { fontFamily: skyFonts.bold, fontSize: 12, color: skyColors.primaryBlue },
  dotsRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 6 },
  dotCell: { flex: 1, height: 42, borderRadius: 12, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(4, 30, 58, 0.05)' },
  dotCellActive: { backgroundColor: skyColors.primaryBlue, borderColor: skyColors.primaryBlue },
  dotLetter: { fontFamily: skyFonts.bold, fontSize: 13, color: skyColors.textSecondary },
  dotLetterActive: { color: '#FFFFFF' },
  listInner: { gap: 12 },
  todoRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 4 },
  checkBox: { width: 24, height: 24, borderRadius: 8, borderWidth: 2, borderColor: '#CBD9EA', alignItems: 'center', justifyContent: 'center' },
  checkBoxDone: { backgroundColor: skyColors.primaryBlue, borderColor: skyColors.primaryBlue },
  todoText: { fontFamily: skyFonts.medium, fontSize: 14.5, color: skyColors.textNavy },
  todoTextDone: { textDecorationLine: 'line-through', color: skyColors.textTertiary },
  delBtn: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  doneSummary: { fontFamily: skyFonts.bold, fontSize: 12.5, color: skyColors.textTertiary, textAlign: 'center', paddingTop: 4 },
  ctaShadow: {
    borderRadius: 999,
    ...Platform.select({
      ios: { shadowColor: '#158DF2', shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.24, shadowRadius: 20 },
      android: { elevation: 4 },
      default: {},
    }),
  },
  ctaPill: { borderRadius: 999, paddingVertical: 15, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  ctaText: { fontFamily: skyFonts.bold, fontSize: 15, color: '#FFFFFF' },
});
