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

/**
 * Validasi payload create/update kategori.
 * Mengembalikan { error, nama, deskripsi } agar logika validasi tidak duplikat.
 */
function validateCategoryInput(body) {
  const rawNama = body?.nama;
  const rawDeskripsi = body?.deskripsi;

  if (typeof rawNama !== 'string' || rawNama.trim().length === 0) {
    return { error: 'Nama kategori wajib diisi' };
  }
  const nama = rawNama.trim();
  if (nama.length > 50) {
    return { error: 'Nama kategori maksimal 50 karakter' };
  }

  let deskripsi = null;
  if (rawDeskripsi !== undefined && rawDeskripsi !== null) {
    if (typeof rawDeskripsi !== 'string') {
      return { error: 'Deskripsi kategori harus berupa teks' };
    }
    const trimmedDesc = rawDeskripsi.trim();
    if (trimmedDesc.length > 255) {
      return { error: 'Deskripsi kategori maksimal 255 karakter' };
    }
    deskripsi = trimmedDesc.length > 0 ? trimmedDesc : null;
  }

  return { error: null, nama, deskripsi };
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

// ============================================================
// POST /categories
// Hanya admin. Tambah kategori baru dengan nama unik.
// ============================================================
async function createCategory(req, res) {
  const { error, nama, deskripsi } = validateCategoryInput(req.body);
  if (error) {
    return err(res, error, 400);
  }

  try {
    // Cek duplikasi nama (case-insensitive)
    const [existing] = await pool.execute(
      'SELECT id FROM categories WHERE LOWER(nama) = LOWER(?)',
      [nama]
    );
    if (existing.length > 0) {
      return err(res, 'Nama kategori sudah ada', 409);
    }

    const [result] = await pool.execute(
      'INSERT INTO categories (nama, deskripsi) VALUES (?, ?)',
      [nama, deskripsi]
    );

    return ok(
      res,
      { id: result.insertId, nama, deskripsi, recipe_count: 0 },
      'Kategori berhasil ditambahkan',
      201
    );
  } catch (e) {
    if (e.code === 'ER_DUP_ENTRY') {
      return err(res, 'Nama kategori sudah ada', 409);
    }
    console.error('createCategory error:', e);
    return err(res, 'Terjadi kesalahan server', 500);
  }
}

module.exports = {
  getCategories,
  getCategoryById,
  createCategory
};
