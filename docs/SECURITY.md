# Security Architecture & Hardening — SmartPOS

## 1. Autentikasi & Proteksi Sesi Browser
* **Cookie `HttpOnly` (`smartpos_access_token`):** Token JWT sesi disimpan dalam cookie `HttpOnly` sehingga tidak dapat dibaca melalui JavaScript (`document.cookie`) untuk memitigasi risiko pencurian token via XSS.
* **Double-Submit CSRF (`smartpos_csrf_token` & `X-CSRF-Token`):** Setiap permintaan mutasi (`POST`, `PUT`, `PATCH`, `DELETE`) yang diautentikasi lewat cookie wajib menyertakan header `X-CSRF-Token` yang cocok dengan nilai cookie `smartpos_csrf_token` menggunakan perbandingan konstan (`hmac.compare_digest`).
* **Keamanan Kata Sandi:** Kata sandi di-hash menggunakan `bcrypt` (`passlib`), wajib minimal 8 karakter, dan rotasi kata sandi memerlukan verifikasi kata sandi lama.
* **Konfigurasi Produksi:** Wajib mengaktifkan HTTPS dengan `COOKIE_SECURE=true`, membatasi `CORS_ORIGINS` hanya ke domain frontend resmi, dan menggunakan `SECRET_KEY` acak minimal 32 karakter.

## 2. Kontrol Akses & Isolasi Multi-Tenant (Anti-IDOR)
* **Otorisasi Tenant Terpusat:** Seluruh endpoint `/api/v1/businesses/{business_id}/...` memverifikasi keanggotaan aktif melalui dependency `get_business_access` / `authorize_business_access`.
* **Pencegahan Kebocoran Eksistensi Tenant:** Permintaan ke `business_id` milik toko lain atau oleh anggota yang sudah dinonaktifkan (`is_active=false`) selalu mengembalikan `404 Not Found`.
* **Role-Based Access Control (RBAC):** Pembatasan endpoint sensitif melalui `require_roles(...)`:
  * `OWNER`: Akses penuh termasuk pengaturan bisnis/pajak dan manajemen anggota tim.
  * `MANAGER`: Akses operasional, produk, stok, pengeluaran, laporan, retur/batal, dan audit.
  * `CASHIER`: Dibatasi hanya pada operasional kasir (wajib shift terbuka), buka/tutup shift pribadi, dan riwayat transaksi.

## 3. Validasi Input, Unggahan File & Audit Trail
* **Zero-Trust Client:** Harga jual, harga varian/addon, diskon, pajak PB1, dan ketersediaan stok selalu dihitung dan divalidasi ulang di server menggunakan `Decimal`.
* **Validasi Avatar Pengguna:** Unggahan foto profil dibatasi maksimal 2 MB dan diverifikasi ganda berdasarkan `Content-Type` serta *magic bytes* file (`JPEG`, `PNG`, `WebP`).
* **Jejak Audit (`audit_logs`):** Setiap aksi kritis (checkout, pembatalan, retur sebagian, penyesuaian stok, buka/tutup shift, perubahan harga/anggota) dicatat otomatis beserta *snapshot* `before_data` dan `after_data`.
* **Sanitasi Kredensial:** `SECRET_KEY`, `DATABASE_URL`, `AI_API_KEY`, dan token sesi dilarang dicatat di log aplikasi maupun respons error.
