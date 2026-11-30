/**
 * Pure schedule & day-resolution helpers for Stretches and Weekly Plans.
 * Fixes day mismatch where calendar tabs pass `'Tuesday'` while schedule keys use `'Tuesday (Spine Core)'`.
 */

const FULL_DAY_NAMES = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
] as const;

export function normalizeDayToken(input: string | undefined | null): string {
  if (!input) return '';
  const trimmed = input.trim().toLowerCase();
  const matched = FULL_DAY_NAMES.find((d) => trimmed.startsWith(d.toLowerCase()));
  return matched || input.trim();
}

/**
 * Given a weekly plan map (whose keys may be `'Monday'` or `'Monday (Decompress)'`)
 * and a requested calendar day (`'Monday'`, `'Tuesday'`, etc.), resolves the exact matching key
 * in `plan`, or returns `null` if that day is a Rest / Recovery Day in the split.
 */
export function resolvePlanDayKey<T>(
  plan: Record<string, T> | undefined | null,
  selectedDayName: string | undefined | null
): string | null {
  if (!plan || !selectedDayName) return null;
  const keys = Object.keys(plan);
  if (keys.length === 0) return null;

  if (Object.prototype.hasOwnProperty.call(plan, selectedDayName)) {
    return selectedDayName;
  }

  const normalizedTarget = normalizeDayToken(selectedDayName).toLowerCase();
  if (!normalizedTarget) return null;

  const matchedKey = keys.find((k) => {
    const kLower = k.trim().toLowerCase();
    return kLower === normalizedTarget || kLower.startsWith(normalizedTarget);
  });

  return matchedKey || null;
}

/**
 * Returns the exercises scheduled for a selected calendar day, explicitly flagging Rest / Recovery
 * days instead of silently snapping back to Monday's exercises.
 */
export function resolveDayWorkoutSession<T>(
  plan: Record<string, T[]> | undefined | null,
  selectedDayName: string,
  fallbackPool: T[]
): {
  matchedKey: string | null;
  isRestDay: boolean;
  exercises: T[];
} {
  const matchedKey = resolvePlanDayKey(plan, selectedDayName);

  if (matchedKey && plan && Array.isArray(plan[matchedKey]) && plan[matchedKey].length > 0) {
    return {
      matchedKey,
      isRestDay: false,
      exercises: plan[matchedKey],
    };
  }

  // On rest days in a 3/4/5-day split, show a gentle 2-exercise active recovery set instead of duplicating Monday
  const recoverySlice = Array.isArray(fallbackPool) ? fallbackPool.slice(0, Math.min(2, fallbackPool.length)) : [];
  return {
    matchedKey: null,
    isRestDay: true,
    exercises: recoverySlice,
  };
}
