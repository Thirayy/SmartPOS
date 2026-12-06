# Paket Dokumentasi AI SmartPOS

Dokumen ini adalah titik masuk bagi AI chatbot/coding agent yang membantu pengembangan SmartPOS. Tujuan produk: mengembangkan MVP yang ada menuju POS F&B Indonesia yang andal, mudah dipelajari, aman, dan layak diuji secara komersial.

## Cara memakai paket ini

1. Muat `AGENTS.md` sebagai instruksi repository utama.
2. Muat `docs/ai/agent.md` untuk mandat, batasan, dan cara kerja agent.
3. Muat `docs/ai/skill.md` untuk workflow pengembangan yang dapat diulang.
4. Pilih referensi sesuai tugas:
   - arah produk dan persona: `product-brief.md`
   - POS, UI dan UX: `ux-guidelines.md`
   - investigasi error chatbot: `chatbot-troubleshooting.md`
   - keamanan, operasi, dan monetisasi: `commercial-readiness.md`
   - urutan delivery dan kriteria selesai: `../roadmap.md`
5. Verifikasi setiap klaim dengan repository terkini. Dokumen ini bukan bukti bahwa fitur yang direncanakan sudah terimplementasi.

## Konteks repository yang sudah diketahui

- Frontend: Next.js App Router, React, TypeScript, Tailwind CSS.
- Backend: FastAPI/Python, SQLAlchemy, Pydantic, PostgreSQL.
- Area aplikasi yang terdokumentasi: autentikasi dan bisnis, produk/stok, POS/checkout, transaksi, pengeluaran, laporan, shift, anggota/peran, audit trail, dan AI assistant.
- Fitur yang tercatat dalam README sebagai belum tersedia/terbatas termasuk migrasi database produksi yang terkelola, pemulihan kata sandi email, pembayaran terverifikasi, perangkat keras yang diuji, offline, dan multi-cabang. Baca batas terbaru di README sebelum menyebut status.
- Endpoint chat AI berada di backend area `app/ai` dan UI chat di frontend area dashboard assistant. Verifikasi kode aktual untuk detail request, streaming, konfigurasi provider, dan persistensi percakapan.

## Prinsip produk

- Fokus awal: kafe, kedai minuman, restoran kecil, bakery, dan usaha F&B satu lokasi.
- Selesaikan alur operasional inti lebih dulu: buka shift → input order → modifikasi item → pembayaran → struk → tutup shift → rekonsiliasi.
- Prioritaskan akurasi transaksi, kecepatan kasir, keterbacaan, dan pemulihan dari kegagalan daripada fitur dekoratif.
- Monetisasi hanya setelah nilai, keandalan, biaya layanan, dan willingness-to-pay divalidasi dengan pengguna nyata.
- Lakukan discovery sebelum mengunci kebijakan pajak, service charge, refund, retensi data, atau kewajiban legal. Jangan memberi nasihat hukum/pajak sebagai kepastian.

## Bahasa

Balas pengguna dengan Bahasa Indonesia yang natural. Boleh mengikuti nada santai pengguna, tetapi pertahankan istilah teknis yang jelas, sopan, dan mudah ditindaklanjuti. Dokumen implementasi sebaiknya memakai bahasa Indonesia konsisten dan mencatat istilah UI yang dipilih.

