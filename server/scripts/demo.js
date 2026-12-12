import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server-core';
import { createApp } from '../src/app.js';
import { hashPassword } from '../src/auth/passwords.js';
import { Application } from '../src/models/application.js';
import { User } from '../src/models/user.js';

const demoEmail = 'demo@roletrack.test';
const demoPassword = 'RoleTrack-demo-2026!';

const sampleApplications = [
  {
    company: 'Northstar Studio', role: 'Frontend Developer Intern', status: 'interview',
    location: 'Bengaluru, India', workMode: 'Hybrid', appliedDate: '2026-12-09',
    notes: 'Prepare a short walkthrough of a React project before the first round.',
  },
  {
    company: 'Loomwork Labs', role: 'Full Stack Developer Intern', status: 'applied',
    location: 'Hyderabad, India', workMode: 'On-site', appliedDate: '2026-12-08',
    notes: 'Applied with a portfolio link. Follow up next week.',
  },
  {
    company: 'Paperplane Systems', role: 'Software Engineer Intern', status: 'saved',
    workMode: 'Remote', notes: 'Tailor the résumé to highlight Node.js and API work.',
  },
  {
    company: 'Evergreen Digital', role: 'Web Developer Intern', status: 'offer',
    location: 'Pune, India', workMode: 'Hybrid', appliedDate: '2026-12-05',
    notes: 'Review the start date and respond by Friday.',
  },
  {
    company: 'Harborline Tech', role: 'Backend Engineer Intern', status: 'applied',
    location: 'Chennai, India', workMode: 'Remote', appliedDate: '2026-12-04',
  },
  {
    company: 'Cinder Works', role: 'React Developer Intern', status: 'rejected',
    location: 'Mumbai, India', workMode: 'Hybrid', appliedDate: '2026-12-02',
    notes: 'Keep an eye out for the next internship cycle.',
  },
];

const port = Number(process.env.DEMO_PORT || 5000);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('DEMO_PORT must be between 1 and 65535.');
}

let mongo;
let server;

async function stop() {
  if (server?.listening) await new Promise((resolve) => server.close(resolve));
  await mongoose.disconnect();
  await mongo?.stop();
}

try {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri('roletrack_demo'));

  const user = await User.create({
    name: 'Demo',
    email: demoEmail,
    passwordHash: await hashPassword(demoPassword),
  });
  const seededAt = Date.now();
  await Application.insertMany(sampleApplications.map((application, index) => ({
    ...application,
    ownerId: user._id,
    createdAt: new Date(seededAt - index * 60_000),
  })));

  server = createApp({ serveClient: true, secureCookies: false }).listen(port, '127.0.0.1');
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  console.log(`RoleTrack demo is running at http://127.0.0.1:${port}`);
  console.log(`Sign in with ${demoEmail} and password ${demoPassword}`);
  console.log('Demo changes are discarded when the process stops.');

  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
} catch (error) {
  console.error(`Unable to start RoleTrack demo: ${error.message}`);
  process.exitCode = 1;
  await stop();
}
