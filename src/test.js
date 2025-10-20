// src/routes/test.js
const router = require('express').Router();
const { admin, db } = require('../firebase');

// Route ทดสอบเขียน Firestore
router.get('/test/write', async (_req, res) => {
  try {
    const ref = db.collection('healthcheck').doc('last');
    await ref.set(
      {
        note: 'OK',
        ts: admin.firestore.FieldValue.serverTimestamp(),
      },
      { merge: true }
    );
    res.json({ ok: true, message: 'written' });
  } catch (e) {
    console.error(e);
    res.status(500).json({ ok: false, error: e.message });
  }
});

// Route ทดสอบอ่าน Firestore
router.get('/test/read', async (_req, res) => {
  try {
    const snap = await db.collection('healthcheck').doc('last').get();
    res.json({ ok: true, exists: snap.exists, data: snap.data() });
  } catch (e) {
    console.error(e);
    res.status(500).json({ ok: false, error: e.message });
  }
});

module.exports = router;
