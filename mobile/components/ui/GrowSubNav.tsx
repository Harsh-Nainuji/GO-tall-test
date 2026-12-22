import React, { useEffect, useRef, useState } from 'react';
import { LayoutChangeEvent, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { haptics } from '../../lib/animations';
import { skyColors, skyFonts, skyRadii, skyShadows } from '../../lib/theme';

export type GrowSubTabKey = 'stretches' | 'nutrition' | 'sleep' | 'hydration' | 'todos';

export const GROW_SUB_TABS: Array<{ key: GrowSubTabKey; label: string }> = [
  { key: 'stretches', label: 'Exercise' },
  { key: 'nutrition', label: 'Nutrition' },
  { key: 'sleep', label: 'Sleep' },
  { key: 'hydration', label: 'Hydration' },
  { key: 'todos', label: 'To-Do' },
];

export interface GrowSubNavProps {
  activeTab: GrowSubTabKey;
  proLockedTabs?: Partial<Record<GrowSubTabKey, boolean>>;
}

function SubNavIcon({ tabKey, color }: { tabKey: GrowSubTabKey; color: string }) {
  if (tabKey === 'stretches') {
    return (
      <Svg width={15} height={15} viewBox="0 0 24 24" fill="none">
        <Path
          d="M19 5h-2V3H7v2H5c-1.1 0-2 .9-2 2v1c0 2.55 1.92 4.63 4.39 4.94A5.01 5.01 0 0 0 11 15.9V19H7v2h10v-2h-4v-3.1a5.01 5.01 0 0 0 3.61-2.96C19.08 12.63 21 10.55 21 8V7c0-1.1-.9-2-2-2z"
          fill={color}
        />
      </Svg>
    );
  }
  if (tabKey === 'nutrition') {
    return (
      <Svg width={15} height={15} viewBox="0 0 24 24" fill="none">
        <Path
          d="M11 9H9V2H7v7H5V2H3v7c0 2.12 1.66 3.84 3.75 3.97V22h2.5v-9.03C11.34 12.84 13 11.12 13 9V2h-2v7zm5-3v8h2.5v8H21V2c-2.76 0-5 2.24-5 4z"
          fill={color}
        />
      </Svg>
    );
  }
  if (tabKey === 'sleep') {
    return (
      <Svg width={15} height={15} viewBox="0 0 24 24" fill="none">
        <Path
          d="M12.34 2.02C6.59 1.82 2 6.42 2 12c0 5.52 4.48 10 10 10 3.71 0 6.93-2.02 8.66-5.02-7.51-.25-12.09-8.43-8.32-14.96z"
          fill={color}
        />
      </Svg>
    );
  }
  if (tabKey === 'hydration') {
    return (
      <Svg width={15} height={15} viewBox="0 0 24 24" fill="none">
        <Path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z" fill={color} />
      </Svg>
    );
  }
  return (
    <Svg width={15} height={15} viewBox="0 0 24 24" fill="none">
      <Path
        d="M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-9 14-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z"
        fill={color}
      />
    </Svg>
  );
}

export default function GrowSubNav({ activeTab, proLockedTabs }: GrowSubNavProps) {
  const router = useRouter();
  const reduceMotion = useReducedMotion();
  const scrollRef = useRef<any>(null);
  const [layouts, setLayouts] = useState<Partial<Record<GrowSubTabKey, { x: number; width: number }>>>({});

  const indicatorX = useSharedValue(0);
  const indicatorW = useSharedValue(0);
  const hasMeasured = Boolean(layouts[activeTab]);

  useEffect(() => {
    const target = layouts[activeTab];
    if (!target) return;
    if (reduceMotion || indicatorW.value === 0) {
      indicatorX.value = target.x;
      indicatorW.value = target.width;
    } else {
      indicatorX.value = withSpring(target.x, { damping: 20, stiffness: 220, mass: 0.8 });
      indicatorW.value = withSpring(target.width, { damping: 20, stiffness: 220, mass: 0.8 });
    }
    scrollRef.current?.scrollTo({ x: Math.max(0, target.x - 40), animated: !reduceMotion });
  }, [activeTab, layouts, reduceMotion, indicatorX, indicatorW]);

  const slidingPillStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: indicatorX.value }],
    width: indicatorW.value,
  }));

  const handleLayout = (key: GrowSubTabKey) => (e: LayoutChangeEvent) => {
    const { x, width } = e.nativeEvent.layout;
    setLayouts((prev) => {
      const existing = prev[key];
      if (existing && Math.abs(existing.x - x) < 1 && Math.abs(existing.width - width) < 1) {
        return prev;
      }
      return { ...prev, [key]: { x, width } };
    });
  };

  return (
    <View style={styles.subnavWrap}>
      <View style={styles.subnavPill}>
        <ScrollView
          ref={scrollRef}
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
        >
          {/* Smooth sliding spring highlight pill */}
          {hasMeasured ? (
            <Animated.View style={[styles.slidingPill, slidingPillStyle]} pointerEvents="none" />
          ) : null}

          {GROW_SUB_TABS.map((item) => {
            const isActive = item.key === activeTab;
            const isPro = Boolean(proLockedTabs?.[item.key]);
            const tint = isActive ? '#FFFFFF' : skyColors.textSecondary;

            return (
              <TouchableOpacity
                key={item.key}
                activeOpacity={0.82}
                onLayout={handleLayout(item.key)}
                onPress={() => {
                  if (!isActive) {
                    haptics.selection();
                    router.replace(`/(tabs)/${item.key}` as any);
                  }
                }}
                accessibilityRole="tab"
                accessibilityLabel={item.label}
                accessibilityState={{ selected: isActive }}
                style={[
                  styles.item,
                  isActive && !hasMeasured && styles.itemActiveFallback,
                ]}
              >
                <SubNavIcon tabKey={item.key} color={tint} />
                <Text style={[styles.label, isActive && styles.labelActive]}>
                  {item.label}
                </Text>
                {isPro ? (
                  <View style={[styles.proDot, isActive && styles.proDotActive]} />
                ) : null}
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  subnavWrap: {
    width: '100%',
    paddingTop: 6,
    paddingHorizontal: 16,
    paddingBottom: 14,
  },
  subnavPill: {
    width: '100%',
    backgroundColor: skyColors.surfaceWhite,
    borderWidth: 1,
    borderColor: skyColors.borderSubtle,
    borderRadius: skyRadii.pill,
    padding: 5,
    overflow: 'hidden',
    ...skyShadows.sm,
  },
  scrollContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    position: 'relative',
  },
  slidingPill: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    borderRadius: skyRadii.pill,
    backgroundColor: skyColors.primaryBlue,
    shadowColor: skyColors.primaryBlue,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.28,
    shadowRadius: 12,
    elevation: 4,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 9,
    paddingHorizontal: 13,
    borderRadius: skyRadii.pill,
  },
  itemActiveFallback: {
    backgroundColor: skyColors.primaryBlue,
  },
  label: {
    fontFamily: skyFonts.bold,
    fontSize: 12.5,
    color: skyColors.textSecondary,
  },
  labelActive: {
    color: '#FFFFFF',
  },
  proDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: skyColors.amber,
  },
  proDotActive: {
    backgroundColor: '#FFFFFF',
  },
});
