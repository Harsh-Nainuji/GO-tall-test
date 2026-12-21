import { Platform, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export interface SafeLayoutMetrics {
  width: number;
  height: number;
  isCompact: boolean; // <= 365px (compact Android / narrow phones)
  isLarge: boolean; // >= 420px (Pro Max / large Android)
  topInset: number;
  bottomInset: number;
  /** Exact bottom offset for the floating 3-tab dock above Android 3-button / gesture / iOS Home Indicator */
  dockBottom: number;
  /** Total height of the floating dock pill (6px top + ~52px tab + 6px bottom) */
  dockHeight: number;
  /** ScrollView paddingBottom so final cards/CTAs clear the dock cleanly on every screen */
  scrollBottomPadding: number;
  /** Bottom padding inside modal bottom sheets so footer CTAs clear system navigation */
  sheetBottomPadding: number;
  /** Standard horizontal page padding scaled gently for compact screens */
  horizontalPadding: number;
}

export function computeSafeLayout(
  width: number,
  height: number,
  insets: { top: number; bottom: number; left: number; right: number },
  platformOs: string = Platform.OS
): SafeLayoutMetrics {
  const isCompact = width <= 365;
  const isLarge = width >= 420;
  const dockHeight = 64;

  // On Android 3-button nav, insets.bottom is ~48dp; iOS Home Indicator is 34pt; gesture bar is ~16–24dp.
  const dockBottom =
    insets.bottom > 0
      ? insets.bottom + (platformOs === 'android' ? 8 : 6)
      : 16;

  const scrollBottomPadding = dockBottom + dockHeight + 24;
  const sheetBottomPadding = Math.max(insets.bottom, 16) + 12;
  const horizontalPadding = isCompact ? 14 : 18;

  return {
    width,
    height,
    isCompact,
    isLarge,
    topInset: insets.top,
    bottomInset: insets.bottom,
    dockBottom,
    dockHeight,
    scrollBottomPadding,
    sheetBottomPadding,
    horizontalPadding,
  };
}

export function useSafeLayout(): SafeLayoutMetrics {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  return computeSafeLayout(width, height, insets, Platform.OS);
}
