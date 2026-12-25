import { beforeEach, describe, expect, it } from 'vitest';
import { StudentOffer } from '../models/index.js';
import { checkFit, deadlinePassed } from '../utils/eligibility.js';
import { addCompany, addOffer, addRole, addSeason, CSE, ECE, getJson, inCollege, link, makeUser, PDF, signIn, upload, uploadRequired, useApp } from './helpers.js';

const ctx = useApp();
let admin; let student; let role; let company;
const card = (extra = {}) => ({ cgpa: 8, activeBacklogs: 0, tenthPercent: 90, twelfthPercent: 85, ...extra });
const saveMarks = (agent, extra) => agent.put('/api/marks/mine').send(card(extra)).expect(200);
// Everything a student needs before applying.
const saveCard = async (agent, extra) => { await uploadRequired(agent); return saveMarks(agent, extra); };
const open = (extra = {}, owner = company) => link(admin, owner, role, { acceptsApplications: true, package: 12, ...extra });
const message = async (req, status) => (await req.expect(status)).body.message;

beforeEach(async () => {
  ({ admin, student } = ctx);
  await addSeason(admin);
  role = await addRole(admin, 'Data Analyst');
  company = await addCompany(admin, 'Acme', { recruitmentStatus: 'Registration Open' });
});

describe('eligibility', () => {
  const opening = { eligibleBranches: [CSE], graduationYears: [2026], minimumCGPA: 7, minimumTenth: null, activeBacklogsAllowed: 0, package: 12 };
  const who = { department: CSE, graduationYear: 2026 };
  const check = (extra) => checkFit({ opening, student: who, card: { cgpa: 8, activeBacklogs: 0 }, ...extra });

  it('explains each rule and never treats a missing mark as zero', () => {
    expect(check().result).toBe('Eligible');
    expect(check({ card: null })).toMatchObject({ result: 'Details needed' });
    expect(check({ card: { cgpa: 6.9, activeBacklogs: 0 } }).checks.find((c) => c.state === 'fail').label).toBe('CGPA');
    expect(check({ student: { department: ECE, graduationYear: 2026 } }).result).toBe('Not eligible');
  });

  it('applies the offer rules', () => {
    const offers = [{ package: 10 }];
    expect(check({ offers, rules: { maxOffers: 1 } }).result).toBe('Not eligible');
    expect(check({ offers, rules: { maxOffers: 2, upliftPercent: 20 } }).result).toBe('Eligible');
    expect(check({ offers, rules: { upliftPercent: 21 } }).result).toBe('Not eligible');
    expect(check({ activeApplications: 3, rules: { maxActiveApplications: 3 } }).result).toBe('Not eligible');
  });

  it('keeps an opening open until its last day ends in India', () => {
    const day = '2025-12-05T00:00:00Z';
    expect(deadlinePassed(day, Date.parse('2025-12-05T18:29:00Z'))).toBe(false);
    expect(deadlinePassed(day, Date.parse('2025-12-05T18:30:00Z'))).toBe(true);
  });
});

describe('openings', () => {
  it('lists each job with its cutoffs and whether the student fits', async () => {
    await saveCard(student);
    await open({ originalJobTitle: 'Analyst I', eligibleBranches: [CSE], minimumCGPA: 7 });
    await open({ originalJobTitle: 'Analyst II', eligibleBranches: [ECE] });
    await open({ originalJobTitle: 'Hidden' }, await addCompany(admin, 'Gone', { recruitmentStatus: 'Cancelled' }));
    const all = await getJson(student, '/api/openings');
    expect(all.items.map((o) => [o.originalJobTitle, o.fit.result]).sort()).toEqual([['Analyst I', 'Eligible'], ['Analyst II', 'Not eligible']]);
    expect((await getJson(student, '/api/openings?show=eligible')).items).toHaveLength(1);
    expect((await getJson(student, '/api/openings?search=analyst ii')).items.map((o) => o.originalJobTitle)).toEqual(['Analyst II']);
    const { _id } = all.items[0];
    await student.put(`/api/openings/${_id}/saved`).send({ saved: true }).expect(200);
    expect((await getJson(student, '/api/openings?show=saved')).items.map((o) => o._id)).toEqual([_id]);
  });

  it('keeps joining links for applicants', async () => {
    await saveCard(student);
    const rounds = [{ name: 'Test', link: 'https://meet.example.com/x', venue: 'Lab' }];
    const { _id } = await open({ rounds });
    expect((await getJson(student, `/api/openings/${_id}`)).rounds[0]).not.toHaveProperty('link');
    expect(JSON.stringify(await getJson(student, `/api/companies/${company._id}`))).not.toContain('meet.example.com');
    expect(JSON.stringify(await getJson(student, '/api/company-roles'))).not.toContain('meet.example.com');
    await student.post(`/api/openings/${_id}/apply`).send({}).expect(201);
    expect((await getJson(student, `/api/openings/${_id}`)).rounds[0].link).toBe('https://meet.example.com/x');
  });

  it('checks everything again when a student applies', async () => {
    const { _id, questions } = await open({ minimumCGPA: 7, questions: [{ text: 'Relocate?', required: true }] });
    const apply = (body = {}) => student.post(`/api/openings/${_id}/apply`).send(body);
    expect(await message(apply(), 409)).toMatch(/marks first/);
    await saveCard(student, { cgpa: 6 });
    expect(await message(apply(), 409)).toMatch(/cgpa/);
    await saveCard(student);
    expect(await message(apply(), 400)).toMatch(/Relocate/);
    const answers = [{ questionId: questions[0]._id, answer: 'Yes' }];
    await apply({ answers, resumeId: String(ctx.studentUser._id) }).expect(400);
    const resume = await upload(student, 'resume').expect(201).then((r) => r.body);
    await apply({ answers, resumeId: resume._id }).expect(201);
    expect(await message(apply({ answers }), 409)).toMatch(/already applied/);
    await student.post(`/api/openings/${_id}/withdraw`).expect(200);
    await apply({ answers }).expect(201);
    expect((await getJson(student, '/api/openings/journey')).items).toHaveLength(1);
    await admin.post(`/api/openings/${_id}/apply`).send({}).expect(403);
  });

  it('refuses closed openings', async () => {
    await saveCard(student);
    const info = await open({ originalJobTitle: 'Info', acceptsApplications: false });
    const late = await open({ originalJobTitle: 'Late', applicationDeadline: '2020-01-01' });
    const over = await open({}, await addCompany(admin, 'Over'));
    for (const { _id } of [info, late, over]) await student.post(`/api/openings/${_id}/apply`).send({}).expect(409);
  });

  it('never lets two applications sent together pass a limit', async () => {
    await saveCard(student);
    const season = (await getJson(admin, '/api/seasons')).items?.[0] ?? (await getJson(admin, '/api/seasons'))[0];
    await admin.put(`/api/seasons/${season._id}`).send({ offerRules: { maxActiveApplications: 1 } }).expect(200);
    const ids = [(await open({ originalJobTitle: 'A' }))._id, (await open({ originalJobTitle: 'B' }))._id];
    const codes = await Promise.all(ids.map((id) => student.post(`/api/openings/${id}/apply`).send({}).then((r) => r.status)));
    expect(codes.sort()).toEqual([201, 409]);
  });
});

describe('round board', () => {
  let opening; let entry;
  const act = (body) => admin.put(`/api/openings/${opening._id}/applicants`).send({ applicationIds: [entry._id], ...body });
  beforeEach(async () => {
    await saveCard(student);
    opening = await open({ rounds: [{ name: 'Test', startsAt: '2025-12-10T04:30:00Z' }, { name: 'Interview' }] });
    entry = (await student.post(`/api/openings/${opening._id}/apply`).send({}).expect(201)).body;
  });

  it('takes a student from applying to a selected offer', async () => {
    const [test, interview] = opening.rounds.map((r) => r._id);
    await act({ action: 'attendance', roundId: test, attendance: 'Present' }).expect(409);
    await act({ action: 'move', roundId: test }).expect(200);
    await act({ action: 'attendance', roundId: test, attendance: 'Present' }).expect(200);
    await student.post(`/api/openings/${opening._id}/withdraw`).expect(409);
    await act({ action: 'move', roundId: interview }).expect(200);
    // An opening keeps the rounds that students have reached.
    await admin.put(`/api/company-roles/${opening._id}`).send({ rounds: [{ _id: interview, name: 'Interview' }] }).expect(409);
    await admin.put(`/api/recruitment/${company._id}/status`).send({ recruitmentStatus: 'In Progress' }).expect(200);
    await act({ action: 'select' }).expect(200);
    const [mine] = (await getJson(student, '/api/openings/journey')).items;
    expect(mine).toMatchObject({ stage: 'Selected', rounds: [{ attendance: 'Present', outcome: 'Cleared' }, { outcome: 'Cleared' }] });
    expect(await inCollege(() => StudentOffer.findOne().lean())).toMatchObject({ package: 12, verificationStatus: 'Pending', offerStatus: 'Selected' });
    await act({ action: 'stop' }).expect(409);
    await admin.delete(`/api/company-roles/${opening._id}`).expect(409);
    await admin.delete(`/api/companies/${company._id}`).expect(409);
  });

  it('changes nobody when one applicant cannot be changed', async () => {
    const other = await signIn((await makeUser({ name: 'Two', email: 'two@college.edu' })).email);
    await saveCard(other);
    const second = (await other.post(`/api/openings/${opening._id}/apply`).send({}).expect(201)).body;
    await other.post(`/api/openings/${opening._id}/withdraw`).expect(200);
    await act({ applicationIds: [entry._id, second._id], action: 'move', roundId: opening.rounds[0]._id }).expect(409);
    const { items } = await getJson(admin, `/api/openings/${opening._id}/applicants`);
    expect(items.map((a) => a.stage)).toEqual(['Applied', 'Withdrawn']);
    await student.get(`/api/openings/${opening._id}/applicants`).expect(403);
  });

  it('lets the placement cell add a student past the rules, and exports the list', async () => {
    await makeUser({ name: '=Three', email: 'three@college.edu', department: ECE });
    await admin.post(`/api/openings/${opening._id}/applicants`).send({ email: 'three@college.edu' }).expect(201);
    await admin.post(`/api/openings/${opening._id}/applicants`).send({ email: 'three@college.edu' }).expect(409);
    const { text } = await admin.get(`/api/openings/${opening._id}/applicants.csv`).expect(200);
    expect(text).toContain("'=Three");
    expect(text).toContain('Test attendance');
  });

  it('shows rounds in the planner only to people in them', async () => {
    const kinds = async (agent) => (await getJson(agent, '/api/openings/planner?placementYear=2025-26')).items.map((e) => e.kind).sort();
    expect(await kinds(student)).toEqual(['Round', 'Visit']);
    await makeUser({ name: 'Two', email: 'two@college.edu' });
    expect(await kinds(await signIn('two@college.edu'))).toEqual(['Visit']);
  });
});

describe('marks', () => {
  it('loses its check when a mark changes, and a hold stops applications', async () => {
    await saveCard(student);
    const id = String(ctx.studentUser._id);
    await admin.put(`/api/marks/${id}`).send({ verified: true }).expect(200);
    expect((await student.put('/api/marks/mine').send({ phone: '98765 43210' })).body.verifiedAt).toBeTruthy();
    expect((await saveCard(student, { cgpa: 9 })).body.verifiedAt).toBeNull();
    expect((await student.put('/api/marks/mine').send({ verifiedAt: '2025-01-01', hold: '' })).body.verifiedAt).toBeNull();
    await admin.put(`/api/marks/${id}`).send({ hold: 'Missed two rounds' }).expect(200);
    const { _id } = await open();
    expect((await getJson(student, `/api/openings/${_id}`)).fit.result).toBe('Not eligible');
    expect((await getJson(admin, '/api/marks?show=hold')).items.map((u) => u.name)).toEqual(['Student']);
    await student.get('/api/marks').expect(403);
  });
});

describe('semester wise scores', () => {
  const save = (agent, currentSemester, semesters, extra) => agent.put('/api/marks/mine/course').send({ currentSemester, semesters, ...extra });
  const rows = [8.1, 8.4, 7.9, 8.6].map((sgpa, i) => ({ sgpa, cgpa: 8 + i / 10 }));

  it('go up to the semester before the current one, and set the CGPA', async () => {
    await save(student, 5, rows.slice(0, 3)).expect(400);
    await save(student, 5, rows.map((r) => ({ ...r, sgpa: 11 }))).expect(400);
    await save(student, 5, rows.map(({ sgpa }) => ({ sgpa }))).expect(400);
    // A score the grade sheet does not show stays empty, and is asked for before applying.
    await save(student, 5, rows.map((r, i) => ({ ...r, cgpa: i === 3 ? null : r.cgpa }))).expect(200).then((r) => expect(r.body.cgpa).toBe(8.2));
    const { _id } = await open();
    expect((await getJson(student, `/api/openings/${_id}`)).missingFiles.map((f) => f.kind)).toContain('semesters');
    await save(admin, 5, rows).expect(403);
    expect((await save(student, 5, rows).expect(200)).body).toMatchObject({ currentSemester: 5, semesters: rows, cgpa: 8.3 });
    // The typed CGPA cannot disagree with the semesters.
    expect((await saveMarks(student, { cgpa: 9.9 })).body.cgpa).toBe(8.3);
    const id = String(ctx.studentUser._id);
    await admin.put(`/api/marks/${id}`).send({ verified: true }).expect(200);
    expect((await save(student, 5, rows)).body.verifiedAt).toBeTruthy();
    expect((await save(student, 5, [...rows.slice(0, 3), { sgpa: 9, cgpa: 8.5 }])).body.verifiedAt).toBeNull();
    await save(student, 1, []).expect(200);
  });

  it('keep the course details, and add up the backlogs of all semesters when given', async () => {
    const course = { program: 'B.Tech', branch: 'Electronics Engineering', rollNumber: 'R1', startYear: 2023 };
    await saveMarks(student, { activeBacklogs: 3 });
    expect((await save(student, 5, rows, course).expect(200)).body).toMatchObject({ ...course, activeBacklogs: 3 });
    const withBacklogs = rows.map((r, i) => ({ ...r, ongoingBacklogs: i === 3 ? 1 : 0, totalBacklogs: i ? 1 : null }));
    expect((await save(student, 5, withBacklogs).expect(200)).body).toMatchObject({ ...course, activeBacklogs: 1, semesters: withBacklogs });
    expect((await saveMarks(student, { activeBacklogs: 0 })).body.activeBacklogs).toBe(1);
    // A course failed early and still open counts, whatever the last semester was like.
    expect((await save(student, 5, rows.map((r, i) => ({ ...r, ongoingBacklogs: i < 2 ? 1 : 0 })))).body.activeBacklogs).toBe(2);
    await save(student, 5, rows.map((r) => ({ ...r, totalBacklogs: -1 }))).expect(400);
  });
});

describe('previous educations and gaps', () => {
  const entry = (extra = {}) => ({ level: 'twelfth', institution: 'City College', board: 'State Board', program: '12th', branch: 'NA', educationType: 'Full Time', startYear: 2021, endYear: 2023, scoreType: 'Marks', obtained: 850, total: 1000, ...extra });
  const put = (body, agent = student, what = 'educations') => agent.put(`/api/marks/mine/${what}`).send(body);

  it('set the class 10 and class 12 percentages, once each', async () => {
    expect((await put(entry()).expect(200)).body).toMatchObject({ twelfthPercent: 85, tenthPercent: null, educations: [{ percentage: 85, obtained: 850 }] });
    // A percentage sent with marks is worked out again, not believed.
    const { body } = await put(entry({ obtained: 923, percentage: 100 })).expect(200);
    expect(body.educations).toHaveLength(1);
    expect(body.twelfthPercent).toBe(92.3);
    expect((await put(entry({ level: 'tenth', scoreType: 'CGPA', obtained: 9.5, total: 10, percentage: 90.25 })).expect(200)).body.tenthPercent).toBe(90.25);
    expect((await saveMarks(student, { twelfthPercent: 99 })).body.twelfthPercent).toBe(92.3);
    for (const bad of [{ endYear: 2020 }, { obtained: 1001 }, { obtained: null }, { total: 0 }, { scoreType: 'Percentage' }, { level: 'other' }, { level: 'other', title: 'Diploma', institution: '' }, { level: 'other', title: 'Diploma', startYear: null }, { educationType: 'Sometimes' }]) await put(entry(bad)).expect(400);
    // A marksheet may not show everything. What it shows is kept.
    expect((await put(entry({ institution: '', startYear: null, endYear: null, obtained: null, total: null })).expect(200)).body.educations.find((e) => e.level === 'twelfth')).toMatchObject({ institution: '', endYear: null, percentage: null });
    await put(entry(), admin).expect(403);
  });

  it('can be added, changed and removed with their marksheet, and ask for a new check', async () => {
    const id = String(ctx.studentUser._id);
    const check = () => admin.put(`/api/marks/${id}`).send({ verified: true }).expect(200);
    const twelfth = (await put(entry())).body.educations[0]._id;
    await check();
    const other = (await put(entry({ level: 'other', title: 'Diploma' })).expect(200)).body;
    expect(other.verifiedAt).toBeNull();
    const diploma = other.educations[1]._id;
    const attach = (educationId) => student.post('/api/documents').query({ kind: 'education', fileName: 'd.pdf', educationId }).set('Content-Type', 'application/octet-stream').send(PDF);
    await attach(diploma).expect(201);
    await attach(diploma).expect(201);
    await attach(id).expect(404);
    await attach().expect(400);
    const files = async () => (await getJson(student, '/api/documents/mine')).items.map((f) => f.educationId);
    expect(await files()).toEqual([diploma]);
    await put(entry({ _id: diploma })).expect(400);
    await makeUser({ name: 'Two', email: 'two@college.edu' });
    await put(entry({ _id: diploma, level: 'other', title: 'Mine' }), await signIn('two@college.edu')).expect(404);
    await student.delete(`/api/marks/mine/educations/${twelfth}`).expect(400);
    expect((await student.delete(`/api/marks/mine/educations/${diploma}`).expect(200)).body.educations).toHaveLength(1);
    expect(await files()).toEqual([]);

    await check();
    const gap = (await put({ startYear: 2023, endYear: 2024, reason: 'Exam preparation' }, student, 'gaps').expect(200)).body;
    expect(gap.verifiedAt).toBeNull();
    expect((await put({ _id: gap.gaps[0]._id, startYear: 2023, endYear: 2024, reason: 'Health' }, student, 'gaps')).body.gaps).toMatchObject([{ reason: 'Health' }]);
    await put({ startYear: 2024, endYear: 2023, reason: 'x' }, student, 'gaps').expect(400);
    expect((await getJson(admin, '/api/marks?search=student')).items[0].marks.gaps).toHaveLength(1);
    expect((await student.delete(`/api/marks/mine/gaps/${gap.gaps[0]._id}`).expect(200)).body.gaps).toEqual([]);
  });
});

describe('offers', () => {
  it('can be answered once, after they are verified, by their owner', async () => {
    const running = await addCompany(admin, 'Beta');
    await link(admin, running, role);
    const offer = await addOffer(admin, ctx.studentUser, running, role, { verificationStatus: 'Pending' });
    const reply = (agent = student) => agent.put(`/api/student-offers/mine/${offer._id}`).send({ offerStatus: 'Accepted' });
    await reply().expect(409);
    await admin.put(`/api/student-offers/${offer._id}`).send({ verificationStatus: 'Verified' }).expect(200);
    await makeUser({ name: 'Two', email: 'two@college.edu' });
    await reply(await signIn('two@college.edu')).expect(404);
    await reply().expect(200);
    await reply().expect(409);
  });
});

describe('bulletin and diaries', () => {
  it('reaches only its audience and counts answers without names', async () => {
    const post = (body) => admin.post('/api/bulletins').send({ title: 'T', body: 'B', ...body }).expect(201);
    await post({ title: 'Everyone', choices: ['Yes', 'No'] });
    await post({ title: 'ECE only', departments: [ECE] });
    await post({ title: '2030 only', graduationYears: [2030] });
    const { items } = await getJson(student, '/api/bulletins');
    expect(items.map((b) => [b.title, b.results])).toEqual([['Everyone', null]]);
    expect(await getJson(student, '/api/bulletins/unread')).toEqual({ unread: 1 });
    await student.post('/api/bulletins/seen').expect(204);
    expect(await getJson(student, '/api/bulletins/unread')).toEqual({ unread: 0 });
    const vote = (choice) => student.post(`/api/bulletins/${items[0]._id}/answer`).send({ choice });
    await vote(5).expect(400);
    const { body } = await vote(1).expect(200);
    expect(body).toMatchObject({ results: [0, 1], myChoice: 1 });
    expect(body).not.toHaveProperty('votes');
    await vote(0).expect(409);
    await student.post('/api/bulletins').send({ title: 'T', body: 'B' }).expect(403);
  });

  it('shows a diary only after approval and hides an anonymous writer', async () => {
    const body = { companyName: 'Acme', placementYear: '2025-26', difficulty: 'Hard', rounds: 'A test with two problems, then an interview.' };
    const { _id } = (await student.post('/api/diaries').send(body).expect(201)).body;
    await makeUser({ name: 'Two', email: 'two@college.edu' });
    const other = await signIn('two@college.edu');
    expect((await getJson(other, '/api/diaries?status=Pending')).items).toEqual([]);
    await other.put(`/api/diaries/${_id}/review`).send({ status: 'Approved' }).expect(403);
    await admin.put(`/api/diaries/${_id}/review`).send({ status: 'Approved' }).expect(200);
    expect((await getJson(other, '/api/diaries')).items[0]).toMatchObject({ author: null, own: false });
    expect((await getJson(admin, '/api/diaries')).items[0].author).toBe('Student');
    await other.delete(`/api/diaries/${_id}`).expect(404);
    await student.delete(`/api/diaries/${_id}`).expect(204);
  });

  it('keeps every college to itself', async () => {
    const { createCollege } = await import('../services/collegeService.js');
    const far = await createCollege({ name: 'Far College', emailDomains: ['far.edu'] });
    await makeUser({ name: 'Far', email: 'far@far.edu', collegeId: far._id });
    const { _id } = await open();
    await admin.post('/api/bulletins').send({ title: 'T', body: 'B' }).expect(201);
    const agent = await signIn('far@far.edu');
    expect((await getJson(agent, '/api/openings')).items).toEqual([]);
    expect((await getJson(agent, '/api/bulletins')).items).toEqual([]);
    await agent.get(`/api/openings/${_id}`).expect(404);
  });
});
