// ============================================================
// Routes koleksi (Collections)
// Base path: /collections (didaftarkan di app.js)
// ============================================================
const express = require('express');
const router = express.Router();
const {
  getCollections,
  getCollectionById,
  createCollection,
  updateCollection
} = require('../controllers/collectionController');
const { verifyToken } = require('../middleware/auth');

router.get('/', verifyToken, getCollections);
router.get('/:id', verifyToken, getCollectionById);
router.post('/', verifyToken, createCollection);
router.put('/:id', verifyToken, updateCollection);

module.exports = router;
