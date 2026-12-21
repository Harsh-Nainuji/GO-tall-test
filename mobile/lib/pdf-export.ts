import { Platform } from 'react-native';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import * as FileSystem from 'expo-file-system';
import {
  HEALTH_DISCLAIMER_FULL,
  OFFICIAL_HEALTH_SOURCES,
  getBaselineTargets,
} from './nutrition-targets';

export interface UserPdfExportPayload {
  exportDate: string;
  user: {
    id?: string;
    name?: string;
    email?: string;
    provider?: string;
  } | null;
  subscriptionTier?: string;
  activePlanId?: string;
  biometrics: Record<string, any> | null;
  projection: {
    target?: number;
    rangeMin?: number;
    rangeMax?: number;
    potentialGain?: number;
  } | null;
  streakDays: number;
  completedStretches: number[];
  workoutDaysPerWeek: number;
  meals: Array<{
    name: string;
    date?: string;
    time?: string;
    servingSize?: string;
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
  }>;
  sleepTargetHours: number;
  sleepLogs: Array<{
    date: string;
    hours: number;
    quality?: string;
    bedtime?: string;
    wakeupTime?: string;
  }>;
  waterGoalMl: number;
  waterLogs: Array<{
    logged_date: string;
    amount_ml: number;
    size_label?: string;
  }>;
  todos: Array<{
    title: string;
    category?: string;
    completed: boolean;
  }>;
  unlockedBadgesCount: number;
  totalBadgesCount: number;
  chatMessagesCount: number;
}

function escapeHtml(val: unknown): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const EXPORT_DIR_NAME = 'tallgrame_exports/';

export function getExportDirectoryUri(): string | null {
  const base = (FileSystem as any).cacheDirectory || (FileSystem as any).documentDirectory;
  if (!base) return null;
  return `${base}${EXPORT_DIR_NAME}`;
}

export function buildUserDataExportHtml(payload: UserPdfExportPayload): string {
  const baselines = getBaselineTargets(payload.biometrics?.gender);
  const mealRows =
    payload.meals.length > 0
      ? payload.meals
          .map(
            (m) => `<tr>
              <td>${escapeHtml(m.date || '-')}</td>
              <td>${escapeHtml(m.name)}</td>
              <td>${escapeHtml(m.servingSize || '1 serving')}</td>
              <td>${Math.round(Number(m.calories) || 0)} kcal</td>
              <td>${Number(m.protein) || 0}g / ${Number(m.carbs) || 0}g / ${Number(m.fat) || 0}g</td>
            </tr>`
          )
          .join('')
      : `<tr><td colspan="5" style="color:#8A9EB3;text-align:center;">No meals logged</td></tr>`;

  const sleepRows =
    payload.sleepLogs.length > 0
      ? payload.sleepLogs
          .map(
            (l) => `<tr>
              <td>${escapeHtml(l.date)}</td>
              <td>${escapeHtml(l.bedtime || '-')}</td>
              <td>${escapeHtml(l.wakeupTime || '-')}</td>
              <td>${Number(l.hours) || 0} hrs</td>
              <td>${escapeHtml(l.quality || '-')}</td>
            </tr>`
          )
          .join('')
      : `<tr><td colspan="5" style="color:#8A9EB3;text-align:center;">No sleep logs recorded</td></tr>`;

  const waterRows =
    payload.waterLogs.length > 0
      ? payload.waterLogs
          .map(
            (w) => `<tr>
              <td>${escapeHtml(w.logged_date)}</td>
              <td>${escapeHtml(w.size_label || 'Water')}</td>
              <td>${Number(w.amount_ml) || 0} ml</td>
            </tr>`
          )
          .join('')
      : `<tr><td colspan="3" style="color:#8A9EB3;text-align:center;">No water logs recorded</td></tr>`;

  const todoRows =
    payload.todos.length > 0
      ? payload.todos
          .map(
            (t) => `<tr>
              <td>${escapeHtml(t.title)}</td>
              <td>${escapeHtml(t.category || 'Habit')}</td>
              <td>${t.completed ? 'Completed' : 'Pending'}</td>
            </tr>`
          )
          .join('')
      : `<tr><td colspan="3" style="color:#8A9EB3;text-align:center;">No daily goals recorded</td></tr>`;

  const sourceItems = OFFICIAL_HEALTH_SOURCES.map(
    (s) => `<li><strong>${escapeHtml(s.metric)}:</strong> ${escapeHtml(s.source)} — ${escapeHtml(s.note)}</li>`
  ).join('');

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; color: #041E3A; background: #FFFFFF; padding: 28px; font-size: 12px; line-height: 1.45; }
  .header { border-bottom: 2px solid #158DF2; padding-bottom: 14px; margin-bottom: 20px; }
  .brand { font-size: 26px; font-weight: 800; color: #041E3A; margin: 0; }
  .meta { color: #5A7189; margin-top: 4px; font-size: 11px; }
  h2 { font-size: 14px; color: #158DF2; margin: 20px 0 8px; padding: 6px 10px; background: #F3F8FF; border-radius: 6px; }
  table { width: 100%; border-collapse: collapse; margin-top: 6px; }
  th, td { border: 1px solid #E2EEFC; padding: 7px 9px; text-align: left; font-size: 11px; }
  th { background: #EBF4FE; font-weight: 700; color: #041E3A; }
  .kpi-grid { width: 100%; margin-top: 6px; }
  .kpi { background: #F3F8FF; padding: 10px; border-radius: 8px; text-align: center; }
  .kpi-val { font-size: 16px; font-weight: 800; color: #041E3A; }
  .kpi-lbl { font-size: 10px; color: #5A7189; }
  .disclaimer { margin-top: 24px; padding: 12px; border: 1px solid #DCE7F5; background: #F3F8FF; border-radius: 8px; font-size: 10px; color: #5A7189; }
</style>
</head>
<body>
  <div class="header">
    <p class="brand">Tallgrame — Personal Data Export</p>
    <p class="meta">Exported: ${escapeHtml(payload.exportDate)} • Schema v2.0 • Account: ${escapeHtml(payload.user?.email || 'Guest')}</p>
  </div>

  <h2>1. Account & Subscription Summary</h2>
  <table>
    <tr><th>Name</th><td>${escapeHtml(payload.user?.name || 'Guest User')}</td><th>Email</th><td>${escapeHtml(payload.user?.email || '-')}</td></tr>
    <tr><th>Plan Tier</th><td>${escapeHtml(payload.subscriptionTier || 'Free Starter')}</td><th>Active Plan ID</th><td>${escapeHtml(payload.activePlanId || 'plan_free')}</td></tr>
  </table>

  <h2>2. Biometric Baseline & Tanner-Whitehouse III Projection</h2>
  <table>
    <tr><th>Current Height</th><td>${escapeHtml(payload.biometrics?.currentHeight ?? '-')} cm</td><th>Age / Sex</th><td>${escapeHtml(payload.biometrics?.age ?? '-')} yrs / ${escapeHtml(payload.biometrics?.gender ?? '-')}</td></tr>
    <tr><th>Father Height</th><td>${escapeHtml(payload.biometrics?.fatherHeight ?? '-')} cm</td><th>Mother Height</th><td>${escapeHtml(payload.biometrics?.motherHeight ?? '-')} cm</td></tr>
    <tr><th>Projected Target</th><td>${escapeHtml(payload.projection?.target ?? '-')} cm</td><th>Estimated Range</th><td>${escapeHtml(payload.projection?.rangeMin ?? '-')} – ${escapeHtml(payload.projection?.rangeMax ?? '-')} cm</td></tr>
  </table>

  <h2>3. Reference Baseline Targets (General Estimates)</h2>
  <p style="font-size:10.5px;color:#5A7189;">${escapeHtml(baselines.label)}: ${baselines.calories} kcal/day (${baselines.protein}g P / ${baselines.carbs}g C / ${baselines.fat}g F) • Water: ${baselines.waterMl} ml/day total water • Sleep: ${baselines.sleepHoursMin}–${baselines.sleepHoursMax} hrs/night.</p>

  <h2>4. Exercise Progress & Streaks</h2>
  <table>
    <tr><th>Login Streak</th><td>${payload.streakDays} days</td><th>Completed Exercises</th><td>${payload.completedStretches.length}</td><th>Weekly Frequency</th><td>${payload.workoutDaysPerWeek} days/week</td></tr>
  </table>

  <h2>5. Nutrition & Meal Logs (${payload.meals.length})</h2>
  <table>
    <thead><tr><th>Date</th><th>Food</th><th>Serving</th><th>Calories</th><th>P / C / F</th></tr></thead>
    <tbody>${mealRows}</tbody>
  </table>

  <h2>6. Sleep Logs (${payload.sleepLogs.length} • Target: ${payload.sleepTargetHours}h)</h2>
  <table>
    <thead><tr><th>Date</th><th>Bedtime</th><th>Wake Up</th><th>Duration</th><th>Quality</th></tr></thead>
    <tbody>${sleepRows}</tbody>
  </table>

  <h2>7. Hydration Logs (${payload.waterLogs.length} • Target: ${payload.waterGoalMl} ml)</h2>
  <table>
    <thead><tr><th>Date</th><th>Container</th><th>Amount</th></tr></thead>
    <tbody>${waterRows}</tbody>
  </table>

  <h2>8. Daily To-Do Goals (${payload.todos.length})</h2>
  <table>
    <thead><tr><th>Goal</th><th>Category</th><th>Status</th></tr></thead>
    <tbody>${todoRows}</tbody>
  </table>

  <h2>9. Achievements & AI Coach Summary</h2>
  <table>
    <tr><th>Unlocked Badges</th><td>${payload.unlockedBadgesCount} / ${payload.totalBadgesCount}</td><th>AI Coach Messages</th><td>${payload.chatMessagesCount}</td></tr>
  </table>

  <div class="disclaimer">
    <strong>Health &amp; Nutrition Disclaimer</strong><br/>
    ${escapeHtml(HEALTH_DISCLAIMER_FULL)}
    <ul style="margin:8px 0 0 16px;padding:0;">${sourceItems}</ul>
  </div>
</body>
</html>`;
}

export async function exportUserDataAsPdf(
  payload: UserPdfExportPayload
): Promise<{ success: boolean; uri?: string; error?: string }> {
  try {
    const html = buildUserDataExportHtml(payload);

    if (Platform.OS === 'web') {
      await Print.printAsync({ html });
      return { success: true };
    }

    const { uri } = await Print.printToFileAsync({ html });
    let finalUri = uri;

    const dirUri = getExportDirectoryUri();
    if (dirUri && typeof (FileSystem as any).makeDirectoryAsync === 'function') {
      await (FileSystem as any).makeDirectoryAsync(dirUri, { intermediates: true }).catch(() => {});
      const stamp = new Date().toISOString().slice(0, 10);
      const targetUri = `${dirUri}Tallgrame-Data-Export-${stamp}-${Date.now()}.pdf`;
      await (FileSystem as any).copyAsync({ from: uri, to: targetUri }).catch(() => {});
      finalUri = targetUri;
    }

    const canShare = await Sharing.isAvailableAsync();
    if (canShare) {
      await Sharing.shareAsync(finalUri, {
        mimeType: 'application/pdf',
        dialogTitle: 'Export Tallgrame Data (PDF)',
        UTI: 'com.adobe.pdf',
      });
    }

    return { success: true, uri: finalUri };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to generate PDF export' };
  }
}

/** Deletes all locally cached PDF exports generated inside the app sandbox */
export async function deleteExportedPdfFiles(): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    const dirUri = getExportDirectoryUri();
    if (dirUri && typeof (FileSystem as any).deleteAsync === 'function') {
      await (FileSystem as any).deleteAsync(dirUri, { idempotent: true });
    }
  } catch {
    // Graceful no-op if directory does not exist
  }
}
