import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { PasswordReset, User } from '../models/index.js';
import { outbox } from '../services/mailService.js';
import { PASSWORD, app, makeUser, useApp } from './helpers.js';

const ctx = useApp();
const EMAIL = 'student@college.edu';
const NEXT = 'New-passw0rd';
const forgot = (email = EMAIL) => request(app).post('/api/auth/forgot-password').send({ email });
const reset = (code, body = {}) => request(app).post('/api/auth/reset-password').send({ email: EMAIL, code, newPassword: NEXT, ...body });
const login = (password) => request(app).post('/api/auth/login').send({ email: EMAIL, password });
const lastCode = () => /\b\d{6}\b/.exec(outbox.at(-1).text)[0];
const other = (code) => String((Number(code) + 1) % 1e6).padStart(6, '0');
const age = (ms) => PasswordReset.collection.updateMany({}, [{ $set: { sentAt: { $subtract: ['$sentAt', ms] }, windowStart: { $subtract: ['$windowStart', ms] }, expiresAt: { $subtract: ['$expiresAt', ms] } } }]);

describe('a forgotten password', () => {
  beforeEach(() => { outbox.length = 0; });

  it('is replaced with an emailed code, which works once and signs out other devices', async () => {
    expect((await forgot('Student@College.edu').expect(200)).body).toEqual({ emailed: false });
    expect(outbox).toHaveLength(1);
    expect(outbox[0].to).toBe(EMAIL);
    const code = lastCode();
    expect(JSON.stringify(await PasswordReset.find().lean())).not.toContain(code);
    await reset(code, { newPassword: 'short' }).expect(400);
    await reset(code).expect(204);
    await ctx.student.get('/api/auth/me').expect(401);
    await login(PASSWORD).expect(401);
    await login(NEXT).expect(200);
    await reset(code, { newPassword: 'Another-pass1' }).expect(400);
  });

  it('says when there is no such account, also for deactivated and demo ones, and sends nothing', async () => {
    await makeUser({ name: 'Off', email: 'off@college.edu', isActive: false });
    await makeUser({ name: 'Demo', email: 'demo@college.edu', isDemo: true });
    for (const email of ['ghost@college.edu', 'off@college.edu', 'demo@college.edu']) expect((await forgot(email).expect(404)).body.message).toMatch(/no account/);
    expect(outbox).toHaveLength(0);
    const unknown = await reset('123456', { email: 'ghost@college.edu' }).expect(400);
    expect((await reset('123456').expect(400)).body).toEqual(unknown.body);
  });

  it('allows five tries, also when sent together, and ten minutes', async () => {
    await forgot();
    const code = lastCode();
    await Promise.all(Array.from({ length: 8 }, () => reset(other(code)).expect(400)));
    await reset(code).expect(400);
    await age(61e3);
    await forgot();
    await age(10 * 60e3 + 1000);
    await reset(lastCode()).expect(400);
    await login(PASSWORD).expect(200);
  });

  it('sends one email a minute and five an hour, and only the newest code works', async () => {
    await Promise.all([forgot(), forgot(), forgot()]);
    expect(outbox).toHaveLength(1);
    const first = lastCode();
    for (let i = 0; i < 6; i += 1) { await age(61e3); await forgot().expect(i < 4 ? 200 : 429); }
    expect(outbox).toHaveLength(5);
    if (first !== lastCode()) await reset(first).expect(400);
    await age(60 * 60e3);
    await forgot();
    expect(outbox).toHaveLength(6);
    await reset(lastCode()).expect(204);
    expect(await User.countDocuments()).toBe(2);
  });

  it('says when the email could not be sent, and can be tried again at once', async () => {
    outbox.isBroken = true;
    try { await forgot().expect(502); } finally { delete outbox.isBroken; }
    await forgot().expect(200);
    await reset(lastCode()).expect(204);
  });

  it('refuses codes and emails that are not plain text', async () => {
    await reset({ $ne: null }).expect(400);
    await reset('12345').expect(400);
    await request(app).post('/api/auth/forgot-password').send({ email: { $gt: '' } }).expect(400);
  });
});
