// ============================================================
// Routes resep
// Base path: /recipes (didaftarkan di app.js)
// ============================================================
const express = require('express');
const router = express.Router();
const {
  getRecipes,
  getRecipeById,
  createRecipe,
  updateRecipe,
  deleteRecipe
} = require('../controllers/recipeController');
const { verifyToken } = require('../middleware/auth');

router.get('/', verifyToken, getRecipes);
router.get('/:id', verifyToken, getRecipeById);
router.post('/', verifyToken, createRecipe);
router.put('/:id', verifyToken, updateRecipe);
router.delete('/:id', verifyToken, deleteRecipe);

module.exports = router;
