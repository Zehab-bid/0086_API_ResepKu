// ============================================================
// Route upload foto resep
// Base path: /upload (didaftarkan di app.js)
// ============================================================
const express = require('express');
const fs = require('fs');
const path = require('path');
const multer = require('multer');
const { verifyToken } = require('../middleware/auth');
const { ok, err } = require('../utils/response');

const router = express.Router();

const uploadDir = path.join(__dirname, '../../uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const safeExt = ext === '.png' ? '.png' : '.jpg';
    const uniqueName = `${Date.now()}-${Math.round(Math.random() * 1e9)}${safeExt}`;
    cb(null, uniqueName);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 2 * 1024 * 1024 }, // Maksimal 2 MB
  fileFilter: (req, file, cb) => {
    const allowedMime = ['image/jpeg', 'image/jpg', 'image/png'];
    const ext = path.extname(file.originalname).toLowerCase();
    const allowedExt = ['.jpg', '.jpeg', '.png'];

    if (allowedMime.includes(file.mimetype) && allowedExt.includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error('FORMAT_INVALID'));
    }
  }
});

// POST /upload - login required, field multipart bernama "foto"
router.post('/', verifyToken, (req, res) => {
  upload.single('foto')(req, res, (uploadErr) => {
    if (uploadErr) {
      if (uploadErr.code === 'LIMIT_FILE_SIZE') {
        return err(res, 'Ukuran foto maksimal 2 MB', 400);
      }
      if (uploadErr.message === 'FORMAT_INVALID') {
        return err(res, 'Format foto harus JPG atau PNG', 400);
      }
      return err(res, 'Gagal mengunggah foto', 400);
    }

    if (!req.file) {
      return err(res, 'File foto wajib diunggah', 400);
    }

    const fotoUrl = `/uploads/${req.file.filename}`;
    return ok(res, { foto_url: fotoUrl }, 'Foto berhasil diunggah', 201);
  });
});

module.exports = router;
