// ============================================================
// Routes kategori
// Base path: /categories (didaftarkan di app.js)
// ============================================================
const express = require('express');
const router = express.Router();
const { getCategories, getCategoryById } = require('../controllers/categoryController');
const { verifyToken } = require('../middleware/auth');

// Semua endpoint kategori mewajibkan user sudah login
router.get('/', verifyToken, getCategories);
router.get('/:id', verifyToken, getCategoryById);

module.exports = router;
