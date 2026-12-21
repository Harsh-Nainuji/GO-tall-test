jest.mock('react-native', () => ({ Platform: { OS: 'android' } }));
jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { extra: {} } } }));
jest.mock('react-native-purchases', () => ({
  __esModule: true,
  default: { configure: jest.fn(), getOfferings: jest.fn() },
  LOG_LEVEL: { INFO: 2, WARN: 3 },
}));

import { mapPlansForDisplay } from '../lib/plans-mapper';

describe('Dynamic Admin Plans Mapper', () => {
  it('renders a custom ₹400 admin plan dynamically in INR', () => {
    const mapped = mapPlansForDisplay({
      currency: 'INR',
      liveCatalogPlans: [
        {
          id: 'plan_custom_400',
          name: 'Starter Growth Pass',
          tagline: 'Affordable custom test plan',
          priceUsd: 4.99,
          priceInr: 400,
          interval: 'monthly',
          revenuecatProductId: 'tallgrame_starter_400',
          badgeLabel: 'NEW',
          badgeColor: '#158DF2',
          sortOrder: 1,
          active: true,
          aiChatDailyLimit: 15,
          maxProgramWeeks: 4,
          canAccessAdvancedStretches: true,
          canAccessAiBiomechanicalCalibration: false,
          canAccessSomatotropinSleepSync: true,
          canAccessClinicalNutrition: true,
          canAccessPrioritySupport: false,
          marketingFeatures: ['Full nutrition tracking', 'Custom routine access'],
        },
        {
          id: 'plan_archived',
          name: 'Old Hidden Plan',
          tagline: 'Should never show',
          priceUsd: 99,
          priceInr: 7999,
          interval: 'yearly',
          sortOrder: 2,
          active: false,
          aiChatDailyLimit: 5,
          maxProgramWeeks: 1,
          canAccessAdvancedStretches: false,
          canAccessAiBiomechanicalCalibration: false,
          canAccessSomatotropinSleepSync: false,
          canAccessClinicalNutrition: false,
          canAccessPrioritySupport: false,
          marketingFeatures: [],
        },
      ],
    });

    expect(mapped).toHaveLength(1);
    expect(mapped[0].id).toBe('plan_custom_400');
    expect(mapped[0].price).toBe('₹400');
    expect(mapped[0].name).toBe('Starter Growth Pass');
    expect(mapped[0].features).toContain('15 daily AI Coach queries');
  });

  it('prefers live RevenueCat localized priceString over fallback price', () => {
    const mapped = mapPlansForDisplay({
      currency: 'INR',
      liveCatalogPlans: [
        {
          id: 'plan_400',
          name: 'Custom Plan',
          tagline: 'Test',
          priceUsd: 4.99,
          priceInr: 400,
          interval: 'monthly',
          revenuecatProductId: 'rc_400',
          sortOrder: 1,
          active: true,
          aiChatDailyLimit: 10,
          maxProgramWeeks: 6,
          canAccessAdvancedStretches: true,
          canAccessAiBiomechanicalCalibration: true,
          canAccessSomatotropinSleepSync: true,
          canAccessClinicalNutrition: true,
          canAccessPrioritySupport: false,
          marketingFeatures: ['AI Coaching'],
        },
      ],
      storePackages: [{ product: { identifier: 'rc_400', priceString: '₹399.00' } }],
    });

    expect(mapped[0].price).toBe('₹399.00');
  });
});
