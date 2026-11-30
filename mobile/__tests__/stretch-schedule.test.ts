/// <reference types="jest" />
import {
  normalizeDayToken,
  resolvePlanDayKey,
  resolveDayWorkoutSession,
} from '../lib/stretch-schedule';

const mockStretches = [
  { id: 1, title: 'Cobra Stretch' },
  { id: 2, title: 'Bar Dead Hang' },
  { id: 3, title: 'Pelvic Tilt' },
  { id: 4, title: 'Cat-Cow Flow' },
];

const splitPlan = {
  'Monday (Decompress)': [mockStretches[0], mockStretches[1]],
  'Tuesday (Spine Core)': [mockStretches[2]],
  'Thursday (Pelvic Align)': [mockStretches[3]],
  'Saturday (Full Mobility)': [mockStretches[0], mockStretches[3]],
};

describe('Stretch schedule resolution across every calendar day', () => {
  test('normalizeDayToken extracts weekday name regardless of suffix notes', () => {
    expect(normalizeDayToken('Monday (Decompress)')).toBe('Monday');
    expect(normalizeDayToken('tuesday (Spine Core)')).toBe('Tuesday');
    expect(normalizeDayToken('Friday')).toBe('Friday');
    expect(normalizeDayToken('')).toBe('');
  });

  test('resolvePlanDayKey matches calendar weekday names against suffixed split keys', () => {
    expect(resolvePlanDayKey(splitPlan, 'Monday')).toBe('Monday (Decompress)');
    expect(resolvePlanDayKey(splitPlan, 'Tuesday')).toBe('Tuesday (Spine Core)');
    expect(resolvePlanDayKey(splitPlan, 'Thursday')).toBe('Thursday (Pelvic Align)');
    expect(resolvePlanDayKey(splitPlan, 'Wednesday')).toBeNull();
  });

  test('resolveDayWorkoutSession returns exact scheduled exercises for active days and recovery stretches for rest days', () => {
    const tuesday = resolveDayWorkoutSession(splitPlan, 'Tuesday', mockStretches);
    expect(tuesday.isRestDay).toBe(false);
    expect(tuesday.matchedKey).toBe('Tuesday (Spine Core)');
    expect(tuesday.exercises).toEqual([mockStretches[2]]);

    // Wednesday is not in the 4-day split — must NOT silently snap back to Monday!
    const wednesday = resolveDayWorkoutSession(splitPlan, 'Wednesday', mockStretches);
    expect(wednesday.isRestDay).toBe(true);
    expect(wednesday.matchedKey).toBeNull();
    expect(wednesday.exercises).toEqual([mockStretches[0], mockStretches[1]]);
    expect(wednesday.exercises.length).toBe(2);
  });

  test('handles exact non-suffixed keys seamlessly', () => {
    const plainPlan = {
      Wednesday: [mockStretches[1], mockStretches[2]],
    };
    const res = resolveDayWorkoutSession(plainPlan, 'Wednesday', mockStretches);
    expect(res.isRestDay).toBe(false);
    expect(res.matchedKey).toBe('Wednesday');
    expect(res.exercises).toEqual([mockStretches[1], mockStretches[2]]);
  });
});
