'use strict';

/**
 * Sets a new password for an account and invalidates every existing token for
 * it. Use this against a deployed database instead of shipping a known
 * password in the seed file.
 *
 *   ADMIN_EMAIL=admin@saiuniversity.edu ADMIN_PASSWORD='...' npm run admin:password
 *
 * If ADMIN_PASSWORD is omitted a strong one is generated and printed once.
 */

const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const db = require('../src/config/db');
const userRepository = require('../src/repositories/userRepository');

function generatePassword() {
  // Base64url of 18 random bytes: long, printable, no shell-hostile characters.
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
