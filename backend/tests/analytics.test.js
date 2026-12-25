import { beforeEach, describe, expect, it } from 'vitest';
import { median, percentage, salaryStats } from '../utils/stats.js';
import { toCsv } from '../utils/csv.js';
import {
  CSE, ECE, addCompany, addOffer, addResult, addRole, addSeason, addStudent, eligible, getJson, link, publish, useApp,
} from './helpers.js';

const ctx = useApp();
let admin;
beforeEach(() => { admin = ctx.admin; });

describe('statistics helpers', () => {
  it('calculates salary figures and refuses impossible percentages', () => {
    expect(median([9, 1, 5])).toBe(5);
    expect(median([10, 2, 4, 8])).toBe(6);
    expect(salaryStats([])).toEqual({ highest: null, average: null, median: null, lowest: null, count: 0 });
    expect(salaryStats([10, 20, 33])).toEqual({ highest: 33, average: 21, median: 20, lowest: 10, count: 3 });
    expect([percentage(1, 3), percentage(1, null), percentage(0, 0), percentage(5, 4)]).toEqual([33.33, null, null, null]);
  });

  it('escapes CSV and neutralises formulas', () => {
    const csv = toCsv([{ header: 'v', value: (r) => r }], ['a,"b"', '=1+1', -5, null]);
    expect(csv).toBe('\uFEFFv\r\n"a,""b"""\r\n\'=1+1\r\n-5\r\n\r\n');
  });
});

describe('role analytics', () => {
  let sde; let swe;
  const roles = (q = '') => getJson(ctx.student, `/api/analytics/roles?${q}`);
  const row = async (name, q) => (await roles(q)).rows.find((r) => r.name === name);
  beforeEach(async () => {
    await addSeason(admin, '2024-25');
    await addSeason(admin, '2025-26');
    sde = await addRole(admin, 'Software Development Engineer', 'Software Engineering', { aliases: ['SDE'] });
    swe = await addRole(admin, 'Software Engineer', 'Software Engineering');
    await addRole(admin, 'iOS Developer');
    const amazon = await addCompany(admin, 'Amazon');
    await link(admin, amazon, sde, { originalJobTitle: 'SDE 1', eligibleBranches: [CSE] });
    await link(admin, amazon, sde, { originalJobTitle: 'SDE Robotics', eligibleBranches: [CSE] });
    await link(admin, amazon, swe);
    await link(admin, await addCompany(admin, 'Google'), sde, { eligibleBranches: [ECE] });
    await link(admin, await addCompany(admin, 'amazon', { placementYear: '2024-25' }), sde);
    await link(admin, await addCompany(admin, 'Cancelled Co', { recruitmentStatus: 'Cancelled' }), sde);
  });

  it('counts unique companies apart from associations, per season and all-time', async () => {
    expect(await row('Software Development Engineer', 'placementYear=2025-26')).toMatchObject({ uniqueCompanies: 2, totalAssociations: 3 });
    expect(await row('Software Development Engineer', 'placementYear=2024-25')).toMatchObject({ uniqueCompanies: 1, totalAssociations: 1 });
    // All-time: Amazon is one employer that took part in two seasons.
    expect(await row('Software Development Engineer')).toMatchObject({ uniqueCompanies: 2, companySeasons: 3, totalAssociations: 4 });
    // Nobody offered it, so it is not listed.
    expect(await row('iOS Developer')).toBeUndefined();
    const titles = await row('SDE 1', 'groupBy=title');
    expect(titles).toMatchObject({ uniqueCompanies: 1, companies: ['Amazon'], roleNames: ['Software Development Engineer'] });
  });

  it('groups confirmed equivalents by category without double-counting a company', async () => {
    expect(await row('Software Engineering', 'placementYear=2025-26&groupBy=category')).toMatchObject({ uniqueCompanies: 2, totalAssociations: 4 });
  });

  it('applies department and search filters', async () => {
    const q = `placementYear=2025-26&department=${encodeURIComponent(ECE)}`;
    expect(await row('Software Development Engineer', q)).toMatchObject({ uniqueCompanies: 1, companies: ['Google'] });
    expect((await roles('search=sde')).rows.map((r) => r.name)).toEqual(['Software Development Engineer']);
  });

  it('lists the companies behind a role', async () => {
    const path = `/api/analytics/roles/${sde._id}/companies`;
    const body = await getJson(ctx.student, `${path}?placementYear=2025-26`);
    expect(body.companies.map((c) => c.name)).toEqual(['Amazon', 'Google']);
    expect(body.companies[0].jobs).toHaveLength(2);
    expect(body).toMatchObject({ uniqueCompanies: 2, totalAssociations: 3 });
    const category = await getJson(ctx.student, `/api/analytics/roles/${swe._id}/companies?placementYear=2025-26&includeCategory=true`);
    expect(category.totalAssociations).toBe(4);
  });

  it('exports what the page shows', async () => {
    const { text, headers } = await ctx.student.get('/api/exports/roles?placementYear=2025-26&search=sde').expect(200);
    expect(headers['content-type']).toContain('text/csv');
    expect(text.replace('\uFEFF', '').trim().split('\r\n')).toEqual([
      'Role,Category,Unique companies,Total associations,Titles used,Companies',
      'Software Development Engineer,Software Engineering,2,3,SDE 1; SDE Robotics; Software Development Engineer,Amazon; Google',
    ]);
  });
});

describe('placement analytics', () => {
  let sde; let a; let b; let s1; let s2; let s3;
  const overall = (q = 'placementYear=2025-26') => getJson(ctx.student, `/api/analytics/overall-placement?${q}`);
  beforeEach(async () => {
    await addSeason(admin, '2024-25');
    await addSeason(admin, '2025-26', eligible({ [CSE]: 4, [ECE]: 6 }));
    sde = await addRole(admin, 'SDE');
    a = await addCompany(admin, 'A', { recruitmentStatus: 'Results Pending' });
    b = await addCompany(admin, 'B', { recruitmentStatus: 'Results Pending' });
    await link(admin, a, sde);
    await link(admin, b, sde);
    [s1, s2, s3] = [await addStudent(CSE), await addStudent(ECE), await addStudent(ECE)];
    await addOffer(admin, s1, a, sde, { package: 10, offerStatus: 'Accepted' });
    await addOffer(admin, s1, b, sde, { package: 30, offerStatus: 'Declined' });
    await addOffer(admin, s2, a, sde, { package: 14, offerStatus: 'Accepted' });
    await addOffer(admin, s3, b, sde, { package: 90, verificationStatus: 'Pending' });
  });

  it('counts offers and students separately, and only verified offers', async () => {
    expect(await overall()).toMatchObject({
      totalOffers: 3, uniqueStudentsPlaced: 2, studentsWithMultipleOffers: 1, acceptedOffers: 2, declinedOffers: 1,
      eligibleStudents: 10, studentsNotPlaced: 8, placementPercentage: 20,
      highestPackage: 30, averagePackage: 18, medianPackage: 14,
      salary: { studentLevel: { average: 22, median: 22 } },
    });
  });

  it('lowers every count when an offer is withdrawn, but not when it is declined', async () => {
    const { items } = await getJson(admin, '/api/student-offers?limit=50');
    const withdraw = (student, company) =>
      admin
        .put(`/api/student-offers/${items.find((o) => o.studentId._id === String(student._id) && o.companyId._id === company._id)._id}`)
        .send({ offerStatus: 'Withdrawn' })
        .expect(200);

    // s2 had one offer and is no longer placed.
    await withdraw(s2, a);
    expect(await overall()).toMatchObject({
      totalOffers: 2, uniqueStudentsPlaced: 1, withdrawnOffers: 1, studentsNotPlaced: 9, placementPercentage: 10, averagePackage: 20,
    });
    // s1 loses the accepted offer but still received the declined one.
    await withdraw(s1, a);
    expect(await overall()).toMatchObject({
      totalOffers: 1, uniqueStudentsPlaced: 1, studentsWithMultipleOffers: 0, acceptedOffers: 0, declinedOffers: 1, withdrawnOffers: 2,
    });
    const departments = await getJson(ctx.student, '/api/analytics/department-wise?placementYear=2025-26');
    expect(departments.items.find((d) => d.department === ECE)).toMatchObject({
      totalOffers: 0, uniqueStudentsPlaced: 0, withdrawnOffers: 1, averagePackage: null, roleDistribution: [],
    });
    const dashboard = await getJson(ctx.student, '/api/analytics/dashboard?placementYear=2025-26');
    expect(dashboard.placementsByRole).toMatchObject([{ role: 'SDE', offers: 1, students: 1 }]);
  });

  it('keeps company-reported selections apart from students placed', async () => {
    await publish(admin, await addResult(admin, a, [{ roleId: sde._id, selectedCount: 5 }]));
    await publish(admin, await addResult(admin, b, [{ roleId: sde._id, selectedCount: 4 }]));
    const body = await overall();
    expect(body.companyReported).toMatchObject({ companies: 2, selected: 9 });
    expect(body.uniqueStudentsPlaced).toBe(2);
  });

  it('shows the percentage as unavailable without a complete denominator', async () => {
    const seasons = await getJson(admin, '/api/seasons');
    const season = seasons.items.find((s) => s.name === '2025-26');
    await admin.put(`/api/seasons/${season._id}`).send({ eligibleStudents: [{ department: CSE, count: 4 }] }).expect(200);
    const body = await overall();
    expect(body).toMatchObject({ placementPercentage: null, eligibleStudents: null, studentsNotPlaced: null });
    expect(body.placementNote).toBeTruthy();
    expect((await ctx.student.get('/api/exports/overall?placementYear=2025-26')).text).toContain('Placement percentage,Unavailable');
  });

  it('treats a department with no count and no placements as not taking part', async () => {
    const { items: seasons } = await getJson(admin, '/api/seasons');
    const season = seasons.find((s) => s.name === '2025-26');
    await admin.put(`/api/seasons/${season._id}`).send({ eligibleStudents: [{ department: CSE, count: 4 }, { department: ECE, count: 6 }] }).expect(200);
    expect(await overall()).toMatchObject({ eligibleStudents: 10, placementPercentage: 20 });
    expect(await overall('')).toMatchObject({ eligibleStudents: 10, placementPercentage: 20 });
    const { text } = await ctx.student.get('/api/exports/departments?placementYear=2025-26').expect(200);
    expect(text.trim().split('\r\n')).toHaveLength(3);
  });

  it('does not mix seasons', async () => {
    const old = await addCompany(admin, 'A', { placementYear: '2024-25' });
    await link(admin, old, sde);
    await addOffer(admin, s1, old, sde, { package: 50 });
    expect(await overall()).toMatchObject({ totalOffers: 3, highestPackage: 30 });
    expect(await overall('placementYear=2024-25')).toMatchObject({ totalOffers: 1, uniqueStudentsPlaced: 1, highestPackage: 50 });
    expect(await overall('')).toMatchObject({ totalOffers: 4, uniqueStudentsPlaced: 2, companiesVisited: 2, companySeasons: 3 });
    const { items } = await getJson(ctx.student, '/api/analytics/placement-years');
    expect(items.map((s) => [s.season, s.totalOffers, s.placementPercentage])).toEqual([['2024-25', 1, null], ['2025-26', 3, 20]]);
  });

  it('breaks results down by department', async () => {
    const { items } = await getJson(ctx.student, '/api/analytics/department-wise?placementYear=2025-26');
    const of = (d) => items.find((i) => i.department === d);
    expect(of(CSE)).toMatchObject({ totalOffers: 2, uniqueStudentsPlaced: 1, placementPercentage: 25, averagePackage: 20, highestPackage: 30, companiesEligible: 2 });
    expect(of(ECE)).toMatchObject({ totalOffers: 1, uniqueStudentsPlaced: 1, placementPercentage: 16.67, roleDistribution: [{ role: 'SDE', offers: 1 }] });
  });

  it('allows several companies per student but one offer per company', async () => {
    const body = { studentId: String(s1._id), companyId: a._id, roleId: sde._id, package: 5, selectionDate: '2025-09-09' };
    await admin.post('/api/student-offers').send(body).expect(409);
  });

  it('never returns student details to students', async () => {
    const paths = ['dashboard', 'overall-placement', 'department-wise', 'company-results', 'placement-years'];
    const bodies = await Promise.all(paths.map((p) => getJson(ctx.student, `/api/analytics/${p}`)));
    expect(JSON.stringify(bodies)).not.toMatch(/studentId|@college\.edu|Student \d/);
    expect((await admin.get('/api/exports/offers').expect(200)).text).toContain(s1.email);
  });

  it('keeps students with offers on record', async () => {
    await admin.delete(`/api/admin/users/${s1._id}`).expect(409);
    await admin.delete(`/api/admin/users/${ctx.studentUser._id}`).expect(204);
  });

  it('counts monthly visits by status, not date, and fills empty months', async () => {
    await addCompany(admin, 'C', { visitDate: '2025-10-03' });
    await addCompany(admin, 'D', { visitDate: '2025-08-03', recruitmentStatus: 'Upcoming' });
    const { items } = await getJson(ctx.student, '/api/analytics/monthly-visits?placementYear=2025-26');
    expect(items).toEqual([{ month: '2025-08', companies: 2 }, { month: '2025-09', companies: 0 }, { month: '2025-10', companies: 1 }]);
  });
});
