// ============================================================
// Controller Bahan Resep (Ingredients)
// Mengelola daftar, pencarian, tambah, ubah, dan hapus bahan
// ============================================================
const pool = require('../config/database');
const { ok, err } = require('../utils/response');

function parsePositiveId(rawId) {
  if (typeof rawId === 'boolean' || rawId === null || rawId === undefined || String(rawId).trim() === '') {
    return null;
  }
  const id = Number(rawId);
  return Number.isInteger(id) && id > 0 ? id : null;
}

// ============================================================
// GET /recipes/:id/ingredients?q=
// Semua user login yang berhak melihat resep (publik / pemilik / admin).
// ============================================================
async function getIngredients(req, res) {
  const recipeId = parsePositiveId(req.params.id);
  if (!recipeId) {
    return err(res, 'ID resep tidak valid', 400);
  }

  try {
    const [recipes] = await pool.execute(
      'SELECT id, user_id, is_public FROM recipes WHERE id = ?',
      [recipeId]
    );
    if (recipes.length === 0) {
      return err(res, 'Resep tidak ditemukan', 404);
    }

    const recipe = recipes[0];
    if (!recipe.is_public && recipe.user_id !== req.user.id && req.user.role !== 'admin') {
      return err(res, 'Anda tidak memiliki akses ke bahan resep privat ini', 403);
    }

    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    let sql = 'SELECT id, recipe_id, nama_bahan, jumlah, satuan, catatan FROM ingredients WHERE recipe_id = ?';
    const params = [recipeId];

    if (q.length > 0) {
      sql += ' AND nama_bahan LIKE ?';
      params.push(`%${q}%`);
    }

    sql += ' ORDER BY id ASC';

    const [rows] = await pool.execute(sql, params);
    return ok(res, rows, 'Daftar bahan berhasil diambil');
  } catch (e) {
    console.error('getIngredients error:', e);
    return err(res, 'Terjadi kesalahan server', 500);
  }
}

module.exports = {
  getIngredients
};
