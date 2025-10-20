const express = require('express');
const router = express.Router();
const { db } = require('../firebase');

// CREATE impact (household-event relation)
router.post('/', async (req, res) => {
  try {
    const payload = req.body || {};
    // example fields: { household_id, event_id, damage_level, assistance_needed, notes }
    const ref = await db.collection('impacts').add({
      ...payload,
      createdAt: new Date()
    });
    res.json({ ok: true, id: ref.id });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

// READ all
router.get('/', async (_req, res) => {
  try {
    const snap = await db.collection('impacts').orderBy('createdAt', 'desc').get();
    const data = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    res.json({ ok: true, data });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// READ by id
router.get('/:id', async (req, res) => {
  try {
    const doc = await db.collection('impacts').doc(req.params.id).get();
    if (!doc.exists) return res.status(404).json({ ok: false, error: 'not found' });
    res.json({ ok: true, data: { id: doc.id, ...doc.data() } });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

module.exports = router;
