import { PLAN_COMPARISON_FEATURES, subscriptionPlanPerks } from '@/constants/subscriptionPlanPerks';

describe('plan perks', () => {
  it('lists diapers, reports and multiple profiles as Pro features', () => {
    for (const label of ['Pee & poo tracking', 'Reports & trends', 'Multiple baby profiles']) {
      const feature = PLAN_COMPARISON_FEATURES.find((item) => item.label === label);
      expect(feature).toBeDefined();
      expect(feature!.includedInBasic).toBe(false);
      expect(subscriptionPlanPerks.pro.lines).toContain(label);
      expect(subscriptionPlanPerks.basic.lines).not.toContain(label);
    }
  });

  it('keeps related features together', () => {
    const labels = PLAN_COMPARISON_FEATURES.map((item) => item.label);
    expect(labels.indexOf('Pee & poo tracking')).toBe(labels.indexOf('Feeding tracking') + 1);
    expect(labels.indexOf('Reports & trends')).toBe(labels.indexOf('Timeline of entries') + 1);
  });

  it('Basic still includes sleep tracking and nap prediction only', () => {
    expect(subscriptionPlanPerks.basic.lines).toEqual(['Sleep tracking', 'Nap time prediction']);
  });

  it('Pro includes everything', () => {
    expect(subscriptionPlanPerks.pro.lines).toHaveLength(PLAN_COMPARISON_FEATURES.length);
  });
});
