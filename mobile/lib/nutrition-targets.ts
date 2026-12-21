/**
 * Evidence-based generic baseline defaults for adult-facing wellness tracking.
 *
 * These are population-average starting estimates (NOT personalized medical prescriptions).
 * Macro splits are mathematically consistent with total calories (~20% P / 50% C / 30% F):
 *   - Female baseline: 2,000 kcal -> 100g P (400) + 250g C (1,000) + 67g F (603) ≈ 2,003 kcal
 *   - Male baseline:   2,500 kcal -> 125g P (500) + 313g C (1,252) + 83g F (747) ≈ 2,499 kcal
 *   - Unspecified:     2,250 kcal -> 112g P (448) + 281g C (1,124) + 75g F (675) ≈ 2,247 kcal
 */

export interface BaselineTargets {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  waterMl: number;
  sleepHoursMin: number;
  sleepHoursMax: number;
  sleepHoursDefault: number;
  macroSumCalories: number;
  label: string;
}

export function getBaselineTargets(gender?: string | null): BaselineTargets {
  const g = (gender || '').toLowerCase();
  if (g === 'female') {
    const protein = 100;
    const carbs = 250;
    const fat = 67;
    return {
      calories: 2000,
      protein,
      carbs,
      fat,
      waterMl: 2700,
      sleepHoursMin: 7,
      sleepHoursMax: 9,
      sleepHoursDefault: 8,
      macroSumCalories: protein * 4 + carbs * 4 + fat * 9,
      label: 'Starting estimate (Female baseline)',
    };
  }
  if (g === 'male') {
    const protein = 125;
    const carbs = 313;
    const fat = 83;
    return {
      calories: 2500,
      protein,
      carbs,
      fat,
      waterMl: 3700,
      sleepHoursMin: 7,
      sleepHoursMax: 9,
      sleepHoursDefault: 8,
      macroSumCalories: protein * 4 + carbs * 4 + fat * 9,
      label: 'Starting estimate (Male baseline)',
    };
  }
  const protein = 112;
  const carbs = 281;
  const fat = 75;
  return {
    calories: 2250,
    protein,
    carbs,
    fat,
    waterMl: 3200,
    sleepHoursMin: 7,
    sleepHoursMax: 9,
    sleepHoursDefault: 8,
    macroSumCalories: protein * 4 + carbs * 4 + fat * 9,
    label: 'Starting estimate (Population average)',
  };
}

/** Backwards-compatible default export referencing neutral population baseline */
export const DEFAULT_NUTRITION_TARGETS = getBaselineTargets(null);

export const HEALTH_DISCLAIMER_SHORT =
  'These targets are general educational estimates based on public health and sports nutrition guidelines—not personalized medical advice. Individual needs vary by age, body composition, activity level, climate, and health status. Consult a qualified healthcare provider or registered dietitian before making significant changes to your diet, hydration, or exercise routine.';

export const HEALTH_DISCLAIMER_FULL =
  'All calorie, macronutrient, hydration, and sleep figures shown in this application are general reference baselines derived from publicly available population guidelines (including the Dietary Guidelines for Americans, National Academies DRIs, ISSN position stands, and CDC sleep recommendations). They are provided strictly for informational and general wellness purposes and are not intended to diagnose, treat, cure, or prevent any medical condition. Your actual requirements may differ significantly depending on your genetics, medical history, medications, pregnancy/nursing status, climate, and training load. Always consult a licensed physician or registered dietitian before starting any nutrition, supplementation, or fitness program.';

export const OFFICIAL_HEALTH_SOURCES = [
  {
    metric: 'Calories',
    source: 'Dietary Guidelines for Americans (2020–2025, USDA/HHS)',
    note: 'Appendix 2 estimated daily calorie needs (~2,000 kcal F / ~2,500 kcal M baseline)',
    url: 'https://www.dietaryguidelines.gov/sites/default/files/2020-12/Dietary_Guidelines_for_Americans_2020-2025.pdf',
  },
  {
    metric: 'Protein',
    source: 'ISSN Position Stand: Protein and Exercise (PMC5477153)',
    note: '0.8 g/kg/day min RDA; 1.2–2.0 g/kg/day active range (~1.6 g/kg middle ground)',
    url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC5477153/',
  },
  {
    metric: 'Water',
    source: 'National Academies Press — DRI for Water, Potassium, Sodium, Chloride, and Sulfate',
    note: '~2.7 L/day (F) / ~3.7 L/day (M) total water from beverages + food moisture (AI)',
    url: 'https://www.nationalacademies.org/read/10925/chapter/2',
  },
  {
    metric: 'Sleep',
    source: 'CDC / AASM Adult Sleep Duration Consensus',
    note: '7–9 hours/night for adults; consistent wake time & wind-down support recovery',
    url: 'https://www.cdc.gov/sleep/about/index.html',
  },
] as const;
