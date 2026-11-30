/// <reference types="jest" />
import {
  parseDayIndex,
  getCalendarDayDiff,
  computeNextStreakOnActivity,
  evaluateStreakExpiry,
} from '../lib/streak';

describe('Streak pure calendar calculations', () => {
  test('parseDayIndex & getCalendarDayDiff handle month, year, and leap boundaries accurately', () => {
    expect(getCalendarDayDiff('2026-11-30', '2026-12-01')).toBe(1);
    expect(getCalendarDayDiff('2026-12-31', '2027-01-01')).toBe(1);
    expect(getCalendarDayDiff('2024-02-28', '2024-02-29')).toBe(1); // Leap year
    expect(getCalendarDayDiff('2025-02-28', '2025-03-01')).toBe(1); // Non-leap year
    expect(getCalendarDayDiff('2026-11-28', '2026-11-30')).toBe(2);
    expect(parseDayIndex('invalid')).toBeNull();
  });

  test('new user with 0 streak starts at 1 only upon first qualifying activity', () => {
    const expiredCheck = evaluateStreakExpiry({
      streakDays: 0,
      lastActiveDate: null,
      todayStr: '2026-11-30',
    });
    expect(expiredCheck).toBe(0);

    const firstActivity = computeNextStreakOnActivity({
      streakDays: 0,
      lastActiveDate: null,
      todayStr: '2026-11-30',
    });
    expect(firstActivity).toEqual({
      streakDays: 1,
      lastActiveDate: '2026-11-30',
      didIncrement: true,
    });
  });

  test('completing multiple activities on the same calendar day never double-increments', () => {
    const secondCompletionToday = computeNextStreakOnActivity({
      streakDays: 4,
      lastActiveDate: '2026-11-30',
      todayStr: '2026-11-30',
    });
    expect(secondCompletionToday).toEqual({
      streakDays: 4,
      lastActiveDate: '2026-11-30',
      didIncrement: false,
    });
  });

  test('completing an activity on consecutive calendar day increments streak by 1', () => {
    const nextDay = computeNextStreakOnActivity({
      streakDays: 4,
      lastActiveDate: '2026-11-30',
      todayStr: '2026-12-01',
    });
    expect(nextDay).toEqual({
      streakDays: 5,
      lastActiveDate: '2026-12-01',
      didIncrement: true,
    });
  });

  test('missing at least 1 full calendar day resets streak on expiry check and starts at 1 on next activity', () => {
    // Active Nov 28, now Nov 30 (missed Nov 29 completely)
    const expired = evaluateStreakExpiry({
      streakDays: 7,
      lastActiveDate: '2026-11-28',
      todayStr: '2026-11-30',
    });
    expect(expired).toBe(0);

    // Next activity on Nov 30 starts fresh at 1
    const resumed = computeNextStreakOnActivity({
      streakDays: 7,
      lastActiveDate: '2026-11-28',
      todayStr: '2026-11-30',
    });
    expect(resumed).toEqual({
      streakDays: 1,
      lastActiveDate: '2026-11-30',
      didIncrement: true,
    });
  });

  test('device clock moving backwards preserves existing streak without corrupting', () => {
    const backward = computeNextStreakOnActivity({
      streakDays: 6,
      lastActiveDate: '2026-12-01',
      todayStr: '2026-11-30',
    });
    expect(backward).toEqual({
      streakDays: 6,
      lastActiveDate: '2026-12-01',
      didIncrement: false,
    });
  });
});
