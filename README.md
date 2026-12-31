# SmartPOS

SmartPOS adalah aplikasi **Point of Sale (POS) berbasis web multi-tenant** untuk UMKM dan usaha kuliner/ritel. Sistem ini mencakup layar kasir cepat, varian & *add-on* produk, pajak/PB1 opsional, tipe pesanan (*Dine In*, *Take Away*, *Delivery*), mutasi stok, shift kasir, retur sebagian (*partial return*), pencatatan pengeluaran, laporan laba kotor, ekspor CSV, jejak audit, kontrol akses berbasis peran (RBAC), serta asisten analisis bisnis berbasis AI.

## Peta Dokumentasi Lengkap

Seluruh dokumentasi sistem tersedia terstruktur di folder **[docs/](docs/README.md)**:

* **Spesifikasi & Arsitektur:** [SRS](docs/SRS.md) · [PRD](docs/PRD.md) · [Arsitektur Desain](docs/ARCHITECTURE.md) · [Skema Database](docs/DATABASE.md) · [Dokumentasi API](docs/API.md) · [Peta Source Code & QA](docs/SOURCE_CODE.md)
* **Keamanan, Skalabilitas & Operasional:** [Security](docs/security/README.md) · [Scalability](docs/SCALABILITY.md) · [Production Runbook](docs/RUNBOOK.md) · [Panduan Demo](docs/DEMO.md) · [Roadmap](docs/roadmap.md) · [Wireframes](docs/wireframes-dashboard-pos-produk-shift.md)
* **Pedoman AI, Skill & Kesiapan Rilis:** [Indeks AI](docs/ai/README.md) · [Agent Rules](docs/ai/agent.md) · [Development Skills](docs/ai/skill.md) · [Product Brief](docs/ai/product-brief.md) · [UX Guidelines](docs/ai/ux-guidelines.md) · [Commercial Readiness](docs/ai/commercial-readiness.md) · [AI Troubleshooting](docs/ai/chatbot-troubleshooting.md) · [AGENTS.md](AGENTS.md)

---

## Fitur Utama

* **Autentikasi Cookie `HttpOnly` & Proteksi CSRF:** Login dan registrasi menyimpan JWT pada cookie `HttpOnly` (`smartpos_access_token`) disertai validasi double-submit `X-CSRF-Token` pada setiap permintaan mutasi, rotasi kata sandi, serta unggah foto profil dengan validasi MIME dan *magic bytes*.
* **Multi-Tenant & RBAC (3 Peran):** Isolasi data ketat per `business_id` untuk **Owner** (akses penuh, pengaturan bisnis, pajak & anggota tim), **Manager** (operasional, produk, stok, pengeluaran, laporan, retur/pembatalan), dan **Cashier** (POS, shift kasir, riwayat transaksi pribadi).
* **Layar Kasir POS & Idempotensi:** Pencarian nama/SKU, filter stok, modal pilihan varian/modifier, catatan per item, diskon nominal, pajak toko opsional (PB1), tipe pesanan & nomor meja, perhitungan kembalian otomatis, penguncian baris stok (`FOR UPDATE`), dan `idempotency_key` untuk mencegah transaksi ganda.
* **Shift Kasir & Rekonsiliasi Laci Tunai:** Kasir wajib membuka shift sebelum transaksi; sistem menghitung kas awal, penjualan tunai, retur tunai, perkiraan kas laci (`expected_cash`), dan selisih kas aktual (`difference`) saat tutup shift.
* **Retur Sebagian & Pembatalan Transaksi:** Pembatalan penuh atau retur sebagian per item (`RTR-...`) yang otomatis memulihkan stok, mencatat riwayat stok, memperbarui laporan keuangan, dan menyesuaikan kas shift.
* **Katalog Produk & Mutasi Stok:** CRUD produk dengan harga modal (HPP), harga jual, batas stok menipis, penonaktifan produk (*soft-delete*), serta jurnal pergerakan stok (`STOCK_IN`, `STOCK_OUT`, `RETURN`, `ADJUSTMENT`).
* **Pengeluaran, Laporan Keuangan & Ekspor CSV:** Pencatatan biaya operasional berkategori, ringkasan omzet bersih, pajak terkumpul, HPP, laba kotor, hasil operasional sesuai zona waktu bisnis (`APP_TIMEZONE`), serta ekspor laporan ke **CSV**.
* **Jejak Audit & Asisten Bisnis AI:** Pencatatan otomatis aktivitas sensitif (*before/after snapshot*) dan asisten tanya jawab bisnis berbasis Hybrid RAG.

---

## Tech Stack

| Lapisan | Teknologi |
| :--- | :--- |
| **Backend** | Python 3.12, FastAPI, SQLAlchemy 2.0, Alembic, Pydantic v2 |
| **Database** | PostgreSQL 15+ (dengan ekstensi `pgvector`) |
| **Keamanan & Auth** | JWT (`python-jose`), `bcrypt` (`passlib`), Cookie `HttpOnly` + Double-Submit CSRF |
| **Frontend** | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS |
| **Pengujian** | `pytest` (42 automated tests), `httpx` / Starlette `TestClient` |

---

## Instalasi & Menjalankan Cepat

### 1. Backend
```bash
cd ~/smartpos
python3 -m venv venv
./venv/bin/pip install -r backend/requirements.txt
cp backend/.env.example backend/.env
cd backend && ../venv/bin/alembic upgrade head
../venv/bin/uvicorn app.main:app --reload --port 8000
2. Frontend
Bash
cd ~/smartpos/frontend
npm install
npm run dev
3. Mode Demo & Pengujian
Jalankan Demo (owner@demo.smartpos.id / DemoSmartPOS123!): ./scripts/demo.sh

Jalankan 42 Automated Tests: cd ~/smartpos/backend && ../venv/bin/python -m pytest -v

Backup Database: ./scripts/backup_db.sh
