import React, { useEffect, useState } from 'react';
import {
  Platform,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  TextStyle,
  View,
  ViewStyle,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, {
  Circle,
  Defs,
  Line,
  LinearGradient as SvgLinearGradient,
  Path,
  Stop,
} from 'react-native-svg';
import Animated, {
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { skyColors, skyFonts } from '../../lib/theme';
import { buildSegmentedArcs } from '../../lib/gauge-geometry';
import { CLINICAL_EASE } from '../../lib/animations';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const AnimatedPath = Animated.createAnimatedComponent(Path);

/** Smooth numeric roll-up that updates live whenever `value` changes */
export function AnimatedNumber({
  value,
  suffix = '',
  prefix = '',
  decimals = 0,
  duration = 650,
  style,
}: {
  value: number;
  suffix?: string;
  prefix?: string;
  decimals?: number;
  duration?: number;
  style?: StyleProp<TextStyle>;
}) {
  const reduceMotion = useReducedMotion();
  const [display, setDisplay] = useState(reduceMotion ? value : 0);

  useEffect(() => {
    if (reduceMotion) {
      setDisplay(value);
      return;
    }
    const startVal = display;
    const startTime = Date.now();
    let rafId = 0;

    const tick = () => {
      const elapsed = Date.now() - startTime;
      const t = Math.min(1, elapsed / duration);
      // Cubic ease-out matching CLINICAL_EASE feel
      const eased = 1 - Math.pow(1 - t, 3);
      const next = startVal + (value - startVal) * eased;
      setDisplay(next);
      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        setDisplay(value);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, duration, reduceMotion]);

  const formatted =
    decimals > 0
      ? display.toFixed(decimals)
      : Math.round(display).toLocaleString('en-US');

  return (
    <Text style={style} maxFontSizeMultiplier={1.2}>
      {prefix}
      {formatted}
      {suffix}
    </Text>
  );
}

/** Tactile spring press wrapper giving crisp physical detent on every card/CTA */
export function SpringPressable({
  children,
  onPress,
  style,
  scaleTo = 0.96,
  disabled = false,
  accessibilityLabel,
  accessibilityRole = 'button',
}: {
  children: React.ReactNode;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  scaleTo?: number;
  disabled?: boolean;
  accessibilityLabel?: string;
  accessibilityRole?: 'button' | 'tab' | 'checkbox' | 'radio';
}) {
  const scale = useSharedValue(1);
  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <Pressable
      disabled={disabled}
      onPress={onPress}
      onPressIn={() => {
        scale.value = withSpring(scaleTo, { damping: 16, stiffness: 320 });
      }}
      onPressOut={() => {
        scale.value = withSpring(1, { damping: 14, stiffness: 260 });
      }}
      accessibilityRole={accessibilityRole}
      accessibilityLabel={accessibilityLabel}
    >
      <Animated.View style={[style, animStyle]}>{children}</Animated.View>
    </Pressable>
  );
}

/** Live pulsing halo dot used on the Projected Height "now" node & active states */
export function PulsingDot({
  size = 12,
  color = skyColors.primaryBlue,
  style,
}: {
  size?: number;
  color?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const reduceMotion = useReducedMotion();
  const pulse = useSharedValue(0);

  useEffect(() => {
    if (reduceMotion) return;
    pulse.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 1200, easing: Easing.out(Easing.quad) }),
        withTiming(0, { duration: 1200, easing: Easing.in(Easing.quad) })
      ),
      -1,
      false
    );
  }, [reduceMotion, pulse]);

  const haloStyle = useAnimatedStyle(() => ({
    transform: [{ scale: 1 + pulse.value * 1.1 }],
    opacity: 0.45 * (1 - pulse.value),
  }));

  return (
    <View
      style={[
        { width: size, height: size, alignItems: 'center', justifyContent: 'center' },
        style,
      ]}
      pointerEvents="none"
    >
      <Animated.View
        style={[
          {
            position: 'absolute',
            width: size,
            height: size,
            borderRadius: size / 2,
            backgroundColor: color,
          },
          haloStyle,
        ]}
      />
      <View
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: color,
          borderWidth: 2.5,
          borderColor: '#FFFFFF',
        }}
      />
    </View>
  );
}

/** Reactive SVG Ring Gauge that smoothly sweeps whenever `progress` (0..1) changes */
export function AnimatedRingGauge({
  progress,
  size = 176,
  strokeWidth = 13,
  trackColor = skyColors.trackBlue,
  progressColor = skyColors.primaryBlue,
  children,
}: {
  progress: number;
  size?: number;
  strokeWidth?: number;
  trackColor?: string;
  progressColor?: string;
  children?: React.ReactNode;
}) {
  const reduceMotion = useReducedMotion();
  const clamped = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const center = size / 2;

  const animProgress = useSharedValue(reduceMotion ? clamped : 0);

  useEffect(() => {
    if (reduceMotion) {
      animProgress.value = clamped;
    } else {
      animProgress.value = withSpring(clamped, { damping: 18, stiffness: 80 });
    }
  }, [clamped, reduceMotion, animProgress]);

  const animatedProps = useAnimatedProps(() => ({
    strokeDashoffset: circumference * (1 - animProgress.value),
  }));

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ transform: [{ rotate: '-90deg' }] }}>
        <Svg width={size} height={size}>
          <Circle
            cx={center}
            cy={center}
            r={radius}
            stroke={trackColor}
            strokeWidth={strokeWidth}
            fill="none"
          />
          <AnimatedCircle
            cx={center}
            cy={center}
            r={radius}
            stroke={progressColor}
            strokeWidth={strokeWidth}
            fill="none"
            strokeDasharray={`${circumference} ${circumference}`}
            strokeLinecap="round"
            animatedProps={animatedProps}
          />
        </Svg>
      </View>
      <View style={[StyleSheet.absoluteFill, styles.centerOverlay]} pointerEvents="none">
        {children}
      </View>
    </View>
  );
}

/**
 * Reactive 8-segment Home Gauge rendered with 8 independent trigonometric SVG arc paths
 * so every single gap (including 12 o'clock) is mathematically identical and NEVER merges.
 * Supports either `filledMask` (8 booleans synced to Sleep/Nutrition/Stretches/Hydration)
 * or `activeSegments` (0..8).
 */
function GaugeSegmentArc({
  d,
  active,
  delayMs,
  reduceMotion,
}: {
  d: string;
  active: boolean;
  delayMs: number;
  reduceMotion: boolean;
}) {
  const fill = useSharedValue(active ? (reduceMotion ? 1 : 0) : 0);

  useEffect(() => {
    if (!active) {
      fill.value = reduceMotion ? 0 : withTiming(0, { duration: 220, easing: CLINICAL_EASE });
      return;
    }
    fill.value = reduceMotion
      ? 1
      : withDelay(delayMs, withTiming(1, { duration: 380, easing: CLINICAL_EASE }));
  }, [active, delayMs, reduceMotion, fill]);

  const animProps = useAnimatedProps(() => ({
    opacity: fill.value,
  }));

  return (
    <>
      <Path
        d={d}
        fill="none"
        stroke="#E2EEFC"
        strokeWidth={11}
        strokeLinecap="round"
      />
      <AnimatedPath
        d={d}
        fill="none"
        stroke="#158DF2"
        strokeWidth={11}
        strokeLinecap="round"
        animatedProps={animProps}
      />
    </>
  );
}

const GAUGE_ARCS = buildSegmentedArcs({ count: 8, cx: 100, cy: 100, radius: 82, gapDeg: 13 });

export function AnimatedSegmentedGauge({
  activeSegments,
  filledMask,
  size = 204,
  children,
}: {
  activeSegments: number;
  filledMask?: boolean[];
  size?: number;
  children?: React.ReactNode;
}) {
  const reduceMotion = useReducedMotion();
  const count = Math.max(0, Math.min(8, activeSegments));

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <View style={StyleSheet.absoluteFill}>
        <Svg width={size} height={size} viewBox="0 0 200 200">
          {GAUGE_ARCS.map((arc, idx) => {
            const isActive = filledMask ? Boolean(filledMask[idx]) : idx < count;
            return (
              <GaugeSegmentArc
                key={arc.index}
                d={arc.path}
                active={isActive}
                delayMs={90 + idx * 65}
                reduceMotion={Boolean(reduceMotion)}
              />
            );
          })}
        </Svg>
      </View>
      <View style={styles.centerOverlay}>{children}</View>
    </View>
  );
}

/** Reactive Trajectory Bezier Curve that draws left-to-right & moves the "now" node with real `goalPct` */
export function AnimatedTrajectoryChart({
  goalPct,
  goalLabel,
}: {
  goalPct: number;
  goalLabel: string;
}) {
  const reduceMotion = useReducedMotion();
  const draw = useSharedValue(reduceMotion ? 1 : 0);

  useEffect(() => {
    if (reduceMotion) {
      draw.value = 1;
    } else {
      draw.value = 0;
      draw.value = withDelay(
        220,
        withTiming(1, { duration: 920, easing: CLINICAL_EASE })
      );
    }
  }, [goalPct, reduceMotion, draw]);

  const pct = Math.max(0.15, Math.min(0.9, goalPct / 100));
  const nowX = Math.round(14 + pct * (294 - 14));
  const nowY = Math.round(142 - Math.pow(pct, 0.72) * (142 - 36));
  const areaPath = `M 14 142 Q ${(14 + nowX) / 2} ${Math.min(140, nowY + 26)}, ${nowX} ${nowY} L ${nowX} 144 L 14 144 Z`;
  const activeLine = `M 14 142 Q ${(14 + nowX) / 2} ${Math.min(140, nowY + 26)}, ${nowX} ${nowY}`;
  const futureLine = `M ${nowX} ${nowY} Q ${(nowX + 294) / 2} ${Math.max(30, nowY - 22)}, 294 36`;

  const lineLen = 360;
  const activeLineProps = useAnimatedProps(() => ({
    strokeDashoffset: lineLen * (1 - draw.value),
  }));

  const nowLeftPct = `${Math.max(12, Math.min(82, Math.round((nowX / 320) * 100)))}%` as const;
  const nowTopPx = Math.max(6, Math.round((nowY / 160) * 170) - 34);

  return (
    <View style={styles.graphArea}>
      <View style={styles.goalBadge}>
        <Text style={styles.goalBadgeText}>⚑ goal • {goalLabel}</Text>
      </View>

      <View style={[styles.nowBadge, { left: nowLeftPct, top: nowTopPx }]}>
        <Text style={styles.nowBadgeText}>now</Text>
      </View>

      <Svg width="100%" height="100%" viewBox="0 0 320 160" preserveAspectRatio="none">
        <Defs>
          <SvgLinearGradient id="rxBlueArea" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0%" stopColor="#158DF2" stopOpacity={0.22} />
            <Stop offset="100%" stopColor="#158DF2" stopOpacity={0} />
          </SvgLinearGradient>
        </Defs>
        <Line x1={8} y1={28} x2={312} y2={28} stroke="#EEF4FC" strokeWidth={1} />
        <Line x1={8} y1={68} x2={312} y2={68} stroke="#EEF4FC" strokeWidth={1} />
        <Line x1={8} y1={108} x2={312} y2={108} stroke="#EEF4FC" strokeWidth={1} />
        <Line x1={8} y1={144} x2={312} y2={144} stroke="#EEF4FC" strokeWidth={1} />

        <Path d={areaPath} fill="url(#rxBlueArea)" />
        <AnimatedPath
          d={activeLine}
          fill="none"
          stroke="#158DF2"
          strokeWidth={3.5}
          strokeLinecap="round"
          strokeDasharray={`${lineLen} ${lineLen}`}
          animatedProps={activeLineProps}
        />
        <Path
          d={futureLine}
          fill="none"
          stroke="#B7CAE0"
          strokeWidth={2.5}
          strokeDasharray="5 5"
          strokeLinecap="round"
        />
        <Circle cx={nowX} cy={nowY} r={6} fill="#158DF2" stroke="#FFFFFF" strokeWidth={2.5} />
        <Circle cx={294} cy={36} r={6} fill="#B7CAE0" stroke="#FFFFFF" strokeWidth={2.5} />
      </Svg>

      <View
        style={{
          position: 'absolute',
          left: `${(nowX / 320) * 100}%`,
          top: `${(nowY / 160) * 100}%`,
          marginLeft: -6,
          marginTop: -6,
        }}
        pointerEvents="none"
      >
        <PulsingDot size={12} color="#158DF2" />
      </View>
    </View>
  );
}

/** Reactive spring-filled bar chart column for 7-day Sleep history */
export function AnimatedBarColumn({
  pct,
  day,
  index,
}: {
  pct: number;
  day: string;
  index: number;
}) {
  const reduceMotion = useReducedMotion();
  const target = Math.max(pct > 0 ? 12 : 4, Math.min(100, pct));
  const heightVal = useSharedValue(reduceMotion ? target : 4);

  useEffect(() => {
    if (reduceMotion) {
      heightVal.value = target;
    } else {
      heightVal.value = withDelay(
        100 + index * 55,
        withSpring(target, { damping: 16, stiffness: 95 })
      );
    }
  }, [target, index, reduceMotion, heightVal]);

  const fillStyle = useAnimatedStyle(() => ({
    height: `${heightVal.value}%`,
  }));

  return (
    <View style={styles.barCol}>
      <View style={styles.barWell}>
        <Animated.View style={[{ width: '100%', overflow: 'hidden', borderTopLeftRadius: 8, borderTopRightRadius: 8 }, fillStyle]}>
          <LinearGradient colors={['#3EA4FA', '#158DF2']} style={{ flex: 1 }} />
        </Animated.View>
      </View>
      <Text style={styles.barDay}>{day}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  centerOverlay: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  graphArea: {
    height: 170,
    width: '100%',
    position: 'relative',
  },
  goalBadge: {
    position: 'absolute',
    top: 4,
    right: 4,
    zIndex: 5,
    backgroundColor: skyColors.surfaceTint,
    borderRadius: 999,
    paddingVertical: 5,
    paddingHorizontal: 11,
  },
  goalBadgeText: {
    fontFamily: skyFonts.bold,
    fontSize: 11,
    color: skyColors.primaryBlue,
  },
  nowBadge: {
    position: 'absolute',
    transform: [{ translateX: -20 }],
    zIndex: 5,
    backgroundColor: skyColors.textNavy,
    borderRadius: 999,
    paddingVertical: 4,
    paddingHorizontal: 11,
  },
  nowBadgeText: {
    fontFamily: skyFonts.bold,
    fontSize: 11,
    color: '#FFFFFF',
  },
  barCol: { flex: 1, alignItems: 'center', gap: 6 },
  barWell: {
    width: '100%',
    height: 96,
    backgroundColor: skyColors.bgApp,
    borderRadius: 8,
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  barDay: { fontFamily: skyFonts.bold, fontSize: 11, color: skyColors.textTertiary },
});
