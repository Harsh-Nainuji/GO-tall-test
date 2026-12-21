import { getBaselineTargets } from './nutrition-targets';

export interface MacroFoodCandidate {
  id: string;
  name: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  servingSize?: string;
  category?: string;
  clinicalRationale?: string;
  isVerified?: boolean;
}

export interface LoggedMacroTotals {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}

export interface RecommendedMealResult {
  food: MacroFoodCandidate;
  score: number;
  gapSummary: string;
}

const NON_VEG_PATTERN = /\b(chicken|meat|beef|pork|turkey|fish|salmon|tuna|shrimp|prawn|mutton|lamb|egg|eggs|bacon)\b/i;

export function recommendMealsFromCatalog(params: {
  catalog: MacroFoodCandidate[];
  loggedToday: LoggedMacroTotals;
  loggedNamesToday?: string[];
  dietType?: string;
  gender?: string | null;
  limit?: number;
}): {
  recommendations: RecommendedMealResult[];
  remaining: LoggedMacroTotals;
  targetsMet: boolean;
  usedNameFilterForVegetarian: boolean;
  baselineLabel: string;
} {
  const {
    catalog,
    loggedToday,
    loggedNamesToday = [],
    dietType,
    gender,
    limit = 6,
  } = params;

  const targets = getBaselineTargets(gender);

  const remaining: LoggedMacroTotals = {
    calories: Math.max(0, Math.round(targets.calories - loggedToday.calories)),
    protein: Math.max(0, Math.round((targets.protein - loggedToday.protein) * 10) / 10),
    carbs: Math.max(0, Math.round((targets.carbs - loggedToday.carbs) * 10) / 10),
    fat: Math.max(0, Math.round((targets.fat - loggedToday.fat) * 10) / 10),
  };

  const targetsMet =
    remaining.calories === 0 &&
    remaining.protein === 0 &&
    remaining.carbs === 0 &&
    remaining.fat === 0;

  if (targetsMet) {
    return {
      recommendations: [],
      remaining,
      targetsMet: true,
      usedNameFilterForVegetarian: false,
      baselineLabel: targets.label,
    };
  }

  const wantsVegFilter = Boolean(dietType && /vegetarian/i.test(dietType));
  const loggedLower = new Set(loggedNamesToday.map((n) => n.trim().toLowerCase()));

  let candidates = catalog.filter(
    (f) => Number(f.calories) > 0 && Number.isFinite(Number(f.protein))
  );

  if (wantsVegFilter) {
    candidates = candidates.filter((f) => {
      const text = `${f.name} ${f.clinicalRationale || ''}`;
      return !NON_VEG_PATTERN.test(text);
    });
  }

  const unlogged = candidates.filter((f) => !loggedLower.has(f.name.trim().toLowerCase()));
  const pool = unlogged.length >= 3 ? unlogged : candidates;

  const scored: RecommendedMealResult[] = pool
    .map((food) => {
      const cal = Math.max(0, Number(food.calories) || 0);
      const p = Math.max(0, Number(food.protein) || 0);
      const c = Math.max(0, Number(food.carbs) || 0);
      const f = Math.max(0, Number(food.fat) || 0);

      const pFit = remaining.protein > 0 ? Math.min(p, remaining.protein) / remaining.protein : 0;
      const calFit = remaining.calories > 0 ? Math.min(cal, remaining.calories) / remaining.calories : 0;
      const cFit = remaining.carbs > 0 ? Math.min(c, remaining.carbs) / remaining.carbs : 0;
      const fFit = remaining.fat > 0 ? Math.min(f, remaining.fat) / remaining.fat : 0;

      const overshootPenalty =
        remaining.calories > 0 && cal > remaining.calories * 1.15
          ? (cal - remaining.calories) / 500
          : 0;

      const score = 0.45 * pFit + 0.25 * calFit + 0.15 * cFit + 0.15 * fFit - overshootPenalty;

      const gapSummary =
        remaining.protein > 0 && p > 0
          ? `Covers ${Math.round(p)}g of your ${Math.round(remaining.protein)}g remaining protein goal.`
          : `Adds ${Math.round(cal)} kcal toward your ${remaining.calories} kcal remaining target.`;

      return { food, score, gapSummary };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);

  return {
    recommendations: scored,
    remaining,
    targetsMet: false,
    usedNameFilterForVegetarian: wantsVegFilter,
    baselineLabel: targets.label,
  };
}
