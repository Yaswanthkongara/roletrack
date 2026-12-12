import assert from 'node:assert/strict';
import { once } from 'node:events';
import { after, before, beforeEach, test } from 'node:test';
import { MongoMemoryServer } from 'mongodb-memory-server-core';
import mongoose from 'mongoose';
import { createApp } from '../src/app.js';
import { Application } from '../src/models/application.js';
import { Session } from '../src/models/session.js';
import { User } from '../src/models/user.js';

let mongo;
let server;
let baseUrl;
let owner;
let ownerCookie;

const examplePassword = 'Dress for the weather!';

before(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  server = createApp({ serveClient: false, secureCookies: false }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  baseUrl = `http://127.0.0.1:${server.address().port}/api`;
  const signup = await request('/auth/signup', {
    method: 'POST',
    body: { name: 'Test Owner', email: 'owner@example.test', password: examplePassword },
  });
  assert.equal(signup.status, 201);
  owner = (await signup.json()).user;
  ownerCookie = getCookie(signup);
});

beforeEach(async () => {
  await Application.deleteMany();
});

after(async () => {
  if (server) await new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  });
  await mongoose.disconnect();
  if (mongo) await mongo.stop();
});

function request(path, { method = 'GET', body, cookie = ownerCookie, headers } = {}) {
  return fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...(cookie ? { Cookie: cookie } : {}),
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

function getCookie(response) {
  return response.headers.get('set-cookie').split(';', 1)[0];
}

function createApplication(values) {
  return Application.create({ ...values, ownerId: owner.id });
}

test('reports a healthy database connection and an empty tracker', async () => {
  const health = await request('/health');
  assert.equal(health.status, 200);
  assert.deepEqual(await health.json(), { status: 'ok' });

  const response = await request('/applications');
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    applications: [],
    summary: { total: 0, saved: 0, applied: 0, interview: 0, offer: 0, rejected: 0 },
  });
});

test('creates an application, applies defaults, and persists it in MongoDB', async () => {
  const response = await request('/applications', {
    method: 'POST',
    body: { company: '  Example Labs  ', role: '  Software Intern  ' },
  });

  assert.equal(response.status, 201);
  const { application } = await response.json();
  assert.equal(application.company, 'Example Labs');
  assert.equal(application.role, 'Software Intern');
  assert.equal(application.status, 'saved');
  assert.equal(application.appliedDate, '');
  assert.equal(application.workMode, '');
  assert.ok(Date.parse(application.createdAt));
  assert.equal(application.updatedAt, application.createdAt);

  const stored = await Application.findById(application._id).lean();
  assert.equal(stored.company, 'Example Labs');
  const listing = await request('/applications');
  assert.deepEqual((await listing.json()).applications, [application]);
});

test('filters by keyword and status and keeps the summary global', async () => {
  await Promise.all([
    { company: 'Maple Systems', role: 'C++ Intern', status: 'interview', location: 'Hyderabad' },
    { company: 'Field Labs', role: 'Designer', status: 'offer', location: 'Bengaluru' },
    { company: 'Cloud Graph', role: 'C++ Intern', status: 'applied', location: 'Pune' },
  ].map(createApplication));
  const response = await request('/applications?q=C%2B%2B&status=interview');
  assert.equal(response.status, 200);
  const { applications, summary } = await response.json();
  assert.deepEqual(applications.map(({ company }) => company), ['Maple Systems']);
  assert.deepEqual(summary, { total: 3, saved: 0, applied: 1, interview: 1, offer: 1, rejected: 0 });

  const locationSearch = await request('/applications?q=hyderabad');
  assert.deepEqual((await locationSearch.json()).applications.map(({ company }) => company), ['Maple Systems']);

  const literalSearch = await request('/applications?q=.*');
  assert.deepEqual((await literalSearch.json()).applications, []);
});

test('sorts by creation date or last update', async () => {
  const [older, newer] = await Promise.all([
    { company: 'Older', role: 'Intern' },
    { company: 'Newer', role: 'Intern' },
  ].map(createApplication));
  await Application.collection.bulkWrite([
    {
      updateOne: {
        filter: { _id: older._id },
        update: { $set: { createdAt: new Date('2025-01-01'), updatedAt: new Date('2025-03-01') } },
      },
    },
    {
      updateOne: {
        filter: { _id: newer._id },
        update: { $set: { createdAt: new Date('2025-02-01'), updatedAt: new Date('2025-02-01') } },
      },
    },
  ]);

  const query = (sort) => request(`/applications?sort=${sort}`).then((response) => response.json());
  const companies = ({ applications }) => applications.map(({ company }) => company);
  assert.deepEqual(companies(await query('newest')), ['Newer', 'Older']);
  assert.deepEqual(companies(await query('oldest')), ['Older', 'Newer']);
  assert.deepEqual(companies(await query('updated')), ['Older', 'Newer']);
});

test('partially edits an application while preserving fields omitted from the request', async () => {
  const original = await createApplication({
    company: 'Example Labs', role: 'Engineer', location: 'Remote', notes: 'Send portfolio.',
  });
  const response = await request(`/applications/${original.id}`, {
    method: 'PATCH',
    body: { status: 'interview', notes: '', appliedDate: '2024-02-29', workMode: 'Remote' },
  });

  assert.equal(response.status, 200);
  const { application } = await response.json();
  assert.equal(application._id, original.id);
  assert.equal(application.company, 'Example Labs');
  assert.equal(application.role, 'Engineer');
  assert.equal(application.location, 'Remote');
  assert.equal(application.notes, '');
  assert.equal(application.appliedDate, '2024-02-29');
  assert.equal(application.workMode, 'Remote');
  assert.equal(application.status, 'interview');
  assert.equal((await Application.findById(original.id)).status, 'interview');
});

test('deletes an application and returns 404 for a well-formed missing ID', async () => {
  const original = await createApplication({ company: 'Example Labs', role: 'Engineer' });
  const path = `/applications/${original.id}`;

  const deletion = await request(path, { method: 'DELETE' });
  assert.equal(deletion.status, 204);
  assert.equal(await deletion.text(), '');
  assert.equal(await Application.findById(original.id), null);

  const missingDelete = await request(path, { method: 'DELETE' });
  assert.equal(missingDelete.status, 404);
  assert.deepEqual(await missingDelete.json(), { message: 'Application not found.' });

  const missingEdit = await request(path, { method: 'PATCH', body: { status: 'interview' } });
  assert.equal(missingEdit.status, 404);
});

test('rejects invalid fields and filters without changing the database', async () => {
  const response = await request('/applications', {
    method: 'POST',
    body: {
      company: ' ', role: { title: 'Engineer' }, status: 'hired', workMode: 'Office',
      appliedDate: '2026-02-29', jobUrl: 'file:///test', notes: 'n'.repeat(2001),
    },
  });
  assert.equal(response.status, 400);
  const { errors } = await response.json();
  assert.deepEqual(Object.keys(errors).sort(), [
    'appliedDate', 'company', 'jobUrl', 'notes', 'role', 'status', 'workMode',
  ]);
  assert.equal(await Application.countDocuments(), 0);

  const filters = await request('/applications?status=hired&sort=unknown&q=a&q=b');
  assert.equal(filters.status, 400);
  assert.deepEqual(Object.keys((await filters.json()).errors).sort(), ['q', 'sort', 'status']);

  const invalidId = await request('/applications/invalid', { method: 'DELETE' });
  assert.equal(invalidId.status, 400);
});

test('handles malformed JSON, empty updates, and unknown API paths', async () => {
  const malformed = await fetch(`${baseUrl}/applications`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
    body: '{ bad json',
  });
  assert.equal(malformed.status, 400);
  assert.equal((await malformed.json()).message, 'Send a valid JSON request body.');

  const original = await createApplication({ company: 'Example Labs', role: 'Engineer' });
  const empty = await request(`/applications/${original.id}`, { method: 'PATCH', body: {} });
  assert.equal(empty.status, 400);
  assert.match((await empty.json()).errors.body, /at least one/);

  const missing = await request('/unknown');
  assert.equal(missing.status, 404);
  assert.equal((await missing.json()).message, 'API route not found.');
});

test('creates an account with normalized details, verifies credentials, and revokes sessions', async () => {
  const details = {
    name: '  Sample Person  ', email: '  PERSON@EXAMPLE.TEST  ', password: examplePassword,
  };
  const signup = await request('/auth/signup', { method: 'POST', body: details, cookie: null });
  assert.equal(signup.status, 201);
  assert.match(signup.headers.get('set-cookie'), /HttpOnly/);
  assert.match(signup.headers.get('set-cookie'), /SameSite=Strict/);
  const signupCookie = getCookie(signup);
  const { user } = await signup.json();
  assert.deepEqual(user, { id: user.id, name: 'Sample Person', email: 'person@example.test' });

  const storedUser = await User.findById(user.id).select('+passwordHash').lean();
  assert.match(storedUser.passwordHash, /^[a-f0-9]{32}:[a-f0-9]{128}$/);
  assert.equal(storedUser.passwordHash.includes(examplePassword), false);
  const storedSession = await Session.findOne({ userId: user.id }).lean();
  assert.match(storedSession.tokenHash, /^[a-f0-9]{64}$/);
  assert.notEqual(storedSession.tokenHash, signupCookie.split('=')[1]);
  assert.ok(storedSession.expiresAt > new Date());

  const duplicate = await request('/auth/signup', { method: 'POST', body: details, cookie: null });
  assert.equal(duplicate.status, 409);
  assert.ok((await duplicate.json()).errors.email);

  const invalid = await request('/auth/signin', {
    method: 'POST', body: { ...details, password: 'Wrong password here!' }, cookie: null,
  });
  assert.equal(invalid.status, 401);
  const unknown = await request('/auth/signin', {
    method: 'POST', body: { ...details, email: 'unknown@example.test' }, cookie: null,
  });
  assert.equal(unknown.status, 401);
  assert.deepEqual(await invalid.json(), await unknown.json());

  const signin = await request('/auth/signin', { method: 'POST', body: details, cookie: signupCookie });
  assert.equal(signin.status, 200);
  assert.deepEqual(await signin.json(), { user });
  const signedInCookie = getCookie(signin);
  assert.notEqual(signedInCookie, signupCookie);

  const oldSession = await request('/auth/session', { cookie: signupCookie });
  assert.deepEqual(await oldSession.json(), { user: null });
  const currentSession = await request('/auth/session', { cookie: signedInCookie });
  assert.deepEqual(await currentSession.json(), { user });
  const signout = await request('/auth/signout', { method: 'POST', cookie: signedInCookie });
  assert.equal(signout.status, 204);
  assert.equal(await Session.countDocuments({ userId: user.id }), 0);
  const afterSignout = await request('/auth/session', { cookie: signedInCookie });
  assert.deepEqual(await afterSignout.json(), { user: null });
});

test('rejects expired cookies and protects board requests for signed-out visitors', async () => {
  const signup = await request('/auth/signup', {
    method: 'POST',
    body: { name: 'Expired User', email: 'expired@example.test', password: examplePassword },
    cookie: null,
  });
  assert.equal(signup.status, 201);
  const { user } = await signup.json();
  const expiredCookie = getCookie(signup);
  await Session.updateOne({ userId: user.id }, { expiresAt: new Date(Date.now() - 5000) });
  const expiredSession = await request('/auth/session', { cookie: expiredCookie });
  assert.deepEqual(await expiredSession.json(), { user: null });

  const signedOutList = await request('/applications', { cookie: null });
  assert.equal(signedOutList.status, 401);
  const signedOutPost = await request('/applications', {
    method: 'POST', body: { company: 'Example Labs', role: 'Intern' }, cookie: expiredCookie,
  });
  assert.equal(signedOutPost.status, 401);
  const appPath = `/applications/${new mongoose.Types.ObjectId()}`;
  for (const method of ['PATCH', 'DELETE']) {
    const response = await request(appPath, { method, cookie: null });
    assert.equal(response.status, 401);
  }
});

test('scopes list, counts, creation, edits, and deletes to the authenticated account', async () => {
  const owned = await createApplication({ company: 'Owner Labs', role: 'Intern', status: 'interview' });
  await Application.collection.insertOne({ company: 'Legacy Labs', role: 'Intern', status: 'offer' });
  const secondSignup = await request('/auth/signup', {
    method: 'POST',
    body: { name: 'Second User', email: 'second@example.test', password: examplePassword },
    cookie: null,
  });
  assert.equal(secondSignup.status, 201);
  const secondCookie = getCookie(secondSignup);
  const { user: secondUser } = await secondSignup.json();
  const empty = await request('/applications', { cookie: secondCookie });
  const emptyBoard = await empty.json();
  assert.deepEqual(emptyBoard.applications, []);
  assert.equal(emptyBoard.summary.total, 0);

  const secondCreate = await request('/applications', {
    method: 'POST', cookie: secondCookie,
    body: { company: 'Second Labs', role: 'Intern', status: 'saved', ownerId: owner.id },
  });
  assert.equal(secondCreate.status, 201);
  const { application: secondApplication } = await secondCreate.json();
  assert.equal(Object.hasOwn(secondApplication, 'ownerId'), false);
  const saved = await Application.findById(secondApplication._id).select('+ownerId');
  assert.equal(String(saved.ownerId), secondUser.id);

  const filtered = await request('/applications?q=Second', { cookie: ownerCookie });
  const firstBoard = await filtered.json();
  assert.deepEqual(firstBoard.applications, []);
  assert.equal(firstBoard.summary.total, 1);
  assert.equal(firstBoard.summary.interview, 1);
  const secondList = await request('/applications', { cookie: secondCookie });
  assert.deepEqual((await secondList.json()).applications, [secondApplication]);

  const foreignPath = `/applications/${owned.id}`;
  const edit = await request(foreignPath, {
    method: 'PATCH', body: { status: 'offer' }, cookie: secondCookie,
  });
  assert.equal(edit.status, 404);
  const remove = await request(foreignPath, { method: 'DELETE', cookie: secondCookie });
  assert.equal(remove.status, 404);
  assert.equal((await Application.findById(owned.id)).status, 'interview');
});

test('validates credential input, rejects cross-origin writes, and limits credential attempts', async () => {
  const invalid = await request('/auth/signup', {
    method: 'POST', body: { name: ' ', email: 'bad', password: 'short' }, cookie: null,
  });
  assert.equal(invalid.status, 400);
  assert.deepEqual(Object.keys((await invalid.json()).errors).sort(), ['email', 'name', 'password']);

  const crossOrigin = await request('/auth/signout', {
    method: 'POST', headers: { Origin: 'https://different.example.test' },
  });
  assert.equal(crossOrigin.status, 403);
  const wrongType = await fetch(`${baseUrl}/auth/signin`, { method: 'POST', body: 'email@example.test' });
  assert.equal(wrongType.status, 415);

  let limited;
  for (let index = 0; index <= 20; index += 1) {
    const response = await request('/auth/signin', { method: 'POST', body: {}, cookie: null });
    await response.json();
    if (response.status === 429) {
      limited = response;
      break;
    }
    assert.equal(response.status, 400);
  }
  assert.equal(limited?.status, 429);
  assert.ok(Number(limited.headers.get('retry-after')) > 0);
});

test('sets a host-only Secure cookie for the HTTPS deployment origin', async () => {
  const secureServer = createApp({ serveClient: false, secureCookies: true }).listen(0, '127.0.0.1');
  try {
    await once(secureServer, 'listening');
    const host = `127.0.0.1:${secureServer.address().port}`;
    const endpoint = `http://${host}/api/auth/signup`;
    const body = JSON.stringify({
      name: 'Secure User', email: 'secure@example.test', password: examplePassword,
    });
    const insecure = await fetch(endpoint, {
      method: 'POST', body, headers: { Origin: `http://${host}`, 'Content-Type': 'application/json' },
    });
    assert.equal(insecure.status, 403);
    await insecure.json();

    // Express sees HTTP when a reverse proxy terminates TLS and keeps the public host header.
    const secure = await fetch(endpoint, {
      method: 'POST', body, headers: { Origin: `https://${host}`, 'Content-Type': 'application/json' },
    });
    assert.equal(secure.status, 201);
    await secure.json();
    const cookie = secure.headers.get('set-cookie');
    assert.match(cookie, /^__Host-roletrack_session=/);
    assert.match(cookie, /Path=\//);
    assert.match(cookie, /; Secure/);
    assert.doesNotMatch(cookie, /Domain=/i);
  } finally {
    await new Promise((resolve, reject) => secureServer.close((error) => error ? reject(error) : resolve()));
  }
});
