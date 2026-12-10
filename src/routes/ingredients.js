// ============================================================
// Routes bahan resep (ingredients)
// Base path: /ingredients (didaftarkan di app.js)
// ============================================================
const express = require('express');
const router = express.Router();
const { updateIngredient, deleteIngredient } = require('../controllers/ingredientController');
const { verifyToken } = require('../middleware/auth');

router.put('/:id', verifyToken, updateIngredient);
router.delete('/:id', verifyToken, deleteIngredient);

module.exports = router;
