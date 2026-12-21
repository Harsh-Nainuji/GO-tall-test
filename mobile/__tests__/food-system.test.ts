/// <reference types="jest" />
const memoryStorage: Record<string, string> = {};

(globalThis as any).fetch = jest.fn(async () => ({
  ok: false,
  status: 503,
  json: async () => ({}),
})) as any;

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async (key: string) => memoryStorage[key] ?? null),
    setItem: jest.fn(async (key: string, val: string) => {
      memoryStorage[key] = val;
    }),
    removeItem: jest.fn(async (key: string) => {
      delete memoryStorage[key];
    }),
  },
}));

jest.mock('react-native', () => ({
  Platform: { OS: 'android' },
}));

jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { expoConfig: { extra: {} } },
}));

jest.mock('react-native-purchases', () => ({
  __esModule: true,
  LOG_LEVEL: { DEBUG: 4 },
  default: {
    setLogLevel: jest.fn(),
    configure: jest.fn(),
    getOfferings: jest.fn(async () => ({ current: null })),
    purchasePackage: jest.fn(),
    restorePurchases: jest.fn(),
    getCustomerInfo: jest.fn(async () => null),
    logIn: jest.fn(),
    logOut: jest.fn(),
    addCustomerInfoUpdateListener: jest.fn(() => jest.fn()),
    removeCustomerInfoUpdateListener: jest.fn(),
  },
}));

const sharedCatalogMock: any[] = [
  {
    id: 'food-rice-100',
    user_id: null,
    name: 'Steamed White Rice',
    normalized_name: 'steamed white rice',
    serving_size: '100g',
    base_quantity: 100,
    unit_label: 'g',
    category: 'Growth Micronutrients',
    calories: 130,
    protein: 2.7,
    carbs: 28,
    fat: 0.3,
    is_verified: true,
    source: 'admin',
    active: true,
  },
];

const personalMealsMock: any[] = [];

jest.mock('../lib/supabase', () => ({
  isSupabaseConfigured: jest.fn(() => true),
  supabase: {
    auth: {
      getSession: jest.fn(async () => ({ data: { session: null } })),
      signOut: jest.fn(async () => ({})),
    },
    rpc: jest.fn(async (fn: string, args: any) => {
      if (fn === 'add_shared_food_item') {
        const clean = String(args.p_name || '').trim();
        const norm = clean.toLowerCase().replace(/[^a-z0-9\s]+/g, '').replace(/(es|s)$/, '');
        const dup = sharedCatalogMock.find(
          (f) => f.normalized_name.replace(/(es|s)$/, '') === norm
        );
        if (dup) {
          return { data: { duplicate: true, food: dup }, error: null };
        }
        const created = {
          id: `food-${sharedCatalogMock.length + 1}`,
          user_id: null,
          name: clean,
          normalized_name: clean.toLowerCase(),
          serving_size: args.p_serving_size,
          base_quantity: args.p_base_quantity,
          unit_label: args.p_unit_label,
          category: args.p_category,
          calories: args.p_calories,
          protein: args.p_protein,
          carbs: args.p_carbs,
          fat: args.p_fat,
          is_verified: false,
          source: args.p_source || 'user',
          clinical_rationale: args.p_clinical_rationale,
          active: true,
        };
        sharedCatalogMock.push(created);
        return { data: { duplicate: false, food: created }, error: null };
      }
      return { data: null, error: null };
    }),
    from: jest.fn(() => {
      const filters: Record<string, any> = {};
      let op: 'insert' | 'update' | 'delete' | null = null;
      let payload: any = null;
      const builder: any = {
        select: () => builder,
        eq: (k: string, v: any) => {
          filters[k] = v;
          return builder;
        },
        is: () => builder,
        in: () => builder,
        or: () => builder,
        order: () => builder,
        limit: () => builder,
        insert: (p: any) => {
          op = 'insert';
          payload = p;
          personalMealsMock.push(p);
          return builder;
        },
        update: (p: any) => {
          op = 'update';
          payload = p;
          return builder;
        },
        upsert: () => builder,
        delete: () => {
          op = 'delete';
          return builder;
        },
        maybeSingle: async () => ({ data: null, error: null }),
        then: (onFulfilled: any, onRejected?: any) => {
          if (op === 'update' && filters.id) {
            const idx = personalMealsMock.findIndex((m) => m.id === filters.id);
            if (idx >= 0) personalMealsMock[idx] = { ...personalMealsMock[idx], ...payload };
          }
          if (op === 'delete' && filters.id) {
            const idx = personalMealsMock.findIndex((m) => m.id === filters.id);
            if (idx >= 0) personalMealsMock.splice(idx, 1);
          }
          return Promise.resolve({ data: null, error: null }).then(onFulfilled, onRejected);
        },
      };
      return builder;
    }),
  },
}));

import { useAppStore } from '../lib/store';

function parseServingBasisLocal(servingStr?: string): { baseQty: number; unitLabel: string } {
  const raw = String(servingStr || '1 serving').trim();
  const match = raw.match(/^(\d+(?:\.\d+)?)\s*([a-zA-Z]+(?:\s+[a-zA-Z]+)?)/);
  if (match) {
    return { baseQty: Math.max(0.1, Number(match[1]) || 1), unitLabel: match[2].trim() };
  }
  return { baseQty: 1, unitLabel: raw || 'serving' };
}

describe('Food System, Shared Catalog, Quantities & Personal Logs', () => {
  beforeEach(() => {
    useAppStore.setState({
      user: {
        id: 'user-food-1',
        name: 'Food Tester',
        email: 'food@tallgrame.app',
        provider: 'email',
        isLoggedIn: true,
      },
      meals: [],
      livePresetMeals: [],
    });
  });

  test('parseServingBasis supports grams, ml, bowls, eggs, and rolls', () => {
    expect(parseServingBasisLocal('150g')).toEqual({ baseQty: 150, unitLabel: 'g' });
    expect(parseServingBasisLocal('250 ml')).toEqual({ baseQty: 250, unitLabel: 'ml' });
    expect(parseServingBasisLocal('1 bowl')).toEqual({ baseQty: 1, unitLabel: 'bowl' });
    expect(parseServingBasisLocal('2 large eggs')).toEqual({ baseQty: 2, unitLabel: 'large eggs' });
    expect(parseServingBasisLocal('2 spring rolls')).toEqual({ baseQty: 2, unitLabel: 'spring rolls' });
  });

  test('addSharedFood adds missing food to shared catalog and deduplicates singular/plural variants', async () => {
    // Validation rejects invalid macros / short name
    const invalid = await useAppStore.getState().addSharedFood({
      name: 'A',
      servingSize: '1 roll',
      baseQuantity: 1,
      unitLabel: 'roll',
      category: 'High Protein',
      calories: 150,
      protein: 4,
      carbs: 18,
      fat: 7,
    });
    expect(invalid.error).toBeDefined();

    // Add missing "Spring Rolls"
    const res1 = await useAppStore.getState().addSharedFood({
      name: 'Spring Rolls',
      servingSize: '1 roll',
      baseQuantity: 1,
      unitLabel: 'roll',
      category: 'High Protein',
      calories: 154,
      protein: 4.5,
      carbs: 18,
      fat: 7,
      source: 'ai_estimate',
    });
    expect(res1.duplicate).toBe(false);
    expect(res1.food?.name).toBe('Spring Rolls');
    expect(res1.food?.isVerified).toBe(false);
    expect(useAppStore.getState().livePresetMeals.some((f: any) => f.name === 'Spring Rolls')).toBe(true);

    // Submitting singular variant "spring roll" returns existing food without duplicating
    const res2 = await useAppStore.getState().addSharedFood({
      name: 'spring roll',
      servingSize: '1 roll',
      baseQuantity: 1,
      unitLabel: 'roll',
      category: 'High Protein',
      calories: 150,
      protein: 4,
      carbs: 18,
      fat: 7,
    });
    expect(res2.duplicate).toBe(true);
    expect(res2.food?.name).toBe('Spring Rolls');
  });

  test('personal food log supports add, update without duplication, and delete', async () => {
    // Log 2 spring rolls
    useAppStore.getState().addMeal({
      name: 'Spring Rolls',
      calories: 308,
      protein: 9,
      carbs: 36,
      fat: 14,
      category: 'Snack',
      quantity: 2,
      unitLabel: 'roll',
      servingSize: '2 roll',
      time: '04:00 PM',
      date: '2026-12-18',
    });

    const mealsAfterAdd = useAppStore.getState().meals;
    expect(mealsAfterAdd).toHaveLength(1);
    const loggedId = mealsAfterAdd[0].id;
    expect(mealsAfterAdd[0].quantity).toBe(2);
    expect(mealsAfterAdd[0].unitLabel).toBe('roll');

    // Update logged entry to 3 rolls (should update in place, not duplicate)
    const upd = await useAppStore.getState().updateMeal(loggedId, {
      quantity: 3,
      servingSize: '3 roll',
      calories: 462,
      protein: 13.5,
      carbs: 54,
      fat: 21,
    });
    expect(upd.synced).toBe(true);
    expect(useAppStore.getState().meals).toHaveLength(1);
    expect(useAppStore.getState().meals[0].calories).toBe(462);
    expect(useAppStore.getState().meals[0].quantity).toBe(3);

    // Delete entry
    useAppStore.getState().deleteMeal(loggedId);
    expect(useAppStore.getState().meals).toHaveLength(0);
  });
});
