'use strict';

/**
 * Seeds demo accounts and 14 sample listings.
 *
 *   npm run seed            -> add demo data, keep what is already there
 *   npm run seed -- --reset -> delete all items, claims and users first
 */

const bcrypt = require('bcryptjs');
const db = require('../config/db');
const userRepository = require('../repositories/userRepository');
const itemRepository = require('../repositories/itemRepository');

const DAY = 24 * 60 * 60 * 1000;

// The demo credentials below are for local development only. Running this
// against a production database would publish a known admin login, so it is
// blocked unless the operator explicitly asks for it.
const IS_PRODUCTION = process.env.NODE_ENV === 'production';
const ALLOW_PRODUCTION_SEED = process.env.SEED_ALLOW_PRODUCTION === 'true';
const daysAgo = (n) => new Date(Date.now() - n * DAY).toISOString().slice(0, 10);

const ACCOUNTS = [
  {
    name: 'Portal Admin',
    email: 'admin@saiuniversity.edu',
    password: adminPassword,
    role: 'admin',
    department: 'School of Computing and Data Science',
    phone: '9000000001',
  },
  {
    name: 'Abhilesh Pabbisetty',
    email: 'abhilesh@saiuniversity.edu',
    password: studentPassword,
    role: 'user',
    department: 'B.Tech Computer Science',
    phone: '9000000002',
  },
  {
    name: 'Riya Sharma',
    email: 'riya@saiuniversity.edu',
    password: studentPassword,
    role: 'user',
    department: 'B.Tech Computer Science',
    phone: '9000000003',
  },
];

const ITEMS = [
  ['Black Dell Laptop Charger', '65W Dell charger with a small white sticker on the brick. Left behind in the second floor reading room of the library.', 'Electronics', 'Central Library', 'Second floor reading room, table 12', 'found', 1, 'open', 'Handed to the library front desk'],
  ['Student ID Card - R. Sharma', 'Blue lanyard with a Sai University ID card. Name on the card starts with Riya. Found near the cafeteria billing counter.', 'ID Cards & Documents', 'Cafeteria', 'Near the billing counter', 'found', 2, 'open', 'With the cafeteria manager'],
  ['Blue Water Bottle (Milton)', 'Dark blue 1 litre Milton bottle with a dented cap and a "CSE 2026" sticker. Left in the computer lab after the DBMS practical.', 'Water Bottles', 'Computer Lab Complex', 'Lab 3, last row', 'found', 3, 'open', ''],
  ['Brown Leather Wallet', 'Brown bi-fold wallet lost somewhere between the main academic block and the bus stop. Contains a library card and some cash.', 'Wallets & Purses', 'Main Academic Block', 'Around the ground floor corridors', 'lost', 2, 'open', 'Please contact me on my registered phone number'],
  ['Casio FX-991 Calculator', 'Scientific calculator with the name "Arjun" written on the back in black marker. Lost during the maths mid-semester exam.', 'Electronics', 'Auditorium', 'Exam hall, seat 41', 'lost', 4, 'open', ''],
  ['Hostel Room Keys (2 keys)', 'Two keys on a red plastic keyring, one of them marked B-214. Found on the steps outside Hostel Block B.', 'Keys', 'Hostel Block B', 'Main entrance steps', 'found', 1, 'open', 'Submitted to the hostel warden office'],
  ['Grey Hoodie (size M)', 'Plain grey pullover hoodie, size M, with a small tear on the left cuff. Left in the sports complex changing room.', 'Clothing & Footwear', 'Sports Complex', 'Changing room bench', 'found', 6, 'returned', ''],
  ['Data Structures Textbook', 'Cormen "Introduction to Algorithms" hardcover with highlighted chapters 3 to 7. Lost in the library or the CSE corridor.', 'Books & Notes', 'Central Library', 'Return desk area', 'lost', 8, 'claimed', ''],
  ['Black Wireless Earbuds Case', 'Empty black charging case for boAt earbuds, no earbuds inside. Found under a bench near the campus bus stop.', 'Electronics', 'Campus Bus Stop', 'Under the waiting bench', 'found', 5, 'open', ''],
  ['Prescription Glasses (black frame)', 'Black rectangular frame glasses in a dark blue soft case. Lost in the admin block while collecting a transcript.', 'Jewellery & Accessories', 'Admin Block', 'Ground floor counter 3', 'lost', 3, 'open', ''],
  ['Badminton Racket (Yonex)', 'Yonex badminton racket with a yellow grip and the initials "SK" on the handle. Left after the evening practice session.', 'Sports Equipment', 'Sports Complex', 'Court 2, near the net post', 'found', 7, 'open', ''],
  ['Navy Blue Backpack', 'Navy blue Wildcraft backpack with a broken right-side zipper. Contains a notebook and a pencil pouch.', 'Bags & Backpacks', 'Parking Area', 'Two-wheeler parking, row C', 'lost', 9, 'open', ''],
  ['Silver Bracelet', 'Thin silver bracelet with a small heart charm. Lost somewhere in the cafeteria during lunch hour.', 'Jewellery & Accessories', 'Cafeteria', 'Near the window seating', 'lost', 10, 'open', ''],
  ['Scientific Lab Record Book', 'Hardbound lab record with the roll number 22BCS1042 written on the cover. Found in the physics lab.', 'Books & Notes', 'Computer Lab Complex', 'Physics lab, second bench', 'found', 11, 'open', ''],
];

async function seed() {
  const reset = process.argv.includes('--reset');

  if (IS_PRODUCTION && !ALLOW_PRODUCTION_SEED) {
    console.error('[seed] refused: NODE_ENV=production.');
    console.error('       These accounts have well-known passwords.');
    console.error('       Create the admin with: npm run admin:password');
    console.error('       Or re-run with SEED_ALLOW_PRODUCTION=true if you really mean it.');
    process.exit(1);
  }

  const adminPassword = process.env.SEED_ADMIN_PASSWORD || 'Admin@12345';
  const studentPassword = process.env.SEED_STUDENT_PASSWORD || 'Student@12345';

  if (reset) {
    await db.query('delete from claims');
    await db.query('delete from items');
    await db.query('delete from users');
    console.log('[seed] cleared existing claims, items and users');
  }

  const users = {};
  for (const account of ACCOUNTS) {
    let row = await userRepository.findByEmail(account.email);
    if (!row) {
      const passwordHash = await bcrypt.hash(account.password, 10);
      row = await userRepository.create({
        name: account.name,
        email: account.email,
        passwordHash,
        role: account.role,
        department: account.department,
        phone: account.phone,
      });
      console.log(`[seed] created ${account.role}: ${account.email} / ${account.password}`);
    } else {
      console.log(`[seed] kept existing account: ${account.email}`);
    }
    users[account.email] = row;
  }

  const owners = [
    users['abhilesh@saiuniversity.edu'].id,
    users['riya@saiuniversity.edu'].id,
    users['admin@saiuniversity.edu'].id,
  ];

  const { rows: existing } = await db.query('select title from items');
  const existingTitles = new Set(existing.map((r) => r.title));

  let inserted = 0;
  for (const [index, row] of ITEMS.entries()) {
    const [title, description, category, location, locationDetail, type, days, status, contactInfo] = row;
    if (existingTitles.has(title)) continue;

    await itemRepository.create(
      {
        title,
        description,
        category,
        location,
        locationDetail,
        type,
        dateLostOrFound: daysAgo(days),
        status,
        contactInfo,
      },
      owners[index % owners.length]
    );
    inserted += 1;
  }
  console.log(`[seed] inserted ${inserted} sample listing(s)`);

  // One sample listing is seeded as 'claimed', so give it the claim that
  // justifies that status rather than leaving the data self-contradictory.
  const { rows: claimedItems } = await db.query(
    "select id from items where status = 'claimed' limit 1"
  );
  if (claimedItems.length > 0) {
    const itemId = claimedItems[0].id;
    const { rows: existingClaim } = await db.query('select id from claims where item_id = $1 limit 1', [itemId]);
    if (existingClaim.length === 0) {
      const claimant = users['abhilesh@saiuniversity.edu'].id;
      await db.query(
        `insert into claims (item_id, claimant_id, message, proof, status, reviewed_at, review_note)
         values ($1, $2, $3, $4, 'approved', now(), $5)`,
        [
          itemId,
          claimant,
          'This is my textbook; my name is written inside the front cover and chapters 3 to 7 are highlighted.',
          'Name inside the cover',
          'Matched the name and the highlighting',
        ]
      );
      console.log('[seed] added the claim that explains the sample claimed listing');
    }
  }

  const { rows } = await db.query('select count(*)::int as total from items');
  console.log(`[seed] done. ${rows[0].total} listings in the database.`);
  if (IS_PRODUCTION) {
    console.log('[seed] accounts created with the passwords you supplied in SEED_*_PASSWORD.');
  } else {
    console.log(`[seed] admin login:   admin@saiuniversity.edu / ${adminPassword}`);
    console.log(`[seed] student login: abhilesh@saiuniversity.edu / ${studentPassword}`);
  }

  await db.close();
}

seed().catch(async (err) => {
  console.error('[seed] failed:', err.message);
  await db.close().catch(() => {});
  process.exit(1);
});
