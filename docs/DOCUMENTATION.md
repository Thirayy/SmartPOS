# Dokumentasi Induk SmartPOS

Dokumen ini menyatukan spesifikasi produk (PRD), panduan demo, matriks pengujian QA, roadmap pengembangan, standar UX POS, serta panduan troubleshooting asisten AI untuk proyek **SmartPOS**.

---

## 1. Spesifikasi Produk & Arsitektur Teknis (PRD)

### 1.1 Segmen Produk & Tujuan
SmartPOS ditujukan untuk UMKM kuliner dan ritel satu outlet (kedai kopi, kafe kecil, bakery, warung makan, dan toko ritel) yang membutuhkan layar kasir cepat, kontrol stok harian, rekonsiliasi kas per shift, dan laporan laba kotor tanpa kerumitan ERP besar.

### 1.2 Matriks Hak Akses (RBAC)

| Fitur / Endpoint | OWNER | MANAGER | CASHIER |
| :--- | :---: | :---: | :---: |
| Kasir (POS) & Checkout | Ya (tanpa shift) | Ya (tanpa shift) | Ya (wajib buka shift) |
| Buka & Tutup Shift Sendiri | Ya | Ya | Ya |
| Lihat Riwayat Transaksi & Struk | Ya | Ya | Ya |
| Pembatalan (`cancel`) & Retur Sebagian (`partial-return`) | Ya | Ya | Tidak |
| Kelola Produk, Varian/Modifier & Penyesuaian Stok | Ya | Ya | Tidak |
| Catat, Edit & Hapus Pengeluaran Operasional | Ya | Ya | Tidak |
| Dashboard Keuangan, Ekspor CSV & Jejak Audit | Ya | Ya | Tidak |
| Asisten Bisnis AI | Ya | Ya | Ya |
| Kelola Anggota Tim & Pengaturan Profil/Pajak Toko | Ya | Tidak | Tidak |

### 1.3 Formula Perhitungan Inti
* **Subtotal Item:** `(harga_jual_produk + total_price_delta_opsi) * quantity`
* **Subtotal Transaksi:** `sum(subtotal_item)`
* **Dasar Pengenaan Pajak:** `max(0, subtotal_transaksi - discount_amount)`
* **Nominal Pajak (`tax_amount`):** `round(dasar_pajak * (tax_rate / 100), 2)` (`ROUND_HALF_UP`) jika `tax_enabled = True`, selain itu `0.00`
* **Total Bayar (`total_amount`):** `dasar_pajak + tax_amount`
* **Kembalian (`change_amount`):** `max(0, amount_received - total_amount)` (wajib `amount_received >= total_amount`)
* **Perkiraan Kas Laci (`expected_cash`):** `opening_cash + total_cash_sales - total_cash_refunds` *(transaksi QRIS dan TRANSFER tidak menambah kas tunai laci)*
* **Selisih Shift (`difference`):** `actual_cash - expected_cash`
* **Laba Kotor:** `Omzet Bersih (tanpa pajak) - HPP (cost_price * qty_terjual_bersih)`
* **Hasil Operasional:** `Laba Kotor - Total Pengeluaran Tercatat`

### 1.4 Keamanan & Integritas Data
1. **Isolasi Multi-Tenant:** Seluruh query terikat pada `business_id` yang diverifikasi melalui `get_business_access`. Pengguna lintas tenant maupun anggota yang dinonaktifkan menerima `404 Not Found`.
2. **Sesi Cookie `HttpOnly` & CSRF:** Token akses disimpan pada cookie `HttpOnly` (`smartpos_access_token`), sedangkan mutasi (`POST`, `PUT`, `PATCH`, `DELETE`) memvalidasi kecocokan cookie `smartpos_csrf_token` dengan header `X-CSRF-Token`.
3. **Konkurensi & Idempotensi:** Checkout memakai `SELECT ... FOR UPDATE` pada stok produk serta `idempotency_key` unik per bisnis untuk mencegah *overselling* dan transaksi ganda.

---

## 2. Panduan Demo & Validasi End-to-End

### 2.1 Persiapan Data Demo
Jalankan dari root proyek (`~/smartpos`):

    ./scripts/demo.sh

Atau hanya mereset data demo tanpa menjalankan server:

    ./venv/bin/python backend/scripts/seed_demo.py --reset

**Kredensial & Data Awal Demo:**
* **Email Owner:** `owner@demo.smartpos.id`
* **Password:** `DemoSmartPOS123!`
* **Bisnis:** `Toko Demo SmartPOS` (pengeluaran awal Rp 20.000 kategori `SUPPLIES`)
* **Produk Awal:**
  * `Kopi Susu Gula Aren` (`KOPI-001`) — Rp 18.000 | Stok **40** | Varian: *Less Sugar*, *Extra Espresso* (+4.000), *Oat Milk* (+6.000)
  * `Es Teh Manis` (`TEH-001`) — Rp 8.000 | Stok **80**
  * `Roti Bakar Cokelat` (`ROTI-001`) — Rp 15.000 | Stok **25** | Varian: *Cokelat*, *Keju* (+3.000), *Peach* (+3.000), *Stroberi* (+3.000)
  * `Air Mineral 600 ml` (`AIR-001`) — Rp 5.000 | Stok **100**
  * `Keripik Singkong` (`SNACK-001`) — Rp 12.000 | Stok **6** *(stok menipis)*
  * `Nasi Goreng Spesial` (`NASI-001`) — Rp 22.000 | Stok **0** *(stok habis)*

### 2.2 Alur Demonstrasi (5 Menit)
1. **Login Owner & Dashboard:** Masuk di `http://localhost:3000/auth/login`, buka **Dashboard**, tunjukkan ringkasan awal (Omzet Rp 0, Pengeluaran Rp 20.000, Hasil Operasional `-Rp 20.000`) dan filter tanggal.
2. **Buat Akun Kasir & Buka Shift:** Buka **Anggota**, buat user ber peran **Cashier**. Login sebagai kasir tersebut, lalu buka **Shift Kasir** dengan kas awal `100000`.
3. **Transaksi Kasir & Diskon:** Tambahkan **5x Kopi Susu Gula Aren** dan **2x Roti Bakar Cokelat** (subtotal Rp 120.000), isi diskon `10000` (total Rp 110.000), bayar **Tunai** `150000`. Verifikasi kembalian **Rp 40.000** dan stok turun menjadi **35** & **23**.
4. **Cek Guardrail Stok Habis:** Tunjukkan **Nasi Goreng Spesial** (stok `0`) tidak dapat dibeli.
5. **Retur Sebagian & Pengeluaran:** Login kembali sebagai **Owner**, buka **Transaksi** untuk menguji **Retur Sebagian**, catat pengeluaran baru di **Pengeluaran**, lalu tinjau pembaruan **Dashboard** dan ekspor **CSV**.

---

## 3. Matriks Pengujian Otomatis (42 Tests)

Jalankan seluruh pengujian dari folder `backend`:

    cd ~/smartpos/backend && ../venv/bin/python -m pytest -v

| Berkas Test | Jumlah | Cakupan Utama |
| :--- | :---: | :--- |
| `test_access.py` | 2 | Penolakan akses tanpa login (`401`) & isolasi dasar antar bisnis |
| `test_ai_chat.py` | 3 | Streaming respons AI lokal/generatif, persistensi riwayat & isolasi per user |
| `test_ai_rag.py` | 4 | Pemilihan konteks RAG, pemfilteran sumber tidak relevan & diversifikasi |
| `test_checkout.py` | 11 | Checkout sukses, stok kurang, produk nonaktif, idempotensi, konkurensi, aturan shift |
| `test_partial_return.py` | 1 | Retur sebagian item, pemulihan stok, pembaruan laporan & penyesuaian kas shift |
| `test_product_options.py` | 2 | Konfigurasi grup varian/modifier, kalkulasi `price_delta` & validasi opsi |
| `test_reports.py` | 4 | Filter periode dashboard, zona waktu bisnis, validasi tanggal & ekspor CSV |
| `test_tax_and_order_type.py` | 2 | Kalkulasi pajak PB1, pemisahan laporan pajak & normalisasi tipe pesanan/meja |
| `test_qa_01_smoke_and_auth.py` | 3 | Siklus register/login, sesi cookie `HttpOnly` + CSRF, rotasi sandi & keamanan avatar |
| `test_qa_02_catalog_inventory_expenses.py` | 3 | CRUD produk & soft-delete, mutasi stok + guardrail minus, CRUD & filter pengeluaran |
| `test_qa_03_shifts_and_cash_reconciliation.py` | 1 | State machine shift, pemisahan tunai vs QRIS/Transfer, retur tunai & selisih kas |
| `test_qa_04_rbac_and_multitenant_security.py` | 2 | Matriks penuh RBAC (`OWNER`/`MANAGER`/`CASHIER`), deaktivasi & uji IDOR 12 endpoint |
| `test_qa_05_boundary_concurrency_audit_csv.py` | 3 | Pembulatan PB1, diskon 100%, underpayment, race condition stok terakhir, audit & CSV |
| `test_qa_06_e2e_store_day_simulation.py` | 1 | Simulasi operasional toko 1 hari penuh dari buka toko hingga tutup shift & ekspor |
| **Total** | **42** | **Seluruh skenario `PASSED`** |

---

## 4. Roadmap & Checklist Kesiapan Produksi

### 4.1 Roadmap
* **Tahap 1 — Fondasi Inti & Keamanan (Selesai):** Multi-tenant RBAC, cookie `HttpOnly` + CSRF, POS idempoten, varian/opsi produk, pajak PB1, tipe pesanan, shift kasir, retur sebagian, audit log, ekspor CSV, dan 42 automated tests.
* **Tahap 2 — Operasional F&B & Ritel Lanjutan:** Manajemen meja, antrean dapur (*Kitchen Display*), cetak struk termal ESC/POS, barcode scanner, CRM pelanggan, dan reset password via email.
* **Tahap 3 — Multi-Cabang & Integrasi:** Konsolidasi laporan multi-outlet, QRIS dinamis dengan webhook verifikasi otomatis, dan mode *offline-first*.

### 4.2 Checklist Sebelum Deploy Produksi
* [ ] Ganti `SECRET_KEY` di `backend/.env` dengan string acak minimal 32 karakter.
* [ ] Aktifkan HTTPS dan set `COOKIE_SECURE=true`.
* [ ] Batasi `CORS_ORIGINS` hanya ke domain frontend resmi.
* [ ] Jalankan `alembic upgrade head` pada database produksi.
* [ ] Jadwalkan `scripts/backup_db.sh` via `crontab` dan uji pemulihan `pg_restore`.

---

## 5. Standar UX POS & Troubleshooting AI

### 5.1 Standar UX Layar Kasir
* **Kecepatan Input:** Item tanpa varian wajib langsung masuk keranjang dalam 1 klik; item bervarian membuka 1 modal ringkas.
* **Pencegahan Kesalahan:** Tombol bayar terkunci saat proses berjalan; nominal Rupiah memakai format konsisten (`tabular-nums`); konfirmasi wajib untuk pembatalan, retur, dan logout.
* **Kejelasan Status:** Stok habis/menipis dan status shift belum dibuka ditampilkan jelas sebelum kasir memproses pembayaran.

### 5.2 Troubleshooting Asisten Bisnis AI
* **Mode Lokal vs Generatif:** Jika `AI_API_KEY` di `backend/.env` kosong, sistem otomatis memakai analisis lokal berbasis data toko aktual.
* **Ekstensi Vector PostgreSQL:** Pastikan `CREATE EXTENSION IF NOT EXISTS vector;` aktif sebelum menjalankan `alembic upgrade head`.
* **Isolasi & Stream:** Pastikan pengguna terautentikasi pada `business_id` yang sesuai dan periksa respons `/api/v1/businesses/{id}/ai/chat` di tab Network browser bila terjadi *timeout*.
