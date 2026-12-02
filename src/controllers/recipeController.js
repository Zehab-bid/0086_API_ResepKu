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
  const id = Number(rawId);
  return Number.isInteger(id) && id > 0 ? id : null;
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

module.exports = {
  getRecipes,
  getRecipeById
};
