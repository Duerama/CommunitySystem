// src/middleware/auth.js
const admin = require('../firebase').admin;

/**
 * Middleware ตรวจสอบ token ของ Firebase
 */
async function authMiddleware(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ ok: false, error: 'No token provided' });
  }

  const token = authHeader.split(' ')[1];

  try {
    // verify token
    const decoded = await admin.auth().verifyIdToken(token);
    req.user = decoded; // เก็บข้อมูล user ลงใน req
    next();
  } catch (error) {
    console.error('Auth Error:', error.message);
    return res.status(401).json({ ok: false, error: 'Invalid or expired token' });
  }
}

module.exports = authMiddleware;
