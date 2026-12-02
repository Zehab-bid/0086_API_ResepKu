// ============================================================
// Controller Kategori
// Mengelola operasi baca, cari, tambah, ubah, dan hapus kategori
// ============================================================
const pool = require('../config/database');
const { ok, err } = require('../utils/response');

/** Helper format baris kategori dari MySQL agar tipe angka konsisten */
function formatCategory(row) {
  return {
    id: row.id,
    nama: row.nama,
    deskripsi: row.deskripsi,
    recipe_count: Number(row.recipe_count ?? 0)
  };
}

// ============================================================
// GET /categories?q=
// Semua user login. Cari berdasarkan nama (opsional), urut A-Z,
// sertakan jumlah resep (recipe_count) lewat LEFT JOIN.
// ============================================================
async function getCategories(req, res) {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';

    let sql = `
      SELECT c.id, c.nama, c.deskripsi, COUNT(r.id) AS recipe_count
      FROM categories c
      LEFT JOIN recipes r ON r.category_id = c.id
    `;
    const params = [];

    if (q.length > 0) {
      sql += ' WHERE c.nama LIKE ?';
      params.push(`%${q}%`);
    }

    sql += ' GROUP BY c.id, c.nama, c.deskripsi ORDER BY c.nama ASC';

    const [rows] = await pool.execute(sql, params);
    return ok(res, rows.map(formatCategory), 'Daftar kategori berhasil diambil');
  } catch (e) {
    console.error('getCategories error:', e);
    return err(res, 'Terjadi kesalahan server', 500);
  }
}

// ============================================================
// GET /categories/:id
// Semua user login. Ambil detail 1 kategori beserta jumlah resep.
// ============================================================
async function getCategoryById(req, res) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return err(res, 'ID kategori tidak valid', 400);
  }

  try {
    const [rows] = await pool.execute(
      `SELECT c.id, c.nama, c.deskripsi, COUNT(r.id) AS recipe_count
       FROM categories c
       LEFT JOIN recipes r ON r.category_id = c.id
       WHERE c.id = ?
       GROUP BY c.id, c.nama, c.deskripsi`,
      [id]
    );

    if (rows.length === 0) {
      return err(res, 'Kategori tidak ditemukan', 404);
    }

    return ok(res, formatCategory(rows[0]), 'Detail kategori berhasil diambil');
  } catch (e) {
    console.error('getCategoryById error:', e);
    return err(res, 'Terjadi kesalahan server', 500);
  }
}

module.exports = {
  getCategories,
  getCategoryById
};
