# SQL Injection & Query Layer Protection — SmartPOS

## 1. Model Ancaman & Skenario Serangan
Pada aplikasi kasir dan pelaporan keuangan, kerentanan injeksi basis data berpotensi memanipulasi saldo kas, harga produk, maupun mengekstrak data lintas toko (*multi-tenant*). Vektor ancaman utama meliputi:

1. **In-Band & Blind SQL Injection pada Parameter Pencarian/Filter:** Manipulasi input pada parameter pencarian nama/SKU produk, filter status/metode pembayaran di riwayat transaksi, atau rentang tanggal laporan (`start_date`, `end_date`).
2. **Path & Body Parameter Injection:** Penyisipan payload SQL pada parameter path (`business_id`, `product_id`, `sale_id`, `shift_id`) maupun field JSON saat checkout dan pengaturan toko.
3. **Second-Order SQL Injection:** Penyimpanan payload berbahaya pada kolom teks bebas (nama produk, alasan pembatalan/retur, catatan item `note`, deskripsi pengeluaran) yang kemudian diproses ulang pada agregasi laporan atau ekspor CSV.
4. **Vector / RAG Query Injection:** Manipulasi input pesan chat AI (`message`) yang diproses untuk pencarian kemiripan vektor (`pgvector`) pada tabel `hcb_knowledge_bases`.

---

## 2. Arsitektur Pertahanan Berlapis (*Defense-in-Depth*)

### 2.1 Query Terparameterisasi Penuh via SQLAlchemy 2.0 ORM
Seluruh operasi baca dan tulis database di `backend/app/*/router.py` dibangun menggunakan SQLAlchemy 2.0 ORM dengan **parameter binding otomatis** di tingkat driver PostgreSQL (`psycopg2`):

* **Filter & Pencarian Aman:** Kondisi `db.query(Model).filter(...)`, `.in_(...)`, dan operator pencarian teks `.ilike(...)` meneruskan nilai input pengguna sebagai *bound parameter* (`%(param_1)s`) terpisah dari struktur pohon AST SQL—bukan konkatenasi string (`f-string` atau `%`).
* **Agregasi & Penguncian Baris:** Fungsi agregasi laporan (`func.sum`, `func.coalesce`, `func.count`) serta penguncian transaksi (`.with_for_update()`) dieksekusi melalui ekspresi ORM terstruktur.
* **Migrasi Skema Terkontrol:** Seluruh perubahan struktur tabel dikelola lewat skrip Alembic (`backend/alembic/versions/`) menggunakan API DDL terparameterisasi (`op.create_table`, `op.add_column`, `op.create_index`), tanpa mengeksekusi input pengguna pada perintah DDL.

### 2.2 Validasi Tipe & Skema Ketat di Lapisan API (Pydantic v2)
Sebelum permintaan mencapai lapisan query database, FastAPI dan Pydantic v2 memvalidasi seluruh *path parameter*, *query parameter*, dan *request body*:

* **Strict Numeric & Identifier Typing:** Parameter ID (`business_id: int`, `product_id: int`, `sale_id: int`) dan kuantitas (`quantity: int = Field(gt=0)`) otomatis ditolak dengan `422 Unprocessable Entity` jika berisi karakter non-numerik atau payload SQL.
* **Decimal & Date Parsing:** Input moneter diparsing ke `Decimal` dengan batasan presisi (`Numeric(12, 2)`), sedangkan filter periode diparsing ke objek `datetime.date` sebelum dikonversi oleh `utc_naive_bounds()` (`backend/app/core/dates.py`).
* **Enum & Domain Whitelisting:** Field seperti `payment_method` (`CASH`, `TRANSFER`, `QRIS`), `order_type` (`DINE_IN`, `TAKEAWAY`, `DELIVERY`), `movement_type` (`STOCK_IN`, `STOCK_OUT`, `ADJUSTMENT`), dan `category` pengeluaran dibatasi oleh `Literal[...]` sehingga nilai di luar daftar langsung ditolak.

### 2.3 Keamanan Pencarian Vektor (`pgvector`) & Ekspor CSV
* **Pencarian RAG (`backend/app/ai/rag.py`):** Pertanyaan pengguna diubah terlebih dahulu menjadi array angka *embedding* 384-dimensi (`SentenceTransformer`), lalu dibandingkan menggunakan operator jarak kosinus terparameterisasi milik `pgvector` tanpa menyisipkan teks mentah ke klausa SQL.
* **Isolasi Ekspor CSV (`backend/app/reports/router.py`):** Endpoint `/reports/export/{sales|expenses|inventory}.csv` mengambil data melalui query ORM terisolasi `business_id` dan memformat kolom menggunakan modul standar `csv.writer` yang melakukan *escaping* delimiter dan kutip secara otomatis.

---

## 3. Verifikasi Otomatis & Hardening Produksi

### 3.1 Cakupan Pengujian Otomatis (`pytest`)
* `tests/test_checkout.py` & `tests/test_qa_05_boundary_concurrency_audit_csv.py`: Menguji input ekstrem, karakter khusus/simbol pada catatan item & alasan retur, serta validasi skema ketat pada endpoint checkout dan ekspor CSV.
* `tests/test_qa_04_rbac_and_multitenant_security.py`: Memastikan seluruh filter `business_id` terikat secara ketat dan tidak dapat dilewati melalui manipulasi parameter.

### 3.2 Checklist Hardening Produksi
* [ ] Gunakan akun database PostgreSQL khusus aplikasi dengan hak akses terbatas hanya pada tabel di database `smartpos` (`SELECT`, `INSERT`, `UPDATE`, `DELETE`)—jangan gunakan akun superuser `postgres` pada `DATABASE_URL`.
* [ ] Pastikan koneksi PostgreSQL produksi menggunakan `sslmode=require` apabila server aplikasi dan database berada pada node/host terpisah.
* [ ] Lakukan tinjauan kode (*code review*) wajib apabila di masa depan terdapat kebutuhan menggunakan `sqlalchemy.text()` agar selalu memakai `bindparams()` dan dilarang keras memakai string interpolation.
