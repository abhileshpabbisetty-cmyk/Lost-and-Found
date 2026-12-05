'use strict';

const express = require('express');
const rateLimit = require('express-rate-limit');
const itemController = require('../controllers/itemController');
const claimController = require('../controllers/claimController');
const { protect, optionalAuth } = require('../middleware/auth');
const { handleItemImage } = require('../middleware/upload');

const router = express.Router();

// A single account cannot flood the database with listings.
const createLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many listings created, please try again later' },
});

// '/mine' must be declared before '/:id' or Express would treat "mine" as an id.
router.get('/mine', protect, itemController.listMyItems);

router
  .route('/')
  .get(optionalAuth, itemController.listItems)
  .post(protect, createLimiter, handleItemImage, itemController.createItem);

// Claiming a found item.
router.post('/:id/claims', protect, claimController.createClaim);

router
  .route('/:id')
  .get(optionalAuth, itemController.getItem)
  .patch(protect, handleItemImage, itemController.updateItem)
  .delete(protect, itemController.deleteItem);

module.exports = router;
