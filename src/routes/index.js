'use strict';

const express = require('express');
const authRoutes = require('./authRoutes');
const itemRoutes = require('./itemRoutes');
const metaRoutes = require('./metaRoutes');
const imageController = require('../controllers/imageController');
const claimRoutes = require('./claimRoutes');
const adminRoutes = require('./adminRoutes');
const db = require('../config/db');

const router = express.Router();

router.get('/health', (_req, res) => {
  res.json({
    success: true,
    message: 'Campus Lost and Found API is running',
    data: { uptime: process.uptime(), timestamp: new Date().toISOString() },
  });
});

router.get('/health/db', async (_req, res) => {
  try {
    const now = await db.ping();
    res.json({ success: true, data: { database: 'up', time: now } });
  } catch (err) {

    console.error('[health] database check failed:', err.message);
    res.status(503).json({ success: false, message: 'Database unavailable' });
  }
});

router.get('/images/:id', imageController.getImage);

router.use('/auth', authRoutes);
router.use('/items', itemRoutes);
router.use('/meta', metaRoutes);
router.use('/claims', claimRoutes);
router.use('/admin', adminRoutes);

module.exports = router;
