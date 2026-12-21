jest.mock('react-native', () => ({
  Platform: { OS: 'ios' },
}));
jest.mock('expo-print', () => ({
  printAsync: jest.fn(),
  printToFileAsync: jest.fn(),
}));
jest.mock('expo-sharing', () => ({
  isAvailableAsync: jest.fn(),
  shareAsync: jest.fn(),
}));
jest.mock('expo-file-system', () => ({
  cacheDirectory: 'file:///cache/',
  makeDirectoryAsync: jest.fn(),
  copyAsync: jest.fn(),
  deleteAsync: jest.fn(),
}));

import {
  getBaselineTargets,
  HEALTH_DISCLAIMER_FULL,
  OFFICIAL_HEALTH_SOURCES,
} from '../lib/nutrition-targets';
import { buildUserDataExportHtml } from '../lib/pdf-export';

describe('Evidence-Based Baseline Targets & PDF Export', () => {
  it('provides internally consistent Female (2,000 kcal / 2.7L) and Male (2,500 kcal / 3.7L) baselines', () => {
    const f = getBaselineTargets('female');
    expect(f.calories).toBe(2000);
    expect(f.waterMl).toBe(2700);
    expect(f.sleepHoursMin).toBe(7);
    expect(f.sleepHoursMax).toBe(9);
    expect(Math.abs(f.macroSumCalories - f.calories)).toBeLessThanOrEqual(5);

    const m = getBaselineTargets('male');
    expect(m.calories).toBe(2500);
    expect(m.waterMl).toBe(3700);
    expect(Math.abs(m.macroSumCalories - m.calories)).toBeLessThanOrEqual(5);
  });

  it('includes all 4 official source links and full disclaimer', () => {
    expect(OFFICIAL_HEALTH_SOURCES).toHaveLength(4);
    expect(OFFICIAL_HEALTH_SOURCES.map((s) => s.metric)).toEqual([
      'Calories',
      'Protein',
      'Water',
      'Sleep',
    ]);
    expect(HEALTH_DISCLAIMER_FULL).toMatch(/general reference baselines/i);
  });

  it('builds a structured 9-section HTML PDF document escaping unsafe input', () => {
    const html = buildUserDataExportHtml({
      exportDate: '2026-12-21',
      user: { name: 'Aarav <script>', email: 'aarav@example.com' },
      subscriptionTier: 'Pro Annual',
      activePlanId: 'plan_pro_annual',
      biometrics: { currentHeight: 172.4, age: 17, gender: 'male', fatherHeight: 178, motherHeight: 164 },
      projection: { target: 178.6, rangeMin: 176.1, rangeMax: 181.6 },
      streakDays: 5,
      completedStretches: [1, 2],
      workoutDaysPerWeek: 4,
      meals: [{ name: 'Paneer Bowl', date: '2026-12-21', calories: 420, protein: 26, carbs: 35, fat: 16 }],
      sleepTargetHours: 8,
      sleepLogs: [{ date: '2026-12-21', hours: 8.2, bedtime: '10:30 PM', wakeupTime: '6:42 AM', quality: 'Deep Restorative' }],
      waterGoalMl: 3700,
      waterLogs: [{ logged_date: '2026-12-21', amount_ml: 500, size_label: 'Bottle' }],
      todos: [{ title: 'Walk 10k steps', category: 'Habit', completed: true }],
      unlockedBadgesCount: 2,
      totalBadgesCount: 8,
      chatMessagesCount: 4,
    });

    expect(html).toContain('Tallgrame — Personal Data Export');
    expect(html).not.toContain('<script>');
    expect(html).toContain('Aarav &lt;script&gt;');
    expect(html).toContain('Paneer Bowl');
    expect(html).toContain('500 ml');
    expect(html).toContain('Health &amp; Nutrition Disclaimer');
  });
});
