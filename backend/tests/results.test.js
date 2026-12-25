import { beforeEach, describe, expect, it } from 'vitest';
import { AuditLog, Company } from '../models/index.js';
import { addCompany, addResult, addRole, addSeason, getJson, inCollege, link, publish, useApp } from './helpers.js';

const ctx = useApp();
let admin; let company; let sde; let cloud;
const split = () => [
  { roleId: sde._id, selectedCount: 15, highestPackage: 30, averagePackage: 25 },
  { roleId: cloud._id, selectedCount: 6 },
];
beforeEach(async () => {
  admin = ctx.admin;
  await addSeason(admin);
  sde = await addRole(admin, 'SDE');
  cloud = await addRole(admin, 'Cloud Engineer');
  company = await addCompany(admin, 'Amazon', { recruitmentStatus: 'Results Pending' });
  await link(admin, company, sde);
  await link(admin, company, cloud);
});

describe('placement results workflow', () => {
  it('goes draft, verified, published, and students see it only at the end', async () => {
    const result = await addResult(admin, company, split(), { highestPackage: 30 });
    const hidden = async () => {
      await ctx.student.get(`/api/placement-results/${company._id}`).expect(404);
      expect((await getJson(ctx.student, '/api/placement-results?status=Draft')).items).toEqual([]);
      const overall = await getJson(ctx.student, '/api/analytics/overall-placement?placementYear=2025-26');
      expect(overall).toMatchObject({ companiesCompleted: 0, highestPackage: null });
      expect(overall.companyReported.selected).toBeNull();
      expect((await getJson(ctx.student, '/api/analytics/company-results')).items).toEqual([]);
      expect((await getJson(ctx.student, '/api/companies')).items[0].selected).toBeNull();
      expect((await ctx.student.get('/api/exports/company-results').expect(200)).text).not.toContain('Amazon');
    };
    await hidden();
    await admin.put(`/api/placement-results/${result._id}/publish`).expect(409);
    await admin.put(`/api/placement-results/${result._id}/verify`).expect(200);
    await hidden();
    await admin.put(`/api/placement-results/${result._id}/publish`).expect(200);

    const visible = await getJson(ctx.student, `/api/placement-results/${company._id}`);
    expect(visible).toMatchObject({ status: 'Published', totalSelected: 21 });
    expect(visible.verifiedBy).toBeUndefined();
    expect((await inCollege(() => Company.findById(company._id))).recruitmentStatus).toBe('Completed');
    const dashboard = await getJson(ctx.student, '/api/analytics/dashboard?placementYear=2025-26');
    expect(dashboard.stats).toMatchObject({ companiesCompleted: 1, highestPackage: 30 });
    expect(dashboard.latestResults[0].name).toBe('Amazon');
  });

  it('returns to draft when a verified result is edited', async () => {
    const result = await addResult(admin, company, split());
    await admin.put(`/api/placement-results/${result._id}/verify`).expect(200);
    const { body } = await admin.put(`/api/placement-results/${result._id}`).send({ totalRegistered: 200 }).expect(200);
    expect(body.status).toBe('Draft');
  });

  it('refuses contradictory numbers and roles the company did not offer', async () => {
    const other = await addRole(admin, 'QA Engineer');
    const attempt = (body) => admin.post('/api/placement-results').send({ companyId: company._id, ...body });
    await attempt({ totalRegistered: 10, totalParticipated: 20 }).expect(400);
    await attempt({ totalParticipated: 10, totalSelected: 20 }).expect(400);
    await attempt({ highestPackage: 10, averagePackage: 20 }).expect(400);
    await attempt({ highestPackage: 20, roleResults: split() }).expect(400);
    await attempt({ roleResults: [{ roleId: other._id, selectedCount: 1 }] }).expect(400);
    await attempt({ roleResults: [split()[0], split()[0]] }).expect(400);
    const { body } = await attempt({ totalSelected: 25, roleResults: split() }).expect(201);
    const verify = await admin.put(`/api/placement-results/${body._id}/verify`).expect(400);
    expect(verify.body.message).toContain('21');
  });

  it('requires Results Pending before entry', async () => {
    const early = await addCompany(admin, 'Early');
    await admin.post('/api/placement-results').send({ companyId: early._id }).expect(409);
  });

  it('audits corrections to published results and allows unpublishing', async () => {
    const result = await addResult(admin, company, split());
    await publish(admin, result);
    const url = `/api/placement-results/${result._id}`;
    await admin.put(url).send({ totalRegistered: 160 }).expect(400);
    await admin.put(url).send({ totalSelected: 22, correctionReason: 'Miscount' }).expect(400);
    await admin.put(url).send({ totalRegistered: 160, correctionReason: 'Late registrations' }).expect(200);
    const log = await inCollege(() => AuditLog.findOne({ action: 'result.correct' }).lean());
    expect(log.reason).toBe('Late registrations');
    expect([log.previousData.totalRegistered, log.updatedData.totalRegistered]).toEqual([150, 160]);

    await admin.put(`/api/recruitment/${company._id}/status`).send({ recruitmentStatus: 'In Progress' }).expect(409);
    await admin.put(`${url}/unpublish`).send({ reason: 'Company withdrew' }).expect(200);
    await ctx.student.get(`/api/placement-results/${company._id}`).expect(404);
    expect((await inCollege(() => Company.findById(company._id))).recruitmentStatus).toBe('Results Pending');
  });
});
