# REST API Documentation — SmartPOS (`/api/v1`)

Base URL lokal: `http://localhost:8000/api/v1` (Swagger UI interaktif tersedia di `http://localhost:8000/docs`).

## 1. Autentikasi & Header Wajib
* **Sesi Browser (Cookie + CSRF):** Endpoint `/auth/login` dan `/auth/register` menyetel cookie `HttpOnly` `smartpos_access_token` dan cookie `smartpos_csrf_token`. Setiap request mutasi (`POST`, `PUT`, `PATCH`, `DELETE`) dengan cookie wajib menyertakan header `X-CSRF-Token` yang nilainya sama dengan `smartpos_csrf_token`.
* **Klien API / Testing:** Mendukung header `Authorization: Bearer <access_token>`.
* **Kode Error Standar:** `400` (validasi bisnis/stok/shift), `401` (belum login/token tidak valid), `403` (peran tidak diizinkan atau CSRF tidak cocok), `404` (entitas tidak ditemukan atau lintas `business_id`).

## 2. Daftar Endpoint

### Auth (`/api/v1/auth`)
| Method | Path | Akses | Keterangan |
| :--- | :--- | :--- | :--- |
| `POST` | `/auth/register` | Publik | Registrasi owner baru + otomatis membuat bisnis pertama. |
| `POST` | `/auth/login` | Publik | Autentikasi email/password, menerbitkan cookie & token. |
| `POST` | `/auth/logout` | User | Menghapus cookie sesi & menonaktifkan sesi aktif. |
| `GET` / `PATCH` | `/auth/me` | User | Melihat dan memperbarui nama/profil pengguna aktif. |
| `POST` | `/auth/me/avatar` | User | Unggah foto profil (`multipart/form-data`, JPG/PNG/WebP <= 2 MB). |
| `PATCH` | `/auth/password` | User | Mengganti kata sandi (wajib verifikasi sandi lama). |

### Bisnis & Tim (`/api/v1/businesses/{business_id}`)
| Method | Path | Akses | Keterangan |
| :--- | :--- | :--- | :--- |
| `GET` | `/businesses/{id}` | Semua Anggota | Detail profil bisnis & konfigurasi pajak/PB1. |
| `PATCH` | `/businesses/{id}` | `OWNER` | Ubah nama, kategori, lokasi, `tax_enabled`, `tax_name`, `tax_rate`. |
| `GET` | `/businesses/{id}/members/` | `OWNER`, `MANAGER` | Daftar anggota tim beserta peran dan status aktif. |
| `POST` | `/businesses/{id}/members/` | `OWNER` | Tambah anggota baru (`OWNER`, `MANAGER`, atau `CASHIER`). |
| `PATCH` / `DELETE` | `/businesses/{id}/members/{member_id}` | `OWNER` | Ubah peran/status atau nonaktifkan anggota (minimal 1 owner aktif). |

### Produk, Varian & Stok (`/api/v1/businesses/{business_id}/products`)
| Method | Path | Akses | Keterangan |
| :--- | :--- | :--- | :--- |
| `GET` | `/products/` | Semua Anggota | Daftar produk aktif toko beserta grup opsi/varian. |
| `POST` | `/products/` | `OWNER`, `MANAGER` | Tambah produk baru + stok awal (`STOCK_IN`). |
| `PATCH` / `DELETE` | `/products/{product_id}` | `OWNER`, `MANAGER` | Ubah detail produk atau nonaktifkan produk (`is_active=false`). |
| `POST` | `/products/{product_id}/adjust` | `OWNER`, `MANAGER` | Mutasi stok manual (`STOCK_IN`, `STOCK_OUT`, `ADJUSTMENT`). |
| `GET` / `PUT` | `/products/{product_id}/options/` | `OWNER`, `MANAGER` | Lihat atau simpan konfigurasi grup varian & modifier berbayar. |

### Shift & Transaksi POS (`/api/v1/businesses/{business_id}`)
| Method | Path | Akses | Keterangan |
| :--- | :--- | :--- | :--- |
| `POST` | `/shifts/open` | Semua Anggota | Buka shift baru dengan `opening_cash` (maks. 1 shift `OPEN` per user). |
| `GET` | `/shifts/active` | Semua Anggota | Ambil shift `OPEN` pengguna saat ini (`null` jika tidak ada). |
| `GET` / `GET` | `/shifts/`, `/shifts/{shift_id}` | Semua Anggota | Riwayat shift & ringkasan perhitungan kas laci. |
| `POST` | `/shifts/{shift_id}/close` | Pemilik Shift / `OWNER` / `MANAGER` | Tutup shift dengan `actual_cash` dan hitung `difference` (idempoten). |
| `POST` | `/sales/checkout` | Semua Anggota (`CASHIER` wajib shift) | Proses transaksi POS idempoten (`idempotency_key`). |
| `GET` | `/sales/`, `/sales/{sale_id}` | Semua Anggota | Riwayat & detail struk (filter tanggal, metode, status). |
| `POST` | `/sales/{sale_id}/cancel`, `/return` | `OWNER`, `MANAGER` | Pembatalan/retur penuh & pengembalian stok otomatis. |
| `POST` | `/sales/{sale_id}/partial-return` | `OWNER`, `MANAGER` | Retur sebagian per item (`RTR-...`), pulihkan stok & sesuaikan kas shift. |

### Pengeluaran, Laporan, Audit & AI (`/api/v1/businesses/{business_id}`)
| Method | Path | Akses | Keterangan |
| :--- | :--- | :--- | :--- |
| `GET` / `POST` | `/expenses/` | `OWNER`, `MANAGER` | Daftar (filter `start_date`/`end_date`) & tambah pengeluaran. |
| `PATCH` / `DELETE` | `/expenses/{expense_id}` | `OWNER`, `MANAGER` | Ubah atau hapus catatan pengeluaran. |
| `GET` | `/reports/dashboard` | `OWNER`, `MANAGER` | Agregat omzet bersih, pajak, HPP, laba kotor, beban & hasil operasional. |
| `GET` | `/reports/export/{sales\|expenses\|inventory}.csv` | `OWNER`, `MANAGER` | Unduh laporan CSV sesuai filter periode & zona waktu bisnis. |
| `GET` | `/audit/` | `OWNER`, `MANAGER` | Jejak audit aktivitas toko (`before_data` & `after_data`). |
| `POST` | `/ai/analyze` | Semua Anggota | Analisis kesehatan bisnis terstruktur (mode `AI` atau `LOCAL`). |
| `GET` / `POST` | `/ai/chat/conversations`, `/ai/chat` | Semua Anggota | Riwayat percakapan & *streaming* asisten bisnis AI berbasis RAG. |
