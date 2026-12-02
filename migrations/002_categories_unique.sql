-- ============================================================
-- Migrasi 002: Tambah constraint UNIQUE pada nama kategori
-- Jalankan sekali pada database yang sudah ada
-- ============================================================
USE resepku_db;

ALTER TABLE categories
  ADD CONSTRAINT uq_categories_nama UNIQUE (nama);
