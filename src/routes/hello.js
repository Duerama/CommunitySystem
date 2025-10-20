// src/routes/hello.js
const express = require('express');
const router = express.Router();

// GET /api/hello/:name
router.get('/:name', (req, res) => {
  const { name } = req.params;
  res.json({ message: `Hello, ${name} 👋` });
});

module.exports = router;
