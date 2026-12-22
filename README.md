# SmartPOS

Aplikasi point-of-sale (POS) berbasis web untuk UMKM dan usaha F&B: katalog produk dengan varian/modifier, layar kasir, tipe order, pajak restoran (PB1) opsional, riwayat struk, stok, shift kasir, pengeluaran, dan ringkasan keuangan.

> **Status:** MVP siap untuk demo dan pilot operasional terbatas, bukan sistem akuntansi penuh. Lihat bagian [Batas Kemampuan MVP](#batas-kemampuan-mvp) sebelum digunakan pada operasional skala besar.

---

## Fitur Utama

### Operasional Kasir & F&B
- **Produk, Varian & Modifier:** Kelola harga modal/jual, stok, batas stok menipis, grup varian wajib (mis. ukuran/suhu), serta modifier/topping berbayar (`/products/{id}/options`).
- **Layar Kasir (POS):** Pencarian nama/SKU, modal pemilih varian & modifier, catatan dapur per item di keranjang, diskon, hitung kembalian tunai, dan metode pembayaran tunai/transfer.
- **Tipe Order & Nomor Meja:** Dukungan `DINE_IN`, `TAKEAWAY`, dan `DELIVERY` beserta nomor meja atau nomor antrean.
- **Pajak Restoran / PB1 Opsional:** Dapat diaktifkan per bisnis oleh Owner (`tax_enabled`, `tax_name`, `tax_rate`), dihitung otomatis setelah diskon (`ROUND_HALF_UP`), dan disimpan sebagai snapshot pada struk.
- **Checkout Aman & Idempoten:** Validasi stok di server dengan penguncian baris produk (`FOR UPDATE`), snapshot harga varian/pajak, serta `idempotency_key` untuk mencegah transaksi ganda akibat koneksi ulang.

### Inventori & Riwayat Transaksi
- **Mutasi Stok Terlacak:** Pencatatan `STOCK_IN`, `STOCK_OUT`, `ADJUSTMENT`, pengurangan otomatis `SALE`, serta pengembalian stok saat pembatalan/retur.
- **Riwayat & Detail Struk:** Filter transaksi berdasarkan tanggal, metode bayar, dan status; menampilkan tipe order, nomor meja, varian terpilih, catatan item, subtotal, diskon, dan pajak.
- **Pembatalan & Retur Penuh:** Mengubah status transaksi menjadi `CANCELLED`, mengembalikan stok produk, dan mencatat pelaku serta alasan di audit log.

### Keuangan, Shift & Kontrol Akses
- **Dashboard Keuangan:** Ringkasan omzet bersih (terpisah dari titipan pajak), penjualan kotor, total pajak, HPP, laba kotor, pengeluaran, estimasi hasil operasional, dan 5 produk terlaris dengan filter rentang tanggal.
- **Shift & Rekonsiliasi Kas:** Buka/tutup shift kasir, kas awal, perkiraan kas sistem, kas aktual, dan selisih kas. Kasir wajib membuka shift sebelum transaksi; Owner/Manager dapat bertransaksi tanpa shift.
- **Manajemen Tim & Audit Trail:** Pembagian peran `OWNER`, `MANAGER`, dan `CASHIER` per bisnis, serta riwayat perubahan harga, stok, transaksi, shift, pengeluaran, dan akun.
- **Analisis AI Opsional:** Ringkasan performa bisnis berbasis LLM (memerlukan `AI_API_KEY`) dengan isolasi otorisasi per bisnis.

---

## Batas Kemampuan MVP

| Area | Kondisi Saat Ini |
| --- | --- |
| **Pembayaran** | Tunai dicatat langsung; transfer/QRIS dicatat sebagai metode bayar tanpa verifikasi mutasi bank/payment gateway otomatis. |
| **Laporan** | Mendukung filter rentang tanggal sesuai `APP_TIMEZONE`. Belum tersedia ekspor CSV/Excel atau perbandingan antarperiode. |
| **Pajak & Keuangan** | Titipan pajak PB1 dipisahkan dari omzet bersih dan laba kotor, namun bukan pelaporan pajak resmi dan belum mencakup penyusutan aset. |
| **Peran & Akses** | Akses berbasis peran `OWNER`, `MANAGER`, `CASHIER` via `business_members`. Pengaturan profil toko dan pajak hanya dapat diubah oleh `OWNER`. |
| **Shift & Kas** | Pencatatan kas awal, kas akhir, dan selisih kas tersedia, tetapi belum terhubung ke laci uang atau printer termal fisik. |
| **Batal / Retur** | Mendukung pembatalan/retur penuh beserta pemulihan stok dan audit log; retur sebagian belum didukung. |
| **Stok Masuk** | Penambahan stok dilakukan lewat penyesuaian stok manual; modul pemasok dan *purchase order* belum tersedia. |
| **Migrasi Database** | Skema database dikelola terversi menggunakan **Alembic** (`backend/alembic/`). |
| **Backup** | Tersedia script `scripts/backup_db.sh` (`pg_dump` dengan retensi). Penjadwalan cron dan uji pemulihan menjadi tanggung jawab operator. |
| **Keamanan Sesi** | Token JWT disimpan di `localStorage` dan ganti sandi dilakukan setelah login (belum ada reset sandi via email). |
| **Skala Outlet** | Dirancang untuk operasional satu outlet per entitas bisnis (multi-cabang terpusat belum didukung). |

---

## Tech Stack

- **Frontend:** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4.
- **Backend:** FastAPI, SQLAlchemy 2, Alembic, Pydantic 2, PostgreSQL.
- **Autentikasi:** JWT (`python-jose`) dan hashing password `bcrypt` (`passlib`).
- **AI (Opsional):** Endpoint chat-completions yang kompatibel dengan OpenAI API.

---

## Struktur Repository

```text
backend/
  alembic/          Migrasi skema database terversi
  app/              Modul auth, businesses, products, sales, expenses, reports, shifts, audit, ai
  scripts/          Script seed data demo (seed_demo.py)
  tests/            Suite pengujian otomatis backend (pytest)
frontend/
  src/app/          Halaman publik, autentikasi, dashboard, kasir POS, produk, transaksi, shift, pengaturan
  src/components/   Komponen UI dan modal varian/modifier
  src/lib/          Klien API, manajemen sesi, dan utilitas format
docs/               PRD, roadmap, panduan demo, dan dokumentasi AI
scripts/            Script operasional (demo.sh, backup_db.sh)
```

---

## Setup & Menjalankan Aplikasi

### 1. Prasyarat
- Python 3.12+
- Node.js 20+ dan npm
- PostgreSQL 14+

### 2. Buat Database
```bash
sudo -u postgres psql -c "CREATE DATABASE smartpos_db;"
```

### 3. Jalankan Backend
```bash
python3 -m venv venv
source venv/bin/activate
pip install -r backend/requirements.txt

cp backend/.env.example backend/.env
# Isi DATABASE_URL dan SECRET_KEY (minimal 32 karakter) di backend/.env

cd backend
../venv/bin/alembic upgrade head
../venv/bin/uvicorn app.main:app --reload --port 8000
```

### 4. Jalankan Frontend
Buka terminal baru dari root repository:
```bash
cd frontend
npm install
cp .env.example .env.local
npm run dev
```
Akses aplikasi di `http://localhost:3000`.

### 5. Mode Demo Cepat
```bash
./scripts/demo.sh
```
Akun demo bawaan:
- **Email:** `owner@demo.smartpos.id`
- **Password:** `DemoSmartPOS123!`

Panduan alur demo lengkap tersedia di [docs/DEMO.md](docs/DEMO.md).

---

## Pengujian Otomatis

```bash
pip install -r backend/requirements-dev.txt
cd backend
../venv/bin/python -m pytest -q
```

Suite test otomatis membuat database pengujian terpisah (`smartpos_db_test`) dan memverifikasi:
- Checkout sukses, pengurangan stok atomik, serta pembatalan/retur.
- Konfigurasi varian/modifier dan validasi jumlah pilihan wajib maupun maksimal.
- Tipe order (`DINE_IN`, `TAKEAWAY`, `DELIVERY`), nomor meja, dan kalkulasi/snapshot pajak PB1.
- Idempotensi checkout (`idempotency_key`) dan pencegahan *race condition* pada stok terakhir.
- Pemisahan omzet bersih vs titipan pajak di laporan dashboard serta filter rentang tanggal.
- Isolasi data lintas bisnis (multi-tenant), kontrol peran, dan proteksi endpoint AI.

---

## Konfigurasi Environment

| Variabel | Lokasi | Wajib | Keterangan |
| --- | --- | --- | --- |
| `DATABASE_URL` | `backend/.env` | Ya | Koneksi PostgreSQL, mis. `postgresql://postgres:postgres@localhost:5432/smartpos_db`. |
| `SECRET_KEY` | `backend/.env` | Ya | Kunci signing JWT minimal 32 karakter. |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | `backend/.env` | Tidak | Masa berlaku token JWT dalam menit (default: `1440`). |
| `CORS_ORIGINS` | `backend/.env` | Tidak | JSON array origin frontend (default: `["http://localhost:3000"]`). |
| `APP_TIMEZONE` | `backend/.env` | Tidak | Zona waktu batas harian laporan (default: `Asia/Jakarta`). |
| `AI_API_KEY` | `backend/.env` | Tidak | API key penyedia LLM untuk fitur analisis AI. |
| `AI_BASE_URL`, `AI_MODEL` | `backend/.env` | Tidak | URL endpoint dan nama model AI kustom. |
| `NEXT_PUBLIC_API_URL` | `frontend/.env.local` | Tidak | Base URL backend API (default: `http://localhost:8000/api/v1`). |

---

## Ringkasan API (`/api/v1`)

Semua endpoint bisnis memerlukan header `Authorization: Bearer <token>`.

| Method | Endpoint | Keterangan |
| --- | --- | --- |
| `POST` | `/auth/register`, `/auth/login` | Registrasi owner + bisnis dan login. |
| `GET`, `PATCH` | `/auth/me`, `/auth/password` | Kelola profil pengguna dan kata sandi. |
| `GET`, `PATCH` | `/businesses/{id}` | Detail bisnis dan pengaturan pajak restoran/PB1 (khusus `OWNER`). |
| `GET`, `POST` | `/businesses/{id}/products` | Daftar dan tambah produk. |
| `PATCH`, `DELETE` | `/businesses/{id}/products/{product_id}` | Ubah atau nonaktifkan produk. |
| `GET`, `PUT` | `/businesses/{id}/products/{product_id}/options` | Ambil atau simpan grup varian dan modifier produk. |
| `POST` | `/businesses/{id}/products/{product_id}/adjust` | Penyesuaian stok manual (`STOCK_IN`, `STOCK_OUT`, `ADJUSTMENT`). |
| `POST` | `/businesses/{id}/sales/checkout` | Proses transaksi POS (varian, catatan, tipe order, meja, pajak). |
| `GET` | `/businesses/{id}/sales`, `/sales/{sale_id}` | Riwayat transaksi dan rincian struk. |
| `POST` | `/businesses/{id}/sales/{sale_id}/cancel`, `/return` | Pembatalan atau retur penuh transaksi. |
| `GET`, `POST` | `/businesses/{id}/expenses` | Daftar dan catat pengeluaran. |
| `PATCH`, `DELETE` | `/businesses/{id}/expenses/{expense_id}` | Ubah atau hapus pengeluaran. |
| `GET`, `POST` | `/businesses/{id}/shifts` | Riwayat dan buka shift kasir. |
| `GET` | `/businesses/{id}/shifts/active` | Cek shift aktif pengguna saat ini. |
| `POST` | `/businesses/{id}/shifts/{shift_id}/close` | Tutup shift dan hitung selisih kas. |
| `GET`, `POST` | `/businesses/{id}/members` | Daftar dan tambah anggota tim (khusus `OWNER`). |
| `PATCH`, `DELETE` | `/businesses/{id}/members/{member_id}` | Ubah peran/status atau nonaktifkan anggota. |
| `GET` | `/businesses/{id}/audit` | Riwayat audit perubahan data. |
| `GET` | `/businesses/{id}/reports/dashboard` | Ringkasan omzet bersih, pajak, HPP, laba kotor, dan produk terlaris. |
| `POST` | `/businesses/{id}/ai/analyze` | Analisis keuangan berbasis AI. |

---

## Backup & Pemulihan Database

Jalankan backup otomatis dengan retensi (default 14 hari):
```bash
./scripts/backup_db.sh
```

Pemulihan manual ke database baru:
```bash
createdb smartpos_restore
pg_restore --dbname=smartpos_restore --clean --if-exists backups/smartpos-YYYY-MM-DD.dump
```

---

## Roadmap

Rencana pengembangan lanjutan dicatat di [docs/roadmap.md](docs/roadmap.md):
1. Stabilisasi demo dan pengujian alur operasional end-to-end.
2. Preset periode laporan (hari/minggu/bulan) dan ekspor CSV/Excel.
3. Penjadwalan backup otomatis dan monitoring layanan.
4. Dukungan cetak struk termal, tiket dapur, dan barcode scanner.
5. Integrasi verifikasi pembayaran non-tunai dan dukungan multi-cabang.