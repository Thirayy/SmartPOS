# Source Code & Test Suite Guide — SmartPOS

## 1. Struktur Kode Backend (`backend/`)
* **`app/main.py`:** Inisialisasi FastAPI v2.0.0, middleware CORS, `lifespan` (ekstensi `pgvector` & backfill keanggotaan owner), serta registrasi 11 router `/api/v1`.
* **`app/core/`:**
  * `config.py`: Validasi `Settings` Pydantic (`DATABASE_URL`, `SECRET_KEY`, `COOKIE_SECURE`, `COOKIE_SAMESITE`, `CORS_ORIGINS`, `APP_TIMEZONE`, `AI_*`).
  * `database.py`: Engine SQLAlchemy & dependency `get_db`.
  * `dates.py`: Konversi tanggal kalender lokal bisnis ke rentang UTC (`utc_naive_bounds`).
* **`app/auth/` & `app/members/`:** Registrasi owner, login/logout cookie `HttpOnly` + double-submit `X-CSRF-Token`, rotasi kata sandi, unggah avatar (validasi MIME + *magic bytes*), serta guard `get_business_access` & `require_roles`.
* **`app/businesses/`:** CRUD profil bisnis dan pengaturan pajak restoran/PB1 (`tax_enabled`, `tax_name`, `tax_rate`).
* **`app/products/`:** Katalog produk, *soft-delete*, konfigurasi grup varian/modifier berbayar (`options_router.py`), dan mutasi stok (`InventoryMovement`).
* **`app/shifts/`:** *State machine* buka/tutup shift kasir (`OPEN` -> `CLOSED`), perhitungan kas laci tunai, dan rekonsiliasi selisih kas.
* **`app/sales/`:** Checkout atomik dengan penguncian baris (`with_for_update()`), idempotensi (`TRX-<sha256[:12]>`), pembatalan penuh, dan retur sebagian (`RTR-...`).
* **`app/expenses/` & `app/reports/`:** Pencatatan biaya operasional, agregasi laba kotor dashboard, dan streaming ekspor CSV (`sales.csv`, `expenses.csv`, `inventory.csv`).
* **`app/audit/`:** Pencatatan jejak audit otomatis (`record_audit` & `snapshot`) sebelum dan sesudah perubahan sensitif.
* **`app/ai/`:** Ingesti dokumen pengetahuan (`ingest.py`), *retriever* konteks RAG (`rag.py`), dan *streaming* chat percakapan (`router.py`).
* **`alembic/`:** Skema migrasi database PostgreSQL terversi.
* **`scripts/seed_demo.py`:** Generator data demo idempoten (`--reset`).

## 2. Struktur Kode Frontend (`frontend/src/`)
* **`app/auth/`:** Halaman Login dan Registrasi akun owner baru.
* **`app/dashboard/`:**
  * `page.tsx`: Dashboard ringkasan keuangan, filter periode, dan 5 produk terlaris.
  * `pos/page.tsx`: Layar kasir cepat, modal pilihan varian/modifier, catatan item, dan pembayaran.
  * `products/page.tsx`: Manajemen produk, stok, dan konfigurasi varian/add-on.
  * `sales/page.tsx`: Riwayat transaksi, detail struk, pembatalan, dan retur sebagian.
  * `shifts/page.tsx`: Buka/tutup shift kasir dan laporan selisih kas.
  * `expenses/page.tsx`: Manajemen biaya operasional.
  * `members/page.tsx`: Manajemen anggota tim & peran (`OWNER`, `MANAGER`, `CASHIER`).
  * `audit/page.tsx`: Tampilan riwayat jejak audit.
  * `assistant/`: Halaman analisis bisnis & chat asisten AI.
  * `settings/page.tsx`: Pengaturan profil akun, kata sandi, dan informasi/pajak toko.
* **`components/`:** Komponen UI modular (`Navbar`, `Sidebar`, `ReceiptCardView`, `PrintTicketModal`, `PosOptionPickerModal`, `ProductOptionsModal`, `PeriodPresetBar`).
* **`lib/`:** HTTP client terpusat (`api.ts` dengan kredensial cookie & header `X-CSRF-Token`) serta helper format Rupiah dan tanggal (`datetime.ts`, `utils.ts`).

## 3. Suite Pengujian Otomatis (`backend/tests/` — 47 Tests)
Jalankan dari folder `backend`: `../venv/bin/python -m pytest -v`
* `test_access.py` (2) & `test_qa_04_rbac_and_multitenant_security.py` (2): Otorisasi RBAC penuh & uji anti-IDOR 12 endpoint lintas tenant.
* `test_qa_01_smoke_and_auth.py` (3): Siklus registrasi/login, sesi cookie `HttpOnly` + CSRF, rotasi sandi & validasi avatar.
* `test_checkout.py` (11), `test_partial_return.py` (1) & `test_qa_05_boundary_concurrency_audit_csv.py` (3): Checkout, idempotensi, pembulatan PB1, retur sebagian, *race condition* stok (`ThreadPoolExecutor`), audit & CSV.
* `test_product_options.py` (2) & `test_qa_02_catalog_inventory_expenses.py` (3): Varian/modifier, mutasi stok, soft-delete & pengeluaran.
* `test_qa_03_shifts_and_cash_reconciliation.py` (1) & `test_reports.py` (4): Rekonsiliasi kas shift, filter periode zona waktu & ekspor CSV.
* `test_tax_and_order_type.py` (2), `test_ai_chat.py` (3), `test_ai_rag.py` (4) & `test_qa_06_e2e_store_day_simulation.py` (1): Pajak PB1, tipe order, AI RAG/chat & simulasi toko 1 hari penuh.
* `test_security_vulnerabilities.py` (5): Simulasi *exploit* JWT `alg:none`/tampering, payload SQLi, unggahan SVG/HTML polyglot, bypass CSRF, dan anti-enumerasi IDOR.
