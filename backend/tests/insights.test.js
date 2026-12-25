import { beforeEach, describe, expect, it } from 'vitest';
import { College, Company } from '../models/index.js';
import { createCollege } from '../services/collegeService.js';
import {
  addCompany, addOffer, addResult, addRole, addSeason, addStudent, CSE, ECE, eligible, getJson, inCollege, link, makeUser, publish, signIn, useApp,
} from './helpers.js';

const CIVIL = 'Civil Engineering';
const S = 'placementYear=2024-25';
const ctx = useApp();
let admin; let student; let sde; let site; let acme; let bolt; let core; let students;
const get = (path, agent = student) => getJson(agent, `/api/insights/${path}`);
const records = (q, agent) => get(`records?${S}&${q}`, agent);

/* 2024-25: Acme (Nov, circuital and civil jobs), Bolt (Nov, circuital only), Core (Jan, civil only). */
beforeEach(async () => {
  ({ admin, student } = ctx);
  await addSeason(admin, '2024-25', eligible({ [CSE]: 10, [ECE]: 10, [CIVIL]: 5 }));
  sde = await addRole(admin, 'SDE');
  site = await addRole(admin, 'Site Engineer');
  const company = (name, visitDate, extra) => addCompany(admin, name, { visitDate, placementYear: '2024-25', recruitmentStatus: 'Results Pending', ...extra });
  acme = await company('Acme', '2024-11-05', { verification: 'Verified', sourceType: 'Imported sheet', sourceName: 'Sheet A' });
  bolt = await company('Bolt', '2024-11-20', { verification: 'Unverified' });
  core = await company('Core', '2025-01-10');
  await link(admin, acme, sde, { eligibleBranches: [CSE, ECE], vacancies: 4 });
  await link(admin, acme, site, { eligibleBranches: [CIVIL] });
  await link(admin, bolt, sde, { eligibleBranches: [CSE] });
  await link(admin, core, site, { eligibleBranches: [CIVIL] });
  students = [await addStudent(CSE), await addStudent(ECE), await addStudent(CIVIL)];
  const offer = (s, c, r, pkg, on, extra) => addOffer(admin, s, c, r, { package: pkg, selectionDate: on, ...extra });
  await offer(students[0], acme, sde, 10, '2024-11-12');
  await offer(students[1], acme, sde, 20, '2024-12-02');
  await offer(students[2], core, site, 6, '2025-01-15');
  await offer(students[0], bolt, sde, 30, '2024-11-25', { verificationStatus: 'Pending' });
});

describe('monthly figures', () => {
  const month = async (key, q = S) => (await get(`monthly?${q}`)).months.find((m) => m.month === key);

  it('puts visits and selections in their own months', async () => {
    expect((await month('2024-11')).figures).toMatchObject({
      companiesVisited: 2, companiesRecruiting: 2, openings: 3, positions: 4, openingsWithPositions: 1, selections: 1, circuitalSelections: 1, nonCircuitalSelections: 0, pendingSelections: 1, highestPackage: 10,
    });
    // Companies were recorded this season, so a month without any is a real zero. Packages are not.
    expect((await month('2024-12')).figures).toMatchObject({ companiesVisited: 0, openings: 0, selections: 1, averagePackage: 20 });
    expect((await month('2025-03')).figures).toMatchObject({ companiesVisited: 0, selections: 0, averagePackage: null });
    const { months, total } = await get(`monthly?${S}`);
    expect(months).toHaveLength(12);
    expect(total).toMatchObject({ companiesVisited: 3, selections: 3, studentsSelected: 3, highestPackage: 20, averagePackage: 12, medianPackage: 10, lowestPackage: 6 });
  });

  it('says unavailable, not zero, when a season has no records', async () => {
    await addSeason(admin, '2021-22');
    const { total, months } = await get('monthly?placementYear=2021-22');
    expect(total).toMatchObject({ companiesVisited: null, openings: null, selections: null, applications: null, averagePackage: null });
    expect(months[0].figures.selections).toBeNull();
    await addSeason(admin, '2090-91');
    expect((await get('monthly?placementYear=2090-91')).months[0]).toMatchObject({ state: 'upcoming', figures: null });
  });

  it('keeps closed figures and points out what changed', async () => {
    await student.post('/api/insights/close').send({ placementYear: '2024-25' }).expect(403);
    expect((await admin.post('/api/insights/close').send({ placementYear: '2024-25' }).expect(201)).body.closed).toHaveLength(12);
    await admin.post('/api/insights/close').send({ placementYear: '2024-25' }).expect(409);
    expect((await month('2024-11')).closed.changes).toEqual([]);
    const { items } = await getJson(admin, '/api/student-offers?limit=50');
    const own = items.find((o) => o.package === 10);
    await admin.put(`/api/student-offers/${own._id}`).send({ offerStatus: 'Withdrawn' }).expect(200);
    const after = await month('2024-11');
    // A withdrawn offer never counts, and the change is visible.
    expect(after.figures).toMatchObject({ selections: 0, averagePackage: null });
    expect(after.closed.changes).toContainEqual({ key: 'selections', was: 1, now: 0 });
    const again = (reason) => admin.post('/api/insights/close').send({ placementYear: '2024-25', month: '2024-11', reason });
    await again('').expect(400);
    await again('Offer withdrawn').expect(201);
    expect((await month('2024-11')).closed.changes).toEqual([]);
    await admin.post('/api/insights/close').send({ placementYear: '2024-25', month: '2030-01' }).expect(400);
  });

  it('describes one month', async () => {
    const detail = await get(`month?${S}&month=2024-11`);
    expect(detail.companies.map((c) => [c.name, c.selected, c.jobs.length])).toEqual([['Acme', 2, 2], ['Bolt', null, 1]]);
    expect(detail.roles).toHaveLength(2);
    expect(detail.departments.find((d) => d.department === CSE)).toMatchObject({ eligibleStudents: 10, studentsSelected: 1, percentage: 10, openings: 2 });
  });
});

describe('circuital and non-circuital', () => {
  it('counts a company that hires both once in the total', async () => {
    const data = await get(`categories?${S}`);
    expect(data.companies).toEqual({ total: 3, both: 1, withoutJobs: 0 });
    expect(data.groups.circuital).toMatchObject({ companiesVisited: 2, openings: 2, selections: 2, averagePackage: 15, highestPackage: 20 });
    expect(data.groups.nonCircuital).toMatchObject({ companiesVisited: 2, openings: 2, selections: 1, averagePackage: 6 });
    await addCompany(admin, 'Talk Only', { visitDate: '2024-11-08', placementYear: '2024-25', verification: 'Verified' });
    expect((await records('metric=companies')).pagination.total).toBe(4);
    expect((await records('metric=companies&withJobs=yes')).pagination.total).toBe(data.companies.total);
    expect((await records('metric=companies&verification=Verified')).items.map((c) => c.name)).toEqual(['Acme', 'Talk Only']);
    expect((await records('metric=companies&category=circuitalOnly')).items.map((c) => c.name)).toEqual(['Bolt']);
    expect((await records('metric=companies&category=nonCircuitalOnly')).items.map((c) => c.name)).toEqual(['Core']);
    expect((await records('metric=companies&category=both')).items.map((c) => c.name)).toEqual(['Acme']);
  });

  it('uses the grouping the college chose', async () => {
    await student.put('/api/insights/grouping').send({ circuital: [CSE] }).expect(403);
    await admin.put('/api/insights/grouping').send({ circuital: ['Magic'] }).expect(400);
    await admin.put('/api/insights/grouping').send({ circuital: [CSE] }).expect(200);
    const data = await get(`categories?${S}`);
    expect(data.grouping).toEqual({ circuital: [CSE], isDefault: false });
    expect(data.groups.nonCircuital.selections).toBe(2);
    expect(data.companies.both).toBe(1);
    await admin.put('/api/insights/grouping').send({ circuital: null }).expect(200);
    expect((await get('grouping')).isDefault).toBe(true);
    expect((await College.findById(ctx.college._id).lean()).circuitalDepartments).toBeNull();
  });
});

describe('records behind a figure', () => {
  it('add up to the figure under every filter', async () => {
    const sum = (rows, key) => rows.reduce((n, r) => n + r[key], 0);
    const filters = ['', 'category=both', 'category=circuitalOnly', 'verification=Verified', 'status=completed', 'month=2024-11', `department=${encodeURIComponent(CSE)}`, 'category=nonCircuital', `roleId=${sde._id}`, 'company=acme', 'month=2024-12&category=circuital'];
    for (const f of filters) {
      const [companies, openings, selections, packages] = await Promise.all(['companies', 'openings', 'selections', 'packages'].map((m) => records(`metric=${m}&${f}`, admin)));
      expect(companies.pagination.total, f).toBe(companies.figures.companiesVisited);
      expect(companies.items.reduce((n, c) => n + c.jobs.length, 0), f).toBe(companies.figures.openings);
      expect(openings.pagination.total, f).toBe(openings.figures.openings);
      expect(sum(selections.items, 'count'), f).toBe(selections.figures.selections);
      expect(sum(packages.items, 'count'), f).toBe(packages.figures.packagesFrom);
    }
  });

  it('agrees with the dashboard and never names a student', async () => {
    const { stats } = await getJson(student, `/api/analytics/dashboard?${S}`);
    const all = await records('metric=selections');
    expect(all.figures).toMatchObject({ companiesVisited: stats.companiesVisited, selections: stats.totalOffers, studentsSelected: stats.uniqueStudentsPlaced, averagePackage: stats.averagePackage, highestPackage: stats.highestPackage });
    const text = JSON.stringify([all, await records('metric=packages'), await records('metric=departments')]);
    students.forEach((s) => { expect(text).not.toContain(s.name); expect(text).not.toContain(String(s._id)); expect(text).not.toContain(s.email); });
  });

  it('hides packages that could point to one person from students, not from admins', async () => {
    const q = `metric=packages&department=${encodeURIComponent(CSE)}`;
    expect(await records(q)).toMatchObject({ items: [], figures: { packagesHidden: true, averagePackage: null, highestPackage: null, selections: 1 } });
    expect((await records(q, admin)).items).toMatchObject([{ package: 10, count: 1 }]);
  });

  it('shows where records came from', async () => {
    const { provenance, items } = await records('metric=companies');
    expect(provenance).toMatchObject({ records: 3, verified: 1, unverified: 1, pending: 1 });
    expect(provenance.lastUpdated).toBeTruthy();
    expect(items[0]).toMatchObject({ verification: 'Verified', source: { type: 'Imported sheet', name: 'Sheet A' } });
    await admin.put(`/api/companies/${acme._id}`).send({ visitDate: '2024-11-06' }).expect(200);
    expect((await records('metric=companies')).items[0].verification).toBe('Pending verification');
    // A later sheet that nobody checked does not undo a check.
    await admin.put(`/api/companies/${acme._id}`).send({ verification: 'Verified' }).expect(200);
    const sheet = (rows, extra) => admin.post('/api/companies/import').send({ placementYear: '2024-25', rows: rows.map((r, i) => ({ line: i + 2, ...r })), ...extra }).expect(200);
    await sheet([{ company: 'Acme', location: 'Pune' }, { company: 'New One', visitDate: '2024-12-09' }], { sourceName: 'Sheet B' });
    const names = Object.fromEntries((await records('metric=companies')).items.map((c) => [c.name, [c.verification, c.source.name]]));
    expect(names).toMatchObject({ Acme: ['Verified', 'Sheet B'] });
    expect((await records('metric=companies&status=upcoming')).items.map((c) => [c.name, c.verification])).toEqual([['New One', 'Pending verification']]);
    // Records from before the source was kept.
    await inCollege(() => Company.collection.updateOne({ normalizedName: 'bolt' }, { $unset: { sourceType: '', verification: '' } }));
    expect((await records('metric=companies&company=bolt')).items[0]).toMatchObject({ verification: 'Unverified', source: { type: 'Not recorded' } });
  });
});

describe('published results without student records', () => {
  it('count for a company that has no offers here, with departments when given', async () => {
    const result = await addResult(admin, bolt, [{ roleId: sde._id, selectedCount: 4 }], { recruitmentCompletedAt: '2024-11-28', highestPackage: 44, departmentResults: [{ department: CSE, selectedCount: 3 }] });
    await admin.put(`/api/placement-results/${result._id}/verify`).expect(400);
    await admin.put(`/api/placement-results/${result._id}`).send({ departmentResults: [{ department: CSE, selectedCount: 3 }, { department: ECE, selectedCount: 1 }] }).expect(200);
    await publish(admin, result);
    const { figures, items } = await records('metric=selections');
    expect(figures).toMatchObject({ selections: 7, selectionsFromResults: 4, studentsSelected: 3, highestPackage: 44, averagePackage: 12 });
    expect(items.filter((r) => r.company === 'Bolt').map((r) => [r.department, r.count, r.basis])).toEqual([[CSE, 3, 'result'], [ECE, 1, 'result']]);
    // People are not known, so no percentage is claimed.
    expect((await records('metric=departments')).items.find((d) => d.department === CSE)).toMatchObject({ selections: 4, studentsSelected: null, percentage: null });
    // Acme has offers, so its published total is not added on top.
    await publish(admin, await addResult(admin, acme, [{ roleId: sde._id, selectedCount: 50 }]));
    expect((await records('metric=selections')).figures.selections).toBe(7);
  });
});

describe('comparing seasons', () => {
  beforeEach(async () => {
    await addSeason(admin, '2023-24', eligible({ [CSE]: 4 }));
    const old = await addCompany(admin, 'Old Co', { visitDate: '2023-11-02', placementYear: '2023-24' });
    await link(admin, old, sde, { eligibleBranches: [CSE] });
    const past = await addCompany(admin, 'Late Co', { visitDate: '2024-05-02', placementYear: '2023-24' });
    await addOffer(admin, students[0], old, sde, { package: 8, selectionDate: '2023-11-09' });
    expect(past).toBeTruthy();
  });

  it('compares the same month or the whole season', async () => {
    const { sides } = await get('compare?first=2023-24&second=2024-25&month=11');
    expect(sides.map((s) => [s.month, s.figures.companiesVisited, s.figures.selections])).toEqual([['2023-11', 1, 1], ['2024-11', 2, 1]]);
    expect(sides[0].departments.find((d) => d.department === CSE).percentage).toBe(25);
    expect((await get('compare?first=2023-24&second=2024-25&month=01')).sides[1].month).toBe('2025-01');
    expect((await get('compare?first=2010-11&second=2024-25')).sides[0].figures.companiesVisited).toBeNull();
  });

  it('measures every season to the same day', async () => {
    const data = await get(`progress?${S}&on=2024-11-15`);
    expect(data).toMatchObject({ finished: false });
    expect(data.seasons.map((s) => [s.placementYear, s.figures.companiesVisited, s.figures.selections, s.final?.companiesVisited ?? null])).toEqual([['2023-24', 1, 1, 2], ['2024-25', 1, 1, null]]);
    expect(data.seasons[0].until.slice(0, 10)).toBe('2023-11-15');
    expect((await get(`progress?${S}`)).finished).toBe(true);
    await student.get(`/api/insights/progress?${S}&on=2024-01-01`).expect(400);
  });

  it('builds an index from jobs, eligible students and selections', async () => {
    const data = await get(`opportunity?${S}`);
    // CSE: 2 of 4 jobs (50) and 1 of 10 students (10).
    expect(data.departments.find((d) => d.department === CSE)).toMatchObject({ access: 50, outcome: 10, index: 30, openingsPer100: 20 });
    expect(data.departments.find((d) => d.department === CIVIL)).toMatchObject({ access: 50, outcome: 20, index: 35 });
    expect(data.seasons.map((s) => s.placementYear)).toEqual(['2023-24', '2024-25']);
    // More visits alone change nothing.
    await addCompany(admin, 'Visitor', { visitDate: '2024-12-05', placementYear: '2024-25' });
    expect((await get(`opportunity?${S}`)).overall).toEqual(data.overall);
  });

  it('lists what happened each month', async () => {
    const months = (await get(`timeline?${S}`)).months;
    expect(months.find((m) => m.month === '2024-11')).toMatchObject({ visits: [{ name: 'Acme' }, { name: 'Bolt' }], selections: [{ name: 'Acme', count: 1 }], announced: [] });
  });
});

describe('access', () => {
  it('needs a sign-in and stays inside the college', async () => {
    const { default: request } = await import('supertest');
    const { app } = await import('./helpers.js');
    await request(app).get(`/api/insights/monthly?${S}`).expect(401);
    const far = await createCollege({ name: 'Far College', emailDomains: ['far.edu'] });
    await makeUser({ name: 'Far', email: 'far@far.edu', collegeId: far._id });
    const agent = await signIn('far@far.edu');
    const { items, options } = await records(`metric=companies&collegeId=${ctx.college._id}`, agent);
    expect([items, options.companies]).toEqual([[], []]);
    expect((await get(`monthly?${S}`, agent)).total.companiesVisited).toBeNull();
    await student.get('/api/insights/records?metric=students').expect(400);
  });

  it('gives a student the jobs of their own department first', async () => {
    const open = await addCompany(admin, 'Next', { visitDate: '2025-02-01', placementYear: '2024-25', recruitmentStatus: 'Registration Open' });
    await link(admin, open, sde, { eligibleBranches: [CSE], acceptsApplications: true });
    await link(admin, core, sde, { eligibleBranches: [ECE] });
    const mine = await getJson(student, `/api/openings/for-you?${S}`);
    expect(mine).toMatchObject({ department: CSE, isOwn: true, openings: 3, openNowTotal: 1, eligibility: { 'Details needed': 3 }, applications: { total: 0 } });
    expect(await getJson(student, `/api/openings/for-you?${S}&department=${encodeURIComponent(CIVIL)}`)).toMatchObject({ isOwn: false, openings: 2, eligibility: { 'Not eligible': 2 } });
    expect(await getJson(student, `/api/openings/for-you?${S}&department=all`)).toMatchObject({ department: null, isOwn: false, openings: 6 });
    await admin.get('/api/openings/for-you').expect(403);
  });
});
