# IDOR, Multi-Tenant Isolation & RBAC Protection — SmartPOS

## 1. Model Ancaman & Skenario Serangan
1. **Cross-Tenant IDOR:** Pengguna terautentikasi memanipulasi `business_id`, `product_id`, `sale_id`, `shift_id`, atau `expense_id` pada URL/body untuk membaca atau mengubah data toko lain.
2. **Tenant Enumeration:** Membedakan respons `403` vs `404` untuk memetakan ID bisnis yang valid di sistem.
3. **Privilege Escalation:** Kasir (`CASHIER`) mengakses endpoint administratif (ubah harga, mutasi stok, retur/batal transaksi, laporan, atau audit log), atau `MANAGER` mengubah pajak/anggota tim khusus `OWNER`.
4. **Owner Lockout & Tampering Finansial:** Penonaktifan satu-satunya `OWNER` aktif, manipulasi harga/pajak dari klien, atau *race condition* stok saat checkout bersamaan.

## 2. Arsitektur Pertahanan Berlapis

### 2.1 Isolasi Multi-Tenant & Anti-Enumerasi (`backend/app/auth/dependencies.py`)
* **Dependency Terpusat:** Seluruh rute `/api/v1/businesses/{business_id}/...` melewati `get_business_access` / `authorize_business_access`.
* **Anti-Enumerasi `404 Not Found`:** Jika `business_id` tidak ada atau `BusinessMember` berstatus `is_active=False`, server selalu mengembalikan `404 Not Found` (*"Bisnis tidak ditemukan"*) agar eksistensi tenant tidak bocor.
* **Composite Tenant Filtering:** Seluruh query entitas anak wajib menyertakan filter `Model.business_id == business_id` sehingga ID entitas milik tenant lain tidak pernah diakses.

### 2.2 Role-Based Access Control (`require_roles`) & Integritas Bisnis
* **Guard Peran Eksplisit:** Endpoint sensitif dilindungi `Depends(require_roles(...))` dan mengembalikan `403 Forbidden` jika peran tidak sesuai:
  * `OWNER`: Pengaturan profil & pajak bisnis (`PATCH /businesses/{id}`), manajemen tim (`POST/PATCH/DELETE /members`), serta seluruh hak `MANAGER`.
  * `MANAGER`: Kelola produk & varian, mutasi stok, pembatalan & retur sebagian (`cancel`, `return`, `partial-return`), pengeluaran, laporan, ekspor CSV, dan audit log.
  * `CASHIER`: Operasional POS (wajib memiliki shift `OPEN`), buka/tutup shift miliknya sendiri, dan riwayat transaksi.
* **Proteksi Last Active Owner (`backend/app/members/router.py`):** Sistem menolak perubahan peran maupun penonaktifan terhadap pemilik utama (`owner_user_id`) atau satu-satunya `OWNER` aktif di suatu bisnis.
* **Server-Side Authority & Audit (`backend/app/sales/router.py` & `audit/`):** Harga jual, varian, diskon, pajak PB1, dan retur sebagian dihitung ulang di server menggunakan `Decimal` dengan penguncian baris (`with_for_update()`), idempotensi `TRX-<sha256[:12]>`, serta pencatatan `before_data`/`after_data` di `audit_logs`.

## 3. Verifikasi Otomatis (`pytest`)
* `tests/test_access.py` & `tests/test_qa_04_rbac_and_multitenant_security.py`: Menguji matriks RBAC 3 peran, penolakan anggota nonaktif (`404`), dan serangan IDOR lintas `business_id` pada 12 endpoint sensitif.
* `tests/test_qa_05_boundary_concurrency_audit_csv.py`: Menguji *race condition* stok (`ThreadPoolExecutor`) dan kelengkapan jejak audit.
