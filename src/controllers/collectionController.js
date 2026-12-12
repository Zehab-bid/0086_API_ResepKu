// ============================================================
// Controller Koleksi (Collections)
// Mengelola daftar, detail, tambah, ubah, hapus koleksi,
// serta tambah & keluarkan resep dari koleksi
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

function formatCollection(row) {
  return {
    id: row.id,
    user_id: row.user_id,
    nama: row.nama,
    deskripsi: row.deskripsi,
    recipe_count: Number(row.recipe_count ?? 0)
  };
}

// ============================================================
// GET /collections?q=
// Login required. Hanya menampilkan koleksi milik user yang login.
// ============================================================
async function getCollections(req, res) {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    let sql = `
      SELECT c.id, c.user_id, c.nama, c.deskripsi, COUNT(cr.recipe_id) AS recipe_count
      FROM collections c
      LEFT JOIN collection_recipes cr ON cr.collection_id = c.id
      WHERE c.user_id = ?
    `;
    const params = [req.user.id];

    if (q.length > 0) {
      sql += ' AND c.nama LIKE ?';
      params.push(`%${q}%`);
    }

    sql += ' GROUP BY c.id, c.user_id, c.nama, c.deskripsi ORDER BY c.id DESC';

    const [rows] = await pool.execute(sql, params);
    return ok(res, rows.map(formatCollection), 'Daftar koleksi berhasil diambil');
  } catch (e) {
    console.error('getCollections error:', e);
    return err(res, 'Terjadi kesalahan server', 500);
  }
}

// ============================================================
// GET /collections/:id
// Login required, HANYA pemilik. Kembalikan detail + daftar resep.
// ============================================================
async function getCollectionById(req, res) {
  const id = parsePositiveId(req.params.id);
  if (!id) {
    return err(res, 'ID koleksi tidak valid', 400);
  }

  try {
    const [rows] = await pool.execute(
      `SELECT c.id, c.user_id, c.nama, c.deskripsi, COUNT(cr.recipe_id) AS recipe_count
       FROM collections c
       LEFT JOIN collection_recipes cr ON cr.collection_id = c.id
       WHERE c.id = ?
       GROUP BY c.id, c.user_id, c.nama, c.deskripsi`,
      [id]
    );
    if (rows.length === 0) {
      return err(res, 'Koleksi tidak ditemukan', 404);
    }

    const collection = formatCollection(rows[0]);
    if (collection.user_id !== req.user.id) {
      return err(res, 'Anda tidak memiliki akses ke koleksi ini', 403);
    }

    const [recipes] = await pool.execute(
      `SELECT r.id, r.judul, r.foto_url, cat.nama AS category_name
       FROM collection_recipes cr
       JOIN recipes r ON cr.recipe_id = r.id
       LEFT JOIN categories cat ON r.category_id = cat.id
       WHERE cr.collection_id = ?
       ORDER BY r.id DESC`,
      [id]
    );

    return ok(res, { ...collection, recipes }, 'Detail koleksi berhasil diambil');
  } catch (e) {
    console.error('getCollectionById error:', e);
    return err(res, 'Terjadi kesalahan server', 500);
  }
}

module.exports = {
  getCollections,
  getCollectionById
};
