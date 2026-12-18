/**
 * Creates (or resets the password of) an admin account. There is no public sign-up.
 *   npm run create-admin
 * Prompts for email, name and password. For non-interactive setups you can instead set
 * ADMIN_SEED_EMAIL, ADMIN_SEED_NAME and ADMIN_SEED_PASSWORD for one run, then remove them.
 * New accounts are Owners. Add --role=admin, --role=manager or --role=staff for another role.
 * Day to day, add team members from the admin panel instead: Team and roles.
 */
import './_env';
import readline from 'node:readline';
import { Writable } from 'node:stream';
import mongoose from 'mongoose';
import { connectDB } from '../src/lib/server/db';
import { Admin, Session } from '../src/lib/server/models';
import { hashPassword, passwordProblem } from '../src/lib/server/auth';
import { isRole } from '../src/lib/shared/roles';

function ask(question: string, hidden = false): Promise<string> {
  let muted = false;
  const output = new Writable({ write(chunk, enc, cb) { if (!muted) process.stdout.write(chunk, enc); cb(); } });
  const rl = readline.createInterface({ input: process.stdin, output, terminal: true });
  return new Promise((resolve) => {
    rl.question(question, (answer) => { rl.close(); if (hidden) process.stdout.write('\n'); resolve(answer.trim()); });
    muted = hidden;
  });
}

async function main() {
  const roleArg = process.argv.find((a) => a.startsWith('--role='))?.slice(7);
  const role = process.argv.includes('--staff') ? 'staff' : roleArg ?? 'owner';
  if (!isRole(role)) throw new Error('Role must be owner, admin, manager or staff.');
  let email = process.env.ADMIN_SEED_EMAIL ?? '';
  let name = process.env.ADMIN_SEED_NAME ?? '';
  let password = process.env.ADMIN_SEED_PASSWORD ?? '';
  const interactive = !email || !password;
  if (interactive) {
    if (!process.stdin.isTTY) throw new Error('Run this in a terminal, or set ADMIN_SEED_EMAIL and ADMIN_SEED_PASSWORD.');
    email = email || (await ask('Admin email: '));
    name = name || (await ask('Name: '));
    password = await ask('Password (hidden): ', true);
    const again = await ask('Repeat password: ', true);
    if (password !== again) throw new Error('The passwords do not match.');
  }
  email = email.toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('That email address is not valid.');
  const problem = passwordProblem(password);
  if (problem) throw new Error(problem);

  await connectDB();
  const passwordHash = await hashPassword(password);
  const existing = await Admin.findOne({ email });
  if (existing) {
    existing.passwordHash = passwordHash;
    existing.passwordChangedAt = new Date();
    existing.active = true;
    if (name) existing.name = name;
    await existing.save();
    await Session.deleteMany({ admin: existing._id });
    console.log(`Password reset for ${email}. Existing sessions were signed out.`);
  } else {
    await Admin.create({ email, name: name || email.split('@')[0], passwordHash, role, passwordChangedAt: new Date() });
    console.log(`Created ${role} account for ${email}. Sign in at /admin/login.`);
  }
  if (!interactive) console.log('Remove ADMIN_SEED_PASSWORD from your environment now.');
  await mongoose.disconnect();
}

main().catch(async (err) => {
  console.error('Could not create the admin:', err.message);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
