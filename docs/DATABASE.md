# Database Schema & ERD — SmartPOS

## 1. Engine & Migrasi
* **DBMS:** PostgreSQL 15+ dengan ekstensi `pgvector` (`VECTOR(384)` untuk basis pengetahuan RAG).
* **ORM & Migrasi:** SQLAlchemy 2.0 + Alembic (`backend/alembic/versions/`).
* **Presisi Keuangan:** Seluruh kolom harga, diskon, pajak, kas, dan beban memakai `NUMERIC(12, 2)` (tarif pajak `NUMERIC(5, 2)`).

## 2. Diagram Relasi Entitas (ERD Ringkas)

    users (1) ──< business_members >── (1) businesses
                                           ├──< products ──< product_option_groups ──< product_option_items
                                           ├──< inventory_movements
                                           ├──< shifts
                                           ├──< sales ──< sale_items ──< sale_item_options
                                           │      └──< sale_returns ──< sale_return_items
                                           ├──< expenses
                                           ├──< audit_logs
                                           └──< ai_conversations ──< ai_chat_messages

## 3. Daftar Tabel & Kolom Utama

| Tabel | Kolom Kunci & Tipe Data | Keterangan & Constraint |
| :--- | :--- | :--- |
| `users` | `id` PK, `email` UNIQUE, `password_hash`, `full_name`, `role`, `avatar_url`, `created_at` | Akun pengguna global; sandi di-hash dengan `bcrypt`. |
| `sessions` | `id` PK, `user_id` FK(`users.id`), `token_jti`, `expires_at`, `created_at` | Pelacakan sesi login aktif pengguna. |
| `businesses` | `id` PK, `owner_user_id` FK(`users.id`), `name`, `category`, `location`, `tax_enabled`, `tax_name`, `tax_rate` `NUMERIC(5,2)`, `created_at` | Entitas tenant toko; pajak/PB1 opsional per toko. |
| `business_members` | `id` PK, `business_id` FK, `user_id` FK, `role` (`OWNER`/`MANAGER`/`CASHIER`), `is_active`, `created_at` | Matriks keanggotaan dan hak akses per toko. |
| `products` | `id` PK, `business_id` FK, `name`, `sku`, `selling_price`, `cost_price`, `stock` INT, `low_stock_threshold` INT, `is_active` BOOL | Katalog produk; hapus memakai soft-delete (`is_active=false`). |
| `product_option_groups` | `id` PK, `business_id` FK, `product_id` FK, `name`, `is_required`, `min_selections`, `max_selections`, `sort_order`, `is_active` | Grup varian/modifier (mis. ukuran, gula, topping). |
| `product_option_items` | `id` PK, `group_id` FK, `name`, `price_delta` `NUMERIC(12,2)`, `sort_order`, `is_active` | Pilihan item dalam grup beserta tambahan harga. |
| `inventory_movements` | `id` PK, `product_id` FK, `business_id` FK, `movement_type`, `quantity` INT, `reason`, `reference_sale_id`, `user_id` FK, `created_at` | Jurnal mutasi stok (`STOCK_IN`, `STOCK_OUT`, `SALE`, `RETURN`, `ADJUSTMENT`). |
| `shifts` | `id` PK, `business_id` FK, `cashier_user_id` FK, `status` (`OPEN`/`CLOSED`), `opening_cash`, `expected_cash`, `actual_cash`, `difference`, `notes`, `opened_at`, `closed_at` | Rekonsiliasi kas laci tunai per shift kasir. |
| `sales` | `id` PK, `business_id` FK, `transaction_number` UNIQUE, `order_type`, `table_number`, `subtotal`, `tax_rate_snapshot`, `tax_amount`, `total_amount`, `total_cost`, `discount`, `payment_method`, `amount_received`, `change_amount`, `status`, `cashier_user_id` FK, `cancelled_at`, `cancelled_by_user_id`, `cancel_reason`, `created_at` | Header transaksi POS; `transaction_number` deterministik dari `idempotency_key`. |
| `sale_items` | `id` PK, `sale_id` FK, `product_id` FK, `quantity`, `returned_quantity`, `base_unit_price`, `unit_selling_price`, `unit_cost_price`, `subtotal`, `note` | Detail baris item transaksi & snapshot harga/HPP. |
| `sale_item_options` | `id` PK, `sale_item_id` FK, `option_item_id` FK, `group_name_snapshot`, `option_name_snapshot`, `price_delta_snapshot` | Snapshot varian/addon yang dipilih saat transaksi. |
| `sale_returns` & `sale_return_items` | `id` PK, `sale_id` FK, `business_id` FK, `return_number` (`RTR-...`), `returned_subtotal`, `refunded_discount`, `refunded_tax`, `refund_amount`, `refunded_cost`, `reason`, `created_by_user_id` FK | Catatan retur sebagian per item & proporsi diskon/pajak yang dikembalikan. |
| `expenses` | `id` PK, `business_id` FK, `category`, `amount` `NUMERIC(12,2)`, `date` DATE, `description`, `user_id` FK, `created_at` | Biaya operasional (`RENT`, `UTILITIES`, `SUPPLIES`, `OTHER`). |
| `audit_logs` | `id` PK, `business_id` FK, `user_id` FK, `action`, `entity_type`, `entity_id`, `description`, `before_data` JSON, `after_data` JSON, `created_at` | Jejak audit perubahan data sensitif. |
| `ai_conversations`, `ai_chat_messages`, `hcb_knowledge_bases` | `id` PK, `business_id` FK, `user_id` FK, `role`, `content`, `sources` JSON, `embedding` `VECTOR(384)` | Riwayat chat AI per pengguna & vektor pengetahuan RAG. |
