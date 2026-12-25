import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { serveSite } from '../middleware/site.js';

describe('hosting the pages with the API', () => {
  it('leaves API addresses, missing files and writes to the API', async () => {
    const app = express();
    serveSite(app);
    app.use((req, res) => res.status(404).json({ message: 'none' }));
    for (const path of ['/api', '/api/nope', '/assets/missing.js', '/.env', '/../backend/.env']) expect((await request(app).get(path)).body).toEqual({ message: 'none' });
    expect((await request(app).post('/marks')).status).toBe(404);
  });
});
