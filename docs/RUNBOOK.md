# Operations & Production Runbook — SmartPOS

## 1. Prosedur Deployment & Pembaruan Rilis
1. **Tarik Kode Terbaru & Perbarui Dependensi:**

       cd ~/smartpos
       git pull origin main
       ./venv/bin/pip install -r backend/requirements.txt
       (cd frontend && npm ci && npm run build)

2. **Backup Database Sebelum Migrasi:**

       ./scripts/backup_db.sh

3. **Jalankan Migrasi Skema Database:**

       cd ~/smartpos/backend
       ../venv/bin/alembic upgrade head

4. **Verifikasi Kesehatan Layanan:**
   * Pastikan service backend (`uvicorn` / `gunicorn`) dan frontend (`next start`) berjalan normal.
   * Uji akses `GET /` (mengembalikan `{"status": "active"}`) serta alur login dan baca katalog.

## 2. Backup & Pemulihan Database (Disaster Recovery)
* **Backup Otomatis:** Script `scripts/backup_db.sh` membaca `DATABASE_URL` dari `backend/.env`, membuat dump terkompresi di folder `backups/`, dan menghapus arsip lebih lama dari `RETENTION_DAYS` (default 14 hari).
* **Penjadwalan Harian (`crontab -e`):**

      0 2 * * * /home/zar/smartpos/scripts/backup_db.sh

* **Prosedur Pemulihan (`pg_restore`):**

      createdb smartpos_restore
      pg_restore --dbname=smartpos_restore --clean --if-exists backups/smartpos-YYYY-MM-DD.dump

## 3. Penanganan Insiden Operasional
| Gejala Insiden | Kemungkinan Penyebab | Langkah Mitigasi & Pemulihan |
| :--- | :--- | :--- |
| Error `403 CSRF token tidak valid` pada browser | Cookie lama tertinggal atau mismatch `COOKIE_SECURE` / `CORS_ORIGINS` | Pastikan `COOKIE_SECURE=true` hanya pada HTTPS, samakan domain origin, lalu minta user muat ulang halaman dan login ulang. |
| Kasir gagal checkout (`400`) | Kasir belum membuka shift `OPEN` atau stok produk habis | Arahkan kasir membuka shift di menu **Shift Kasir** atau periksa stok produk di menu **Produk**. |
| Selisih kas tutup shift tidak sesuai | Ada transaksi tunai/retur yang belum tercatat atau salah hitung fisik | Periksa rincian transaksi tunai pada shift terkait di menu **Transaksi** dan **Audit Log**, lalu catat alasan selisih pada catatan tutup shift. |
| Fitur AI kembali ke mode `LOCAL` | `AI_API_KEY` kosong, kedaluwarsa, atau provider LLM *timeout* | Periksa `AI_API_KEY`, `AI_BASE_URL`, dan `AI_MODEL` di `backend/.env`; mode `LOCAL` tetap aman digunakan selama provider eksternal pulih. |
