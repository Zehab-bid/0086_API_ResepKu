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

/** Validasi field bahan untuk tambah dan ubah */
function validateIngredientInput(body) {
  const { nama_bahan, jumlah, satuan, catatan } = body || {};

  if (typeof nama_bahan !== 'string' || nama_bahan.trim().length === 0) {
    return { error: 'Nama bahan wajib diisi' };
  }
  const cleanNama = nama_bahan.trim();
  if (cleanNama.length > 100) {
    return { error: 'Nama bahan maksimal 100 karakter' };
  }

  const normalizeOptional = (val, label, maxLen) => {
    if (val === undefined || val === null) return { value: null };
    if (typeof val !== 'string') return { error: `${label} harus berupa teks` };
    const trimmed = val.trim();
    if (trimmed.length > maxLen) return { error: `${label} maksimal ${maxLen} karakter` };
    return { value: trimmed.length > 0 ? trimmed : null };
  };

  const jml = normalizeOptional(jumlah, 'Jumlah', 30);
  if (jml.error) return { error: jml.error };

  const stn = normalizeOptional(satuan, 'Satuan', 30);
  if (stn.error) return { error: stn.error };

  const ctn = normalizeOptional(catatan, 'Catatan', 255);
  if (ctn.error) return { error: ctn.error };

  return {
    error: null,
    data: {
      nama_bahan: cleanNama,
      jumlah: jml.value,
      satuan: stn.value,
      catatan: ctn.value
    }
  };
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

// ============================================================
// POST /recipes/:id/ingredients
// HANYA pemilik resep.
// ============================================================
async function createIngredient(req, res) {
  const recipeId = parsePositiveId(req.params.id);
  if (!recipeId) {
    return err(res, 'ID resep tidak valid', 400);
  }

  const { error, data } = validateIngredientInput(req.body);
  if (error) {
    return err(res, error, 400);
  }

  try {
    const [recipes] = await pool.execute(
      'SELECT id, user_id FROM recipes WHERE id = ?',
      [recipeId]
    );
    if (recipes.length === 0) {
      return err(res, 'Resep tidak ditemukan', 404);
    }
    if (recipes[0].user_id !== req.user.id) {
      return err(res, 'Hanya pembuat resep yang dapat menambahkan bahan', 403);
    }

    const [result] = await pool.execute(
      'INSERT INTO ingredients (recipe_id, nama_bahan, jumlah, satuan, catatan) VALUES (?, ?, ?, ?, ?)',
      [recipeId, data.nama_bahan, data.jumlah, data.satuan, data.catatan]
    );

    return ok(
      res,
      {
        id: result.insertId,
        recipe_id: recipeId,
        ...data
      },
      'Bahan berhasil ditambahkan',
      201
    );
  } catch (e) {
    console.error('createIngredient error:', e);
    return err(res, 'Terjadi kesalahan server', 500);
  }
}

// ============================================================
// PUT /ingredients/:id
// HANYA pemilik resep terkait (cek lewat JOIN ke recipes).
// ============================================================
async function updateIngredient(req, res) {
  const id = parsePositiveId(req.params.id);
  if (!id) {
    return err(res, 'ID bahan tidak valid', 400);
  }

  const { error, data } = validateIngredientInput(req.body);
  if (error) {
    return err(res, error, 400);
  }

  try {
    const [rows] = await pool.execute(
      `SELECT i.id, i.recipe_id, r.user_id
       FROM ingredients i
       JOIN recipes r ON i.recipe_id = r.id
       WHERE i.id = ?`,
      [id]
    );
    if (rows.length === 0) {
      return err(res, 'Bahan tidak ditemukan', 404);
    }
    if (rows[0].user_id !== req.user.id) {
      return err(res, 'Hanya pembuat resep yang dapat mengubah bahan ini', 403);
    }

    await pool.execute(
      'UPDATE ingredients SET nama_bahan = ?, jumlah = ?, satuan = ?, catatan = ? WHERE id = ?',
      [data.nama_bahan, data.jumlah, data.satuan, data.catatan, id]
    );

    return ok(
      res,
      { id, recipe_id: rows[0].recipe_id, ...data },
      'Bahan berhasil diperbarui'
    );
  } catch (e) {
    console.error('updateIngredient error:', e);
    return err(res, 'Terjadi kesalahan server', 500);
  }
}

// ============================================================
// DELETE /ingredients/:id
// HANYA pemilik resep terkait (cek lewat JOIN ke recipes).
// ============================================================
async function deleteIngredient(req, res) {
  const id = parsePositiveId(req.params.id);
  if (!id) {
    return err(res, 'ID bahan tidak valid', 400);
  }

  try {
    const [rows] = await pool.execute(
      `SELECT i.id, r.user_id
       FROM ingredients i
       JOIN recipes r ON i.recipe_id = r.id
       WHERE i.id = ?`,
      [id]
    );
    if (rows.length === 0) {
      return err(res, 'Bahan tidak ditemukan', 404);
    }
    if (rows[0].user_id !== req.user.id) {
      return err(res, 'Hanya pembuat resep yang dapat menghapus bahan ini', 403);
    }

    await pool.execute('DELETE FROM ingredients WHERE id = ?', [id]);
    return ok(res, null, 'Bahan berhasil dihapus');
  } catch (e) {
    console.error('deleteIngredient error:', e);
    return err(res, 'Terjadi kesalahan server', 500);
  }
}

module.exports = {
  getIngredients,
  createIngredient,
  updateIngredient,
  deleteIngredient
};
