import { loadEnvFile } from 'node:process';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import { Application } from '../src/models/application.js';
import { User } from '../src/models/user.js';

async function assignLegacyApplications() {
  const email = process.argv[2]?.trim().toLowerCase();
  if (!email || process.argv.length !== 3) {
    throw new Error('Usage: node server/scripts/assign-legacy-applications.js account@example.com');
  }

  try {
    loadEnvFile(fileURLToPath(new URL('../.env', import.meta.url)));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }

  const mongoUri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/roletrack';
  await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 5000 });

  const owner = await User.findOne({ email }).select('_id').lean();
  if (!owner) throw new Error(`Create the ${email} account before assigning applications.`);

  const result = await Application.updateMany(
    { ownerId: null },
    { $set: { ownerId: owner._id } },
    { timestamps: false },
  );
  console.log(`Assigned ${result.modifiedCount} legacy applications to ${email}.`);
}

try {
  await assignLegacyApplications();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
