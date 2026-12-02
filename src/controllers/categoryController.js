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

/** Helper parse ID integer positif dari parameter URL */
function parsePositiveId(rawId) {
  const id = Number(rawId);
  return Number.isInteger(id) && id > 0 ? id : null;
}

/** Helper ambil 1 kategori lengkap dengan jumlah resepnya */
async function findCategoryWithCount(id) {
  const [rows] = await pool.execute(
    `SELECT c.id, c.nama, c.deskripsi, COUNT(r.id) AS recipe_count
     FROM categories c
     LEFT JOIN recipes r ON r.category_id = c.id
     WHERE c.id = ?
     GROUP BY c.id, c.nama, c.deskripsi`,
    [id]
  );
  return rows.length > 0 ? formatCategory(rows[0]) : null;
}

// ============================================================
// GET /categories/:id
// Semua user login. Ambil detail 1 kategori beserta jumlah resep.
// ============================================================
async function getCategoryById(req, res) {
  const id = parsePositiveId(req.params.id);
  if (!id) {
    return err(res, 'ID kategori tidak valid', 400);
  }

  try {
    const category = await findCategoryWithCount(id);
    if (!category) {
      return err(res, 'Kategori tidak ditemukan', 404);
    }

    return ok(res, category, 'Detail kategori berhasil diambil');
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

// ============================================================
// PUT /categories/:id
// Hanya admin. Ubah nama dan deskripsi kategori.
// ============================================================
async function updateCategory(req, res) {
  const id = parsePositiveId(req.params.id);
  if (!id) {
    return err(res, 'ID kategori tidak valid', 400);
  }

  const { error, nama, deskripsi } = validateCategoryInput(req.body);
  if (error) {
    return err(res, error, 400);
  }

  try {
    const existing = await findCategoryWithCount(id);
    if (!existing) {
      return err(res, 'Kategori tidak ditemukan', 404);
    }

    // Pastikan nama baru belum dipakai kategori lain
    const [duplicate] = await pool.execute(
      'SELECT id FROM categories WHERE LOWER(nama) = LOWER(?) AND id != ?',
      [nama, id]
    );
    if (duplicate.length > 0) {
      return err(res, 'Nama kategori sudah ada', 409);
    }

    await pool.execute(
      'UPDATE categories SET nama = ?, deskripsi = ? WHERE id = ?',
      [nama, deskripsi, id]
    );

    const updated = await findCategoryWithCount(id);
    return ok(res, updated, 'Kategori berhasil diperbarui');
  } catch (e) {
    if (e.code === 'ER_DUP_ENTRY') {
      return err(res, 'Nama kategori sudah ada', 409);
    }
    console.error('updateCategory error:', e);
    return err(res, 'Terjadi kesalahan server', 500);
  }
}

// ============================================================
// DELETE /categories/:id
// Hanya admin. Tolak dengan 409 jika kategori masih dipakai resep.
// ============================================================
async function deleteCategory(req, res) {
  const id = parsePositiveId(req.params.id);
  if (!id) {
    return err(res, 'ID kategori tidak valid', 400);
  }

  try {
    const [existing] = await pool.execute(
      'SELECT id FROM categories WHERE id = ?',
      [id]
    );
    if (existing.length === 0) {
      return err(res, 'Kategori tidak ditemukan', 404);
    }

    // Cek apakah kategori masih dipakai di tabel recipes
    const [used] = await pool.execute(
      'SELECT COUNT(*) AS total FROM recipes WHERE category_id = ?',
      [id]
    );
    if (Number(used[0].total) > 0) {
      return err(
        res,
        'Kategori tidak dapat dihapus karena masih digunakan oleh resep',
        409
      );
    }

    await pool.execute('DELETE FROM categories WHERE id = ?', [id]);
    return ok(res, null, 'Kategori berhasil dihapus');
  } catch (e) {
    console.error('deleteCategory error:', e);
    return err(res, 'Terjadi kesalahan server', 500);
  }
}

module.exports = {
  getCategories,
  getCategoryById,
  createCategory,
  updateCategory,
  deleteCategory
};
