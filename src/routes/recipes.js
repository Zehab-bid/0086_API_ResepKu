// ============================================================
// Routes resep
// Base path: /recipes (didaftarkan di app.js)
// ============================================================
const express = require('express');
const router = express.Router();
const { getRecipes, getRecipeById } = require('../controllers/recipeController');
const { verifyToken } = require('../middleware/auth');

router.get('/', verifyToken, getRecipes);
router.get('/:id', verifyToken, getRecipeById);

module.exports = router;
