# System Architecture & Design — SmartPOS

## 1. Arsitektur Tingkat Tinggi (3-Tier Web Architecture)
SmartPOS mengadopsi arsitektur tiga lapis (*Presentation*, *Application/API*, dan *Data Persistence*) yang terisolasi per tenant (`business_id`):

```text
+-------------------------------------------------------------------+
|                        CLIENT (Browser / Tablet)                  |
|   Next.js 16 (App Router) + React 19 + TypeScript + Tailwind CSS  |
|   - Cookie HttpOnly (Auth) + Header X-CSRF-Token (Mutasi)         |
+---------------------------------+---------------------------------+
                                  | HTTPS / REST JSON + SSE Stream
                                  v
+-------------------------------------------------------------------+
|                     APPLICATION SERVER (FastAPI)                  |
|   Python 3.12 + Pydantic v2 + SQLAlchemy 2.0 ORM                  |
|   +------------------+ +-------------------+ +------------------+ |
|   | Auth & RBAC Guard| | POS & Shift Engine| | Hybrid RAG AI    | |
|   | (Cookie + CSRF)  | | (Lock + Idemp.)   | | (Local + LLM)    | |
|   +------------------+ +-------------------+ +------------------+ |
+---------------------------------+---------------------------------+
                                  | SQL / Transaction / Row Locks
                                  v
+-------------------------------------------------------------------+
|                     DATA LAYER (PostgreSQL 15+)                   |
|   - Relasional Transaksional (ACID, FOR UPDATE, Alembic Schema)   |
|   - Ekstensi pgvector (384-dim embeddings untuk RAG Knowledge)    |
+-------------------------------------------------------------------+
2. Desain Modul Backend (backend/app/)
Setiap domain bisnis dipisahkan menjadi paket modular berisi models.py, schemas.py, dan router.py:

core/: Konfigurasi environment (Settings), koneksi database (SessionLocal), dan konversi batas waktu lokal ke UTC (utc_naive_bounds).

auth/ & members/: Manajemen identitas, hashing bcrypt, penerbitan/validasi cookie HttpOnly + CSRF, serta dependency get_business_access dan require_roles.

products/: Katalog produk, konfigurasi varian/modifier (options_router.py), dan pencatatan mutasi stok (InventoryMovement).

shifts/: State machine shift kasir (OPEN -> CLOSED) dan agregasi kas laci tunai.

sales/: Mesin checkout atomik, idempotensi berbasis TRX-<sha256[:12]>, pembatalan penuh, dan retur sebagian.

expenses/ & reports/: Pencatatan biaya operasional, agregasi dashboard laba kotor, dan generator streaming CSV.

audit/: Layanan record_audit dan snapshot untuk menyimpan perubahan before_data dan after_data dalam format JSON.

ai/: Ingesti dokumen pengetahuan (pgvector), retriever konteks bisnis, dan streaming chat percakapan.

3. Alur Eksekusi Checkout Atomik
Validasi Identitas & Peran: get_current_user memvalidasi cookie/bearer token + CSRF; authorize_business_access memastikan pengguna adalah anggota aktif business_id.

Validasi Shift Kasir: Jika peran pengguna adalah CASHIER, sistem memastikan terdapat shift OPEN milik kasir tersebut.

Cek Idempotensi: Sistem membentuk transaction_number deterministik dari business_id:idempotency_key. Jika transaksi sudah ada, respons asli langsung dikembalikan tanpa memotong stok ulang.

Penguncian Baris & Kalkulasi Server: Produk dikunci dengan .with_for_update(), stok diverifikasi, harga varian dan pajak PB1 dihitung di server menggunakan Decimal.

Commit Tunggal & Audit: Sale, SaleItem, SaleItemOption, InventoryMovement, dan AuditLog disimpan dalam satu transaksi database atomik.
