/*
  Shared setup for the test tracks.
  Two servers run on one throwaway database (matinee_test):
  - `base`: relaxed rate limits, so the other tracks can hammer endpoints
  - `strictBase`: the real production limits, used by the rate-limit track
*/
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret';
process.env.MONGO_URI = process.env.TEST_MONGO_URI || 'mongodb://127.0.0.1:27017/matinee_test';

import mongoose from 'mongoose';
import { createApp, LIMITS } from '../server.js';
import { connect } from '../lib/db.js';
import { ensureAdmin, seedDemo } from '../seed.js';

export async function setup() {
  await connect();
  await mongoose.connection.db.dropDatabase();
  await Promise.all(mongoose.modelNames().map((m) => mongoose.model(m).syncIndexes()));
  await ensureAdmin();
  await seedDemo();

  const relaxed = createApp({ limits: { login: 100_000, register: 100_000, booking: 100_000, api: 1_000_000 } }).listen(0);
  const strict = createApp({ limits: LIMITS }).listen(0);
  const base = `http://127.0.0.1:${relaxed.address().port}/api`;
  const strictBase = `http://127.0.0.1:${strict.address().port}/api`;

  async function call(method, path, { body, token, raw, headers = {}, base: b = base } = {}) {
    const res = await fetch(b + path, {
      method,
      headers: {
        ...(body !== undefined || raw !== undefined ? { 'content-type': 'application/json' } : {}),
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        ...headers,
      },
      body: raw ?? (body !== undefined ? JSON.stringify(body) : undefined),
    });
    const text = await res.text();
    let data = null;
    try {
      data = JSON.parse(text);
    } catch {}
    return { status: res.status, data, text, headers: res.headers };
  }

  let n = 0;
  // a fresh moviegoer for a track, so tracks never depend on each other
  async function newUser(label = 'user') {
    n++;
    const email = `${label}${n}.${Date.now()}@test.in`;
    const r = await call('POST', '/auth/register', { body: { name: `Test ${label} ${n}`, email, password: 'secret123' } });
    return { token: r.data.token, id: r.data.user._id, email, password: 'secret123' };
  }
  const login = async (email, password) => (await call('POST', '/auth/login', { body: { email, password } })).data?.token;
  const adminToken = await login('admin@matinee.in', 'admin12345');

  const close = async () => {
    relaxed.close();
    strict.close();
    await mongoose.connection.db.dropDatabase();
    await mongoose.disconnect();
  };
  return { base, strictBase, call, newUser, login, adminToken, close, mongoose };
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
