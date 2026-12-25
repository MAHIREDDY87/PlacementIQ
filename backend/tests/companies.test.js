import { beforeEach, describe, expect, it } from 'vitest';
import { AuditLog, Company, CompanyRole, PlacementResult } from '../models/index.js';
import { ECE, addCompany, addOffer, addResult, addRole, addSeason, getJson, inCollege, link, publish, useApp } from './helpers.js';

const ctx = useApp();
let admin; let sde; let data;
beforeEach(async () => {
  admin = ctx.admin;
  await addSeason(admin, '2024-25');
  await addSeason(admin, '2025-26');
  sde = await addRole(admin, 'Software Development Engineer', 'Software Engineering', { aliases: ['SDE'] });
  data = await addRole(admin, 'Data Engineer');
});

describe('companies', () => {
  it('creates a company with several roles in one request', async () => {
    const company = await addCompany(admin, 'Amazon', {
      roles: [{ roleId: sde._id, originalJobTitle: 'SDE 1' }, { roleId: data._id, originalJobTitle: 'Data Engineer' }],
    });
    const detail = await getJson(ctx.student, `/api/companies/${company._id}`);
    expect(detail.rolesOffered).toBe(2);
    expect(detail.associations).toHaveLength(2);
  });

  it('creates nothing if one role is invalid', async () => {
    await admin.post('/api/companies').send({
      name: 'Amazon', companyType: 'Startup', visitDate: '2025-08-01', placementYear: '2025-26',
      roles: [{ roleId: sde._id, originalJobTitle: 'SDE' }, { roleId: 'b'.repeat(24), originalJobTitle: 'X' }],
    }).expect(404);
    expect(await inCollege(() => Company.countDocuments())).toBe(0);
    expect(await inCollege(() => CompanyRole.countDocuments())).toBe(0);
  });

  it('refuses duplicates within a season, ignoring case and punctuation, but allows other seasons', async () => {
    await addCompany(admin, 'Acme Corp.');
    const again = { name: 'ACME  corp', companyType: 'Startup', visitDate: '2025-08-01' };
    await admin.post('/api/companies').send({ ...again, placementYear: '2025-26' }).expect(409);
    await admin.post('/api/companies').send({ ...again, placementYear: '2024-25' }).expect(201);
    await admin.post('/api/companies').send({ ...again, placementYear: '2030-31' }).expect(400);
  });

  it('hides admin notes from students', async () => {
    const { _id } = await addCompany(admin, 'Acme', { notes: 'internal remark' });
    expect(JSON.stringify(await getJson(ctx.student, `/api/companies/${_id}`))).not.toContain('internal remark');
    expect(JSON.stringify(await getJson(ctx.student, '/api/companies'))).not.toContain('internal remark');
    expect((await getJson(admin, `/api/companies/${_id}`)).notes).toBe('internal remark');
  });

  it('does not reset fields left out of an update', async () => {
    const { _id } = await addCompany(admin, 'Acme', { location: 'Pune' });
    await admin.put(`/api/companies/${_id}`).send({ website: 'https://acme.example' }).expect(200);
    const after = await getJson(admin, `/api/companies/${_id}`);
    expect(after).toMatchObject({ location: 'Pune', recruitmentStatus: 'In Progress', website: 'https://acme.example' });
    await admin.put(`/api/companies/${_id}`).send({ website: 'javascript:alert(1)' }).expect(400);
  });

  it('searches, filters, sorts and paginates', async () => {
    for (const [i, name] of ['Delta', 'alpha', 'Charlie', 'Bravo', 'C++ (Labs)'].entries()) {
      await addCompany(admin, name, { visitDate: `2025-0${i + 1}-01`, companyType: i === 0 ? 'Startup' : 'Product-based' });
    }
    await addCompany(admin, 'Old Co', { placementYear: '2024-25' });
    const names = async (q) => (await getJson(ctx.student, `/api/companies?${q}`)).items.map((c) => c.name);
    expect(await names('placementYear=2025-26&sort=name')).toEqual(['alpha', 'Bravo', 'C++ (Labs)', 'Charlie', 'Delta']);
    expect(await names('placementYear=2025-26&sort=name&limit=2&page=2')).toEqual(['C++ (Labs)', 'Charlie']);
    expect(await names('companyType=Startup')).toEqual(['Delta']);
    expect(await names(`search=${encodeURIComponent('c++ (')}`)).toEqual(['C++ (Labs)']);
    expect(await names('placementYear=2024-25')).toEqual(['Old Co']);
    const page = await getJson(ctx.student, '/api/companies?limit=2');
    expect(page.pagination).toEqual({ page: 1, limit: 2, total: 6, pages: 3 });
    await ctx.student.get('/api/companies?limit=5000').expect(400);
  });
});

describe('company roles', () => {
  it('lets many companies offer one role and blocks exact duplicates only', async () => {
    const a = await addCompany(admin, 'A');
    const b = await addCompany(admin, 'B');
    await link(admin, a, sde);
    await link(admin, b, sde);
    const again = { companyId: a._id, roleId: sde._id };
    await admin.post('/api/company-roles').send({ ...again, originalJobTitle: 'software development  engineer' }).expect(409);
    await admin.post('/api/company-roles').send({ ...again, originalJobTitle: 'SDE, Payments' }).expect(201);
    expect(await inCollege(() => CompanyRole.countDocuments())).toBe(3);
  });

  it('keeps an association that results or offers depend on', async () => {
    const a = await addCompany(admin, 'A');
    const association = await link(admin, a, sde);
    await addOffer(admin, ctx.studentUser, a, sde);
    await admin.delete(`/api/company-roles/${association._id}`).expect(409);
    await admin.put(`/api/company-roles/${association._id}`).send({ roleId: data._id }).expect(409);
    const second = await link(admin, a, sde, { originalJobTitle: 'SDE 2' });
    await admin.delete(`/api/company-roles/${second._id}`).expect(204);
  });

  it('refuses a role whose name or alias is taken, and deleting a role in use', async () => {
    await admin.post('/api/roles').send({ roleName: 'sde', category: 'X' }).expect(409);
    await admin.post('/api/roles').send({ roleName: 'Y', category: 'X', aliases: ['Data  engineer'] }).expect(409);
    const a = await addCompany(admin, 'A');
    await link(admin, a, sde, { eligibleBranches: [ECE] });
    await admin.delete(`/api/roles/${sde._id}`).expect(409);
    await admin.delete(`/api/roles/${data._id}`).expect(204);
  });
});

describe('recruitment status', () => {
  it('updates and audits, but never completes a drive without published results', async () => {
    const a = await addCompany(admin, 'A', { visitDate: '2020-01-01', recruitmentStatus: 'Upcoming' });
    const move = (recruitmentStatus) => admin.put(`/api/recruitment/${a._id}/status`).send({ recruitmentStatus });
    await move('Registration Open').expect(200);
    await move('Completed').expect(409);
    await admin.put(`/api/companies/${a._id}`).send({ recruitmentStatus: 'Completed' }).expect(409);
    await move('Nonsense').expect(400);
    await move('Results Pending').expect(200);
    const list = await getJson(ctx.student, '/api/recruitment?recruitmentStatus=Results%20Pending');
    expect(list.items.map((c) => c.name)).toEqual(['A']);
    const log = await inCollege(() => AuditLog.findOne({ action: 'recruitment.update' }).sort({ timestamp: -1 }).lean());
    expect(log.previousData.recruitmentStatus).toBe('Registration Open');
    expect(log.updatedData.recruitmentStatus).toBe('Results Pending');
  });
});

describe('deleting a company', () => {
  it('removes its associations and draft results', async () => {
    const a = await addCompany(admin, 'A', { recruitmentStatus: 'Results Pending' });
    await link(admin, a, sde);
    await addResult(admin, a, [{ roleId: sde._id, selectedCount: 1 }]);
    await admin.delete(`/api/companies/${a._id}`).expect(204);
    expect(await inCollege(() => CompanyRole.countDocuments())).toBe(0);
    expect(await inCollege(() => PlacementResult.countDocuments())).toBe(0);
    expect(await inCollege(() => AuditLog.countDocuments({ action: 'company.delete' }))).toBe(1);
  });

  it('is refused when there are offers or published results', async () => {
    const a = await addCompany(admin, 'A');
    await link(admin, a, sde);
    await addOffer(admin, ctx.studentUser, a, sde);
    await admin.delete(`/api/companies/${a._id}`).expect(409);

    const b = await addCompany(admin, 'B', { recruitmentStatus: 'Results Pending' });
    await link(admin, b, sde);
    await publish(admin, await addResult(admin, b, [{ roleId: sde._id, selectedCount: 1 }]));
    await admin.delete(`/api/companies/${b._id}`).expect(409);
    expect(await inCollege(() => Company.countDocuments())).toBe(2);
  });
});
