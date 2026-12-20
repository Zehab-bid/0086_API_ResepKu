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

/** Validasi input tambah / ubah koleksi */
function validateCollectionInput(body) {
  const { nama, deskripsi } = body || {};
  if (typeof nama !== 'string' || nama.trim().length === 0) {
    return { error: 'Nama koleksi wajib diisi' };
  }
  const cleanNama = nama.trim();
  if (cleanNama.length > 100) {
    return { error: 'Nama koleksi maksimal 100 karakter' };
  }

  let cleanDeskripsi = null;
  if (deskripsi !== undefined && deskripsi !== null) {
    if (typeof deskripsi !== 'string') {
      return { error: 'Deskripsi koleksi harus berupa teks' };
    }
    const trimmed = deskripsi.trim();
    if (trimmed.length > 255) {
      return { error: 'Deskripsi koleksi maksimal 255 karakter' };
    }
    cleanDeskripsi = trimmed.length > 0 ? trimmed : null;
  }

  return { error: null, data: { nama: cleanNama, deskripsi: cleanDeskripsi } };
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

// ============================================================
// POST /collections
// Login required. Buat koleksi baru milik user yang login.
// ============================================================
async function createCollection(req, res) {
  const { error, data } = validateCollectionInput(req.body);
  if (error) {
    return err(res, error, 400);
  }

  try {
    const [result] = await pool.execute(
      'INSERT INTO collections (user_id, nama, deskripsi) VALUES (?, ?, ?)',
      [req.user.id, data.nama, data.deskripsi]
    );

    return ok(
      res,
      {
        id: result.insertId,
        user_id: req.user.id,
        nama: data.nama,
        deskripsi: data.deskripsi,
        recipe_count: 0
      },
      'Koleksi berhasil ditambahkan',
      201
    );
  } catch (e) {
    console.error('createCollection error:', e);
    return err(res, 'Terjadi kesalahan server', 500);
  }
}

// ============================================================
// PUT /collections/:id
// Login required, HANYA pemilik.
// ============================================================
async function updateCollection(req, res) {
  const id = parsePositiveId(req.params.id);
  if (!id) {
    return err(res, 'ID koleksi tidak valid', 400);
  }

  const { error, data } = validateCollectionInput(req.body);
  if (error) {
    return err(res, error, 400);
  }

  try {
    const [rows] = await pool.execute(
      'SELECT id, user_id FROM collections WHERE id = ?',
      [id]
    );
    if (rows.length === 0) {
      return err(res, 'Koleksi tidak ditemukan', 404);
    }
    if (rows[0].user_id !== req.user.id) {
      return err(res, 'Hanya pemilik koleksi yang dapat mengubahnya', 403);
    }

    await pool.execute(
      'UPDATE collections SET nama = ?, deskripsi = ? WHERE id = ?',
      [data.nama, data.deskripsi, id]
    );

    const [updatedRows] = await pool.execute(
      `SELECT c.id, c.user_id, c.nama, c.deskripsi, COUNT(cr.recipe_id) AS recipe_count
       FROM collections c
       LEFT JOIN collection_recipes cr ON cr.collection_id = c.id
       WHERE c.id = ?
       GROUP BY c.id, c.user_id, c.nama, c.deskripsi`,
      [id]
    );

    return ok(res, formatCollection(updatedRows[0]), 'Koleksi berhasil diperbarui');
  } catch (e) {
    console.error('updateCollection error:', e);
    return err(res, 'Terjadi kesalahan server', 500);
  }
}

// ============================================================
// DELETE /collections/:id
// Login required, HANYA pemilik. Resep di dalamnya TIDAK ikut terhapus.
// ============================================================
async function deleteCollection(req, res) {
  const id = parsePositiveId(req.params.id);
  if (!id) {
    return err(res, 'ID koleksi tidak valid', 400);
  }

  try {
    const [rows] = await pool.execute(
      'SELECT id, user_id FROM collections WHERE id = ?',
      [id]
    );
    if (rows.length === 0) {
      return err(res, 'Koleksi tidak ditemukan', 404);
    }
    if (rows[0].user_id !== req.user.id) {
      return err(res, 'Hanya pemilik koleksi yang dapat menghapusnya', 403);
    }

    await pool.execute('DELETE FROM collection_recipes WHERE collection_id = ?', [id]);
    await pool.execute('DELETE FROM collections WHERE id = ?', [id]);
    return ok(res, null, 'Koleksi berhasil dihapus');
  } catch (e) {
    console.error('deleteCollection error:', e);
    return err(res, 'Terjadi kesalahan server', 500);
  }
}

module.exports = {
  getCollections,
  getCollectionById,
  createCollection,
  updateCollection,
  deleteCollection
};
