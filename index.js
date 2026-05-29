require('dotenv').config();

const express     = require('express');
const cors        = require('cors');
const helmet      = require('helmet');
const morgan      = require('morgan');
const rateLimit   = require('express-rate-limit');

const authRoutes   = require('./src/routes/auth');
const tokenRoutes  = require('./src/routes/tokens');

const app  = express();
const PORT = process.env.PORT || 3000;

// ─── Security & Utility Middleware ──────────────────────────────────────────

app.use(helmet());
app.use(cors());
app.use(express.json());
app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));

// Global rate limiter
app.use(
  rateLimit({
    windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000,
    max:      parseInt(process.env.RATE_LIMIT_MAX)        || 100,
    standardHeaders: true,
    legacyHeaders:   false,
    message: { error: 'Too Many Requests', message: 'Rate limit exceeded, try again later' },
  })
);

// Tighter limiter for auth routes
app.use(
  '/auth',
  rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 20,
    message: { error: 'Too Many Requests', message: 'Too many auth attempts, try again in 15 minutes' },
  })
);

// ─── Routes ─────────────────────────────────────────────────────────────────

app.get('/', (req, res) => {
  res.json({
    name:    'Token Minting API',
    version: '1.0.0',
    status:  'running',
    docs:    '/api-docs',
    endpoints: {
      auth:   '/auth  (register, login, me)',
      tokens: '/tokens  (mint, list, get, burn, transfer, balance, history)',
    },
  });
});

app.get('/health', (req, res) => {
  res.json({ status: 'ok', uptime: process.uptime(), timestamp: new Date().toISOString() });
});

// ── Inline API docs ──────────────────────────────────────────────────────────
app.get('/api-docs', (req, res) => {
  res.json({
    openapi: '3.0.0',
    info: { title: 'Token Minting API', version: '1.0.0' },
    servers: [{ url: `http://localhost:${PORT}` }],
    security: [{ BearerAuth: [] }],
    endpoints: [
      { method: 'POST',   path: '/auth/register',           auth: false, body: ['username','email','password'] },
      { method: 'POST',   path: '/auth/login',              auth: false, body: ['email','password'] },
      { method: 'GET',    path: '/auth/me',                 auth: true  },
      { method: 'POST',   path: '/tokens',                  auth: true,  body: ['name','symbol','initialSupply','decimals?','metadata?'] },
      { method: 'GET',    path: '/tokens?owner=me&page=1',  auth: true  },
      { method: 'GET',    path: '/tokens/:id',              auth: true  },
      { method: 'POST',   path: '/tokens/:id/mint',         auth: true,  body: ['amount'] },
      { method: 'POST',   path: '/tokens/:id/burn',         auth: true,  body: ['amount'] },
      { method: 'POST',   path: '/tokens/:id/transfer',     auth: true,  body: ['toUserId','amount'] },
      { method: 'GET',    path: '/tokens/:id/balance',      auth: true  },
      { method: 'GET',    path: '/tokens/:id/transfers',    auth: true  },
      { method: 'DELETE', path: '/tokens/:id',              auth: true  },
    ],
  });
});

app.use('/auth',   authRoutes);
app.use('/tokens', tokenRoutes);

// ─── 404 ────────────────────────────────────────────────────────────────────
app.use((req, res) => {
  res.status(404).json({ error: 'Not Found', message: `Route ${req.method} ${req.path} not found` });
});

// ─── Global error handler ────────────────────────────────────────────────────
app.use((err, req, res, _next) => {
  console.error('[Error]', err);
  res.status(err.status || 500).json({
    error: 'Internal Server Error',
    message: process.env.NODE_ENV === 'production' ? 'Something went wrong' : err.message,
  });
});

// ─── Start ───────────────────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`\n🚀 Token Minting API running on http://localhost:${PORT}`);
  console.log(`📖 Docs: http://localhost:${PORT}/api-docs`);
  console.log(`🏥 Health: http://localhost:${PORT}/health\n`);
});

module.exports = app;