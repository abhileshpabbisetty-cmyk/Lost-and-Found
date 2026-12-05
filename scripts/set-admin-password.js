'use strict';

const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const db = require('../src/config/db');
const userRepository = require('../src/repositories/userRepository');

function generatePassword() {

  return crypto.randomBytes(18).toString('base64url');
}

async function main() {
  const email = process.env.ADMIN_EMAIL || process.argv[2];
  if (!email) {
    console.error('Set ADMIN_EMAIL (or pass the email as the first argument).');
    process.exit(1);
  }

  const generated = !process.env.ADMIN_PASSWORD;
  const password = process.env.ADMIN_PASSWORD || generatePassword();

  if (password.length < 10) {
    console.error('Choose a password of at least 10 characters.');
    process.exit(1);
  }

  const row = await userRepository.findByEmail(email);
  if (!row) {
    console.error(`No account found for ${email}.`);
    await db.close();
    process.exit(1);
  }

  const passwordHash = await bcrypt.hash(password, 10);
  await userRepository.setPassword(row.id, passwordHash);

  console.log(`Password updated for ${email}. Every existing token is now invalid.`);
  if (generated) console.log(`New password: ${password}`);
  console.log('Store it somewhere safe now; it is not recoverable.');

  await db.close();
}

main().catch(async (err) => {
  console.error('[admin:password] failed:', err.message);
  await db.close().catch(() => {});
  process.exit(1);
});
