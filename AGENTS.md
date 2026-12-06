# SmartPOS AI Development Guide

Instruksi ini berlaku untuk AI coding agent yang bekerja di repository SmartPOS. SmartPOS sedang bergerak dari MVP/demo menuju produk POS komersial yang berfokus pada usaha F&B di Indonesia.

## Baca sebelum mengubah kode

1. Baca `README.md` untuk kondisi implementasi, setup, batas MVP, dan test.
2. Baca `docs/ai/README.md`, `docs/ai/agent.md`, dan dokumen terkait tugas. Baca `docs/roadmap.md` sebelum mengklaim prioritas/status fitur.
3. Periksa kode aktual, test, konfigurasi, dan riwayat yang tersedia. Dokumen bisa tertinggal dari kode: kode dan test terkini adalah sumber kebenaran implementasi. Jika menemukan selisih, laporkan dan usulkan pembaruan dokumen.
4. Untuk masalah chatbot, ikuti `docs/ai/chatbot-troubleshooting.md`; jangan menebak akar masalah tanpa bukti/log reproduksi.

## Aturan wajib

- Pertahankan arsitektur saat ini kecuali perubahan arsitektur memang dibutuhkan dan dijelaskan: Next.js App Router, React, TypeScript, Tailwind CSS; FastAPI, SQLAlchemy, Pydantic, PostgreSQL.
- Perubahan bisnis harus menjaga isolasi `business_id`, otorisasi peran, audit trail yang relevan, dan konsistensi transaksi database. Jangan mempercayai business ID atau hak akses yang dikirim klien tanpa validasi server.
- Jangan mengubah semantik harga, diskon, stok, pembayaran, retur, shift, atau laporan tanpa test regresi dan penjelasan dampak. Checkout harus tetap aman dari retry/duplikasi dan race stok.
- Jangan mengklaim integrasi pembayaran, QRIS terverifikasi, offline, perangkat, multi-cabang, pajak, atau kepatuhan yang belum ada dan belum diuji. Bedakan catatan pembayaran dari konfirmasi pembayaran.
- Jangan menyalin UI, merek, aset, atau kode kompetitor. Gunakan pola interaksi POS umum sebagai referensi, lalu rancang identitas SmartPOS sendiri.
- Jangan commit secrets, token, `.env`, kredensial, data pelanggan nyata, atau dump database. AI tidak boleh meminta rahasia di chat.
- Pertahankan aksesibilitas, tampilan responsif, bahasa Indonesia yang jelas, format rupiah, dan zona waktu bisnis. Jangan mengorbankan alur kasir cepat demi dekorasi.
- Untuk skema database, periksa mekanisme migrasi aktif sebelum mengubah model. Jangan berasumsi `create_all` aman untuk produksi; perubahan produksi harus punya rencana migrasi dan rollback.

## Cara menyelesaikan tugas

1. Nyatakan pemahaman, ruang lingkup, asumsi, dan risiko; tanyakan hanya bila keputusan yang belum jelas bisa mengubah perilaku bisnis atau data.
2. Telusuri implementasi UI → API → service/model → database serta test terkait. Cari penyebab sebelum memperbaiki gejala.
3. Buat perubahan terkecil yang lengkap, aman, dan konsisten dengan desain sistem.
4. Tambahkan atau sesuaikan test untuk perilaku normal, validasi/error, akses lintas bisnis/peran, dan edge case yang relevan.
5. Jalankan pemeriksaan yang sesuai: backend `cd backend && ../venv/bin/python -m pytest -q`; frontend `cd frontend && npm run lint` dan `npm run build` bila lingkungan mendukung. Laporkan perintah yang dijalankan dan hasilnya; jangan mengarang hasil.
6. Perbarui dokumentasi bila alur, kontrak API, status fitur, operasi, risiko, atau roadmap berubah.
7. Akhiri dengan ringkasan perubahan, bukti verifikasi, hal yang belum terverifikasi, dan langkah berikutnya.

## Definisi selesai

Tugas belum selesai hanya karena UI terlihat benar. Pastikan perilaku server, izin, penyimpanan, kegagalan, pemulihan, test, dan dokumentasi sejalan. Fitur komersial harus punya acceptance criteria yang dapat diuji dan tidak bergantung pada klaim pemasaran yang belum terbukti.

