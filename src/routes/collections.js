// ============================================================
// Routes koleksi (Collections)
// Base path: /collections (didaftarkan di app.js)
// ============================================================
const express = require('express');
const router = express.Router();
const { getCollections, getCollectionById } = require('../controllers/collectionController');
const { verifyToken } = require('../middleware/auth');

router.get('/', verifyToken, getCollections);
router.get('/:id', verifyToken, getCollectionById);

module.exports = router;
