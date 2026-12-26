# SmartPOS

SmartPOS adalah aplikasi **Point of Sale (POS) berbasis web multi-tenant** untuk UMKM dan usaha kuliner/ritel. Sistem ini mencakup layar kasir cepat, varian & *add-on* produk, pajak/PB1 opsional, tipe pesanan (*Dine In*, *Take Away*, *Delivery*), mutasi stok, shift kasir, retur sebagian (*partial return*), pencatatan pengeluaran, laporan laba kotor, ekspor CSV, jejak audit, kontrol akses berbasis peran (RBAC), serta asisten analisis bisnis berbasis AI.

> **Dokumentasi Lengkap:** Spesifikasi produk (PRD), panduan demo 5 menit, matriks 42 pengujian QA, roadmap, standar UX POS, dan panduan *troubleshooting* AI terpusat di **[docs/DOCUMENTATION.md](docs/DOCUMENTATION.md)**.

---

## Fitur Utama

* **Autentikasi Cookie `HttpOnly` & Proteksi CSRF:** Login dan registrasi menyimpan JWT pada cookie `HttpOnly` (`smartpos_access_token`) disertai validasi double-submit `X-CSRF-Token` pada setiap permintaan mutasi, rotasi kata sandi, serta unggah foto profil dengan validasi MIME dan *magic bytes*.
* **Multi-Tenant & RBAC (3 Peran):** Isolasi data ketat per `business_id` untuk **Owner** (akses penuh, pengaturan bisnis, pajak & anggota tim), **Manager** (operasional, produk, stok, pengeluaran, laporan, retur/pembatalan), dan **Cashier** (POS, shift kasir, riwayat transaksi pribadi).
* **Layar Kasir POS & Idempotensi:** Pencarian nama/SKU, filter stok, modal pilihan varian/modifier, catatan per item, diskon nominal, pajak toko opsional (PB1), tipe pesanan & nomor meja, perhitungan kembalian otomatis, penguncian baris stok (`FOR UPDATE`), dan `idempotency_key` untuk mencegah transaksi ganda.
* **Shift Kasir & Rekonsiliasi Laci Tunai:** Kasir wajib membuka shift sebelum transaksi; sistem menghitung kas awal, penjualan tunai, retur tunai, perkiraan kas laci (`expected_cash`), dan selisih kas aktual (`difference`) saat tutup shift.
* **Retur Sebagian & Pembatalan Transaksi:** Pembatalan penuh atau retur sebagian per item yang otomatis memulihkan stok, mencatat riwayat stok, memperbarui laporan keuangan, dan menyesuaikan kas shift.
* **Katalog Produk & Mutasi Stok:** CRUD produk dengan harga modal (HPP), harga jual, batas stok menipis, penonaktifan produk (*soft-delete*), serta jurnal pergerakan stok (`STOCK_IN`, `STOCK_OUT`, `ADJUSTMENT`).
* **Pengeluaran & Laporan Keuangan:** Pencatatan biaya operasional berkategori, ringkasan omzet bersih, pajak terkumpul, HPP, laba kotor, hasil operasional sesuai zona waktu bisnis (`APP_TIMEZONE`), serta ekspor laporan penjualan, pengeluaran, dan stok ke **CSV**.
* **Jejak Audit (*Audit Log*):** Pencatatan otomatis aktivitas sensitif (perubahan harga/stok, buka/tutup shift, batal/retur transaksi, perubahan anggota tim) lengkap dengan *snapshot* sebelum dan sesudah perubahan.
* **Asisten Bisnis AI (Hybrid RAG):** Tanya jawab berbasis data toko aktual dan basis pengetahuan lokal dengan *streaming* respons per pengguna.

---

## Batasan MVP

1. **Pencatatan Metode Pembayaran:** Metode `CASH`, `QRIS`, dan `TRANSFER` dicatat untuk kebutuhan kasir dan rekonsiliasi laporan. Aplikasi **tidak** terhubung otomatis ke *payment gateway*, mutasi bank, atau mesin EDC.
2. **Hasil Operasional vs Laba Bersih Akuntansi:** Angka *Hasil Operasional* pada dashboard adalah estimasi `Laba Kotor (Omzet Bersih - HPP) - Pengeluaran Tercatat`, bukan laporan laba rugi akuntansi penuh.
3. **Mode Online:** Aplikasi membutuhkan koneksi aktif ke backend FastAPI dan database PostgreSQL (belum mendukung sinkronisasi *offline-first*).

---

## Tech Stack

| Lapisan | Teknologi |
| :--- | :--- |
| **Backend** | Python 3.12, FastAPI, SQLAlchemy 2.0, Alembic, Pydantic v2 |
| **Database** | PostgreSQL 15+ (dengan ekstensi `pgvector`) |
| **Keamanan & Auth** | JWT (`python-jose`), `bcrypt` (`passlib`), Cookie `HttpOnly` + Double-Submit CSRF |
| **Frontend** | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS |
| **Pengujian** | `pytest`, `httpx` / Starlette `TestClient` |

---

## Struktur Proyek

```text
smartpos/
├── backend/
│   ├── alembic/                # Migrasi skema database PostgreSQL
│   ├── app/
│   │   ├── ai/                 # Router, retriever RAG & layanan asisten AI
│   │   ├── audit/              # Pencatatan & endpoint jejak audit
│   │   ├── auth/               # Registrasi, login/logout cookie, CSRF, profil & avatar
│   │   ├── businesses/         # Profil bisnis, pengaturan pajak & zona waktu
│   │   ├── core/               # Konfigurasi environment, tanggal & koneksi DB
│   │   ├── expenses/           # Pencatatan biaya operasional
│   │   ├── members/            # Manajemen tim & RBAC (Owner/Manager/Cashier)
│   │   ├── products/           # Katalog produk, varian/opsi & mutasi stok
│   │   ├── reports/            # Dashboard ringkasan keuangan & ekspor CSV
│   │   ├── sales/              # Checkout POS, idempotensi, batal & retur sebagian
│   │   └── shifts/             # Manajemen buka/tutup shift & kas laci
│   ├── scripts/
│   │   └── seed_demo.py        # Generator data demo yang dapat diulang (--reset)
│   └── tests/                  # 42 automated tests (unit, integrasi, keamanan, E2E)
├── docs/
│   └── DOCUMENTATION.md        # Dokumentasi induk lengkap (PRD, Demo, QA, Roadmap, UX)
├── frontend/
│   └── src/
│       ├── app/                # Halaman Auth & Dashboard (POS, Produk, Shift, Laporan, dll.)
│       ├── components/         # Komponen UI modular (Navbar, Sidebar, Modals)
│       ├── lib/                # HTTP client (cookie + CSRF) & helper format Rupiah/tanggal
│       └── types/              # Definisi tipe TypeScript
├── scripts/
│   ├── backup_db.sh            # Script backup PostgreSQL otomatis + retensi
│   └── demo.sh                 # Script satu perintah untuk seed demo & jalankan server
├── AGENTS.md                   # Pedoman kerja untuk coding agent
└── README.md                   # Dokumentasi utama repositori
Instalasi & Menjalankan AplikasiPrasyaratPython 3.12+Node.js 20+ dan npmPostgreSQL 15+ (dengan ekstensi vector / pgvector)1. Setup BackendBashcd ~/smartpos
python3 -m venv venv
./venv/bin/pip install -r backend/requirements.txt

cp backend/.env.example backend/.env
# Sesuaikan DATABASE_URL dan SECRET_KEY (minimal 32 karakter) di backend/.env

cd backend
../venv/bin/alembic upgrade head
../venv/bin/uvicorn app.main:app --reload --port 8000
Dokumentasi API interaktif (Swagger UI) tersedia di http://localhost:8000/docs.2. Setup FrontendBuka terminal baru:Bashcd ~/smartpos/frontend
npm install
# Buat frontend/.env.local jika belum ada:
# NEXT_PUBLIC_API_URL=http://localhost:8000/api/v1
npm run dev
Buka http://localhost:3000 di browser.3. Menjalankan Mode Demo CepatUntuk mengisi data demo bersih (owner@demo.smartpos.id / DemoSmartPOS123!) sekaligus menyalakan backend dan frontend:Bashcd ~/smartpos
./scripts/demo.sh
Atau hanya mereset data demo tanpa menjalankan server:Bash./venv/bin/python backend/scripts/seed_demo.py --reset
Panduan skenario demo 5 menit tersedia di docs/DOCUMENTATION.md — Bagian 2.Pengujian OtomatisSuite pengujian backend menggunakan database SQLite terisolasi per sesi test sehingga aman dijalankan kapan saja tanpa mengubah database PostgreSQL utama:Bashcd ~/smartpos/backend
../venv/bin/python -m pytest -v
Terdapat 42 skenario pengujian terverifikasi yang mencakup alur checkout, idempotensi, retur sebagian, opsi produk, pajak PB1, autentikasi cookie/CSRF, RBAC, isolasi cross-tenant (IDOR), race condition stok terakhir, dan simulasi operasional toko 1 hari penuh. Rincian setiap skenario tersedia di docs/DOCUMENTATION.md — Bagian 3.Untuk memeriksa build produksi frontend:Bashcd ~/smartpos/frontend
npm run build
Konfigurasi EnvironmentBackend (backend/.env)VariabelWajibDefaultKeteranganDATABASE_URLYa—URL koneksi PostgreSQLSECRET_KEYYa—Kunci JWT minimal 32 karakterACCESS_TOKEN_EXPIRE_MINUTESTidak1440Masa berlaku sesi login dalam menitCOOKIE_SECURETidakfalseSet true saat memakai HTTPS di produksiCOOKIE_SAMESITETidaklaxKebijakan cookie lintas situs (lax, strict, none)CORS_ORIGINSTidak["http://localhost:3000"]Daftar origin frontend dalam format JSON arrayAPP_TIMEZONETidakAsia/JakartaZona waktu acuan batas tanggal laporanAI_API_KEYTidak(kosong)API key penyedia LLM (opsional; kosong = mode analisis lokal)AI_BASE_URLTidakhttps://openrouter.ai/api/v1/chat/completionsEndpoint penyedia AIAI_MODELTidakdeepseek/deepseek-chatModel LLM yang digunakanFrontend (frontend/.env.local)VariabelWajibDefaultKeteranganNEXT_PUBLIC_API_URLTidakhttp://localhost:8000/api/v1Base URL endpoint API backendRingkasan Endpoint API (/api/v1)MethodPathKeteranganPOST/auth/register, /auth/login, /auth/logoutRegistrasi owner, masuk & keluar sesi cookieGET / PATCH/auth/me, /auth/passwordProfil pengguna & rotasi kata sandiPOST/auth/me/avatarUnggah foto profil (JPG/PNG/WebP maks. 2 MB)GET / PATCH/businesses/{id}Detail bisnis, pengaturan pajak & zona waktuGET / POST / PATCH / DELETE/businesses/{id}/membersManajemen anggota tim (OWNER, MANAGER, CASHIER)GET / POST / PATCH / DELETE/businesses/{id}/productsKatalog produk & penonaktifan produkGET / PUT/businesses/{id}/products/{product_id}/optionsKonfigurasi grup varian & modifier produkPOST/businesses/{id}/products/{product_id}/adjustPenyesuaian stok (STOCK_IN, STOCK_OUT, ADJUSTMENT)POST / GET/businesses/{id}/shifts/open, /shifts/active, /shiftsBuka shift, cek shift aktif & riwayat shiftPOST/businesses/{id}/shifts/{shift_id}/closeTutup shift & hitung selisih kas laciPOST/businesses/{id}/sales/checkoutCheckout POS idempoten (kasir wajib punya shift aktif)GET/businesses/{id}/sales, /sales/{sale_id}Riwayat & detail struk transaksiPOST/businesses/{id}/sales/{sale_id}/cancel, /partial-returnPembatalan penuh & retur sebagian itemGET / POST / PATCH / DELETE/businesses/{id}/expensesPencatatan pengeluaran operasional & filter tanggalGET/businesses/{id}/reports/dashboardRingkasan keuangan & 5 produk terlarisGET/businesses/{id}/reports/export/{sales|expenses|inventory}.csvEkspor laporan ke format CSVGET/businesses/{id}/auditRiwayat jejak audit aktivitas tokoGET / POST/businesses/{id}/ai/chat, /ai/analyzePercakapan streaming & analisis bisnis AIBackup & Pemulihan DatabaseScript backup otomatis tersedia di scripts/backup_db.sh (membaca backend/.env, menyimpan arsip pg_dump format custom, dan menghapus file lebih lama dari RETENTION_DAYS, default 14 hari):Bashcd ~/smartpos
./scripts/backup_db.sh
Penjadwalan otomatis harian pukul 02.00 melalui crontab -e:Cuplikan kode0 2 * * * /home/zar/smartpos/scripts/backup_db.sh
Pemulihan ke database baru:Bashcreatedb smartpos_restore
pg_restore --dbname=smartpos_restore --clean --if-exists backups/smartpos-YYYY-MM-DD.dump
