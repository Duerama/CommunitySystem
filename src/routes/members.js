// src/routes/members.js
const express = require('express');
const router = express.Router();
const { db } = require('../firebase');

const { validate } = require('../validators/_utils');
const { createMemberSchema, updateMemberSchema } = require('../validators/members');

// CREATE
router.post('/', validate(createMemberSchema), async (req, res) => {
  try {
    const ref = await db.collection('members').add({
      ...req.validated,
      createdAt: new Date(),
    });
    res.json({ ok: true, id: ref.id });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// READ ALL
router.get('/', async (_req, res) => {
  try {
    const snap = await db.collection('members').orderBy('createdAt','desc').get();
    const data = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    res.json({ ok: true, data });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// READ by id
router.get('/:id', async (req, res) => {
  try {
    const doc = await db.collection('members').doc(req.params.id).get();
    if (!doc.exists) return res.status(404).json({ ok: false, error: 'not found' });
    res.json({ ok: true, data: { id: doc.id, ...doc.data() } });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// UPDATE
router.put('/:id', validate(updateMemberSchema), async (req, res) => {
  try {
    await db.collection('members').doc(req.params.id).set(req.validated, { merge: true });
    res.json({ ok: true, id: req.params.id });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

module.exports = router;
