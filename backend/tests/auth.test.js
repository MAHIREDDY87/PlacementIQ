import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { AuditLog, User } from '../models/index.js';
import { PASSWORD, app, addSeason, inCollege, signIn, useApp } from './helpers.js';

const ctx = useApp();
const registration = {
  name: 'New Student', email: 'new@college.edu', password: PASSWORD, confirmPassword: PASSWORD,
  collegeName: 'Example Institute of Technology', department: 'Civil Engineering', graduationYear: 2027,
};

describe('sessions', () => {
  it('signs in an admin and a student with their own roles, without exposing the hash', async () => {
    for (const [email, role] of [['admin@college.edu', 'admin'], ['student@college.edu', 'student']]) {
      const res = await request(app).post('/api/auth/login').send({ email, password: PASSWORD }).expect(200);
      expect(res.body.user.role).toBe(role);
      expect(JSON.stringify(res.body)).not.toMatch(/password|token|\$2b/i);
      expect(res.headers['set-cookie'][0]).toMatch(/HttpOnly/);
    }
  });

  it('gives the same answer for a wrong password and an unknown email', async () => {
    const wrong = await request(app).post('/api/auth/login').send({ email: 'admin@college.edu', password: 'nope' }).expect(401);
    const unknown = await request(app).post('/api/auth/login').send({ email: 'ghost@college.edu', password: 'nope' }).expect(401);
    expect(wrong.body).toEqual(unknown.body);
  });

  it('ends existing sessions when an account is deactivated', async () => {
    await ctx.student.get('/api/auth/me').expect(200);
    await ctx.admin.put(`/api/admin/users/${ctx.studentUser._id}`).send({ isActive: false }).expect(200);
    await ctx.student.get('/api/auth/me').expect(401);
    await request(app).post('/api/auth/login').send({ email: 'student@college.edu', password: PASSWORD }).expect(403);
  });

  it('ends other sessions on password change but keeps the current one', async () => {
    const other = await signIn('student@college.edu');
    await ctx.student.put('/api/auth/password').send({ currentPassword: PASSWORD, newPassword: 'Another1pass' }).expect(204);
    await ctx.student.get('/api/auth/me').expect(200);
    await other.get('/api/auth/me').expect(401);
  });
});

describe('registration', () => {
  it('always creates a student, even if the client asks for admin', async () => {
    const res = await request(app).post('/api/auth/register').send({ ...registration, role: 'admin' }).expect(201);
    expect(res.body.user).toMatchObject({ role: 'student', isPlatformAdmin: false, college: { name: 'Example College' } });
  });

  it('refuses other domains, weak passwords, mismatches and duplicates', async () => {
    const attempt = (change) => request(app).post('/api/auth/register').send({ ...registration, ...change });
    await attempt({ email: 'x@gmail.com' }).expect(400);
    await attempt({ email: 'x@college.edu.evil.com' }).expect(400);
    await attempt({ password: 'short1', confirmPassword: 'short1' }).expect(400);
    await attempt({ confirmPassword: 'Different1' }).expect(400);
    await attempt({ collegeName: '  ' }).expect(400);
    await attempt({ email: 'STUDENT@college.edu' }).expect(409);
  });

  it('accepts every college under a shared ending, but not lookalikes', async () => {
    await ctx.admin.put('/api/admin/settings').send({ allowedEmailDomains: ['ac.in', 'edu'] }).expect(200);
    const attempt = (email) => request(app).post('/api/auth/register').send({ ...registration, email });
    await attempt('a@iitx.ac.in').expect(201);
    await attempt('b@cse.nitx.ac.in').expect(201);
    await attempt('c@college.edu').expect(201);
    await attempt('d@fakeac.in').expect(400);
    await attempt('e@ac.in.evil.com').expect(400);
    await attempt('f@gmail.com').expect(400);
  });

  it('follows the domains saved by an admin', async () => {
    await ctx.admin.put('/api/admin/settings').send({ allowedEmailDomains: ['iit.example'] }).expect(200);
    await request(app).post('/api/auth/register').send(registration).expect(400);
    await request(app).post('/api/auth/register').send({ ...registration, email: 'a@iit.example' }).expect(201);
    await ctx.admin.put('/api/admin/settings').send({ allowedEmailDomains: [] }).expect(200);
    await request(app).post('/api/auth/register').send({ ...registration, email: 'b@iit.example' }).expect(403);
  });
});

describe('authorization', () => {
  const id = 'a'.repeat(24);
  const adminOnly = [
    ['get', '/api/admin/users'], ['post', '/api/admin/users'], ['put', `/api/admin/users/${id}`], ['delete', `/api/admin/users/${id}`],
    ['get', '/api/admin/submissions'], ['put', `/api/admin/submissions/${id}/review`],
    ['get', '/api/admin/audit-logs'], ['get', '/api/admin/settings'], ['put', '/api/admin/settings'],
    ['post', '/api/companies'], ['put', `/api/companies/${id}`], ['delete', `/api/companies/${id}`],
    ['post', '/api/roles'], ['put', `/api/roles/${id}`], ['delete', `/api/roles/${id}`],
    ['post', '/api/company-roles'], ['put', `/api/company-roles/${id}`], ['delete', `/api/company-roles/${id}`],
    ['put', `/api/recruitment/${id}/status`],
    ['post', '/api/seasons'], ['put', `/api/seasons/${id}`], ['delete', `/api/seasons/${id}`],
    ['post', '/api/placement-results'], ['put', `/api/placement-results/${id}`], ['put', `/api/placement-results/${id}/verify`],
    ['put', `/api/placement-results/${id}/publish`], ['put', `/api/placement-results/${id}/unpublish`],
    ['get', '/api/student-offers'], ['post', '/api/student-offers'], ['put', `/api/student-offers/${id}`], ['delete', `/api/student-offers/${id}`],
    ['get', '/api/exports/offers'], ['post', '/api/companies/import'],
    ['get', '/api/colleges'], ['post', '/api/colleges'], ['put', '/api/colleges/open'], ['put', `/api/colleges/${id}`],
  ];
  it.each(adminOnly)('blocks a student from %s %s', async (method, path) => {
    await ctx.student[method](path).send(method === 'get' ? undefined : {}).expect(403);
  });

  it('requires sign-in for data', async () => {
    for (const path of ['companies', 'roles', 'analytics/dashboard', 'exports/companies', 'placement-results']) {
      await request(app).get(`/api/${path}`).expect(401);
    }
  });

  it('rejects writes from unknown origins and MongoDB operators in input', async () => {
    await ctx.admin.post('/api/roles').set('Origin', 'https://evil.example').send({ roleName: 'X', category: 'X' }).expect(403);
    await request(app).post('/api/auth/login').send({ email: { $ne: null }, password: { $ne: null } }).expect(400);
    await ctx.student.get('/api/companies?search[$ne]=x').expect(400);
  });
});

describe('user management', () => {
  it('protects the acting admin and never logs passwords', async () => {
    const me = await User.findOne({ email: 'admin@college.edu' });
    await ctx.admin.put(`/api/admin/users/${me._id}`).send({ role: 'student' }).expect(400);
    await ctx.admin.delete(`/api/admin/users/${me._id}`).expect(400);
    await ctx.admin.put(`/api/admin/users/${ctx.studentUser._id}`).send({ password: 'Reset1234' }).expect(200);
    expect(JSON.stringify(await inCollege(() => AuditLog.find().lean()))).not.toMatch(/\$2b|Reset1234/);
  });

  it('lets a student submit and only an admin review', async () => {
    const { body } = await ctx.student.post('/api/submissions').send({ companyName: 'Acme', description: 'They are visiting in May' }).expect(201);
    await ctx.admin.put(`/api/admin/submissions/${body._id}/review`).send({ status: 'Approved' }).expect(200);
    await ctx.admin.put(`/api/admin/submissions/${body._id}/review`).send({ status: 'Rejected' }).expect(409);
    const mine = await ctx.student.get('/api/submissions/mine').expect(200);
    expect(mine.body.items[0].status).toBe('Approved');
  });

  it('keeps one active season', async () => {
    const first = await addSeason(ctx.admin, '2024-25');
    const second = await addSeason(ctx.admin, '2025-26');
    await ctx.admin.put(`/api/seasons/${first._id}`).send({ isActive: true }).expect(200);
    await ctx.admin.put(`/api/seasons/${second._id}`).send({ isActive: true }).expect(200);
    const { body } = await ctx.student.get('/api/seasons').expect(200);
    expect(body.items.filter((s) => s.isActive).map((s) => s.name)).toEqual(['2025-26']);
  });
});
