'use strict';

const express = require('express');
const adminController = require('../controllers/adminController');
const { protect, restrictTo } = require('../middleware/auth');

const router = express.Router();

// Every route below requires a signed-in admin.
router.use(protect, restrictTo('admin'));

router.get('/stats', adminController.getStats);
router.get('/items', adminController.listItems);
router.patch('/items/:id', adminController.updateItemStatus);
router.get('/claims', adminController.listClaims);

module.exports = router;
