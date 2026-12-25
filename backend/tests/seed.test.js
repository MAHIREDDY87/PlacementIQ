import { describe, expect, it } from 'vitest';
import { Company, PlacementResult, PlacementSeason, StudentOffer, User } from '../models/index.js';
import { removeDemoData, seedDemo } from '../scripts/seedDemo.js';
import { addSeason, getJson, useApp } from './helpers.js';

const ctx = useApp();

describe('demo seed', () => {
  it('is repeatable, marked as demo, and agrees with its own published results', async () => {
    await seedDemo({});
    const first = await Company.countDocuments();
    await seedDemo({});
    expect(await Company.countDocuments()).toBe(first);
    expect(await Company.countDocuments({ isDemo: false })).toBe(0);
    expect(new Set((await Company.find().lean()).map((c) => c.normalizedName)).size).toBeGreaterThanOrEqual(15);

    for (const result of await PlacementResult.find().lean()) {
      const offers = await StudentOffer.countDocuments({ companyId: result.companyId, verificationStatus: 'Verified' });
      expect(offers).toBe(result.totalSelected);
      expect(result.roleResults.reduce((n, r) => n + r.selectedCount, 0)).toBe(result.totalSelected);
    }
    for (const season of await PlacementSeason.find().lean()) {
      const overall = await getJson(ctx.student, `/api/analytics/overall-placement?placementYear=${season.name}`);
      expect(overall.placementPercentage).toBeGreaterThan(20);
      expect(overall.uniqueStudentsPlaced).toBeLessThan(overall.totalOffers);
    }
    await removeDemoData();
    expect(await Company.countDocuments()).toBe(0);
    expect(await User.countDocuments()).toBe(2);
  });

  it('refuses to mix with real seasons', async () => {
    await addSeason(ctx.admin, '2025-26');
    await expect(seedDemo({})).rejects.toThrow(/Real placement seasons/);
  });
});
