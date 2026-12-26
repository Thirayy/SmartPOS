# Software Requirements Specification (SRS) — SmartPOS

## 1. Pendahuluan
### 1.1 Tujuan Dokumen
Dokumen ini menetapkan spesifikasi kebutuhan perangkat lunak (fungsional dan non-fungsional) untuk **SmartPOS**, aplikasi Point of Sale (POS) berbasis web multi-tenant bagi UMKM kuliner dan ritel.

### 1.2 Ruang Lingkup Sistem
SmartPOS mengelola autentikasi multi-peran, katalog produk beserta varian/modifier, transaksi kasir POS, manajemen shift kasir, pembatalan dan retur sebagian, pencatatan pengeluaran operasional, laporan keuangan, ekspor CSV, jejak audit, serta asisten analisis bisnis berbasis AI.

## 2. Karakteristik Pengguna & Hak Akses (RBAC)
| ID | Peran | Deskripsi & Tanggung Jawab |
| :--- | :--- | :--- |
| **USR-01** | `OWNER` | Pemilik bisnis. Akses penuh ke seluruh modul, pengaturan profil & pajak toko, manajemen tim, laporan, audit, dan POS tanpa wajib buka shift. |
| **USR-02** | `MANAGER` | Pengelola operasional. Mengelola produk, stok, pengeluaran, laporan, retur/pembatalan transaksi, dan dapat bertransaksi di POS tanpa wajib buka shift. |
| **USR-03** | `CASHIER` | Staf kasir. Wajib membuka shift sebelum melakukan checkout POS, melihat riwayat transaksi pribadi, dan menutup shift miliknya. |

## 3. Kebutuhan Fungsional (Functional Requirements)
### 3.1 Autentikasi & Manajemen Tim
* **FR-AUTH-01:** Sistem menyediakan registrasi Owner baru yang otomatis membuat entitas `Business` dan keanggotaan `OWNER` aktif.
* **FR-AUTH-02:** Login dan registrasi menerbitkan JWT dalam cookie `HttpOnly` (`smartpos_access_token`) serta cookie `smartpos_csrf_token` untuk proteksi CSRF.
* **FR-AUTH-03:** Pengguna dapat memperbarui profil, mengganti kata sandi (minimal 8 karakter), dan mengunggah foto profil (JPG/PNG/WebP maksimal 2 MB).
* **FR-AUTH-04:** Owner dapat menambah, mengubah peran, mengaktifkan, atau menonaktifkan anggota tim (`BusinessMember`).

### 3.2 Katalog Produk, Varian & Inventori
* **FR-PROD-01:** Owner/Manager dapat membuat, mengubah, dan menonaktifkan (*soft-delete*) produk dengan atribut `name`, `sku`, `selling_price`, `cost_price`, `stock`, dan `low_stock_threshold`.
* **FR-PROD-02:** Produk mendukung grup opsi/modifier (`ProductOptionGroup` & `ProductOptionItem`) dengan batas pilihan minimum/maksimum dan `price_delta`.
* **FR-PROD-03:** Penyesuaian stok manual (`STOCK_IN`, `STOCK_OUT`, `ADJUSTMENT`) wajib tercatat pada `inventory_movements` dan menolak operasi yang menghasilkan stok negatif.

### 3.3 Shift Kasir & Transaksi POS
* **FR-SHF-01:** Kasir wajib memiliki tepat satu shift berstatus `OPEN` sebelum dapat memanggil endpoint checkout.
* **FR-SHF-02:** Penutupan shift menghitung `expected_cash = opening_cash + total_cash_sales - total_cash_refunds` dan selisih `difference = actual_cash - expected_cash`.
* **FR-POS-01:** Checkout menghitung subtotal item, diskon nominal (`<= subtotal`), pajak toko opsional (`ROUND_HALF_UP`), total bayar, dan kembalian (`amount_received >= total_amount`).
* **FR-POS-02:** Setiap permintaan checkout wajib menyertakan `idempotency_key` untuk mencegah duplikasi transaksi.
* **FR-POS-03:** Owner/Manager dapat membatalkan transaksi (`cancel`) atau melakukan retur sebagian (`partial-return`) yang mengembalikan stok produk dan memperbarui kas shift.

### 3.4 Pengeluaran, Laporan, Audit & Asisten AI
* **FR-FIN-01:** Owner/Manager dapat mencatat pengeluaran operasional dan memfilter laporan dashboard berdasarkan rentang tanggal lokal (`APP_TIMEZONE`).
* **FR-FIN-02:** Sistem menyediakan ekspor CSV untuk data penjualan, pengeluaran, dan stok produk.
* **FR-AUD-01:** Seluruh aksi sensitif dicatat pada `audit_logs` lengkap dengan *snapshot* data sebelum dan sesudah perubahan.
* **FR-AI-01:** Asisten AI menjawab pertanyaan bisnis berdasarkan agregat data toko dan basis pengetahuan lokal melalui *streaming* respons.

## 4. Kebutuhan Non-Fungsional (Non-Functional Requirements)
* **NFR-SEC-01 (Isolasi Tenant):** Seluruh query data bisnis wajib difilter berdasarkan `business_id` terotorisasi; akses lintas-tenant mengembalikan `404 Not Found`.
* **NFR-CON-01 (Integritas Konkurensi):** Pengurangan stok saat checkout menggunakan penguncian baris (`SELECT ... FOR UPDATE`) untuk mencegah *race condition*.
* **NFR-ACC-01 (Presisi Finansial):** Seluruh kalkulasi moneter menggunakan tipe desimal presisi tetap (`Numeric(12, 2)` / `Decimal`), bukan *floating-point*.
