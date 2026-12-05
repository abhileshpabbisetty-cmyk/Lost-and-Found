'use strict';

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const db = require('../src/config/db');
const userRepository = require('../src/repositories/userRepository');

const ACCOUNTS = [
  {
    key: 'admin',
    name: 'Portal Admin',
    email: 'admin@saiuniversity.edu',
    role: 'admin',
    department: 'School of Computing and Data Science',
  },
  {
    key: 'studentOne',
    name: 'Test Student One',
    email: 'student.one@saiuniversity.edu',
    role: 'user',
    department: 'B.Tech Computer Science',
  },
  {
    key: 'studentTwo',
    name: 'Test Student Two',
    email: 'student.two@saiuniversity.edu',
    role: 'user',
    department: 'B.Tech Computer Science',
  },
];

function generatePassword() {
  return crypto.randomBytes(9).toString('base64url');
}

async function main() {
  const baseUrl = process.env.BASE_URL || 'https://campus-lost-and-found-krgp.onrender.com';
  const results = [];

  for (const account of ACCOUNTS) {
    const password = process.env[`${account.key.toUpperCase()}_PASSWORD`] || generatePassword();
    const passwordHash = await bcrypt.hash(password, 10);

    const existing = await userRepository.findByEmail(account.email);
    let action;

    if (existing) {
      await userRepository.setPassword(existing.id, passwordHash);
      action = 'password reset';
    } else {
      await userRepository.create({
        name: account.name,
        email: account.email,
        passwordHash,
        role: account.role,
        department: account.department,
      });
      action = 'created';
    }

    results.push({ ...account, password, action });
  }

  const environment = {
    id: crypto.randomUUID(),
    name: 'Campus Lost & Found - Generated',
    values: [
      { key: 'baseUrl', value: baseUrl, type: 'default', enabled: true },
      { key: 'adminEmail', value: 'admin@saiuniversity.edu', type: 'default', enabled: true },
      { key: 'adminPassword', value: results.find((r) => r.key === 'admin').password, type: 'secret', enabled: true },
      { key: 'studentOneEmail', value: 'student.one@saiuniversity.edu', type: 'default', enabled: true },
      { key: 'studentOnePassword', value: results.find((r) => r.key === 'studentOne').password, type: 'secret', enabled: true },
      { key: 'studentTwoEmail', value: 'student.two@saiuniversity.edu', type: 'default', enabled: true },
      { key: 'studentTwoPassword', value: results.find((r) => r.key === 'studentTwo').password, type: 'secret', enabled: true },
    ],
    _postman_variable_scope: 'environment',
    _postman_exported_at: new Date().toISOString(),
    _postman_exported_using: 'campus-lost-and-found/1.0',
  };

  const outDir = path.join(__dirname, '..', 'postman');
  const outFile = path.join(outDir, 'Campus-Lost-and-Found.generated.postman_environment.json');
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(outFile, `${JSON.stringify(environment, null, 2)}\n`);

  console.log('\nAccounts ready:\n');
  for (const account of results) {
    console.log(`  ${account.role.padEnd(5)}  ${account.email}`);
    console.log(`         ${account.password}   (${account.action})`);
  }
  console.log(`\nEnvironment file written to:\n  ${outFile}`);
  console.log(`\nImport it into Postman and select it in the environment dropdown.`);
  console.log('It is git-ignored, so these passwords stay out of the repository.\n');

  await db.close();
}

main().catch(async (err) => {
  console.error('[test:accounts] failed:', err.message);
  await db.close().catch(() => {});
  process.exit(1);
});
