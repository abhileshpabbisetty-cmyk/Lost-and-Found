'use strict';

/**
 * Shared vocabulary used by the API, the database schema and the frontend.
 * Keeping it in one file means a new category or building only has to be
 * added in a single place.
 */

const CATEGORIES = [
  'Electronics',
  'Books & Notes',
  'ID Cards & Documents',
  'Wallets & Purses',
  'Keys',
  'Bags & Backpacks',
  'Clothing & Footwear',
  'Jewellery & Accessories',
  'Sports Equipment',
  'Water Bottles',
  'Other',
];

const LOCATIONS = [
  'Main Academic Block',
  'Central Library',
  'Cafeteria',
  'Hostel Block A',
  'Hostel Block B',
  'Sports Complex',
  'Auditorium',
  'Computer Lab Complex',
  'Parking Area',
  'Campus Bus Stop',
  'Admin Block',
  'Other',
];

const LISTING_TYPES = ['lost', 'found'];

const ITEM_STATUSES = ['open', 'claimed', 'returned', 'closed'];

const CLAIM_STATUSES = ['pending', 'approved', 'rejected'];

const USER_ROLES = ['user', 'admin'];

const SORT_OPTIONS = {
  newest: { createdAt: -1 },
  oldest: { createdAt: 1 },
  date_desc: { dateLostOrFound: -1 },
  date_asc: { dateLostOrFound: 1 },
  title_asc: { title: 1 },
};

module.exports = {
  CATEGORIES,
  LOCATIONS,
  LISTING_TYPES,
  ITEM_STATUSES,
  CLAIM_STATUSES,
  USER_ROLES,
  SORT_OPTIONS,
};
