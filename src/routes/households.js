const express = require('express');
const router = express.Router();
const { db, admin } = require('../firebase');

// ---------- helpers: request-id + logger ----------
function rid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}
function log(req, step, extra = {}) {
  const base = { rid: req._rid, step, method: req.method, url: req.originalUrl };
  console.log('[households]', { ...base, ...extra });
}

// ---------- GET /api/households (list) ----------
router.get('/', async (req, res) => {
  req._rid = req._rid || rid();
  try {
    log(req, 'GET-list-start');
    let snap;
    try {
      snap = await db.collection('households').orderBy('createdAt', 'desc').get();
    } catch (err) {
      // บาง doc อาจขาด createdAt → fallback เป็นไม่ sort
      console.warn('[households][GET] orderBy fallback:', err.message);
      snap = await db.collection('households').get();
    }
    const data = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    log(req, 'GET-list-done', { count: data.length });
    res.json({ ok: true, data });
  } catch (e) {
    console.error('[GET /households] error:', e);
    res.status(500).json({ ok: false, error: e.message });
  }
});

// ---------- GET /api/households/:id (by id) ----------
router.get('/:id', async (req, res) => {
  req._rid = req._rid || rid();
  try {
    const { id } = req.params;
    log(req, 'GET-one-start', { id });
    const snap = await db.collection('households').doc(id).get();
    if (!snap.exists) {
      return res.status(404).json({ ok: false, error: 'not_found' });
    }
    const data = { id: snap.id, ...snap.data() };
    log(req, 'GET-one-done', { id });
    res.json({ ok: true, data });
  } catch (e) {
    console.error('[GET /households/:id] error:', e);
    res.status(500).json({ ok: false, error: e.message });
  }
});

// ---------- POST /api/households (create) ----------
router.post('/', async (req, res) => {
  req._rid = req._rid || rid();
  try {
    const ct = (req.headers['content-type'] || '').toLowerCase();
    if (!ct.includes('application/json')) {
      return res.status(415).json({ ok: false, error: 'Content-Type must be application/json' });
    }

    log(req, 'POST-start', { body: req.body });

    const houseNo = typeof req.body?.houseNo === 'string' ? req.body.houseNo.trim() : '';
    const name    = typeof req.body?.name    === 'string' ? req.body.name.trim()    : '';
    const address = typeof req.body?.address === 'string' ? req.body.address.trim() : '';

    const latRaw = req.body?.lat;
    const lngRaw = req.body?.lng;
    const lat = (latRaw === '' || latRaw == null) ? null : Number(latRaw);
    const lng = (lngRaw === '' || lngRaw == null) ? null : Number(lngRaw);

    if (!houseNo || !name) {
      return res.status(400).json({ ok: false, error: 'houseNo และ name เป็นค่าว่างไม่ได้' });
    }

    const vulnerableTypesRaw = Array.isArray(req.body?.vulnerableTypes) ? req.body.vulnerableTypes : [];
    const vulnerableTypes = [...new Set(
      vulnerableTypesRaw.map(s => String(s || '').trim()).filter(Boolean)
    )];

    const now = admin.firestore.FieldValue.serverTimestamp();
    const doc = {
      houseNo,
      name,
      address,
      lat: Number.isFinite(lat) ? lat : null,
      lng: Number.isFinite(lng) ? lng : null,
      vulnerableTypes,
      createdAt: now,
      updatedAt: now,
    };

    const ref = await db.collection('households').add(doc);
    const savedSnap = await ref.get();
    const saved = { id: ref.id, ...savedSnap.data() };

    log(req, 'POST-done', { id: ref.id });
    res.json({ ok: true, id: ref.id, data: saved });
  } catch (e) {
    console.error('[POST /households] error:', e);
    res.status(500).json({ ok: false, error: e.message });
  }
});

// ---------- PUT /api/households/:id (full update / merge) ----------
router.put('/:id', async (req, res) => {
  req._rid = req._rid || rid();
  try {
    const { id } = req.params;
    const payload = { ...(req.body || {}) };

    // ถ้ามี lat/lng ให้แปลงเป็นตัวเลขหรือ null
    if ('lat' in payload) {
      const v = payload.lat;
      payload.lat = (v === '' || v == null) ? null : Number(v);
      if (!Number.isFinite(payload.lat)) payload.lat = null;
    }
    if ('lng' in payload) {
      const v = payload.lng;
      payload.lng = (v === '' || v == null) ? null : Number(v);
      if (!Number.isFinite(payload.lng)) payload.lng = null;
    }

    // vulnerableTypes ทำความสะอาดถ้ามีส่งมา
    if ('vulnerableTypes' in payload) {
      if (!Array.isArray(payload.vulnerableTypes)) {
        return res.status(400).json({ ok: false, error: 'vulnerableTypes must be an array' });
      }
      payload.vulnerableTypes = [...new Set(
        payload.vulnerableTypes.map(x => String(x || '').trim()).filter(Boolean)
      )];
    }

    payload.updatedAt = admin.firestore.FieldValue.serverTimestamp();

    await db.collection('households').doc(id).set(payload, { merge: true });
    log(req, 'PUT-done', { id });
    res.json({ ok: true });
  } catch (e) {
    console.error('[PUT /households/:id] error:', e);
    res.status(500).json({ ok: false, error: e.message });
  }
});

// ---------- PATCH /api/households/:id (only vulnerableTypes) ----------
router.patch('/:id', async (req, res) => {
  req._rid = req._rid || rid();
  try {
    const { id } = req.params;
    const { vulnerableTypes } = req.body || {};
    if (!Array.isArray(vulnerableTypes)) {
      return res.status(400).json({ ok: false, error: 'vulnerableTypes must be an array' });
    }
    const clean = [...new Set(
      vulnerableTypes.map(x => String(x || '').trim()).filter(Boolean)
    )];
    await db.collection('households').doc(id).update({
      vulnerableTypes: clean,
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    });
    log(req, 'PATCH-done', { id, count: clean.length });
    res.json({ ok: true });
  } catch (e) {
    console.error('[PATCH /households/:id] error:', e);
    res.status(500).json({ ok: false, error: e.message });
  }
});

// ---------- DELETE /api/households/:id ----------
router.delete('/:id', async (req, res) => {
  req._rid = req._rid || rid();
  try {
    const { id } = req.params;
    await db.collection('households').doc(id).delete();
    log(req, 'DELETE-done', { id });
    res.json({ ok: true });
  } catch (e) {
    console.error('[DELETE /households/:id] error:', e);
    res.status(500).json({ ok: false, error: e.message });
  }
});

module.exports = router;
