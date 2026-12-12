import assert from 'node:assert/strict';
import { once } from 'node:events';
import { after, before, beforeEach, test } from 'node:test';
import { MongoMemoryServer } from 'mongodb-memory-server-core';
import mongoose from 'mongoose';
import { createApp } from '../src/app.js';
import { Application } from '../src/models/application.js';

let mongo;
let server;
let baseUrl;

before(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  server = createApp({ serveClient: false }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  baseUrl = `http://127.0.0.1:${server.address().port}/api`;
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

function request(path, { method = 'GET', body } = {}) {
  return fetch(`${baseUrl}${path}`, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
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
  await Application.create([
    { company: 'Maple Systems', role: 'C++ Intern', status: 'interview', location: 'Hyderabad' },
    { company: 'Field Labs', role: 'Designer', status: 'offer', location: 'Bengaluru' },
    { company: 'Cloud Graph', role: 'C++ Intern', status: 'applied', location: 'Pune' },
  ]);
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
  const [older, newer] = await Application.create([
    { company: 'Older', role: 'Intern' },
    { company: 'Newer', role: 'Intern' },
  ]);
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
  const original = await Application.create({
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
  const original = await Application.create({ company: 'Example Labs', role: 'Engineer' });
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
    headers: { 'Content-Type': 'application/json' },
    body: '{ bad json',
  });
  assert.equal(malformed.status, 400);
  assert.equal((await malformed.json()).message, 'Send a valid JSON request body.');

  const original = await Application.create({ company: 'Example Labs', role: 'Engineer' });
  const empty = await request(`/applications/${original.id}`, { method: 'PATCH', body: {} });
  assert.equal(empty.status, 400);
  assert.match((await empty.json()).errors.body, /at least one/);

  const missing = await request('/unknown');
  assert.equal(missing.status, 404);
  assert.equal((await missing.json()).message, 'API route not found.');
});
