/**
 * Calendar-safe daily streak calculation logic.
 * Preserves timezone invariance by parsing YYYY-MM-DD strings via Date.UTC day numbers.
 */

export interface StreakCalculationInput {
  streakDays: number;
  lastActiveDate: string | null;
  todayStr: string;
}

export interface StreakCalculationResult {
  streakDays: number;
  lastActiveDate: string | null;
  didIncrement: boolean;
}

/**
 * Parses YYYY-MM-DD to whole UTC day index so DST shifts never cause 23h/25h errors.
 */
export function parseDayIndex(dateStr: string | null | undefined): number | null {
  if (!dateStr || typeof dateStr !== 'string') return null;
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return null;
  const [y, m, d] = parts;
  return Math.floor(Date.UTC(y, m - 1, d) / 86400000);
}

/**
 * Computes how many whole calendar days elapsed between fromDateStr and toDateStr.
 */
export function getCalendarDayDiff(fromDateStr: string | null | undefined, toDateStr: string): number | null {
  const fromIdx = parseDayIndex(fromDateStr);
  const toIdx = parseDayIndex(toDateStr);
  if (fromIdx === null || toIdx === null) return null;
  return toIdx - fromIdx;
}

/**
 * Called ONLY when the user completes a qualifying daily activity (stretch, meal, sleep, or todo).
 * Guarantees:
 *   - Multiple completions on the same day never double-increment the streak.
 *   - Consecutive days (diff === 1) increment by 1.
 *   - Missed days (diff > 1) reset streak cleanly to 1 on new activity.
 */
export function computeNextStreakOnActivity({
  streakDays,
  lastActiveDate,
  todayStr,
}: StreakCalculationInput): StreakCalculationResult {
  const safeCurrent = Math.max(0, Number(streakDays) || 0);

  if (!lastActiveDate) {
    return { streakDays: 1, lastActiveDate: todayStr, didIncrement: true };
  }

  const diffDays = getCalendarDayDiff(lastActiveDate, todayStr);

  if (diffDays === null) {
    return { streakDays: 1, lastActiveDate: todayStr, didIncrement: true };
  }

  if (diffDays === 0) {
    // Already completed an activity today — only repair if corrupted to 0
    if (safeCurrent === 0) {
      return { streakDays: 1, lastActiveDate: todayStr, didIncrement: true };
    }
    return { streakDays: safeCurrent, lastActiveDate, didIncrement: false };
  }

  if (diffDays === 1) {
    return {
      streakDays: safeCurrent + 1,
      lastActiveDate: todayStr,
      didIncrement: true,
    };
  }

  if (diffDays > 1) {
    return { streakDays: 1, lastActiveDate: todayStr, didIncrement: true };
  }

  // diffDays < 0 (device clock went backwards): preserve existing streak safely
  return { streakDays: safeCurrent, lastActiveDate, didIncrement: false };
}

/**
 * Evaluates whether an existing streak is still active as of todayStr without recording activity.
 * If more than 1 calendar day has elapsed since lastActiveDate, resets streakDays to 0 while
 * keeping lastActiveDate untouched.
 */
export function evaluateStreakExpiry({
  streakDays,
  lastActiveDate,
  todayStr,
}: StreakCalculationInput): number {
  const safeCurrent = Math.max(0, Number(streakDays) || 0);
  if (!lastActiveDate || safeCurrent === 0) return 0;

  const diffDays = getCalendarDayDiff(lastActiveDate, todayStr);
  if (diffDays === null) return safeCurrent;
  if (diffDays > 1) return 0;

  return safeCurrent;
}
