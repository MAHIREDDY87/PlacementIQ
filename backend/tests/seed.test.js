import { describe, expect, it } from 'vitest';
import { College, Company, PlacementResult, PlacementSeason, StudentOffer, User } from '../models/index.js';
import { removeDemoData, seedDemo } from '../scripts/seedDemo.js';
import { addCompany, addSeason, getJson, inCollege, useApp } from './helpers.js';

const ctx = useApp();

describe('demo seed', () => {
  it('is repeatable, stays in its own college, and agrees with its own published results', async () => {
    await addSeason(ctx.admin, '2025-26');
    await addCompany(ctx.admin, 'Real Company');
    await seedDemo({});
    const demoId = async () => (await College.findOne({ isDemo: true }))._id;
    const first = await inCollege(() => Company.countDocuments(), await demoId());
    await seedDemo({});
    const demo = await demoId();
    const read = (query) => inCollege(query, demo);
    expect(await read(() => Company.countDocuments())).toBe(first);
    expect((await getJson(ctx.student, '/api/companies')).items.map((c) => c.name)).toEqual(['Real Company']);
    expect(new Set((await read(() => Company.find().lean())).map((c) => c.normalizedName)).size).toBeGreaterThanOrEqual(15);

    for (const result of await read(() => PlacementResult.find().lean())) {
      const offers = await read(() => StudentOffer.countDocuments({ companyId: result.companyId, verificationStatus: 'Verified' }));
      expect(offers).toBe(result.totalSelected);
      expect(result.roleResults.reduce((n, r) => n + r.selectedCount, 0)).toBe(result.totalSelected);
    }
    await ctx.admin.put('/api/colleges/open').send({ collegeId: String(demo) }).expect(200);
    for (const season of await read(() => PlacementSeason.find().lean())) {
      const overall = await getJson(ctx.admin, `/api/analytics/overall-placement?placementYear=${season.name}`);
      expect(overall.placementPercentage).toBeGreaterThan(20);
      expect(overall.uniqueStudentsPlaced).toBeLessThan(overall.totalOffers);
    }
  });

  it('removes only the demo college', async () => {
    await addSeason(ctx.admin, '2025-26');
    await addCompany(ctx.admin, 'Real Company');
    await seedDemo({});
    const demo = (await College.findOne({ isDemo: true }))._id;
    await removeDemoData();
    expect(await inCollege(() => Company.countDocuments(), demo)).toBe(0);
    expect(await College.countDocuments()).toBe(1);
    expect(await User.countDocuments()).toBe(2);
    expect(await inCollege(() => Company.countDocuments())).toBe(1);
  });
});
