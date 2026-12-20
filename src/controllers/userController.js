// ============================================================
// Controller Manajemen Pengguna (Khusus Admin)
// Jangan pernah mengembalikan password_hash di response JSON
// ============================================================
const bcrypt = require('bcrypt');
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
// GET /users?q=
// HANYA admin. Pencarian LIKE nama atau email.
// ============================================================
async function getUsers(req, res) {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    let sql = 'SELECT id, nama, email, role, created_at FROM users';
    const params = [];

    if (q.length > 0) {
      sql += ' WHERE nama LIKE ? OR email LIKE ?';
      const keyword = `%${q}%`;
      params.push(keyword, keyword);
    }

    sql += ' ORDER BY id DESC';

    const [rows] = await pool.execute(sql, params);
    return ok(res, rows, 'Daftar pengguna berhasil diambil');
  } catch (e) {
    console.error('getUsers error:', e);
    return err(res, 'Terjadi kesalahan server', 500);
  }
}

// ============================================================
// GET /users/:id
// HANYA admin. Detail 1 pengguna tanpa password_hash.
// ============================================================
async function getUserById(req, res) {
  const id = parsePositiveId(req.params.id);
  if (!id) {
    return err(res, 'ID pengguna tidak valid', 400);
  }

  try {
    const [rows] = await pool.execute(
      'SELECT id, nama, email, role, created_at FROM users WHERE id = ?',
      [id]
    );
    if (rows.length === 0) {
      return err(res, 'Pengguna tidak ditemukan', 404);
    }
    return ok(res, rows[0], 'Detail pengguna berhasil diambil');
  } catch (e) {
    console.error('getUserById error:', e);
    return err(res, 'Terjadi kesalahan server', 500);
  }
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

// ============================================================
// POST /users
// HANYA admin. Buat user baru dengan role 'admin' atau 'user'.
// ============================================================
async function createUser(req, res) {
  const { nama, email, password, role } = req.body || {};

  if (typeof nama !== 'string' || nama.trim().length < 2) {
    return err(res, 'Nama minimal 2 karakter', 400);
  }
  if (typeof email !== 'string' || !isValidEmail(email.trim())) {
    return err(res, 'Format email tidak valid', 400);
  }
  if (typeof password !== 'string' || password.length < 8) {
    return err(res, 'Password minimal 8 karakter', 400);
  }
  const cleanRole = typeof role === 'string' ? role.trim().toLowerCase() : 'user';
  if (cleanRole !== 'admin' && cleanRole !== 'user') {
    return err(res, 'Role harus admin atau user', 400);
  }

  const cleanNama = nama.trim();
  const cleanEmail = email.trim().toLowerCase();

  try {
    const [existing] = await pool.execute(
      'SELECT id FROM users WHERE email = ?',
      [cleanEmail]
    );
    if (existing.length > 0) {
      return err(res, 'Email sudah terdaftar', 409);
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const [result] = await pool.execute(
      'INSERT INTO users (nama, email, password_hash, role) VALUES (?, ?, ?, ?)',
      [cleanNama, cleanEmail, passwordHash, cleanRole]
    );

    const [created] = await pool.execute(
      'SELECT id, nama, email, role, created_at FROM users WHERE id = ?',
      [result.insertId]
    );
    return ok(res, created[0], 'Pengguna berhasil ditambahkan', 201);
  } catch (e) {
    if (e.code === 'ER_DUP_ENTRY') {
      return err(res, 'Email sudah terdaftar', 409);
    }
    console.error('createUser error:', e);
    return err(res, 'Terjadi kesalahan server', 500);
  }
}

// ============================================================
// PUT /users/:id
// HANYA admin. Mengubah nama dan role (tidak mengubah password).
// ============================================================
async function updateUser(req, res) {
  const id = parsePositiveId(req.params.id);
  if (!id) {
    return err(res, 'ID pengguna tidak valid', 400);
  }

  const { nama, role } = req.body || {};
  if (typeof nama !== 'string' || nama.trim().length < 2) {
    return err(res, 'Nama minimal 2 karakter', 400);
  }
  const cleanRole = typeof role === 'string' ? role.trim().toLowerCase() : '';
  if (cleanRole !== 'admin' && cleanRole !== 'user') {
    return err(res, 'Role harus admin atau user', 400);
  }

  try {
    const [existing] = await pool.execute('SELECT id FROM users WHERE id = ?', [id]);
    if (existing.length === 0) {
      return err(res, 'Pengguna tidak ditemukan', 404);
    }

    await pool.execute(
      'UPDATE users SET nama = ?, role = ? WHERE id = ?',
      [nama.trim(), cleanRole, id]
    );

    const [updated] = await pool.execute(
      'SELECT id, nama, email, role, created_at FROM users WHERE id = ?',
      [id]
    );
    return ok(res, updated[0], 'Pengguna berhasil diperbarui');
  } catch (e) {
    console.error('updateUser error:', e);
    return err(res, 'Terjadi kesalahan server', 500);
  }
}

// ============================================================
// DELETE /users/:id
// HANYA admin. Tolak 400 jika menghapus akun sendiri.
// Alihkan kepemilikan resep & koleksi ke admin agar data tidak ikut terhapus
// oleh ON DELETE CASCADE, lalu hapus refresh_tokens & akun user.
// ============================================================
async function deleteUser(req, res) {
  const id = parsePositiveId(req.params.id);
  if (!id) {
    return err(res, 'ID pengguna tidak valid', 400);
  }

  if (id === req.user.id) {
    return err(res, 'Admin tidak dapat menghapus akun miliknya sendiri', 400);
  }

  try {
    const [existing] = await pool.execute('SELECT id FROM users WHERE id = ?', [id]);
    if (existing.length === 0) {
      return err(res, 'Pengguna tidak ditemukan', 404);
    }

    await pool.execute('UPDATE recipes SET user_id = ? WHERE user_id = ?', [req.user.id, id]);
    await pool.execute('UPDATE collections SET user_id = ? WHERE user_id = ?', [req.user.id, id]);
    await pool.execute('DELETE FROM refresh_tokens WHERE user_id = ?', [id]);
    await pool.execute('DELETE FROM users WHERE id = ?', [id]);

    return ok(res, null, 'Pengguna berhasil dihapus');
  } catch (e) {
    console.error('deleteUser error:', e);
    return err(res, 'Terjadi kesalahan server', 500);
  }
}

module.exports = {
  getUsers,
  getUserById,
  createUser,
  updateUser,
  deleteUser
};
