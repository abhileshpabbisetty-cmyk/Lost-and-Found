'use strict';

const express = require('express');
const claimController = require('../controllers/claimController');
const { protect } = require('../middleware/auth');

const router = express.Router();

router.get('/mine', protect, claimController.listMyClaims);
router.get('/received', protect, claimController.listReceivedClaims);
router.patch('/:id', protect, claimController.reviewClaim);

module.exports = router;
