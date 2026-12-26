# Scalability & Performance Architecture — SmartPOS

## 1. Karakteristik Beban Kerja & Strategi Saat Ini
SmartPOS dirancang untuk beban baca-tulis transaksional tinggi pada jam sibuk kasir (*peak hours*) dengan jaminan konsistensi data keuangan dan stok:
* **Stateless Application Tier:** Backend FastAPI tidak menyimpan *session state* di memori proses; seluruh state sesi dan transaksi disimpan di PostgreSQL sehingga worker Uvicorn/Gunicorn dapat diskalakan secara horizontal di belakang *reverse proxy* / *load balancer*.
* **Penguncian Baris Granular (`SELECT ... FOR UPDATE`):** Pengurangan stok produk saat checkout dan pemulihan saat retur hanya mengunci baris produk yang dibeli secara terurut (`order_by(Product.id)`) untuk mencegah *deadlock* dan *overselling* tanpa mengunci seluruh tabel.
* **Idempotensi Checkout:** Kunci deterministik `TRX-<sha256(business_id:idempotency_key)[:12]>` mencegah duplikasi transaksi akibat koneksi ulang atau klik ganda kasir.

## 2. Optimasi Database & Query
* **Indeks Multi-Tenant:** Kolom `business_id`, `transaction_number`, `product_id`, `group_id`, dan primary key terindeks untuk menjaga latensi query filter per toko tetap rendah.
* **Agregasi Laporan Terbatas Periode:** Endpoint `/reports/dashboard` dan ekspor CSV memanfaatkan `utc_naive_bounds` untuk melakukan *index range scan* pada `created_at` sesuai zona waktu bisnis (`APP_TIMEZONE`).
* **Pencarian Vektor RAG:** Basis pengetahuan AI menggunakan tipe kolom `VECTOR(384)` pada ekstensi `pgvector` untuk pencarian kemiripan semantik yang cepat tanpa layanan vektor terpisah.

## 3. Peta Jalan Skalabilitas Lanjutan
1. **Connection Pooling:** Gunakan `PgBouncer` di depan PostgreSQL saat menjalankan banyak worker Gunicorn/Uvicorn secara paralel.
2. **Read Replica untuk Analitik & Ekspor:** Arahkan query laporan periode panjang, ekspor CSV massal, dan konteks AI ke *read replica* PostgreSQL agar beban transaksi kasir utama tetap terisolasi.
3. **Arsitektur Multi-Cabang (*Multi-Outlet*):** Penambahan entitas `outlets` / `branches` di bawah satu organisasi induk untuk konsolidasi stok antar cabang dan laporan gabungan.
4. **Mode Offline-First:** Antrean transaksi lokal di browser (*IndexedDB*) dengan sinkronisasi otomatis ke endpoint `/sales/checkout` memanfaatkan `idempotency_key` yang sudah tersedia.
