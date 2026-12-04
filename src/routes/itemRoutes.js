'use strict';

const express = require('express');
const itemController = require('../controllers/itemController');
const { protect, optionalAuth } = require('../middleware/auth');
const { handleItemImage } = require('../middleware/upload');

const router = express.Router();

// '/mine' must be declared before '/:id' or Express would treat "mine" as an id.
router.get('/mine', protect, itemController.listMyItems);

router
  .route('/')
  .get(optionalAuth, itemController.listItems)
  .post(protect, handleItemImage, itemController.createItem);

router
  .route('/:id')
  .get(optionalAuth, itemController.getItem)
  .patch(protect, handleItemImage, itemController.updateItem)
  .delete(protect, itemController.deleteItem);

module.exports = router;
