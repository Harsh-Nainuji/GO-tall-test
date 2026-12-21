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
