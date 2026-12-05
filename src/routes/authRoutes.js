'use strict';

const express = require('express');
const rateLimit = require('express-rate-limit');
const authController = require('../controllers/authController');
const { protect } = require('../middleware/auth');

const router = express.Router();

// Slows down brute-force attempts on the credential endpoints.
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many attempts, please try again in 15 minutes' },
});

router.post('/register', authLimiter, authController.register);
router.post('/login', authLimiter, authController.login);
// Logout needs a valid token so the server knows whose tokens to invalidate.
router.post('/logout', protect, authController.logout);

router.get('/me', protect, authController.me);
router.patch('/me', protect, authController.updateMe);

module.exports = router;
