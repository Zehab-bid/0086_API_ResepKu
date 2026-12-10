// ============================================================
// Controller Resep
// Mengelola daftar, pencarian, filter, detail, tambah, ubah, dan hapus resep
// ============================================================
const pool = require('../config/database');
const { ok, err } = require('../utils/response');

const DIFFICULTY_MAP = {
  mudah: 'Mudah',
  sedang: 'Sedang',
  sulit: 'Sulit'
};

/** Helper format kesulitan agar rapi di JSON (Mudah / Sedang / Sulit) */
function formatDifficulty(value) {
  if (!value) return 'Mudah';
  return DIFFICULTY_MAP[String(value).toLowerCase()] || 'Mudah';
}

/** Helper format baris resep dari MySQL */
function formatRecipe(row) {
  return {
    id: row.id,
    user_id: row.user_id,
    category_id: row.category_id,
    judul: row.judul,
    deskripsi: row.deskripsi,
    langkah: row.langkah,
    durasi_menit: Number(row.durasi_menit ?? 0),
    porsi: Number(row.porsi ?? 0),
    kesulitan: formatDifficulty(row.kesulitan),
    foto_url: row.foto_url,
    is_public: Boolean(row.is_public),
    created_at: row.created_at,
    author_name: row.author_name,
    category_name: row.category_name
  };
}

function parsePositiveId(rawId) {
  if (typeof rawId === 'boolean' || rawId === null || rawId === undefined || String(rawId).trim() === '') {
    return null;
  }
  const id = Number(rawId);
  return Number.isInteger(id) && id > 0 ? id : null;
}

/**
 * Validasi payload tambah / ubah resep.
 * Mengembalikan { error, data } agar tidak ada duplikasi validasi antara POST dan PUT.
 */
function validateRecipeInput(body) {
  const {
    judul,
    category_id,
    deskripsi,
    langkah,
    durasi_menit,
    porsi,
    kesulitan,
    is_public
  } = body || {};

  if (typeof judul !== 'string' || judul.trim().length === 0) {
    return { error: 'Judul resep wajib diisi' };
  }
  const cleanJudul = judul.trim();
  if (cleanJudul.length > 120) {
    return { error: 'Judul resep maksimal 120 karakter' };
  }

  const categoryId = parsePositiveId(category_id);
  if (!categoryId) {
    return { error: 'Kategori wajib dipilih' };
  }

  const durasi = parsePositiveId(durasi_menit);
  if (!durasi) {
    return { error: 'Durasi memasak harus bilangan bulat minimal 1 menit' };
  }

  const porsiNum = parsePositiveId(porsi);
  if (!porsiNum) {
    return { error: 'Porsi harus bilangan bulat minimal 1' };
  }

  if (typeof kesulitan !== 'string' || !DIFFICULTY_MAP[kesulitan.trim().toLowerCase()]) {
    return { error: 'Kesulitan harus salah satu dari Mudah, Sedang, atau Sulit' };
  }
  const normalizedDifficulty = kesulitan.trim().toLowerCase();

  if (typeof is_public !== 'boolean') {
    return { error: 'Status publikasi (is_public) harus berupa boolean' };
  }

  let cleanDeskripsi = null;
  if (deskripsi !== undefined && deskripsi !== null) {
    if (typeof deskripsi !== 'string') {
      return { error: 'Deskripsi harus berupa teks' };
    }
    const trimmed = deskripsi.trim();
    cleanDeskripsi = trimmed.length > 0 ? trimmed : null;
  }

  let cleanLangkah = null;
  if (langkah !== undefined && langkah !== null) {
    if (typeof langkah !== 'string') {
      return { error: 'Langkah memasak harus berupa teks' };
    }
    const trimmed = langkah.trim();
    cleanLangkah = trimmed.length > 0 ? trimmed : null;
  }

  let cleanFotoUrl = null;
  if (body?.foto_url !== undefined && body?.foto_url !== null) {
    if (typeof body.foto_url !== 'string') {
      return { error: 'URL foto harus berupa teks' };
    }
    const trimmedFoto = body.foto_url.trim();
    if (trimmedFoto.length > 500) {
      return { error: 'URL foto maksimal 500 karakter' };
    }
    cleanFotoUrl = trimmedFoto.length > 0 ? trimmedFoto : null;
  }

  return {
    error: null,
    data: {
      judul: cleanJudul,
      category_id: categoryId,
      deskripsi: cleanDeskripsi,
      langkah: cleanLangkah,
      durasi_menit: durasi,
      porsi: porsiNum,
      kesulitan: normalizedDifficulty,
      foto_url: cleanFotoUrl,
      is_public
    }
  };
}

const BASE_RECIPE_SELECT = `
  SELECT
    r.id, r.user_id, r.category_id, r.judul, r.deskripsi, r.langkah,
    r.durasi_menit, r.porsi, r.kesulitan, r.foto_url, r.is_public, r.created_at,
    u.nama AS author_name,
    c.nama AS category_name
  FROM recipes r
  JOIN users u ON r.user_id = u.id
  LEFT JOIN categories c ON r.category_id = c.id
`;

async function findRecipeWithJoins(id) {
  const [rows] = await pool.execute(`${BASE_RECIPE_SELECT} WHERE r.id = ?`, [id]);
  return rows.length > 0 ? formatRecipe(rows[0]) : null;
}

// ============================================================
// GET /recipes?q=&category=&mine=
// Semua user login.
// - Publik + milik sendiri (admin melihat semua)
// - q mencari di judul ATAU nama bahan (subquery EXISTS)
// - category = id kategori, mine=true = hanya milik sendiri
// ============================================================
async function getRecipes(req, res) {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const mine = req.query.mine === 'true' || req.query.mine === '1';
    const rawCategory = req.query.category;

    const conditions = [];
    const params = [];

    if (mine) {
      conditions.push('r.user_id = ?');
      params.push(req.user.id);
    } else if (req.user.role !== 'admin') {
      conditions.push('(r.is_public = 1 OR r.user_id = ?)');
      params.push(req.user.id);
    }

    if (rawCategory !== undefined && String(rawCategory).trim() !== '') {
      const categoryId = parsePositiveId(rawCategory);
      if (!categoryId) {
        return err(res, 'Parameter category tidak valid', 400);
      }
      conditions.push('r.category_id = ?');
      params.push(categoryId);
    }

    if (q.length > 0) {
      const keyword = `%${q}%`;
      conditions.push(`(
        r.judul LIKE ?
        OR EXISTS (
          SELECT 1 FROM ingredients i
          WHERE i.recipe_id = r.id AND i.nama_bahan LIKE ?
        )
      )`);
      params.push(keyword, keyword);
    }

    let sql = BASE_RECIPE_SELECT;
    if (conditions.length > 0) {
      sql += ' WHERE ' + conditions.join(' AND ');
    }
    sql += ' ORDER BY r.created_at DESC, r.id DESC';

    const [rows] = await pool.execute(sql, params);
    return ok(res, rows.map(formatRecipe), 'Daftar resep berhasil diambil');
  } catch (e) {
    console.error('getRecipes error:', e);
    return err(res, 'Terjadi kesalahan server', 500);
  }
}

// ============================================================
// GET /recipes/:id
// Semua user login. Resep privat milik orang lain ditolak 403.
// ============================================================
async function getRecipeById(req, res) {
  const id = parsePositiveId(req.params.id);
  if (!id) {
    return err(res, 'ID resep tidak valid', 400);
  }

  try {
    const recipe = await findRecipeWithJoins(id);
    if (!recipe) {
      return err(res, 'Resep tidak ditemukan', 404);
    }

    if (!recipe.is_public && recipe.user_id !== req.user.id && req.user.role !== 'admin') {
      return err(res, 'Anda tidak memiliki akses ke resep privat ini', 403);
    }

    return ok(res, recipe, 'Detail resep berhasil diambil');
  } catch (e) {
    console.error('getRecipeById error:', e);
    return err(res, 'Terjadi kesalahan server', 500);
  }
}

// ============================================================
// POST /recipes
// Semua user login. Tambah resep baru (foto_url kosong di minggu 3).
// ============================================================
async function createRecipe(req, res) {
  const { error, data } = validateRecipeInput(req.body);
  if (error) {
    return err(res, error, 400);
  }

  try {
    // Pastikan category_id benar-benar ada di tabel categories
    const [categories] = await pool.execute(
      'SELECT id FROM categories WHERE id = ?',
      [data.category_id]
    );
    if (categories.length === 0) {
      return err(res, 'Kategori tidak ditemukan', 400);
    }

    const [result] = await pool.execute(
      `INSERT INTO recipes
       (user_id, category_id, judul, deskripsi, langkah, durasi_menit, porsi, kesulitan, foto_url, is_public)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        req.user.id,
        data.category_id,
        data.judul,
        data.deskripsi,
        data.langkah,
        data.durasi_menit,
        data.porsi,
        data.kesulitan,
        data.foto_url,
        data.is_public ? 1 : 0
      ]
    );

    const created = await findRecipeWithJoins(result.insertId);
    return ok(res, created, 'Resep berhasil ditambahkan', 201);
  } catch (e) {
    console.error('createRecipe error:', e);
    return err(res, 'Terjadi kesalahan server', 500);
  }
}

// ============================================================
// PUT /recipes/:id
// HANYA pemilik resep yang boleh mengubah.
// ============================================================
async function updateRecipe(req, res) {
  const id = parsePositiveId(req.params.id);
  if (!id) {
    return err(res, 'ID resep tidak valid', 400);
  }

  try {
    const existing = await findRecipeWithJoins(id);
    if (!existing) {
      return err(res, 'Resep tidak ditemukan', 404);
    }

    if (existing.user_id !== req.user.id) {
      return err(res, 'Hanya pembuat resep yang dapat mengubah resep ini', 403);
    }

    const { error, data } = validateRecipeInput(req.body);
    if (error) {
      return err(res, error, 400);
    }

    const [categories] = await pool.execute(
      'SELECT id FROM categories WHERE id = ?',
      [data.category_id]
    );
    if (categories.length === 0) {
      return err(res, 'Kategori tidak ditemukan', 400);
    }

    await pool.execute(
      `UPDATE recipes
       SET category_id = ?, judul = ?, deskripsi = ?, langkah = ?,
           durasi_menit = ?, porsi = ?, kesulitan = ?, foto_url = ?, is_public = ?
       WHERE id = ?`,
      [
        data.category_id,
        data.judul,
        data.deskripsi,
        data.langkah,
        data.durasi_menit,
        data.porsi,
        data.kesulitan,
        data.foto_url,
        data.is_public ? 1 : 0,
        id
      ]
    );

    const updated = await findRecipeWithJoins(id);
    return ok(res, updated, 'Resep berhasil diperbarui');
  } catch (e) {
    console.error('updateRecipe error:', e);
    return err(res, 'Terjadi kesalahan server', 500);
  }
}

// ============================================================
// DELETE /recipes/:id
// Pemilik resep ATAU admin. Bahan ikut terhapus otomatis (ON DELETE CASCADE).
// ============================================================
async function deleteRecipe(req, res) {
  const id = parsePositiveId(req.params.id);
  if (!id) {
    return err(res, 'ID resep tidak valid', 400);
  }

  try {
    const existing = await findRecipeWithJoins(id);
    if (!existing) {
      return err(res, 'Resep tidak ditemukan', 404);
    }

    if (existing.user_id !== req.user.id && req.user.role !== 'admin') {
      return err(res, 'Anda tidak memiliki izin untuk menghapus resep ini', 403);
    }

    await pool.execute('DELETE FROM recipes WHERE id = ?', [id]);
    return ok(res, null, 'Resep berhasil dihapus');
  } catch (e) {
    console.error('deleteRecipe error:', e);
    return err(res, 'Terjadi kesalahan server', 500);
  }
}

module.exports = {
  getRecipes,
  getRecipeById,
  createRecipe,
  updateRecipe,
  deleteRecipe
};
