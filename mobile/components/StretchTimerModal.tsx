import React, { useEffect, useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Image } from 'expo-image';
import { useVideoPlayer, VideoView } from 'expo-video';
import Svg, { Circle, Ellipse, Path, Rect } from 'react-native-svg';
import Animated, { FadeInDown, useReducedMotion } from 'react-native-reanimated';
import { ArrowLeft, Check, Pause, Play, ShieldAlert, ShieldCheck, SkipForward } from 'lucide-react-native';

import { useAppStore, StretchExercise } from '../lib/store';
import { useSafeLayout } from '../hooks/useSafeLayout';
import { choreography, haptics } from '../lib/animations';
import { skyColors, skyFonts } from '../lib/theme';
import SkyRadialGlow from './sky/SkyRadialGlow';

function ExerciseVideoPlayer({ uri }: { uri: string }) {
  const player = useVideoPlayer(uri, (p) => {
    p.loop = true;
    p.muted = true;
    p.play();
  });

  return (
    <VideoView
      style={styles.mediaPlayer}
      player={player}
      nativeControls={false}
      contentFit="cover"
    />
  );
}

function DefaultStretchSilhouette() {
  return (
    <Svg width={186} height={186} viewBox="0 0 200 200" fill="none">
      <Ellipse cx={105} cy={182} rx={58} ry={8} fill="#DCE8F7" />
      <Circle cx={48} cy={82} r={14} fill="#3B536D" />
      <Path d="M62 76 L58 148" stroke="#3B536D" strokeWidth={13} strokeLinecap="round" />
      <Path d="M72 78 L68 150" stroke="#5A7189" strokeWidth={11} strokeLinecap="round" />
      <Path d="M62 66 Q95 44 134 56 L128 84 Q96 76 68 86 Z" fill="#158DF2" />
      <Path d="M62 66 Q80 54 102 54 L96 78 Q78 78 68 86 Z" fill="#67B8FF" />
      <Path d="M124 60 L122 174" stroke="#158DF2" strokeWidth={20} strokeLinecap="round" />
      <Path d="M134 62 L134 174" stroke="#0E7AE0" strokeWidth={16} strokeLinecap="round" />
      <Path d="M112 176 L142 176" stroke="#041E3A" strokeWidth={8} strokeLinecap="round" />
    </Svg>
  );
}

interface StretchTimerModalProps {
  visible: boolean;
  exercise: StretchExercise | null;
  targetDateStr?: string;
  onClose: () => void;
}

export default function StretchTimerModal({
  visible,
  exercise,
  targetDateStr,
  onClose,
}: StretchTimerModalProps) {
  const safeLayout = useSafeLayout();
  const reduceMotion = useReducedMotion();

  const markStretchComplete = useAppStore((state) => state.markStretchComplete);
  const completedStretches = useAppStore((state) => state.completedStretches);
  const completedStretchesByDate = useAppStore((state) => state.completedStretchesByDate) || {};
  const activeCompletedIds = targetDateStr
    ? completedStretchesByDate[targetDateStr] || []
    : completedStretches;

  const totalDuration = exercise?.durationSeconds || 60;
  const [timeLeft, setTimeLeft] = useState(totalDuration);
  const [isRunning, setIsRunning] = useState(false);
  const [isCompleted, setIsCompleted] = useState(false);

  useEffect(() => {
    if (exercise) {
      const dur = exercise.durationSeconds || 60;
      setTimeLeft(dur);
      setIsRunning(false);
      setIsCompleted(activeCompletedIds.includes(Number(exercise.id)));
    }
  }, [exercise, targetDateStr, completedStretches, completedStretchesByDate]);

  useEffect(() => {
    let timer: any = null;
    if (isRunning && timeLeft > 0) {
      timer = setInterval(() => {
        setTimeLeft((prev) => {
          if (prev <= 1) {
            haptics.success();
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    } else if (timeLeft === 0 && isRunning) {
      setIsRunning(false);
      setIsCompleted(true);
      if (exercise) {
        markStretchComplete(Number(exercise.id), targetDateStr);
      }
    }
    return () => {
      if (timer) clearInterval(timer);
    };
  }, [isRunning, timeLeft, exercise, markStretchComplete, targetDateStr]);

  if (!visible || !exercise) return null;

  const progressPct = Math.max(
    0,
    Math.min(100, Math.round(((totalDuration - timeLeft) / Math.max(1, totalDuration)) * 100))
  );

  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const handleToggleTimer = () => {
    haptics.control();
    setIsRunning((v) => !v);
  };

  const handleResetTimer = () => {
    haptics.selection();
    setIsRunning(false);
    setTimeLeft(totalDuration);
  };

  const handleManualComplete = () => {
    haptics.success();
    setIsRunning(false);
    setIsCompleted(true);
    setTimeLeft(0);
    markStretchComplete(Number(exercise.id), targetDateStr);
  };

  const mediaUrl = (exercise as any).videoUrl || (exercise as any).mediaUrl || (exercise as any).video_url || (exercise as any).media_url;
  const mediaType = (exercise as any).mediaType || (exercise as any).media_type;
  const isVideo =
    mediaType === 'video' || (typeof mediaUrl === 'string' && /\.(mp4|mov|webm)(\?|$)/i.test(mediaUrl));

  const stepsList: string[] = Array.isArray((exercise as any).instructions) && (exercise as any).instructions.length > 0
    ? (exercise as any).instructions
    : Array.isArray((exercise as any).steps) && (exercise as any).steps.length > 0
      ? (exercise as any).steps
      : [
        'Stand or position yourself cleanly with your spine lengthened.',
        'Inhale deeply and ease into the posture without bouncing.',
        'Hold steadily while maintaining slow, controlled breathing.',
        'Release gently when the timer finishes and reset your posture.',
      ];

  const clinicalNote =
    (exercise as any).clinicalNote ||
    (exercise as any).benefit ||
    (exercise as any).description ||
    'Gentle axial decompression relieves intervertebral disc tension and supports upright spinal alignment.';

  const contraindication = (exercise as any).contraindications || (exercise as any).caution;

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.root}>
        <SkyRadialGlow opacity={0.16} heightRatio={0.55} />

        <SafeAreaView edges={['top', 'left', 'right']} style={styles.safeTop}>
          {/* Top Bar — exact exercise-timer.html */}
          <View style={styles.topBar}>
            <TouchableOpacity
              onPress={() => {
                haptics.selection();
                setIsRunning(false);
                onClose();
              }}
              style={styles.headerBtn}
              accessibilityRole="button"
              accessibilityLabel="Back to Exercises"
            >
              <ArrowLeft size={20} color={skyColors.textNavy} strokeWidth={2.4} />
            </TouchableOpacity>

            <View style={styles.titleStack}>
              <Text style={styles.titleMain} numberOfLines={1}>
                {exercise.title}
              </Text>
              <Text style={styles.titleSub}>
                {(exercise as any).category || 'Spinal Decompression'} • {`${totalDuration}s`}
              </Text>
            </View>

            <TouchableOpacity
              onPress={handleManualComplete}
              style={[styles.headerBtn, isCompleted && styles.headerBtnDone]}
              accessibilityRole="button"
              accessibilityLabel="Mark exercise complete"
            >
              {isCompleted ? (
                <Check size={18} color="#FFFFFF" strokeWidth={2.8} />
              ) : (
                <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
                  <Rect x={3} y={3} width={8} height={8} rx={2} fill="#041E3A" />
                  <Rect x={13} y={3} width={8} height={8} rx={2} fill="#041E3A" />
                  <Rect x={3} y={13} width={8} height={8} rx={2} fill="#041E3A" />
                  <Rect x={13} y={13} width={8} height={8} rx={2} fill="#041E3A" />
                </Svg>
              )}
            </TouchableOpacity>
          </View>
        </SafeAreaView>

        {/* Scrollable Middle Visual Stage */}
        <ScrollView
          contentContainerStyle={styles.visualStage}
          showsVerticalScrollIndicator={false}
        >
          <Animated.View
            entering={reduceMotion ? undefined : choreography.hero()}
            style={styles.illustrationWrap}
          >
            {mediaUrl ? (
              isVideo ? (
                <ExerciseVideoPlayer uri={mediaUrl} />
              ) : (
                <Image source={{ uri: mediaUrl }} style={styles.mediaPlayer} contentFit="contain" />
              )
            ) : (
              <DefaultStretchSilhouette />
            )}
          </Animated.View>

          <View style={styles.pagerDots}>
            <View style={styles.dot} />
            <View style={[styles.dot, styles.dotActive]} />
          </View>

          {/* Clinical Note Card */}
          <Animated.View
            entering={reduceMotion ? undefined : choreography.card(0)}
            style={styles.clinicalCard}
          >
            <View style={styles.clinicalHead}>
              <ShieldCheck size={16} color={skyColors.primaryBlue} strokeWidth={2.2} />
              <Text style={styles.clinicalHeadText}>Clinical note</Text>
            </View>
            <Text style={styles.clinicalBody}>{clinicalNote}</Text>
          </Animated.View>

          {contraindication ? (
            <View style={styles.cautionCard}>
              <View style={styles.clinicalHead}>
                <ShieldAlert size={16} color={skyColors.amber} strokeWidth={2.2} />
                <Text style={styles.clinicalHeadText}>Safety note</Text>
              </View>
              <Text style={styles.clinicalBody}>{String(contraindication)}</Text>
            </View>
          ) : null}

          {/* Numbered Steps */}
          <Text style={styles.stepsHead}>How to do it ({stepsList.length} steps)</Text>
          <View style={styles.stepsList}>
            {stepsList.map((stepText, idx) => (
              <Animated.View
                key={`step-${idx}`}
                entering={reduceMotion ? undefined : FadeInDown.delay(180 + idx * 55).duration(340)}
                style={styles.stepCard}
              >
                <View style={styles.stepNum}>
                  <Text style={styles.stepNumText}>{idx + 1}</Text>
                </View>
                <Text style={styles.stepText}>{stepText}</Text>
              </Animated.View>
            ))}
          </View>
        </ScrollView>

        {/* Bottom Timer Panel — Safe-area cleared for Android 3-button & iOS Home Indicator */}
        <View
          style={[
            styles.timerPanel,
            { paddingBottom: safeLayout.sheetBottomPadding + 8 },
          ]}
        >
          <Text style={styles.stepCounter}>
            {isCompleted ? 'Completed ✓' : isRunning ? 'Hold steady' : 'Ready to start'}
          </Text>
          <Text style={styles.countdown} maxFontSizeMultiplier={1.1}>
            {formatTime(timeLeft)}
          </Text>

          <View style={styles.scrubTrack}>
            <View style={[styles.scrubFill, { width: `${Math.max(4, progressPct)}%` }]}>
              <View style={styles.scrubThumb} />
            </View>
          </View>

          <View style={styles.controlsRow}>
            <TouchableOpacity
              onPress={handleResetTimer}
              style={styles.resetBtn}
              accessibilityRole="button"
              accessibilityLabel="Reset Timer"
            >
              <Text style={styles.resetBtnText}>Reset</Text>
            </TouchableOpacity>

            <Pressable
              onPress={handleToggleTimer}
              accessibilityRole="button"
              accessibilityLabel={isRunning ? 'Pause Timer' : 'Start Timer'}
              style={({ pressed }) => [styles.playShadow, pressed && { transform: [{ scale: 0.94 }] }]}
            >
              <LinearGradient
                colors={['#2B9BF7', '#158DF2']}
                start={{ x: 0.5, y: 0 }}
                end={{ x: 0.5, y: 1 }}
                style={styles.playBtn}
              >
                {isRunning ? (
                  <Pause size={28} color="#FFFFFF" fill="#FFFFFF" />
                ) : (
                  <Play size={28} color="#FFFFFF" fill="#FFFFFF" style={{ marginLeft: 3 }} />
                )}
              </LinearGradient>
            </Pressable>

            <TouchableOpacity
              onPress={handleManualComplete}
              style={styles.skipBtn}
              accessibilityRole="button"
              accessibilityLabel="Complete Exercise"
            >
              {isCompleted ? (
                <Check size={22} color={skyColors.primaryBlue} strokeWidth={2.8} />
              ) : (
                <SkipForward size={20} color={skyColors.textNavy} fill={skyColors.textNavy} />
              )}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: skyColors.bgApp,
  },
  safeTop: {},
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 6,
    paddingHorizontal: 20,
    paddingBottom: 10,
    gap: 12,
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
  },
  headerBtnDone: {
    backgroundColor: skyColors.primaryBlue,
    borderColor: skyColors.primaryBlue,
  },
  titleStack: {
    flex: 1,
    alignItems: 'center',
  },
  titleMain: {
    fontFamily: skyFonts.extraBold,
    fontSize: 17,
    color: skyColors.textNavy,
    letterSpacing: -0.34,
  },
  titleSub: {
    fontFamily: skyFonts.semiBold,
    fontSize: 12,
    color: skyColors.textSecondary,
    marginTop: 1,
  },
  visualStage: {
    paddingHorizontal: 18,
    paddingTop: 6,
    paddingBottom: 20,
    alignItems: 'center',
    gap: 12,
  },
  illustrationWrap: {
    width: '100%',
    maxWidth: 340,
    height: 248,
    borderRadius: 26,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(4, 30, 58, 0.06)',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    ...Platform.select({
      ios: {
        shadowColor: '#041E3A',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.05,
        shadowRadius: 16,
      },
      android: {
        elevation: 3,
      },
      default: {},
    }),
  },
  mediaPlayer: {
    width: '100%',
    height: '100%',
    borderRadius: 22,
  },
  pagerDots: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#CBD9EA',
  },
  dotActive: {
    width: 18,
    backgroundColor: skyColors.primaryBlue,
  },
  clinicalCard: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(4, 30, 58, 0.06)',
    borderRadius: 20,
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  cautionCard: {
    width: '100%',
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.25)',
    borderRadius: 20,
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  clinicalHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginBottom: 6,
  },
  clinicalHeadText: {
    fontFamily: skyFonts.extraBold,
    fontSize: 13.5,
    color: skyColors.textNavy,
  },
  clinicalBody: {
    fontFamily: skyFonts.medium,
    fontSize: 12.5,
    color: skyColors.textSecondary,
    lineHeight: 18,
  },
  stepsHead: {
    width: '100%',
    fontFamily: skyFonts.extraBold,
    fontSize: 14,
    color: skyColors.textNavy,
    paddingTop: 2,
  },
  stepsList: {
    width: '100%',
    gap: 8,
  },
  stepCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(4, 30, 58, 0.06)',
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  stepNum: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: skyColors.surfaceTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepNumText: {
    fontFamily: skyFonts.extraBold,
    fontSize: 12,
    color: skyColors.primaryBlue,
  },
  stepText: {
    flex: 1,
    fontFamily: skyFonts.medium,
    fontSize: 12.5,
    color: skyColors.textNavy,
    lineHeight: 18,
  },
  timerPanel: {
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: 'rgba(4, 30, 58, 0.06)',
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    paddingTop: 20,
    paddingHorizontal: 24,
    alignItems: 'center',
    ...Platform.select({
      ios: {
        shadowColor: '#041E3A',
        shadowOffset: { width: 0, height: -10 },
        shadowOpacity: 0.05,
        shadowRadius: 24,
      },
      android: {
        elevation: 8,
      },
      default: {},
    }),
  },
  stepCounter: {
    fontFamily: skyFonts.bold,
    fontSize: 13,
    color: skyColors.textSecondary,
    marginBottom: 4,
  },
  countdown: {
    fontFamily: skyFonts.extraBold,
    fontSize: 56,
    letterSpacing: -1.68,
    color: skyColors.textNavy,
    lineHeight: 60,
    fontVariant: ['tabular-nums'],
    marginBottom: 18,
  },
  scrubTrack: {
    width: '100%',
    height: 6,
    borderRadius: 999,
    backgroundColor: skyColors.bgApp,
    marginBottom: 22,
    justifyContent: 'center',
  },
  scrubFill: {
    height: 6,
    borderRadius: 999,
    backgroundColor: skyColors.primaryBlue,
    position: 'relative',
  },
  scrubThumb: {
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: '#FFFFFF',
    borderWidth: 3,
    borderColor: skyColors.primaryBlue,
    position: 'absolute',
    right: -7,
    top: -4,
  },
  controlsRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
  },
  resetBtn: {
    minWidth: 58,
    paddingVertical: 10,
  },
  resetBtnText: {
    fontFamily: skyFonts.bold,
    fontSize: 15,
    color: skyColors.textSecondary,
  },
  playShadow: {
    borderRadius: 36,
    ...Platform.select({
      ios: {
        shadowColor: '#158DF2',
        shadowOffset: { width: 0, height: 12 },
        shadowOpacity: 0.32,
        shadowRadius: 24,
      },
      android: {
        elevation: 6,
      },
      default: {},
    }),
  },
  playBtn: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  skipBtn: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: skyColors.bgApp,
    borderWidth: 1,
    borderColor: 'rgba(4, 30, 58, 0.06)',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
