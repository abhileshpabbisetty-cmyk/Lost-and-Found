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

/** Liveness check: is the process up? Never touches the database. */
router.get('/health', (_req, res) => {
  res.json({
    success: true,
    message: 'Campus Lost and Found API is running',
    data: { uptime: process.uptime(), timestamp: new Date().toISOString() },
  });
});

/** Readiness check: can we reach PostgreSQL? Returns 503 when it cannot. */
router.get('/health/db', async (_req, res) => {
  try {
    const now = await db.ping();
    res.json({ success: true, data: { database: 'up', time: now } });
  } catch (err) {
    // Log the detail, return a generic message: this endpoint is public.
    // eslint-disable-next-line no-console
    console.error('[health] database check failed:', err.message);
    res.status(503).json({ success: false, message: 'Database unavailable' });
  }
});

// Item photos, served straight out of Postgres.
router.get('/images/:id', imageController.getImage);

router.use('/auth', authRoutes);
router.use('/items', itemRoutes);
router.use('/meta', metaRoutes);
router.use('/claims', claimRoutes);
router.use('/admin', adminRoutes);

module.exports = router;
