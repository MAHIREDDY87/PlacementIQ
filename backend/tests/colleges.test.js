import { readFileSync } from 'node:fs';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { College, Company, OfficialReport, Role, User } from '../models/index.js';
import { importOfficialReports } from '../scripts/importOfficial.js';
import { migrateColleges } from '../scripts/migrateColleges.js';
import { collegeDomain, createCollege } from '../services/collegeService.js';
import { isSharedEnding } from '../utils/domains.js';
import { ensureAdmin } from '../scripts/adminAccount.js';
import {
  PASSWORD, addCompany, addOffer, addResult, addRole, addSeason, addStudent, app, getJson, inCollege, link, makeUser, publish, signIn, useApp,
} from './helpers.js';

const ctx = useApp();
const registration = {
  name: 'New Student', password: PASSWORD, confirmPassword: PASSWORD,
  collegeName: 'Second Institute', department: 'Civil Engineering', graduationYear: 2027,
};
async function join(email, extra = {}) {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/register').send({ ...registration, email, ...extra });
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return { agent, user: res.body.user };
}
const allow = (...allowedEmailDomains) => ctx.admin.put('/api/admin/settings').send({ allowedEmailDomains }).expect(200);

describe('which college an address belongs to', () => {
  it.each([
    ['iitx.ac.in', ['ac.in'], 'iitx.ac.in'],
    ['cse.iitx.ac.in', ['ac.in'], 'iitx.ac.in'],
    ['cse.iitx.ac.in', ['ac.in', 'iitx.ac.in'], 'iitx.ac.in'],
    ['college.edu', ['edu'], 'college.edu'],
    ['mail.college.edu', ['college.edu'], 'college.edu'],
    ['ac.in', ['ac.in'], null],
    ['fakeac.in', ['ac.in'], null],
    ['gmail.com', ['ac.in', 'edu'], null],
  ])('%s with %j allowed gives %s', (domain, allowed, expected) => expect(collegeDomain(domain, allowed)).toBe(expected));

  it('puts people with the same domain together and starts a new college for a new one', async () => {
    await allow('ac.in');
    const first = await join('a@iitx.ac.in');
    const second = await join('b@cse.iitx.ac.in', { collegeName: 'Another spelling' });
    const third = await join('c@nity.ac.in', { collegeName: 'NIT Y' });
    expect(first.user.college.name).toBe('Second Institute');
    expect(second.user.college).toEqual(first.user.college);
    expect(third.user.college.name).toBe('NIT Y');
    expect((await getJson(first.agent, '/api/roles')).pagination.total).toBe(20);
  });

  it('creates one college when two people register at the same moment', async () => {
    await allow('ac.in');
    const joined = await Promise.all([join('a@iitx.ac.in'), join('b@iitx.ac.in'), join('c@iitx.ac.in')]);
    expect(new Set(joined.map((j) => j.user.college.id)).size).toBe(1);
    expect(await College.countDocuments()).toBe(2);
  });
});

describe('separation between colleges', () => {
  let other; let company; let role; let offer; let season; let result;
  beforeEach(async () => {
    season = await addSeason(ctx.admin, '2025-26', { 'Computer Science and Engineering': 10 });
    role = await addRole(ctx.admin, 'Data Engineer');
    company = await addCompany(ctx.admin, 'Acme');
    await link(ctx.admin, company, role);
    offer = await addOffer(ctx.admin, await addStudent(), company, role, { offerStatus: 'Joined' });
    await ctx.admin.put(`/api/recruitment/${company._id}/status`).send({ recruitmentStatus: 'Results Pending' }).expect(200);
    result = await addResult(ctx.admin, company, [{ roleId: role._id, selectedCount: 1 }]);
    await publish(ctx.admin, result);
    await allow('ac.in');
    other = await join('a@iitx.ac.in');
  });

  it('shows a student nothing from another college, in lists, totals, exports or by id', async () => {
    const { agent } = other;
    for (const path of ['companies', 'company-roles', 'seasons', 'recruitment', 'placement-results', 'analytics/placement-years', 'analytics/company-results', 'official-reports']) {
      expect((await getJson(agent, `/api/${path}`)).items, path).toEqual([]);
    }
    const overall = await getJson(agent, '/api/analytics/overall-placement');
    expect(overall).toMatchObject({ totalDrives: 0, totalOffers: 0, uniqueStudentsPlaced: 0, studentsJoined: 0, eligibleStudents: null });
    const dashboard = await getJson(agent, '/api/analytics/dashboard');
    expect(dashboard).toMatchObject({ monthlyVisits: [], placementsByRole: [], roleDistribution: [], recentlyVisited: [], latestResults: [], topHiring: [] });
    expect(await getJson(agent, '/api/analytics/monthly-visits')).toEqual({ items: [] });
    for (const d of (await getJson(agent, '/api/analytics/department-wise')).items) {
      expect(d).toMatchObject({ totalOffers: 0, uniqueStudentsPlaced: 0, companiesEligible: 0, roleDistribution: [] });
    }
    expect((await getJson(ctx.student, '/api/analytics/dashboard')).monthlyVisits).toHaveLength(1);
    for (const type of ['companies', 'roles', 'company-results', 'overall', 'departments', 'history']) {
      const { text } = await agent.get(`/api/exports/${type}`).expect(200);
      expect(text, type).not.toMatch(/Acme|Data Engineer/);
    }
    await agent.get(`/api/companies/${company._id}`).expect(404);
    await agent.get(`/api/placement-results/${company._id}`).expect(404);
    await agent.get(`/api/roles/${role._id}`).expect(404);
    await agent.get(`/api/analytics/roles/${role._id}/companies`).expect(404);
    expect(await getJson(ctx.student, '/api/analytics/overall-placement')).toMatchObject({ totalOffers: 1, studentsJoined: 1, acceptedOffers: 1 });
  });

  it('stops a college admin from reading or changing another college, or platform settings', async () => {
    await makeUser({ name: 'Other admin', email: 'cell@iitx.ac.in', role: 'admin', collegeId: other.user.college.id });
    const cell = await signIn('cell@iitx.ac.in');
    await cell.put(`/api/companies/${company._id}`).send({ location: 'X' }).expect(404);
    await cell.delete(`/api/companies/${company._id}`).expect(404);
    await cell.put(`/api/recruitment/${company._id}/status`).send({ recruitmentStatus: 'In Progress' }).expect(404);
    await cell.put(`/api/roles/${role._id}`).send({ description: 'X' }).expect(404);
    await cell.put(`/api/seasons/${season._id}`).send({ isActive: true }).expect(404);
    await cell.put(`/api/student-offers/${offer._id}`).send({ package: 99 }).expect(404);
    await cell.delete(`/api/student-offers/${offer._id}`).expect(404);
    await cell.put(`/api/placement-results/${result._id}/unpublish`).send({ reason: 'Not mine to change' }).expect(404);
    await cell.put(`/api/admin/users/${ctx.studentUser._id}`).send({ password: 'Taken1234' }).expect(404);
    await cell.delete(`/api/admin/users/${ctx.studentUser._id}`).expect(404);
    expect((await getJson(cell, '/api/student-offers')).items).toEqual([]);
    expect((await getJson(cell, '/api/admin/users')).items.map((u) => u.email).sort()).toEqual(['a@iitx.ac.in', 'cell@iitx.ac.in']);
    expect(JSON.stringify(await getJson(cell, '/api/admin/audit-logs'))).not.toContain('Acme');
    for (const path of ['admin/settings', 'colleges']) await cell.get(`/api/${path}`).expect(403);
    await cell.put('/api/colleges/open').send({ collegeId: String(ctx.college._id) }).expect(403);
    // Two colleges can use the same season and company names.
    await addSeason(cell, '2025-26');
    await addCompany(cell, 'Acme');
    // An offer cannot join one college's student to another college's company.
    const mine = await addCompany(cell, 'Beta');
    const ownRole = await addRole(cell, 'Data Engineer');
    await link(cell, mine, ownRole);
    await cell.post('/api/student-offers').send({ studentId: String(ctx.studentUser._id), companyId: mine._id, roleId: ownRole._id, package: 5, selectionDate: '2025-09-01' }).expect(404);
  });

  it('keeps platform admin accounts out of reach of college admins', async () => {
    const platform = await User.findOne({ email: 'admin@college.edu' });
    await makeUser({ name: 'Cell', email: 'cell@college.edu', role: 'admin' });
    const cell = await signIn('cell@college.edu');
    expect((await getJson(cell, '/api/admin/users')).items.map((u) => u.email)).not.toContain('admin@college.edu');
    await cell.put(`/api/admin/users/${platform._id}`).send({ password: 'Taken1234' }).expect(404);
    await cell.delete(`/api/admin/users/${platform._id}`).expect(404);
    await cell.post('/api/admin/users').send({ name: 'X', email: 'x@college.edu', password: PASSWORD, role: 'admin', isPlatformAdmin: true }).expect(201);
    expect((await User.findOne({ email: 'x@college.edu' })).isPlatformAdmin).toBe(false);
  });

  it('lets a platform admin switch college, rename it and add another', async () => {
    const id = other.user.college.id;
    const opened = await ctx.admin.put('/api/colleges/open').send({ collegeId: id }).expect(200);
    expect(opened.body.user.college.name).toBe('Second Institute');
    expect((await getJson(ctx.admin, '/api/companies')).items).toEqual([]);
    await ctx.admin.put(`/api/colleges/${id}`).send({ name: 'IIT X' }).expect(200);
    expect((await getJson(other.agent, '/api/auth/me')).user.college.name).toBe('IIT X');
    await ctx.admin.post('/api/colleges').send({ name: 'Copy', emailDomains: ['iitx.ac.in'] }).expect(409);
    await ctx.admin.post('/api/colleges').send({ name: 'Everyone', emailDomains: ['ac.in'] }).expect(400);
    await ctx.admin.post('/api/colleges').send({ name: 'NIT Y', emailDomains: ['nity.ac.in'] }).expect(201);
    expect((await join('z@nity.ac.in', { collegeName: 'ignored' })).user.college.name).toBe('NIT Y');
  });

  it('refuses database access without a college', async () => {
    await expect(Company.find().then()).rejects.toThrow(/without choosing a college/);
    await expect(Company.aggregate([{ $match: {} }]).exec()).rejects.toThrow(/without choosing a college/);
  });
});

describe('official reports', () => {
  it('loads the published IIT (ISM) figures for its own students only, and can run again', async () => {
    await allow('ac.in');
    const { agent, user } = await join('test@iitism.ac.in', { collegeName: 'ism' });
    await importOfficialReports();
    expect(user.college.name).toBe('Indian Institute of Technology (Indian School of Mines) Dhanbad');
    const { items } = await getJson(agent, '/api/official-reports');
    expect(items.map((r) => r.placementYear)).toEqual(['2025-26', '2024-25', '2023-24', '2022-23', '2021-22', '2020-21']);
    expect(items[0].highlights).toMatchObject({ registered: 1882, studentsPlaced: 1095, averageCtc: 16.63, medianCtc: 13 });
    for (const { placementYear, totals, programmes, courses, sectors } of items) {
      const sum = (rows, key) => rows.reduce((n, r) => n + r[key], 0);
      expect(sum(programmes, 'placed'), placementYear).toBe(totals.placed);
      expect(sum(programmes, 'participated'), placementYear).toBe(totals.participated);
      expect(sum(courses, 'placed'), placementYear).toBe(totals.placed);
      expect(sum(courses, 'participated'), placementYear).toBe(totals.participated);
      expect(sum(sectors, 'placed'), placementYear).toBe(totals.placed);
    }
    expect((await getJson(ctx.student, '/api/official-reports')).items).toEqual([]);
  });

  it('names a college that a student had already started', async () => {
    await allow('ac.in');
    const { agent, user } = await join('test@iitism.ac.in');
    await inCollege(() => OfficialReport.deleteMany({}), user.college.id);
    await College.updateOne({ _id: user.college.id }, { name: 'ism' });
    await importOfficialReports();
    expect((await getJson(agent, '/api/auth/me')).user.college.name).toMatch(/Dhanbad$/);
    expect((await getJson(agent, '/api/official-reports')).items).toHaveLength(6);
  });

  it('gives each student the reports of the college their address belongs to', async () => {
    await allow('ac.in');
    const [delhi, trichy, unknown] = await Promise.all([join('a@cse.iitd.ac.in'), join('b@nitt.edu'), join('c@iitx.ac.in')]);
    expect(delhi.user.college.name).toBe('Indian Institute of Technology Delhi');
    const [latest] = (await getJson(delhi.agent, '/api/official-reports')).items;
    expect(latest).toMatchObject({ kind: 'nirf', placementYear: '2024-25', scope: 'Engineering programmes', highlights: { averageCtc: null } });
    expect(latest.sourceUrl).toContain('iitd.ac.in');
    expect(latest.programmes[0]).toMatchObject({ name: 'Undergraduate, 4 years', placed: 818, graduated: 986, higherStudies: 73, medianCtc: 20, percentage: 82.96 });
    // nitt.edu is not under ac.in, but the college has official reports, so its students may join.
    expect((await getJson(trichy.agent, '/api/official-reports')).items[0].sourceUrl).toContain('nitt.edu');
    expect((await getJson(unknown.agent, '/api/official-reports')).items).toEqual([]);
  });

  it('keeps registration limited when an admin allows one college only', async () => {
    await allow('college.edu');
    await request(app).post('/api/auth/register').send({ ...registration, email: 'b@nitt.edu' }).expect(400);
  });

  it('starts the first platform admin on their own college, with its reports', async () => {
    await User.deleteMany({});
    process.env.ADMIN_EMAIL = 'cell@nitk.ac.in';
    process.env.ADMIN_PASSWORD = 'A-long-password-1';
    expect((await ensureAdmin()).college.name).toBe('National Institute of Technology Karnataka, Surathkal');
  });

  it('has consistent figures and its own web address for every college in the data', () => {
    const { colleges } = JSON.parse(readFileSync(new URL('../data/official/nirf.json', import.meta.url), 'utf8'));
    expect(colleges.length).toBeGreaterThan(200);
    for (const college of colleges) for (const report of college.reports) expect(new Set(report.programmes.map((p) => p.name)).size, college.name).toBe(report.programmes.length);
    const domains = colleges.flatMap((c) => c.emailDomains);
    expect(new Set(domains).size).toBe(domains.length);
    for (const { name, emailDomains, reports } of colleges) {
      expect(emailDomains.some((d) => isSharedEnding(d)), name).toBe(false);
      expect(new Set(reports.map((r) => r.placementYear)).size, name).toBe(reports.length);
      for (const { totals, programmes, sourceUrl, placementYear } of reports) {
        const label = `${name} ${placementYear}`;
        expect(sourceUrl, label).toMatch(/^https?:/);
        for (const key of ['placed', 'graduated', 'higherStudies']) expect(programmes.reduce((n, p) => n + p[key], 0), label).toBe(totals[key]);
        for (const p of [...programmes, totals]) {
          expect(p.placed + p.higherStudies, label).toBeLessThanOrEqual(p.graduated);
          expect(p.percentage, label).toBeCloseTo((p.placed / p.graduated) * 100, 1);
        }
      }
    }
  });
});

describe('importing a company sheet', () => {
  const row = (line, extra) => ({ line, company: 'Acme', visitDate: '05/12/2025', ...extra });
  const send = (rows) => ctx.admin.post('/api/companies/import').send({ placementYear: '2025-26', rows });
  beforeEach(async () => {
    await addSeason(ctx.admin, '2025-26');
    await addRole(ctx.admin, 'Software Development Engineer', 'Software Engineering', { aliases: ['SDE'] });
  });

  it('adds companies with openings, then updates them from a newer sheet without duplicates', async () => {
    const rows = [row(2, { jobTitle: 'SDE', package: '32.5', status: 'upcoming' }), row(3, { company: 'ACME.', jobTitle: 'Platform SDE', role: 'SDE' }), row(4, { company: 'Beta' })];
    expect((await send(rows).expect(200)).body).toEqual({ created: 2, updated: 0, openings: 2, openingsUpdated: 0 });
    const list = await getJson(ctx.student, '/api/companies?sort=name');
    expect(list.items.map((c) => [c.name, c.recruitmentStatus, c.visitDate.slice(0, 10)])).toEqual([['Acme', 'Upcoming', '2025-12-05'], ['Beta', 'Upcoming', '2025-12-05']]);
    expect((await getJson(ctx.student, '/api/analytics/overall-placement')).companiesUpcoming).toBe(2);
    expect((await send(rows).expect(200)).body).toEqual({ created: 0, updated: 0, openings: 0, openingsUpdated: 0 });
    rows[0].status = 'In Progress';
    expect((await send(rows).expect(200)).body).toEqual({ created: 0, updated: 1, openings: 0, openingsUpdated: 0 });
  });

  it('reads who can apply, and keeps a job title nobody has used before', async () => {
    const rows = [
      row(2, { jobTitle: 'Reservoir Trainee', branches: 'CSE, Mining Engineering', cgpa: '7.5', tenth: '60', backlogs: '1', deadline: '01/12/2025', jobType: 'internship', skills: 'Geology; Python' }),
      row(3, { company: 'Beta', jobTitle: 'Reservoir Trainee', branches: 'All' }),
    ];
    expect((await send(rows).expect(200)).body).toMatchObject({ created: 2, openings: 2 });
    const { items } = await getJson(ctx.student, '/api/openings?sort=company');
    expect(items[0]).toMatchObject({ originalJobTitle: 'Reservoir Trainee', eligibleBranches: ['Computer Science and Engineering', 'Mining Engineering'], minimumCGPA: 7.5, minimumTenth: 60, activeBacklogsAllowed: 1, jobType: 'Internship', requiredSkills: ['Geology', 'Python'], acceptsApplications: false });
    expect(items[1].eligibleBranches).toEqual([]);
    expect(await inCollege(() => Role.countDocuments({ roleName: 'Reservoir Trainee' }))).toBe(1);

    // Blank cells in a newer sheet leave the saved details alone.
    expect((await send([row(2, { jobTitle: 'Reservoir Trainee', cgpa: '8' })]).expect(200)).body).toMatchObject({ openings: 0, openingsUpdated: 1 });
    expect((await getJson(ctx.student, `/api/openings/${items[0]._id}`))).toMatchObject({ minimumCGPA: 8, minimumTenth: 60 });
    const { body } = await send([row(2, { jobTitle: 'X', branches: 'CSE, Wizardry' }), row(3, { jobTitle: 'Y', cgpa: '11' })]).expect(400);
    expect(body.details.map((d) => d.message)).toEqual([expect.stringContaining('"Wizardry"'), expect.stringContaining('"11"')]);
  });

  it('saves nothing when any row is wrong and says which', async () => {
    const { body } = await send([
      row(2), row(3, { company: 'B', visitDate: '31/02/2026' }), row(4, { company: 'C', status: 'Completed' }),
      row(5, { company: 'D', jobTitle: 'Astronaut', role: 'Space Traveller' }), row(6, { company: 'E', visitDate: '' }), row(7, { company: 'F', jobTitle: 'SDE', package: '12 LPA' }),
    ]).expect(400);
    expect(body.details.map((d) => /^Row (\d+)/.exec(d.message)[1]).sort()).toEqual(['3', '4', '5', '6', '7']);
    expect(await inCollege(() => Company.countDocuments())).toBe(0);
  });
});

describe('moving an older database', () => {
  it('gives accounts and records a college without losing any', async () => {
    const strip = { $unset: { collegeId: '', isPlatformAdmin: '' } };
    await addSeason(ctx.admin, '2025-26');
    await addRole(ctx.admin, 'Data Analyst');
    await addCompany(ctx.admin, 'Acme');
    const olderRole = await inCollege(() => Role.findOne({ roleName: 'Data Analyst' }));
    for (const name of ['User', 'Company', 'PlacementSeason', 'Role', 'AuditLog']) await User.db.model(name).collection.updateMany({}, strip);
    await User.collection.updateOne({ email: 'student@college.edu' }, { $set: { collegeName: 'My College' } });
    await College.collection.deleteMany({});

    await allowDirect('edu');
    await createCollege({ name: 'Other College', emailDomains: ['other.edu'] });
    await expect(migrateColleges()).rejects.toThrow(/Name the college/);
    await migrateColleges('college.edu');
    expect(await migrateColleges('college.edu')).toEqual({ moved: 0 });
    const admin = await signIn('admin@college.edu');
    const me = (await getJson(admin, '/api/auth/me')).user;
    expect(me).toMatchObject({ isPlatformAdmin: true, college: { name: 'My College' } });
    expect((await getJson(ctx.student, '/api/companies')).items.map((c) => c.name)).toEqual(['Acme']);
    const roles = (await getJson(ctx.student, '/api/roles?limit=100')).items;
    expect(roles.filter((r) => r.roleName === 'Data Analyst').map((r) => r._id)).toEqual([String(olderRole._id)]);
  });
  const allowDirect = (domain) => User.db.model('Setting').collection.insertOne({ key: 'global', allowedEmailDomains: [domain] });
});
