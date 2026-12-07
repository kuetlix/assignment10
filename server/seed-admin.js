// Creates (or replaces) one administrator: `npm run seed-admin`
// The email and password come from ADMIN_EMAIL and ADMIN_PASSWORD in
// server/.env. This script is the only way to get an admin account:
// the API itself never creates one.
import mongoose from 'mongoose';
import { User } from './models/User.js';
import { hashPassword, passwordProblem } from './passwords.js';

const MONGODB_URI =
  process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/readinglist';
const ADMIN_EMAIL = process.env.ADMIN_EMAIL;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;

if (!ADMIN_EMAIL || !ADMIN_PASSWORD) {
  console.error(
    'ADMIN_EMAIL and ADMIN_PASSWORD must be set in server/.env (see server/.env.example).',
  );
  process.exit(1);
}

const problem = passwordProblem(ADMIN_PASSWORD);
if (problem) {
  console.error(`ADMIN_PASSWORD is not valid: ${problem}`);
  process.exit(1);
}

async function seedAdmin() {
  await mongoose.connect(MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
  await User.init();

  const email = ADMIN_EMAIL.trim().toLowerCase();
  const passwordHash = await hashPassword(ADMIN_PASSWORD);

  // Replace: an existing account with this email becomes the admin with the
  // new password; otherwise a new one is created (upsert). runValidators
  // applies the schema rules (email format, role) to the update as well.
  const admin = await User.findOneAndUpdate(
    { email },
    { email, passwordHash, role: 'admin' },
    { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true },
  );

  console.log(`Administrator ready: ${admin.email}`);
}

try {
  await seedAdmin();
} catch (error) {
  console.error('Creating the administrator failed:', error.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
