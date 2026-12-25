import { beforeEach, describe, expect, it } from 'vitest';
import { AuditLog, StudentFile, User } from '../models/index.js';
import { createCollege } from '../services/collegeService.js';
import { safeFileName } from '../utils/files.js';
import { addCompany, addOffer, addRole, addSeason, addStudent, CSE, getJson, inCollege, link, makeUser, PDF, signIn, upload, useApp } from './helpers.js';

const ctx = useApp();
const DOCX = Buffer.concat([Buffer.from('PK\x03\x04', 'latin1'), Buffer.from('......word/document.xml....')]);
const DOC = Buffer.concat([Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]), Buffer.from('WordDocument', 'utf16le')]);
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(20)]);
const bytes = (req) => req.buffer(true).parse((res, done) => { const parts = []; res.on('data', (c) => parts.push(c)); res.on('end', () => done(null, Buffer.concat(parts))); });
const mine = async (agent) => (await getJson(agent, '/api/documents/mine')).items;

describe('documents', () => {
  it('come back exactly as they were uploaded', async () => {
    for (const [data, fileName, type] of [[PDF, 'My CV.pdf', /pdf/], [DOCX, 'cv.docx', /wordprocessingml/], [DOC, 'cv.doc', /msword/]]) {
      const { body } = await upload(ctx.student, 'resume', { data, fileName, title: 'Software roles' }).expect(201);
      expect(body).toMatchObject({ kind: 'resume', title: 'Software roles', fileName, size: data.length });
      expect(body).not.toHaveProperty('data');
      const res = await bytes(ctx.student.get(`/api/documents/${body._id}/download`)).expect(200).expect('Content-Type', type);
      expect(res.headers['content-disposition']).toMatch(new RegExp(`^attachment; filename="?${fileName}"?$`));
      expect(Buffer.compare(res.body, data)).toBe(0);
    }
    expect(await mine(ctx.student)).toHaveLength(3);
  });

  it('are judged by their content, not their name', async () => {
    const zip = Buffer.concat([Buffer.from('PK\x03\x04', 'latin1'), Buffer.from('xl/workbook.xml')]);
    const macros = Buffer.concat([DOCX, Buffer.from('word/vbaProject.bin')]);
    for (const data of [Buffer.from('<script>'), zip, macros, PNG, Buffer.alloc(0)]) await upload(ctx.student, 'resume', { data }).expect(400);
    await upload(ctx.student, 'photo').expect(400);
    const big = await upload(ctx.student, 'resume', { data: Buffer.concat([PDF, Buffer.alloc(5 * 1024 * 1024)]) }).expect(413);
    expect(big.body.message).toMatch(/5 MB/);
    expect((await upload(ctx.student, 'project', { fileName: '../../evil<x>.exe' }).expect(201)).body.fileName).toBe('evil x.pdf');
    expect(safeFileName('...', 'pdf')).toBe('document.pdf');
  });

  it('keep to the limit, even when sent together, and replace single files', async () => {
    const codes = await Promise.all(Array.from({ length: 7 }, () => upload(ctx.student, 'resume').then((r) => r.status)));
    expect(codes.filter((c) => c === 201)).toHaveLength(5);
    await upload(ctx.student, 'tenth', { fileName: 'old.pdf' }).expect(201);
    await upload(ctx.student, 'tenth', { fileName: 'new.pdf' }).expect(201);
    expect((await mine(ctx.student)).filter((f) => f.kind === 'tenth').map((f) => f.fileName)).toEqual(['new.pdf']);
  });

  it('are private to the student and their placement cell', async () => {
    const { body } = await upload(ctx.student, 'btech').expect(201);
    const url = `/api/documents/${body._id}`;
    await makeUser({ name: 'Two', email: 'two@college.edu' });
    const other = await signIn('two@college.edu');
    await other.get(`${url}/download`).expect(404);
    await other.delete(url).expect(404);
    await ctx.admin.get(`${url}/download`).expect(200);
    await ctx.admin.delete(url).expect(403);
    await upload(ctx.admin, 'resume').expect(403);
    const far = await createCollege({ name: 'Far', emailDomains: ['far.edu'] });
    await makeUser({ name: 'Far', email: 'a@far.edu', role: 'admin', collegeId: far._id });
    await (await signIn('a@far.edu')).get(`${url}/download`).expect(404);
    await ctx.student.delete(url).expect(204);
    await ctx.student.get(`${url}/download`).expect(404);
  });

  it('offer the primary resume first', async () => {
    const [first, second, third] = [await upload(ctx.student, 'resume'), await upload(ctx.student, 'resume'), await upload(ctx.student, 'resume')].map((r) => r.body._id);
    const project = (await upload(ctx.student, 'project').expect(201)).body._id;
    const order = async () => (await mine(ctx.student)).filter((f) => f.kind === 'resume').map((f) => [f._id, f.isPrimary]);
    await ctx.student.put(`/api/documents/${first}/primary`).expect(204);
    expect(await order()).toEqual([[first, true], [third, false], [second, false]]);
    await ctx.student.put(`/api/documents/${second}/primary`).expect(204);
    expect(await order()).toEqual([[second, true], [third, false], [first, false]]);
    await ctx.student.put(`/api/documents/${project}/primary`).expect(404);
    await makeUser({ name: 'Two', email: 'two@college.edu' });
    await (await signIn('two@college.edu')).put(`/api/documents/${first}/primary`).expect(404);
    await ctx.admin.put(`/api/documents/${first}/primary`).expect(403);
    await ctx.student.delete(`/api/documents/${second}`).expect(204);
    expect((await order()).some(([, primary]) => primary)).toBe(false);
  });

  it('attach one grade sheet to each semester, apart from the combined ones', async () => {
    const attach = (semester, fileName, kind = 'btech') => ctx.student.post('/api/documents').query({ kind, semester, fileName }).set('Content-Type', 'application/octet-stream').send(PDF);
    await upload(ctx.student, 'btech', { fileName: 'all.pdf' }).expect(201);
    expect((await attach(2, 'old.pdf').expect(201)).body).toMatchObject({ semester: 2, title: 'Semester 2 grade sheet' });
    await attach(2, 'new.pdf').expect(201);
    await attach(3, 'three.pdf').expect(201);
    expect((await mine(ctx.student)).map((f) => [f.semester, f.fileName])).toEqual([[3, 'three.pdf'], [2, 'new.pdf'], [null, 'all.pdf']]);
    await attach(11, 'x.pdf').expect(400);
    await attach(1, 'x.pdf', 'resume').expect(400);
  });

  it('uncheck the marks when a marksheet changes', async () => {
    const id = String(ctx.studentUser._id);
    await ctx.student.put('/api/marks/mine').send({ cgpa: 8 }).expect(200);
    const check = () => ctx.admin.put(`/api/marks/${id}`).send({ verified: true }).expect(200);
    const checked = async () => Boolean((await getJson(ctx.student, '/api/marks/mine')).verifiedAt);
    await check();
    await upload(ctx.student, 'project').expect(201);
    expect(await checked()).toBe(true);
    const { body } = await upload(ctx.student, 'twelfth').expect(201);
    expect(await checked()).toBe(false);
    await check();
    await ctx.student.delete(`/api/documents/${body._id}`).expect(204);
    expect(await checked()).toBe(false);
    const [row] = (await getJson(ctx.admin, '/api/marks?search=student')).items;
    expect(row.files.map((f) => f.kind)).toEqual(['project']);
  });

  it('take their marks with them when they are deleted', async () => {
    const attach = async (semester) => (await ctx.student.post('/api/documents').query({ kind: 'btech', semester, fileName: 'one.pdf' }).set('Content-Type', 'application/octet-stream').send(PDF).expect(201)).body._id;
    const remove = (id) => ctx.student.delete(`/api/documents/${id}`).expect(204);
    const marks = () => getJson(ctx.student, '/api/marks/mine');
    const row = (n) => ({ sgpa: n, cgpa: n, ongoingBacklogs: 1, totalBacklogs: 1 });
    const course = (count) => ctx.student.put('/api/marks/mine/course').send({ currentSemester: count + 1, semesters: Array.from({ length: count }, (_, i) => row(i + 5)) }).expect(200);
    const sheet = async () => (await upload(ctx.student, 'btech').expect(201)).body._id;

    // While another combined sheet is there, as when one is replaced, nothing is lost.
    const [first, second] = [await sheet(), await sheet()];
    await course(4);
    await remove(first);
    expect(await marks()).toMatchObject({ currentSemester: 5, cgpa: 8, activeBacklogs: 4 });
    // A semester with a sheet of its own stays.
    const own = await attach(2);
    await remove(second);
    const left = await marks();
    expect(left).toMatchObject({ currentSemester: 3, cgpa: 6, activeBacklogs: 1 });
    expect(left.semesters.map((s) => s.sgpa)).toEqual([null, 6]);
    await remove(own);
    expect(await marks()).toMatchObject({ currentSemester: null, semesters: [], cgpa: null, activeBacklogs: null });

    const school = { institution: 'A School', board: 'A Board', program: '', branch: 'NA', educationType: 'Full Time', startYear: 2019, endYear: 2021, scoreType: 'Marks', obtained: 450, total: 500, percentage: null };
    for (const level of ['tenth', 'twelfth']) {
      await ctx.student.put('/api/marks/mine/educations').send({ level, ...school }).expect(200);
      const id = (await upload(ctx.student, level).expect(201)).body._id;
      expect((await marks())[`${level}Percent`]).toBe(90);
      await remove(id);
      const now = await marks();
      expect(now[`${level}Percent`]).toBeNull();
      expect(now.educations.some((e) => e.level === level)).toBe(false);
    }
  });

  it('are compulsory for applying: a resume and all three marksheets', async () => {
    await addSeason(ctx.admin);
    const company = await addCompany(ctx.admin, 'Acme', { recruitmentStatus: 'Registration Open' });
    const { _id } = await link(ctx.admin, company, await addRole(ctx.admin, 'Analyst'), { acceptsApplications: true });
    await ctx.student.put('/api/marks/mine').send({ cgpa: 8, activeBacklogs: 0 }).expect(200);
    const apply = () => ctx.student.post(`/api/openings/${_id}/apply`).send({});
    const missing = async () => (await getJson(ctx.student, `/api/openings/${_id}`)).missingFiles.map((f) => f.kind);
    const kinds = ['resume', 'tenth', 'twelfth', 'btech'];
    for (const [i, kind] of kinds.entries()) {
      expect(await missing()).toEqual([...kinds.slice(i), 'semesters']);
      expect((await apply().expect(409)).body.message).toMatch(/Add these first/);
      await upload(ctx.student, kind).expect(201);
    }
    expect((await apply().expect(409)).body.message).toBe('Add these first: Semester wise scores');
    await ctx.student.put('/api/marks/mine/course').send({ currentSemester: 2, semesters: [{ sgpa: 8, cgpa: 8 }] }).expect(200);
    expect(await missing()).toEqual([]);
    // With no choice made, the primary resume is sent.
    const primary = (await mine(ctx.student)).find((f) => f.kind === 'resume')._id;
    await ctx.student.put(`/api/documents/${primary}/primary`).expect(204);
    await upload(ctx.student, 'resume').expect(201);
    expect((await apply().expect(201)).body.resumeId).toBe(primary);
  });

  it('stay with an application after the student removes them, and go with the account', async () => {
    await addSeason(ctx.admin);
    const company = await addCompany(ctx.admin, 'Acme', { recruitmentStatus: 'Registration Open' });
    const { _id } = await link(ctx.admin, company, await addRole(ctx.admin, 'Analyst'), { acceptsApplications: true });
    await ctx.student.put('/api/marks/mine').send({ cgpa: 8, activeBacklogs: 0 }).expect(200);
    const resume = (await upload(ctx.student, 'resume').expect(201)).body;
    const project = (await upload(ctx.student, 'project').expect(201)).body;
    for (const kind of ['tenth', 'twelfth', 'btech']) await upload(ctx.student, kind).expect(201);
    await ctx.student.put('/api/marks/mine/course').send({ currentSemester: 1, semesters: [] }).expect(200);
    expect((await getJson(ctx.student, `/api/openings/${_id}`)).resumes.map((r) => r._id)).toEqual([resume._id]);
    await ctx.student.post(`/api/openings/${_id}/apply`).send({ resumeId: project._id }).expect(400);
    await ctx.student.post(`/api/openings/${_id}/apply`).send({ resumeId: resume._id }).expect(201);
    await ctx.student.delete(`/api/documents/${resume._id}`).expect(204);
    expect((await mine(ctx.student)).some((f) => f.kind === 'resume')).toBe(false);
    const [applicant] = (await getJson(ctx.admin, `/api/openings/${_id}/applicants`)).items;
    await ctx.admin.get(`/api/documents/${applicant.resumeId._id}/download`).expect(200);
    await ctx.admin.delete(`/api/admin/users/${ctx.studentUser._id}`).expect(204);
    expect(await inCollege(() => StudentFile.countDocuments())).toBe(0);
  });
});

describe('profile photo', () => {
  const put = (agent, data) => agent.put('/api/profile/photo').set('Content-Type', 'application/octet-stream').send(data);
  it('can be added, seen by the placement cell, and removed', async () => {
    const id = String(ctx.studentUser._id);
    const url = `/api/profile/photo/${id}`;
    await put(ctx.student, PDF).expect(400);
    expect((await put(ctx.student, PNG).expect(200)).body.user.photoAt).toBeTruthy();
    const res = await bytes(ctx.admin.get(url)).expect(200).expect('Content-Type', 'image/png');
    expect(Buffer.compare(res.body, PNG)).toBe(0);
    await makeUser({ name: 'Two', email: 'two@college.edu' });
    await (await signIn('two@college.edu')).get(url).expect(404);
    // The picture itself never travels with account data or into the audit history.
    expect((await ctx.student.get('/api/auth/me')).body.user).not.toHaveProperty('photo');
    expect((await getJson(ctx.admin, '/api/admin/users')).items.every((u) => !('photo' in u))).toBe(true);
    await ctx.admin.put(`/api/admin/users/${id}`).send({ graduationYear: 2027 }).expect(200);
    expect(JSON.stringify(await inCollege(() => AuditLog.find().lean()))).not.toContain('"photo"');
    expect((await User.findById(id).select('+photo')).photo).toBeTruthy();
    expect((await ctx.student.delete('/api/profile/photo').expect(200)).body.user.photoAt).toBeNull();
    await ctx.student.get(url).expect(404);
  });
});

describe('the same period in every season', () => {
  const get = (q, agent = ctx.student) => getJson(agent, `/api/insights/same-period?${q}`);
  beforeEach(async () => {
    const sde = await addRole(ctx.admin, 'SDE');
    const students = [await addStudent(CSE), await addStudent('Civil Engineering')];
    for (const [i, year] of ['2023-24', '2024-25'].entries()) {
      await addSeason(ctx.admin, year);
      const y = year.slice(0, 4);
      const acme = await addCompany(ctx.admin, 'Acme', { visitDate: `${y}-12-04`, placementYear: year });
      if (i) await addCompany(ctx.admin, 'Bolt', { visitDate: `${y}-12-20`, placementYear: year });
      await addCompany(ctx.admin, 'Core', { visitDate: `${Number(y) + 1}-01-08`, placementYear: year });
      await link(ctx.admin, acme, sde);
      for (const s of students.slice(0, i + 1)) await addOffer(ctx.admin, s, acme, sde, { selectionDate: `${y}-12-06` });
    }
  });
  const rows = (data) => data.seasons.map((s) => [s.placementYear, s.figures.companiesVisited, s.figures.selections, s.figures.circuitalSelections, s.figures.nonCircuitalSelections]);

  it('counts one month or several', async () => {
    expect(rows(await get('from=12'))).toEqual([['2024-25', 2, 2, 1, 1], ['2023-24', 1, 1, 1, 0]]);
    const longer = await get('from=12&to=01');
    expect(rows(longer).map((r) => r[1])).toEqual([3, 2]);
    expect(longer.seasons[0]).toMatchObject({ from: '2024-12', to: '2025-01' });
    expect(longer.seasons[0].companies.map((c) => c.name)).toEqual(['Acme', 'Bolt', 'Core']);
    await ctx.student.get('/api/insights/same-period?from=01&to=12').expect(400);
    await ctx.student.get('/api/insights/same-period?from=13').expect(400);
  });

  it('cuts earlier seasons at the same day while the period is running', async () => {
    const now = new Date(Date.now() + 5.5 * 36e5);
    const mm = String(now.getUTCMonth() + 1).padStart(2, '0');
    const start = now.getUTCMonth() >= 6 ? now.getUTCFullYear() : now.getUTCFullYear() - 1;
    const name = (y) => `${y}-${String((y + 1) % 100).padStart(2, '0')}`;
    await addSeason(ctx.admin, name(start));
    if (start > 2025) await addSeason(ctx.admin, name(start - 1));
    const cut = await get(`from=${mm}`);
    expect(cut).toMatchObject({ canCut: true, cut: true });
    expect(cut.seasons[1].until.slice(5, 10)).toBe(now.toISOString().slice(5, 10));
    expect((await get(`from=${mm}&sameDay=false`)).seasons[1].until).toBeNull();
  });
});
