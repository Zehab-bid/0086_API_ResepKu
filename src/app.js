require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const pool = require('./config/database');

// Import routes
const authRoutes = require('./routes/auth');
const categoryRoutes = require('./routes/categories');
const recipeRoutes = require('./routes/recipes');
const ingredientRoutes = require('./routes/ingredients');
const uploadRoutes = require('./routes/upload');
const collectionRoutes = require('./routes/collections');
const userRoutes = require('./routes/users');

const app = express();
const PORT = process.env.PORT || 3000;

// Pastikan folder uploads ada & sajikan secara statis
const uploadsDir = path.join(__dirname, '../uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

// ===== Middleware global =====
app.use(cors());                        // izinkan cross-origin request (Android)
app.use(express.json());                // parse body JSON
app.use('/uploads', express.static(uploadsDir));

// ===== Routes =====
app.use('/auth', authRoutes);
app.use('/categories', categoryRoutes);
app.use('/recipes', recipeRoutes);
app.use('/ingredients', ingredientRoutes);
app.use('/upload', uploadRoutes);
app.use('/collections', collectionRoutes);
app.use('/users', userRoutes);

// Route health-check
app.get('/', (req, res) => {
  res.json({ success: true, message: 'ResepKu API berjalan 🍽️' });
});

// ===== Error handler global =====
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ success: false, message: 'Internal server error' });
});

// ===== Start server =====
async function start() {
  try {
    // Uji koneksi database sebelum server menerima request
    await pool.getConnection();
    console.log('✅ Terhubung ke MySQL');
    app.listen(PORT, () => {
      console.log(`🚀 Server berjalan di http://localhost:${PORT}`);
    });
  } catch (err) {
    console.error('❌ Gagal konek ke MySQL:', err.message);
    process.exit(1);
  }
}

start();
