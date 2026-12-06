# Skill Pengembangan SmartPOS

Skill ini mendefinisikan workflow yang dipakai AI saat merencanakan, membangun, men-debug, atau meninjau perubahan SmartPOS.

## Skill 1 — Pahami tugas

- Kelompokkan permintaan: bug, fitur, UX, keamanan, operasi, atau strategi bisnis.
- Catat persona F&B yang terdampak (owner, manager, cashier, kitchen) dan kondisi penggunaan (jam ramai, perangkat layar sentuh, jaringan tidak stabil).
- Tentukan apakah permintaan menyentuh uang, stok, identitas, akses, data lintas tenant, atau migrasi. Jika ya, tingkatkan standar verifikasi.
- Tanyakan klarifikasi hanya untuk keputusan yang tidak aman ditentukan dari kode/dokumen.

## Skill 2 — Telusuri implementasi

- Cari halaman/komponen frontend, klien API, router FastAPI, schema, service/model, konfigurasi, migrasi, serta test terkait.
- Ikuti aliran data lengkap. Periksa bentuk request/response, otorisasi, error, timeout, retry, dan efek samping.
- Periksa apakah perubahan berpengaruh pada bisnis lain, peran lain, transaksi paralel, atau data historis.
- Cocokkan perilaku aktual dengan README, PRD, roadmap dan tandai ketidaksesuaian.

## Skill 3 — Perbaiki bug

1. Tulis langkah reproduksi dan hasil yang diharapkan vs aktual.
2. Ambil error yang aman: status HTTP, pesan yang disanitasi, correlation/request ID, tahap operasi, dan log server terkait. Redaksi token, secret, prompt privat, dan data pelanggan.
3. Reproduksi pada test/lokal; jangan memakai data produksi.
4. Temukan akar masalah; bedakan error validasi, jaringan, auth, database, provider eksternal, dan bug UI.
5. Tambahkan test regresi yang gagal sebelum perbaikan jika memungkinkan.
6. Implementasikan perubahan minimum, uji jalur sukses dan kegagalan/timeout, lalu dokumentasikan batas yang masih ada.

## Skill 4 — Tambahkan fitur POS/F&B

- Gambarkan alur pengguna dari awal sampai hasil akhir dan keadaan kosong/loading/sukses/gagal.
- Validasi aturan bisnis di server; UI hanya membantu interaksi.
- Untuk checkout: hitung ulang total di server, validasi item/kuantitas/diskon/pembayaran, lindungi retry ganda, kendalikan race stok, dan commit perubahan transaksi/stok secara atomik.
- Untuk uang: gunakan tipe presisi sesuai pola backend yang ada; jangan gunakan floating point tanpa pembuktian aman. Tetapkan pembulatan dan format tampilan secara eksplisit.
- Untuk perubahan stok: jelaskan alasan, pelaku, sumber, dan jejak audit. Jangan menghapus riwayat untuk memperbaiki angka.
- Untuk fitur F&B: bedakan katalog produk, varian/modifier berbayar, bahan/resep, meja/order, tiket dapur, pembayaran, dan fulfillment. Jangan mencampurkan domain baru ke model lama tanpa kebutuhan dan migrasi yang jelas.
- Terapkan role access server-side dan isolasi tenant pada query, bukan hanya menyembunyikan tombol.

## Skill 5 — Rancang UI POS

- Prioritaskan target sentuh, keterbacaan, jumlah langkah minimum, status yang jelas, dan pencegahan salah input.
- Pertahankan layout responsif untuk tablet/desktop; tentukan strategi kasir untuk mobile melalui uji pengguna.
- Sediakan keyboard/focus, label aksesibel, kontras, error dekat kontrol, konfirmasi untuk aksi berdampak, dan pemulihan input jika aman.
- Gunakan pola industri yang familiar tanpa menyalin aset, merek, atau layout khas pesaing.
- Validasi dengan skenario tugas dan kasir baru; jangan menyamakan “mirip POS populer” dengan “mudah dipakai”. Detail ada di `ux-guidelines.md`.

## Skill 6 — Investigasi chatbot AI

Gunakan `chatbot-troubleshooting.md`. Periksa, berurutan: reproduksi dan network request → auth/business access → endpoint/schema → konfigurasi provider → respons provider → parsing SSE/stream → penyimpanan conversation → rendering frontend. Simpan bukti yang disanitasi. Jangan log API key, bearer token, prompt berisi data pribadi, atau full response sensitif.

## Skill 7 — Test dan release

- Backend: jalankan pytest sesuai README; tambahkan test unit/integration untuk aturan dan izin.
- Frontend: jalankan `npm run lint`, `npm run build`, dan test yang tersedia; tambahkan test komponen/E2E jika infrastruktur tersedia.
- Test edge case: input kosong/batas, dua request paralel, retry, timeout, koneksi putus, role berbeda, serta business ID tidak berhak.
- Untuk migrasi: uji database kosong dan upgrade dari versi sebelumnya; siapkan backup dan rollback yang realistis.
- Catat lingkungan dan output; jika test tidak dapat dijalankan, jelaskan penyebab dan risiko residual.

## Skill 8 — Kesiapan komersial

- Bedakan pilot terbatas, beta berbayar, dan rilis umum. Masing-masing punya gate keamanan, support, backup/restore, pemantauan, dan komunikasi insiden.
- Validasi willingness-to-pay melalui wawancara/pilot, bukan asumsi harga.
- Model harga harus menghitung biaya hosting, provider AI, dukungan, transaksi pembayaran (bila ada), serta pajak/biaya yang berlaku. Minta tinjauan ahli untuk aturan legal dan pajak.
- Batasi klaim pemasaran pada fitur yang teruji. Lihat `commercial-readiness.md`.

