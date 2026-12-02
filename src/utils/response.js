// ============================================================
// Helper respons JSON yang konsisten untuk semua endpoint
// Format: { success, message, data }
// ============================================================

const ok = (res, data, message = 'Berhasil', status = 200) =>
  res.status(status).json({ success: true, message, data });

const err = (res, message = 'Terjadi kesalahan', status = 400) =>
  res.status(status).json({ success: false, message, data: null });

module.exports = { ok, err };
