import React, { useEffect, useState } from 'react';
import { LayoutChangeEvent, Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { BlurView } from 'expo-blur';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { useSafeLayout } from '../../hooks/useSafeLayout';
import { haptics } from '../../lib/animations';
import { skyColors, skyFonts, skyRadii, skyShadows } from '../../lib/theme';

export const GROW_ROUTE_NAMES = new Set([
  'stretches',
  'nutrition',
  'sleep',
  'hydration',
  'todos',
]);

export const VISIBLE_TAB_KEYS = ['home', 'stretches', 'ai-coach'] as const;

export function isGrowRouteActive(routeName?: string): boolean {
  return Boolean(routeName && GROW_ROUTE_NAMES.has(routeName));
}

export function shouldHideFloatingNav(routeName?: string): boolean {
  return routeName === 'profile';
}

export interface FloatingBottomNavProps {
  state: {
    index: number;
    routes: Array<{ key: string; name: string }>;
  };
  emitter?: {
    emit: (event: any) => any;
  };
  navigateToTab?: (routeKey: string) => void;
  navigation?: {
    emit: (event: any) => any;
    navigate: (name: string) => void;
  };
}

function NavIcon({ tabKey, color }: { tabKey: 'home' | 'stretches' | 'ai-coach'; color: string }) {
  if (tabKey === 'home') {
    return (
      <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
        <Path d="M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z" fill={color} />
      </Svg>
    );
  }
  if (tabKey === 'stretches') {
    return (
      <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
        <Path
          d="M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-2.29 6.71-4.59 4.59a.996.996 0 0 1-1.41 0L8.5 12.09l-2.79 2.79a.996.996 0 1 1-1.41-1.41l3.5-3.5a.996.996 0 0 1 1.41 0l2.21 2.21 3.88-3.88H14a1 1 0 1 1 0-2h4c.55 0 1 .45 1 1v4a1 1 0 1 1-2 0V9.71z"
          fill={color}
        />
      </Svg>
    );
  }
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
      <Path
        d="M12 2C12.3 7.1 16.9 11.7 22 12C16.9 12.3 12.3 16.9 12 22C11.7 16.9 7.1 12.3 2 12C7.1 11.7 11.7 7.1 12 2Z"
        fill={color}
      />
      <Path
        d="M19.5 2.5C19.65 4.2 20.8 5.35 22.5 5.5C20.8 5.65 19.65 6.8 19.5 8.5C19.35 6.8 18.2 5.65 16.5 5.5C18.2 5.35 19.35 4.2 19.5 2.5Z"
        fill={color}
      />
    </Svg>
  );
}

export default function FloatingBottomNav({
  state,
  emitter,
  navigateToTab,
  navigation,
}: FloatingBottomNavProps) {
  const safeLayout = useSafeLayout();
  const reduceMotion = useReducedMotion();
  const activeRouteName = state.routes[state.index]?.name;
  const [rowWidth, setRowWidth] = useState(0);

  const activeIdx = isGrowRouteActive(activeRouteName)
    ? 1
    : activeRouteName === 'ai-coach'
      ? 2
      : 0;

  const pillX = useSharedValue(0);

  useEffect(() => {
    if (rowWidth <= 0) return;
    const slotW = rowWidth / 3;
    const targetX = activeIdx * slotW;
    if (reduceMotion) {
      pillX.value = targetX;
    } else {
      pillX.value = withSpring(targetX, { damping: 20, stiffness: 220, mass: 0.78 });
    }
  }, [activeIdx, rowWidth, reduceMotion, pillX]);

  const slidingStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: pillX.value }],
    width: rowWidth > 0 ? rowWidth / 3 : 0,
  }));

  if (shouldHideFloatingNav(activeRouteName)) {
    return null;
  }

  const tabs = [
    { key: 'home', label: 'Home' },
    { key: 'stretches', label: 'Grow' },
    { key: 'ai-coach', label: 'AI Coach' },
  ] as const;

  const bottomOffset = safeLayout.dockBottom;

  const handleRowLayout = (e: LayoutChangeEvent) => {
    setRowWidth(e.nativeEvent.layout.width);
  };

  const innerContent = (
    <View style={styles.row} onLayout={handleRowLayout}>
      {rowWidth > 0 ? (
        <Animated.View style={[styles.slidingHighlight, slidingStyle]} pointerEvents="none" />
      ) : null}

      {tabs.map(({ key, label }, idx) => {
        const isActive = idx === activeIdx;
        const targetRoute = state.routes.find((r) => r.name === key);

        const onPress = () => {
          if (!targetRoute) return;
          haptics.selection();
          const event = emitter
            ? emitter.emit({
                type: 'tabPress',
                target: targetRoute.key,
                canPreventDefault: true,
              })
            : navigation?.emit({
                type: 'tabPress',
                target: targetRoute.key,
                canPreventDefault: true,
              });

          if (!event?.defaultPrevented) {
            if (navigateToTab) {
              navigateToTab(targetRoute.key);
            } else {
              navigation?.navigate(key);
            }
          }
        };

        const tint = isActive ? skyColors.primaryBlue : skyColors.textTertiary;

        return (
          <TouchableOpacity
            key={key}
            activeOpacity={0.82}
            onPress={onPress}
            accessibilityRole="tab"
            accessibilityLabel={label}
            accessibilityState={{ selected: isActive }}
            style={[styles.tabButton, isActive && rowWidth === 0 && styles.tabButtonActiveFallback]}
          >
            <NavIcon tabKey={key} color={tint} />
            <Text
              style={[styles.tabLabel, isActive && styles.tabLabelActive]}
              numberOfLines={1}
            >
              {label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.outerContainer,
        {
          bottom: bottomOffset,
          left: Math.max(16, safeLayout.horizontalPadding),
          right: Math.max(16, safeLayout.horizontalPadding),
        },
      ]}
    >
      {Platform.OS === 'ios' ? (
        <BlurView intensity={80} tint="light" style={[styles.pillShell, styles.iosShell]}>
          {innerContent}
        </BlurView>
      ) : (
        <View style={[styles.pillShell, styles.androidShell]}>{innerContent}</View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  outerContainer: {
    position: 'absolute',
    alignItems: 'center',
  },
  pillShell: {
    width: '100%',
    maxWidth: 360,
    borderRadius: skyRadii.pill,
    padding: 6,
    borderWidth: 1,
    borderColor: skyColors.borderSubtle,
    overflow: 'hidden',
    ...skyShadows.nav,
  },
  iosShell: {
    backgroundColor: 'rgba(255, 255, 255, 0.94)',
  },
  androidShell: {
    backgroundColor: 'rgba(255, 255, 255, 0.96)',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    position: 'relative',
  },
  slidingHighlight: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    borderRadius: skyRadii.pill,
    backgroundColor: skyColors.surfaceTint,
  },
  tabButton: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    paddingVertical: 8,
    paddingHorizontal: 6,
    borderRadius: skyRadii.pill,
  },
  tabButtonActiveFallback: {
    backgroundColor: skyColors.surfaceTint,
  },
  tabLabel: {
    fontFamily: skyFonts.bold,
    fontSize: 11,
    color: skyColors.textTertiary,
  },
  tabLabelActive: {
    color: skyColors.primaryBlue,
  },
});
