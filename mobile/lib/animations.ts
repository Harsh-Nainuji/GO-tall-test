import {
  FadeIn,
  FadeOut,
  FadeInDown,
  SlideInDown,
  SlideOutDown,
  Easing,
} from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';

/** Clinical deceleration curve: crisp launch, silky settle, zero cartoonish bounce */
export const CLINICAL_EASE = Easing.bezier(0.22, 1, 0.36, 1);

/**
 * Staggered Entrance & Reveal Choreography (UI-Thread Reanimated)
 * Sequence: Header (0ms) → Hero (60ms) → CTA (130ms) → Section/Cards (190ms + i * 55ms)
 */
export const choreography = {
  header: () => FadeIn.duration(260).easing(CLINICAL_EASE),
  hero: () => FadeInDown.delay(60).duration(420).easing(CLINICAL_EASE),
  cta: () => FadeInDown.delay(130).duration(380).easing(CLINICAL_EASE),
  sectionHeader: (slot = 0) =>
    FadeInDown.delay(180 + slot * 110)
      .duration(340)
      .easing(CLINICAL_EASE),
  card: (index = 0) =>
    FadeInDown.delay(200 + Math.min(index, 6) * 55)
      .duration(400)
      .easing(CLINICAL_EASE),
  tabCrossFade: () => FadeIn.duration(180).easing(CLINICAL_EASE),
  ease: CLINICAL_EASE,
  barFillDuration: 680,
  ringSweepDuration: 760,
  chartDrawDuration: 820,
};

export const animationConfigs = {
  // Card Staggered Entrance
  cardEntrance: (index: number = 0) => choreography.card(index),

  // Spring Settings
  buttonPressSpring: { damping: 16, stiffness: 300 },
  ringFillSpring: { damping: 20, stiffness: 90 },
  waterBaselineSpring: { damping: 18, stiffness: 80 },

  // Timing Durations
  modalDuration: 350,
  tabSwitchDuration: 200,
  countUpDuration: 800,
  waveCycleDuration: 3000,
  orbFloatHalfDuration: 1500,

  // Modal Transitions
  modalEntering: SlideInDown.duration(350).easing(Easing.out(Easing.quad)),
  modalExiting: SlideOutDown.duration(300).easing(Easing.in(Easing.quad)),
  backdropEntering: FadeIn.duration(250),
  backdropExiting: FadeOut.duration(200),
  tabEntering: FadeIn.duration(200),
};

export const haptics = {
  // Discrete Value Change (tab switch, sub-tab, day click, wheel tick, chip)
  selection: () => {
    Haptics.selectionAsync().catch(() => {});
  },

  // Light Tap (primary pill CTAs, card arrows, header icon buttons)
  ctaPress: () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  },

  // Medium Physical Control (timer start/pause/reset)
  control: () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
  },

  // Success Notification (logged meal/water/sleep, stretch done, goal met)
  success: () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  },

  // Warning (Pro lock, quota near/reached)
  warning: () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
  },

  // Error / Destructive confirmation
  error: () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
  },
};
