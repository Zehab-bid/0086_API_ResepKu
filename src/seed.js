// ============================================================
// Seed script: buat akun admin dan 5 kategori awal
// Jalankan: npm run seed
// ============================================================
require('dotenv').config();
const bcrypt = require('bcrypt');
const pool = require('./config/database');

async function seed() {
  const conn = await pool.getConnection();
  try {
    console.log('🌱 Memulai proses seed...');

    // ===== Buat akun admin =====
    const saltRounds = 10;
    const passwordHash = await bcrypt.hash('Admin123', saltRounds);

    // Gunakan INSERT IGNORE agar tidak error jika sudah ada
    await conn.execute(
      `INSERT IGNORE INTO users (nama, email, password_hash, role)
       VALUES (?, ?, ?, 'admin')`,
      ['Administrator', 'admin@resepku.com', passwordHash]
    );
    console.log('✅ Akun admin dibuat: admin@resepku.com / Admin123');

    // ===== Buat 5 kategori awal =====
    const categories = [
      ['Sarapan',    'Resep-resep untuk menu sarapan pagi'],
      ['Makan Siang','Resep hidangan untuk makan siang'],
      ['Makan Malam','Resep hidangan untuk makan malam'],
      ['Dessert',    'Kue, puding, dan hidangan penutup'],
      ['Minuman',    'Jus, teh, kopi, dan minuman lainnya'],
    ];

    for (const [nama, deskripsi] of categories) {
      // Cek dulu apakah sudah ada
      const [rows] = await conn.execute(
        'SELECT id FROM categories WHERE nama = ?', [nama]
      );
      if (rows.length === 0) {
        await conn.execute(
          'INSERT INTO categories (nama, deskripsi) VALUES (?, ?)',
          [nama, deskripsi]
        );
        console.log(`✅ Kategori "${nama}" ditambahkan`);
      } else {
        console.log(`⏭️  Kategori "${nama}" sudah ada, dilewati`);
      }
    }

    // ===== Buat 3 contoh resep publik milik admin (kategori berbeda) =====
    const [adminRows] = await conn.execute(
      'SELECT id FROM users WHERE email = ?', ['admin@resepku.com']
    );
    const adminId = adminRows[0]?.id;

    if (adminId) {
      const sampleRecipes = [
        {
          categoryName: 'Sarapan',
          judul: 'Nasi Goreng Kampung',
          deskripsi: 'Nasi goreng sederhana dengan bumbu terasi dan telur ceplok.',
          langkah: '1. Tumis bawang merah, bawang putih, dan cabai.\n2. Masukkan nasi putih dan kecap manis.\n3. Aduk rata hingga harum, sajikan dengan telur ceplok.',
          durasi_menit: 20,
          porsi: 2,
          kesulitan: 'mudah'
        },
        {
          categoryName: 'Makan Siang',
          judul: 'Soto Ayam Lamongan',
          deskripsi: 'Soto ayam berkuah kuning segar lengkap dengan koya gurih.',
          langkah: '1. Rebus ayam hingga empuk, suwir dagingnya.\n2. Tumis bumbu halus dan masukkan ke dalam kaldu.\n3. Sajikan dengan bihun, kol, telur rebus, dan taburan koya.',
          durasi_menit: 45,
          porsi: 4,
          kesulitan: 'sedang'
        },
        {
          categoryName: 'Dessert',
          judul: 'Puding Cokelat Karamel',
          deskripsi: 'Puding cokelat lembut dengan saus karamel manis di atasnya.',
          langkah: '1. Masak bubuk agar-agar, susu cair, gula, dan cokelat bubuk hingga mendidih.\n2. Tuang ke cetakan dan dinginkan.\n3. Siram saus karamel sebelum disajikan.',
          durasi_menit: 30,
          porsi: 6,
          kesulitan: 'mudah'
        }
      ];

      for (const item of sampleRecipes) {
        const [catRows] = await conn.execute(
          'SELECT id FROM categories WHERE nama = ?', [item.categoryName]
        );
        const categoryId = catRows[0]?.id ?? null;

        const [existingRecipe] = await conn.execute(
          'SELECT id FROM recipes WHERE judul = ? AND user_id = ?',
          [item.judul, adminId]
        );
        if (existingRecipe.length === 0) {
          await conn.execute(
            `INSERT INTO recipes
             (user_id, category_id, judul, deskripsi, langkah, durasi_menit, porsi, kesulitan, foto_url, is_public)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, TRUE)`,
            [
              adminId,
              categoryId,
              item.judul,
              item.deskripsi,
              item.langkah,
              item.durasi_menit,
              item.porsi,
              item.kesulitan
            ]
          );
          console.log(`✅ Resep contoh "${item.judul}" ditambahkan`);
        } else {
          console.log(`⏭️  Resep "${item.judul}" sudah ada, dilewati`);
        }
      }
    }

    console.log('\n🎉 Seed selesai!');
  } catch (err) {
    console.error('❌ Error saat seed:', err.message);
  } finally {
    conn.release();
    process.exit(0);
  }
}

seed();
