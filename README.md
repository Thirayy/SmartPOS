# SmartPOS

SmartPOS adalah aplikasi **Point of Sale (POS) berbasis web multi-tenant** untuk UMKM dan usaha kuliner/ritel. Sistem ini mencakup layar kasir cepat, varian & *add-on* produk, pajak/PB1 opsional, tipe pesanan (*Dine In*, *Take Away*, *Delivery*), mutasi stok, shift kasir, retur sebagian (*partial return*), pencatatan pengeluaran, laporan laba kotor, ekspor CSV, jejak audit, kontrol akses berbasis peran (RBAC), serta asisten analisis bisnis berbasis AI.

## Peta Dokumentasi Lengkap

Seluruh dokumen spesifikasi, panduan demo, arsitektur, dan pedoman pengembangan tersedia lengkap di folder `docs/`:

* **[docs/PRD.md](docs/PRD.md)** — Product Requirement Document & spesifikasi fitur inti
* **[docs/DEMO.md](docs/DEMO.md)** — Panduan demonstrasi aplikasi (alur 5 menit)
* **[docs/roadmap.md](docs/roadmap.md)** — Peta jalan pengembangan & status setiap tahap
* **[docs/wireframes-dashboard-pos-produk-shift.md](docs/wireframes-dashboard-pos-produk-shift.md)** — Wireframe alur Dashboard, POS, Produk & Shift
* **[docs/ai/README.md](docs/ai/README.md)** — Indeks paket dokumentasi AI & pengembangan
* **[docs/ai/product-brief.md](docs/ai/product-brief.md)** — Product brief & fokus segmen F&B
* **[docs/ai/ux-guidelines.md](docs/ai/ux-guidelines.md)** — Standar desain UX/UI layar kasir POS
* **[docs/ai/commercial-readiness.md](docs/ai/commercial-readiness.md)** — Checklist kesiapan komersial & produksi
* **[docs/ai/chatbot-troubleshooting.md](docs/ai/chatbot-troubleshooting.md)** — Panduan investigasi & troubleshooting asisten AI
* **[AGENTS.md](AGENTS.md)** — Pedoman kerja & aturan teknis repositori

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
    │   ├── ai/                     # Paket dokumentasi AI, UX, troubleshooting & readiness
    │   ├── DEMO.md                 # Panduan skenario demo 5 menit
    │   ├── PRD.md                  # Product Requirement Document
    │   ├── roadmap.md              # Roadmap & gate tiap tahap
    │   └── wireframes-dashboard-pos-produk-shift.md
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

---

## Instalasi & Menjalankan Aplikasi

### 1. Setup Backend

    cd ~/smartpos
    python3 -m venv venv
    ./venv/bin/pip install -r backend/requirements.txt

    cp backend/.env.example backend/.env
    # Sesuaikan DATABASE_URL dan SECRET_KEY (minimal 32 karakter) di backend/.env

    cd backend
    ../venv/bin/alembic upgrade head
    ../venv/bin/uvicorn app.main:app --reload --port 8000

Dokumentasi API interaktif (Swagger UI) tersedia di `http://localhost:8000/docs`.

### 2. Setup Frontend

Buka terminal baru:

    cd ~/smartpos/frontend
    npm install
    # Buat frontend/.env.local jika belum ada:
    # NEXT_PUBLIC_API_URL=http://localhost:8000/api/v1
    npm run dev

Buka `http://localhost:3000` di browser.

### 3. Menjalankan Mode Demo Cepat

    cd ~/smartpos
    ./scripts/demo.sh

Atau hanya mereset data demo (`owner@demo.smartpos.id` / `DemoSmartPOS123!`) tanpa menjalankan server:

    ./venv/bin/python backend/scripts/seed_demo.py --reset

---

## Pengujian Otomatis

Suite pengujian backend menggunakan database SQLite terisolasi per sesi test sehingga aman dijalankan kapan saja tanpa mengubah database PostgreSQL utama:

    cd ~/smartpos/backend
    ../venv/bin/python -m pytest -v

Terdapat **42 skenario pengujian terverifikasi** (`test_access.py`, `test_ai_chat.py`, `test_ai_rag.py`, `test_checkout.py`, `test_partial_return.py`, `test_product_options.py`, `test_reports.py`, `test_tax_and_order_type.py`, serta `test_qa_01` sampai `test_qa_06`).

Untuk memeriksa *build* produksi frontend:

    cd ~/smartpos/frontend
    npm run build

---

## Backup & Pemulihan Database

Script backup otomatis tersedia di `scripts/backup_db.sh` (membaca `backend/.env`, menyimpan arsip `pg_dump` format *custom*, dan menghapus file lebih lama dari `RETENTION_DAYS`, default 14 hari):

    cd ~/smartpos
    ./scripts/backup_db.sh

Pemulihan ke database baru:

    createdb smartpos_restore
    pg_restore --dbname=smartpos_restore --clean --if-exists backups/smartpos-YYYY-MM-DD.dump
