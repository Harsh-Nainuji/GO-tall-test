declare const require: any;
declare const __dirname: string;
const fs = require('fs');
const path = require('path');

jest.mock('expo-blur', () => ({
  BlurView: 'BlurView',
}));
jest.mock('expo-router', () => ({
  useRouter: () => ({ replace: jest.fn(), push: jest.fn(), back: jest.fn() }),
}));
jest.mock('react-native', () => ({
  Platform: { OS: 'ios' },
  StyleSheet: { create: (s: any) => s },
  Text: 'Text',
  TouchableOpacity: 'TouchableOpacity',
  View: 'View',
  ScrollView: 'ScrollView',
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('react-native-reanimated', () => {
  const animChain = () => ({
    duration: animChain,
    delay: animChain,
    easing: animChain,
    springify: animChain,
    damping: animChain,
    stiffness: animChain,
  });
  return {
    __esModule: true,
    default: { View: 'View' },
    Easing: {
      bezier: () => () => 0,
      out: (f: any) => f,
      in: (f: any) => f,
      inOut: (f: any) => f,
      cubic: () => 0,
      quad: () => 0,
      ease: () => 0,
    },
    FadeIn: animChain(),
    FadeInUp: animChain(),
    FadeInDown: animChain(),
    FadeOut: animChain(),
    useAnimatedStyle: () => ({}),
    useReducedMotion: () => false,
    useSharedValue: (v: any) => ({ value: v }),
    withSpring: (v: any) => v,
    withTiming: (v: any) => v,
    withDelay: (_d: any, v: any) => v,
  };
});
jest.mock('expo-haptics', () => ({
  selectionAsync: jest.fn(async () => {}),
  impactAsync: jest.fn(async () => {}),
  notificationAsync: jest.fn(async () => {}),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning' },
}));
jest.mock('../lib/animations', () => ({
  haptics: { selection: jest.fn(), ctaPress: jest.fn(), success: jest.fn(), warning: jest.fn() },
  choreography: {},
}));
jest.mock('react-native-svg', () => ({
  __esModule: true,
  default: 'Svg',
  Path: 'Path',
}));

import {
  VISIBLE_TAB_KEYS,
  isGrowRouteActive,
  shouldHideFloatingNav,
} from '../components/ui/FloatingBottomNav';
import { GROW_SUB_TABS } from '../components/ui/GrowSubNav';

describe('Phase 2: 3-Tab Navigation & Grow Sub-Nav Architecture', () => {
  it('exposes strictly 3 primary bottom tabs', () => {
    expect(VISIBLE_TAB_KEYS).toEqual(['home', 'stretches', 'ai-coach']);
  });

  it('keeps Grow highlighted across all 5 Grow sub-routes', () => {
    for (const r of ['stretches', 'nutrition', 'sleep', 'hydration', 'todos']) {
      expect(isGrowRouteActive(r)).toBe(true);
    }
    expect(isGrowRouteActive('home')).toBe(false);
    expect(isGrowRouteActive('ai-coach')).toBe(false);
    expect(isGrowRouteActive('profile')).toBe(false);
  });

  it('hides FloatingBottomNav on canonical hidden profile route', () => {
    expect(shouldHideFloatingNav('profile')).toBe(true);
    expect(shouldHideFloatingNav('home')).toBe(false);
    expect(shouldHideFloatingNav('stretches')).toBe(false);
    expect(shouldHideFloatingNav('ai-coach')).toBe(false);
  });

  it('defines all 5 Grow sub-tabs in GrowSubNav', () => {
    expect(GROW_SUB_TABS.map((t) => t.key)).toEqual([
      'stretches',
      'nutrition',
      'sleep',
      'hydration',
      'todos',
    ]);
  });

  it('preserves hidden tab routes and adds required Phase 2 route files', () => {
    const layoutSrc = fs.readFileSync(
      path.join(__dirname, '../app/(tabs)/_layout.tsx'),
      'utf8'
    );
    for (const hiddenName of ['nutrition', 'sleep', 'hydration', 'todos', 'profile']) {
      expect(layoutSrc).toContain(`name="${hiddenName}"`);
      expect(layoutSrc).toContain("display: 'none'");
    }

    expect(fs.existsSync(path.join(__dirname, '../app/(tabs)/ai-coach.tsx'))).toBe(true);
    expect(fs.existsSync(path.join(__dirname, '../app/(tabs)/hydration.tsx'))).toBe(true);
    expect(fs.existsSync(path.join(__dirname, '../app/settings.tsx'))).toBe(true);
    expect(fs.existsSync(path.join(__dirname, '../app/meal-recommendations.tsx'))).toBe(true);
  });
});
