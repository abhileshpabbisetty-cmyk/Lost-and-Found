'use strict';

const path = require('path');
const express = require('express');
const helmet = require('helmet');
const morgan = require('morgan');

const config = require('./config/env');
const apiRoutes = require('./routes');
const { notFound, errorHandler } = require('./middleware/errorHandler');

const app = express();

// Only trust the number of proxies actually in front of the app (1 on Render).
// Trusting more would let a client spoof X-Forwarded-For and bypass rate limits.
app.set('trust proxy', config.trustProxyHops);

// Security headers. The Content-Security-Policy is written out explicitly so
// it matches exactly what the frontend loads (no inline scripts, no CDNs).
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'"],
        imgSrc: ["'self'", 'data:', 'blob:'],
        connectSrc: ["'self'"],
        objectSrc: ["'none'"],
        frameAncestors: ["'none'"],
      },
    },
    crossOriginResourcePolicy: { policy: 'same-site' },
  })
);

// CORS, written out by hand so same-origin requests are always allowed.
// Browsers attach an Origin header to every non-GET request, even same-origin
// ones, so an allowlist-only check would block the app's own login call.
const LOCAL_ORIGIN_RE = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (!origin) return next();

  const selfOrigin = `${req.protocol}://${req.get('host')}`;
  const allowed =
    origin === selfOrigin ||
    config.corsOrigin.includes(origin) ||
    (!config.isProduction && LOCAL_ORIGIN_RE.test(origin));

  if (allowed) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
    res.setHeader('Access-Control-Max-Age', '600');
  }

  if (req.method === 'OPTIONS') {
    if (allowed) return res.sendStatus(204);
    return res.status(403).json({ success: false, message: 'Origin not allowed' });
  }
  return next();
});

app.use(express.json({ limit: '100kb' }));
app.use(express.urlencoded({ extended: true, limit: '100kb' }));
if (!config.isProduction) app.use(morgan('dev'));

// REST API
app.use('/api', apiRoutes);

// Static frontend
const publicDir = path.join(__dirname, '..', 'public');
app.use(express.static(publicDir, { extensions: ['html'] }));

// Any non-API route serves the home page so deep links work on refresh.
app.get('*', (req, res, next) => {
  // Case-insensitive: /API/... must not fall through to the HTML page.
  if (req.path.toLowerCase().startsWith('/api')) return next();
  return res.sendFile(path.join(publicDir, 'index.html'));
});

app.use('/api', notFound);
app.use(notFound);
app.use(errorHandler);

module.exports = app;
