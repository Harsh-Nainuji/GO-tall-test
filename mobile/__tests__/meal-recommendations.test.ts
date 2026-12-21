import { recommendMealsFromCatalog } from '../lib/meal-recommendations';

describe('Deterministic Meal Recommendations', () => {
  const sampleCatalog = [
    { id: '1', name: 'Grilled Chicken Rice Bowl', calories: 520, protein: 42, carbs: 55, fat: 12 },
    { id: '2', name: 'Paneer & Quinoa Bowl', calories: 480, protein: 28, carbs: 42, fat: 18 },
    { id: '3', name: 'Greek Yogurt', calories: 130, protein: 20, carbs: 8, fat: 0 },
  ];

  it('ranks foods deterministically to close remaining protein and calorie deficits', () => {
    const res = recommendMealsFromCatalog({
      catalog: sampleCatalog,
      loggedToday: { calories: 1000, protein: 50, carbs: 120, fat: 30 },
      dietType: 'High protein balanced',
    });
    expect(res.targetsMet).toBe(false);
    expect(res.usedNameFilterForVegetarian).toBe(false);
    expect(res.recommendations[0].food.id).toBe('1');
    expect(res.recommendations[0].gapSummary).toMatch(/42g.*62g/);
  });

  it('applies name-based vegetarian keyword filter transparently when dietType is Vegetarian balanced', () => {
    const res = recommendMealsFromCatalog({
      catalog: sampleCatalog,
      loggedToday: { calories: 1000, protein: 50, carbs: 120, fat: 30 },
      dietType: 'Vegetarian balanced',
    });
    expect(res.usedNameFilterForVegetarian).toBe(true);
    expect(res.recommendations.some((r) => /chicken/i.test(r.food.name))).toBe(false);
  });

  it('returns targetsMet=true when all daily targets are satisfied', () => {
    const res = recommendMealsFromCatalog({
      catalog: sampleCatalog,
      loggedToday: { calories: 2500, protein: 140, carbs: 290, fat: 80 },
    });
    expect(res.targetsMet).toBe(true);
    expect(res.recommendations).toEqual([]);
  });
});
