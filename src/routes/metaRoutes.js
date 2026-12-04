'use strict';

const express = require('express');
const {
  CATEGORIES,
  LOCATIONS,
  LISTING_TYPES,
  ITEM_STATUSES,
  CLAIM_STATUSES,
  SORT_OPTIONS,
} = require('../models/constants');

const router = express.Router();

/**
 * GET /api/meta/options
 * The frontend builds its dropdowns from this, so a new category or campus
 * building only has to be added to models/constants.js.
 */
router.get('/options', (_req, res) => {
  res.json({
    success: true,
    data: {
      categories: CATEGORIES,
      locations: LOCATIONS,
      listingTypes: LISTING_TYPES,
      itemStatuses: ITEM_STATUSES,
      claimStatuses: CLAIM_STATUSES,
      sortOptions: Object.keys(SORT_OPTIONS),
    },
  });
});

module.exports = router;
