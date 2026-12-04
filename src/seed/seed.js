'use strict';

/**
 * Seeds the database with demo accounts and 12 sample listings so the portal
 * has realistic content the moment it is opened.
 *
 *   npm run seed          -> add demo data (keeps existing listings)
 *   npm run seed -- --reset -> wipe items/users/claims first
 */

const mongoose = require('mongoose');
const config = require('../config/env');
const { connectDB, disconnectDB } = require('../config/db');
const User = require('../models/User');
const Item = require('../models/Item');
const Claim = require('../models/Claim');

const DAY = 24 * 60 * 60 * 1000;
const daysAgo = (n) => new Date(Date.now() - n * DAY);

const ACCOUNTS = [
  {
    name: 'Portal Admin',
    email: 'admin@saiuniversity.edu',
    password: 'Admin@12345',
    role: 'admin',
    department: 'School of Computing and Data Science',
    phone: '9000000001',
  },
  {
    name: 'Abhilesh Pabbisetty',
    email: 'abhilesh@saiuniversity.edu',
    password: 'Student@12345',
    role: 'user',
    department: 'B.Tech Computer Science',
    phone: '9000000002',
  },
  {
    name: 'Riya Sharma',
    email: 'riya@saiuniversity.edu',
    password: 'Student@12345',
    role: 'user',
    department: 'B.Tech Computer Science',
    phone: '9000000003',
  },
];

const ITEMS = [
  {
    title: 'Black Dell Laptop Charger',
    description:
      '65W Dell charger with a small white sticker on the brick. Left behind in the second floor reading room of the library.',
    category: 'Electronics',
    location: 'Central Library',
    locationDetail: 'Second floor reading room, table 12',
    type: 'found',
    dateLostOrFound: daysAgo(1),
    status: 'open',
    contactInfo: 'Handed to the library front desk',
  },
  {
    title: 'Student ID Card - R. Sharma',
    description:
      'Blue lanyard with a Sai University ID card. Name on the card starts with Riya. Found near the cafeteria billing counter.',
    category: 'ID Cards & Documents',
    location: 'Cafeteria',
    locationDetail: 'Near the billing counter',
    type: 'found',
    dateLostOrFound: daysAgo(2),
    status: 'open',
    contactInfo: 'With the cafeteria manager',
  },
  {
    title: 'Blue Water Bottle (Milton)',
    description:
      'Dark blue 1 litre Milton bottle with a dented cap and a "CSE 2026" sticker. Left in the computer lab after the DBMS practical.',
    category: 'Water Bottles',
    location: 'Computer Lab Complex',
    locationDetail: 'Lab 3, last row',
    type: 'found',
    dateLostOrFound: daysAgo(3),
    status: 'open',
  },
  {
    title: 'Brown Leather Wallet',
    description:
      'Brown bi-fold wallet lost somewhere between the main academic block and the bus stop. Contains a library card and some cash.',
    category: 'Wallets & Purses',
    location: 'Main Academic Block',
    locationDetail: 'Around the ground floor corridors',
    type: 'lost',
    dateLostOrFound: daysAgo(2),
    status: 'open',
    contactInfo: 'Please contact me on my registered phone number',
  },
  {
    title: 'Casio FX-991 Calculator',
    description:
      'Scientific calculator with the name "Arjun" written on the back in black marker. Lost during the maths mid-semester exam.',
    category: 'Electronics',
    location: 'Auditorium',
    locationDetail: 'Exam hall, seat 41',
    type: 'lost',
    dateLostOrFound: daysAgo(4),
    status: 'open',
  },
  {
    title: 'Hostel Room Keys (2 keys)',
    description:
      'Two keys on a red plastic keyring, one of them marked B-214. Found on the steps outside Hostel Block B.',
    category: 'Keys',
    location: 'Hostel Block B',
    locationDetail: 'Main entrance steps',
    type: 'found',
    dateLostOrFound: daysAgo(1),
    status: 'open',
    contactInfo: 'Submitted to the hostel warden office',
  },
  {
    title: 'Grey Hoodie (size M)',
    description:
      'Plain grey pullover hoodie, size M, with a small tear on the left cuff. Left in the sports complex changing room.',
    category: 'Clothing & Footwear',
    location: 'Sports Complex',
    locationDetail: 'Changing room bench',
    type: 'found',
    dateLostOrFound: daysAgo(6),
    status: 'returned',
  },
  {
    title: 'Data Structures Textbook',
    description:
      'Cormen "Introduction to Algorithms" hardcover with highlighted chapters 3 to 7. Lost in the library or the CSE corridor.',
    category: 'Books & Notes',
    location: 'Central Library',
    locationDetail: 'Return desk area',
    type: 'lost',
    dateLostOrFound: daysAgo(8),
    status: 'claimed',
  },
  {
    title: 'Black Wireless Earbuds Case',
    description:
      'Empty black charging case for boAt earbuds, no earbuds inside. Found under a bench near the campus bus stop.',
    category: 'Electronics',
    location: 'Campus Bus Stop',
    locationDetail: 'Under the waiting bench',
    type: 'found',
    dateLostOrFound: daysAgo(5),
    status: 'open',
  },
  {
    title: 'Prescription Glasses (black frame)',
    description:
      'Black rectangular frame glasses in a dark blue soft case. Lost in the admin block while collecting a transcript.',
    category: 'Jewellery & Accessories',
    location: 'Admin Block',
    locationDetail: 'Ground floor counter 3',
    type: 'lost',
    dateLostOrFound: daysAgo(3),
    status: 'open',
  },
  {
    title: 'Badminton Racket (Yonex)',
    description:
      'Yonex badminton racket with a yellow grip and the initials "SK" on the handle. Left after the evening practice session.',
    category: 'Sports Equipment',
    location: 'Sports Complex',
    locationDetail: 'Court 2, near the net post',
    type: 'found',
    dateLostOrFound: daysAgo(7),
    status: 'open',
  },
  {
    title: 'Navy Blue Backpack',
    description:
      'Navy blue Wildcraft backpack with a broken right-side zipper. Contains a notebook and a pencil pouch.',
    category: 'Bags & Backpacks',
    location: 'Parking Area',
    locationDetail: 'Two-wheeler parking, row C',
    type: 'lost',
    dateLostOrFound: daysAgo(9),
    status: 'open',
  },
  {
    title: 'Silver Bracelet',
    description:
      'Thin silver bracelet with a small heart charm. Lost somewhere in the cafeteria during lunch hour.',
    category: 'Jewellery & Accessories',
    location: 'Cafeteria',
    locationDetail: 'Near the window seating',
    type: 'lost',
    dateLostOrFound: daysAgo(10),
    status: 'open',
  },
  {
    title: 'Scientific Lab Record Book',
    description:
      'Hardbound lab record with the roll number 22BCS1042 written on the cover. Found in the physics lab.',
    category: 'Books & Notes',
    location: 'Computer Lab Complex',
    locationDetail: 'Physics lab, second bench',
    type: 'found',
    dateLostOrFound: daysAgo(11),
    status: 'open',
  },
];

async function seed() {
  const reset = process.argv.includes('--reset');
  await connectDB();

  if (reset) {
    await Promise.all([Item.deleteMany({}), Claim.deleteMany({}), User.deleteMany({})]);
    console.log('[seed] cleared existing items, claims and users');
  }

  // Create the demo accounts that do not exist yet.
  const users = {};
  for (const account of ACCOUNTS) {
    let user = await User.findOne({ email: account.email });
    if (!user) {
      user = await User.create(account);
      console.log(`[seed] created ${account.role}: ${account.email} / ${account.password}`);
    } else {
      console.log(`[seed] kept existing account: ${account.email}`);
    }
    users[account.email] = user;
  }

  const owners = [
    users['abhilesh@saiuniversity.edu'],
    users['riya@saiuniversity.edu'],
    users['admin@saiuniversity.edu'],
  ];

  const existingTitles = new Set((await Item.find({}, 'title').lean()).map((i) => i.title));
  const toInsert = ITEMS.filter((item) => !existingTitles.has(item.title)).map((item, index) => ({
    ...item,
    owner: owners[index % owners.length]._id,
  }));

  if (toInsert.length > 0) {
    await Item.insertMany(toInsert);
    console.log(`[seed] inserted ${toInsert.length} sample listings`);
  } else {
    console.log('[seed] sample listings already present, nothing inserted');
  }

  const total = await Item.countDocuments();
  console.log(`[seed] done. ${total} listings in the database.`);
  console.log('[seed] login with admin@saiuniversity.edu / Admin@12345 (admin)');
  console.log('[seed] login with abhilesh@saiuniversity.edu / Student@12345 (student)');

  await disconnectDB();
}

seed().catch(async (err) => {
  console.error('[seed] failed:', err);
  await mongoose.connection.close().catch(() => {});
  process.exit(1);
});
