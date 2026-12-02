// ============================================================
// Routes kategori
// Base path: /categories (didaftarkan di app.js)
// ============================================================
const express = require('express');
const router = express.Router();
const {
  getCategories,
  getCategoryById,
  createCategory,
  updateCategory,
  deleteCategory
} = require('../controllers/categoryController');
const { verifyToken, requireRole } = require('../middleware/auth');

// Semua endpoint kategori mewajibkan user sudah login
router.get('/', verifyToken, getCategories);
router.get('/:id', verifyToken, getCategoryById);

// Tambah, ubah, dan hapus kategori khusus admin
router.post('/', verifyToken, requireRole('admin'), createCategory);
router.put('/:id', verifyToken, requireRole('admin'), updateCategory);
router.delete('/:id', verifyToken, requireRole('admin'), deleteCategory);

module.exports = router;
