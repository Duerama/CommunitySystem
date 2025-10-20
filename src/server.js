'use strict';

const express = require('express');
const cors = require('cors');
const morgan = require('morgan');
require('dotenv').config();

const { db } = require('./firebase');
const authMiddleware = require('./middleware/auth');
const isAdmin = require('./middleware/isAdmin');

const householdsRouter = require('./routes/households');
const membersRouter    = require('./routes/members');
const eventsRouter     = require('./routes/events');
const impactsRouter    = require('./routes/impacts');
const agenciesRouter   = require('./routes/agencies');

const app = express();

// ✅ ระบุ origin ที่อนุญาตให้ชัดเจน (รวมทุกพอร์ตที่คุณใช้รัน Vite)
const ALLOW_ORIGINS = [
  'http://localhost:5173',
  'http://localhost:5174',
  'http://localhost:5175',
  'http://127.0.0.1:5173',
  'http://127.0.0.1:5174',
  'http://127.0.0.1:5175',
];

app.use(cors({
  origin: function (origin, cb) {
    // อนุญาต tools/dev ที่ไม่มี origin (เช่น curl/Thunder)
    if (!origin) return cb(null, true);
    if (ALLOW_ORIGINS.includes(origin)) return cb(null, true);
    return cb(new Error('CORS not allowed for origin: ' + origin), false);
  },
  methods: ['GET','POST','PUT','PATCH','DELETE','OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  credentials: true,
}));
app.options('*', cors()); // ✅ preflight ทุกเส้นทาง

app.use(morgan('dev'));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));

// Health check
app.get('/', (_req, res) => res.send('Server is running'));
app.get('/api/health', (_req, res) => res.json({ ok: true }));

// Debug header
app.get('/api/_debug-token', (req, res) => {
  res.json({ auth: req.headers.authorization || null });
});

// Routes
app.use('/api/households', householdsRouter);
app.use('/api/members',  authMiddleware, membersRouter);
app.use('/api/events',   authMiddleware, isAdmin, eventsRouter);
app.use('/api/impacts',  authMiddleware, isAdmin, impactsRouter);
app.use('/api/agencies', authMiddleware, isAdmin, agenciesRouter);

// 404
app.use((_req, res) => res.status(404).json({ ok: false, error: 'Not found' }));

// Error handler
app.use((err, _req, res, _next) => {
  console.error('[GlobalError]', err);
  res.status(500).json({ ok: false, error: err.message || 'server_error' });
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log('Server running on port ' + PORT));
