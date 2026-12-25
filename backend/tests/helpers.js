import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, expect, inject } from 'vitest';
import { createApp } from '../app.js';
import { connectDb } from '../config/db.js';
import { DEPARTMENTS } from '../config/constants.js';
import { runInCollege } from '../config/tenant.js';
import { User } from '../models/index.js';
import { hashPassword } from '../services/authService.js';
import { createCollege } from '../services/collegeService.js';

export const app = createApp();
export const PASSWORD = 'Passw0rd-test';
export const CSE = 'Computer Science and Engineering';
export const ECE = 'Electronics and Communication Engineering';

let home;
/** Reads the database directly, as the test college unless another is given. */
export const inCollege = (query, collegeId = home) => runInCollege(collegeId, async () => await query());

/** Connects to a private database and signs in an admin and a student before each test. */
export function useApp() {
  const ctx = {};
  beforeAll(async () => {
    const uri = new URL(inject('mongoUri'));
    uri.pathname = `/test_${randomUUID().slice(0, 8)}`;
    await connectDb(uri.toString());
  });
  beforeEach(async () => {
    await Promise.all(Object.values(mongoose.models).map((m) => m.collection.deleteMany({})));
    ctx.college = await createCollege({ name: 'Example College', emailDomains: ['college.edu'] });
    home = ctx.college._id;
    // Tests add the roles they need.
    await inCollege(() => mongoose.models.Role.deleteMany({}));
    await makeUser({ name: 'Admin', email: 'admin@college.edu', role: 'admin', isPlatformAdmin: true });
    ctx.studentUser = await makeUser({ name: 'Student', email: 'student@college.edu' });
    ctx.admin = await signIn('admin@college.edu');
    ctx.student = await signIn('student@college.edu');
  });
  afterAll(async () => {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });
  return ctx;
}

export const makeUser = async (data) =>
  User.create({ role: 'student', department: CSE, graduationYear: 2026, collegeId: home, password: await hashPassword(PASSWORD), ...data });

export async function signIn(email) {
  const agent = request.agent(app);
  await agent.post('/api/auth/login').send({ email, password: PASSWORD }).expect(200);
  return agent;
}

const post = async (agent, path, body) => {
  const res = await agent.post(path).send(body);
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return res.body;
};

let counter = 0;
export const addSeason = (admin, name = '2025-26', eligible = {}) =>
  post(admin, '/api/seasons', {
    name,
    startDate: `${name.slice(0, 4)}-07-01`,
    endDate: `${Number(name.slice(0, 4)) + 1}-06-30`,
    eligibleStudents: Object.entries(eligible).map(([department, count]) => ({ department, count })),
  });
/** Eligible counts for every department: the given ones, zero for the rest. */
export const eligible = (counts) => ({ ...Object.fromEntries(DEPARTMENTS.map((d) => [d, 0])), ...counts });
export const addRole = (admin, roleName, category = roleName, extra = {}) => post(admin, '/api/roles', { roleName, category, ...extra });
export const addCompany = (admin, name, extra = {}) =>
  post(admin, '/api/companies', {
    name, companyType: 'Product-based', visitDate: '2025-08-10', placementYear: '2025-26',
    recruitmentStatus: 'In Progress', ...extra,
  });
export const link = (admin, company, role, extra = {}) =>
  post(admin, '/api/company-roles', { companyId: company._id, roleId: role._id, originalJobTitle: role.roleName, ...extra });
export const addOffer = (admin, student, company, role, extra = {}) =>
  post(admin, '/api/student-offers', {
    studentId: String(student._id), companyId: company._id, roleId: role._id,
    package: 10, selectionDate: '2025-09-01', verificationStatus: 'Verified', ...extra,
  });
export const addStudent = (department = CSE) => {
  counter += 1;
  return makeUser({ name: `Student ${counter}`, email: `s${counter}@college.edu`, department });
};
export const addResult = (admin, company, roleResults, extra = {}) =>
  post(admin, '/api/placement-results', {
    companyId: company._id, totalRegistered: 150, totalParticipated: 120,
    totalSelected: roleResults.reduce((n, r) => n + r.selectedCount, 0), roleResults, ...extra,
  });
export async function publish(admin, result) {
  await admin.put(`/api/placement-results/${result._id}/verify`).expect(200);
  await admin.put(`/api/placement-results/${result._id}/publish`).expect(200);
}
export const PDF = Buffer.from('%PDF-1.4\n% a small test file\n%%EOF');
export const upload = (agent, kind, { data = PDF, fileName = 'My file.pdf', title } = {}) =>
  agent.post('/api/documents').query({ kind, fileName, ...(title && { title }) }).set('Content-Type', 'application/octet-stream').send(data);
/** The files and semester results every student needs before applying. */
export const uploadRequired = async (agent) => { for (const kind of ['resume', 'tenth', 'twelfth', 'btech']) await upload(agent, kind).expect(201); await agent.put('/api/marks/mine/semesters').send({ currentSemester: 1, semesters: [] }).expect(200); };
export const getJson = async (agent, path) => (await agent.get(path).expect(200)).body;
