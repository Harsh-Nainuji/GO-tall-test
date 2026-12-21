jest.mock('react-native', () => ({
  Platform: { OS: 'ios' },
  useWindowDimensions: () => ({ width: 390, height: 844 }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 47, bottom: 34, left: 0, right: 0 }),
}));

import { computeSafeLayout } from '../hooks/useSafeLayout';

describe('useSafeLayout cross-platform safe-area geometry', () => {
  it('clears Android 3-button navigation bar (Triangle / Circle / Square = 48dp)', () => {
    const m = computeSafeLayout(360, 780, { top: 28, bottom: 48, left: 0, right: 0 }, 'android');
    expect(m.isCompact).toBe(true);
    expect(m.dockBottom).toBe(56);
    expect(m.scrollBottomPadding).toBeGreaterThanOrEqual(48 + 64 + 24);
    expect(m.sheetBottomPadding).toBe(60);
    expect(m.horizontalPadding).toBe(14);
  });

  it('clears Android gesture navigation bar (20dp)', () => {
    const m = computeSafeLayout(412, 915, { top: 28, bottom: 20, left: 0, right: 0 }, 'android');
    expect(m.dockBottom).toBe(28);
    expect(m.scrollBottomPadding).toBe(28 + 64 + 24);
    expect(m.sheetBottomPadding).toBe(32);
  });

  it('clears iPhone 15/16 Dynamic Island & Home Indicator (393x852, top=59, bottom=34)', () => {
    const m = computeSafeLayout(393, 852, { top: 59, bottom: 34, left: 0, right: 0 }, 'ios');
    expect(m.topInset).toBe(59);
    expect(m.dockBottom).toBe(40);
    expect(m.scrollBottomPadding).toBe(40 + 64 + 24);
    expect(m.sheetBottomPadding).toBe(46);
  });

  it('clears iPhone Pro Max (440x956, top=62, bottom=34)', () => {
    const m = computeSafeLayout(440, 956, { top: 62, bottom: 34, left: 0, right: 0 }, 'ios');
    expect(m.isLarge).toBe(true);
    expect(m.dockBottom).toBe(40);
    expect(m.sheetBottomPadding).toBe(46);
  });

  it('handles iPhone SE (375x667, top=20, bottom=0) cleanly', () => {
    const m = computeSafeLayout(375, 667, { top: 20, bottom: 0, left: 0, right: 0 }, 'ios');
    expect(m.dockBottom).toBe(16);
    expect(m.scrollBottomPadding).toBe(16 + 64 + 24);
    expect(m.sheetBottomPadding).toBe(28);
  });
});
