# Roadmap SmartPOS — F&B dan Kesiapan Komersial

Roadmap ini adalah urutan usulan, bukan janji tanggal atau klaim bahwa fitur sudah tersedia. Cocokkan status terhadap kode, test, deployment, dan bukti pilot sebelum mencentang. Detail kondisi MVP dan keterbatasan tetap perlu dibaca di `README.md`.

## Status implementasi terkini

- **Fondasi database & keamanan (`441edf2`, `c96aa5f`):** Migrasi Alembic terkelola aktif di pipeline CI, serta sesi autentikasi dipindahkan ke `HttpOnly` cookie dengan proteksi CSRF (`X-CSRF-Token`).
- **Alur POS & F&B V2 (`e704416`, `79827d5`, `627c346`):** Pengaturan varian/add-on produk, pop-up pemilihan varian 1× buka, keranjang terkategori per produk dengan tombol **Edit**, prediksi nominal tunai dinamis, tipe order (`Dine-in`/`Takeaway`/`Delivery` + nomor meja), pajak PB1 opsional, dan detail struk terkelompok.
- **Operasional Kasir, Retur & Laporan:** Cetak struk termal (58mm/80mm) dan tiket dapur, retur sebagian dengan struk `RTR-...` terpisah, tampilan audit log ringkas, preset periode cepat (**Hari Ini**, **Kemarin**, **7 Hari Terakhir**, **Bulan Ini**), serta ekspor CSV penjualan, pengeluaran, dan mutasi stok.
- **Hardening Pra-Pilot:** Endpoint `GET /api/v1/health` (cek API + PostgreSQL), *global error sanitizer*, middleware `X-Request-ID` dengan *structured JSON logging* tersanitasi, *rate limiting* pada endpoint autentikasi dan AI, serta uji simulasi `pg_dump`/`pg_restore`.
- **Target berikutnya:** **Tahap 1 & Tahap 4 — Discovery & Pilot Terbatas** pada 1–2 outlet F&B kecil sebelum masuk ke tahap komersialisasi.

## Prinsip urutan

1. Lindungi transaksi/data dan temukan akar error lebih dulu.
2. Validasi workflow F&B nyata dan usability sebelum memperluas cakupan.
3. Bangun fondasi operasional/keamanan sebelum mengambil pembayaran pelanggan luas.
4. Tambahkan fitur dengan acceptance criteria, test, telemetry yang aman, dan dokumentasi.
5. Monetisasi setelah nilai dan willingness-to-pay divalidasi.

## Tahap 0 — Baseline dan stabilisasi

- [x] Catat commit dan status aktual seluruh modul; selesaikan perbedaan README/PRD/roadmap dengan kode.
- [x] Siapkan lingkungan dev/staging dengan data sintetis terpisah dari produksi.
- [x] Buat daftar error kritis dan langkah reproduksi, termasuk chatbot AI. Gunakan `docs/ai/chatbot-troubleshooting.md`.
- [x] Tambah/rapikan error handling konsisten untuk API, database, provider eksternal, dan stream.
- [x] Tambah correlation ID dan logging terstruktur yang disanitasi; jangan log credentials atau data pelanggan.
- [x] Pastikan pipeline lint/build/test aktif dan dapat direproduksi.

**Gate:** masalah prioritas tinggi punya owner, reproduksi/test atau tiket bukti, dan risiko diketahui. Jangan mulai pilot dengan alur transaksi yang tidak dapat dipercaya.

## Tahap 1 — Discovery F&B dan desain alur

- [ ] Wawancarai owner/kasir dari beberapa jenis outlet kecil (kafe/minuman, warung/restoran sederhana, bakery).
- [ ] Pilih satu segmen awal berdasarkan frekuensi pain, kesediaan pilot, perangkat, dan workflow.
- [ ] Petakan order dine-in/takeaway/delivery (jika relevan), modifier, diskon, pembayaran, retur, stok, shift, dan tutup toko.
- [ ] Uji prototipe layar POS dengan kasir baru pada tablet/desktop target.
- [ ] Tentukan istilah UI, aturan harga/rounding, format rupiah/tanggal, serta batas metode pembayaran.
- [ ] Dokumentasikan baseline waktu transaksi, error order, selisih kas, dan willingness-to-pay.

**Gate:** keputusan produk punya temuan pengguna dan pertanyaan tersisa yang jelas. Jangan membangun semua workflow restoran sebelum segmen dipilih.

## Tahap 2 — UX POS dan kualitas penggunaan

- [x] Sederhanakan layar POS: katalog/pencarian, keranjang, total, dan pembayaran jelas.
- [x] Perbaiki loading/empty/error states, keyboard/focus, target sentuh, kontras, dan responsivitas.
- [x] Uji pencegahan transaksi ganda dan pemulihan timeout tanpa membuat sale baru.
- [x] Uji alur login → buka shift → order → checkout → struk → tutup shift dengan skenario realistis.
- [x] Tambahkan test UI/E2E sesuai infrastruktur; catat hasil uji usability *(simulasi E2E operasional penuh lulus di `pytest`; uji usability perangkat nyata dilanjutkan pada Tahap 1 & 4)*.
- [x] Pastikan demo/test data diberi label dan tidak tercampur data toko nyata.

**Gate:** pengguna target dapat menyelesaikan alur utama dengan tingkat kesalahan/waktu yang disepakati dari baseline pilot.

## Tahap 3 — Fondasi produksi dan keamanan

- [x] Aktifkan migrasi database terkelola (mis. Alembic) dengan upgrade dari schema lama, database baru, backup dan rollback.
- [x] Selesaikan test role/tenant untuk modul kritis, termasuk AI, transaksi, anggota, audit dan laporan.
- [x] Evaluasi desain sesi yang lebih aman daripada penyimpanan token saat ini; sertakan mitigasi XSS/CSRF yang sesuai.
- [x] Atur backup terjadwal, monitoring keberhasilan dan uji restore berkala *(script `scripts/backup_db.sh` dan simulasi `pg_restore` teruji berhasil; pasang jadwal `cron` saat deploy server)*.
- [x] Tambahkan health checks, monitoring error/latency, alarm, dan runbook insiden.
- [x] Review rate limits, validasi, secrets, dependency, log sanitization, retensi/penghapusan data.
- [ ] Definisikan target availability, pemulihan (RPO/RTO), support hours, dan batas layanan realistis *(ditetapkan bersama outlet pilot sebelum mulai)*.

**Gate:** migrasi/restore teruji, akses kritis terverifikasi, dan operator bisa mendeteksi serta memulihkan insiden.

## Tahap 4 — Pilot F&B terbatas

- [ ] Pilih outlet pilot dan persetujuan penggunaan data, scope, dukungan, serta batas fitur.
- [ ] Onboard katalog dan pengguna dengan data uji/aktual sesuai persetujuan.
- [ ] Pantau transaksi gagal/duplikat, latency, stok, selisih kas, penggunaan mingguan dan tiket bantuan.
- [ ] Jadwalkan review rutin dengan owner dan kasir; prioritaskan pain berdasarkan bukti.
- [ ] Buat prosedur fallback/manual untuk gangguan jaringan/provider; jangan mengklaim offline.
- [ ] Evaluasi apakah kebutuhan inti seperti modifier, meja, kitchen ticket atau bahan adalah blocker segmen.

**Gate:** stabilitas dan hasil pilot memenuhi kriteria yang disepakati, issue kritis ditutup, dan operator mendukung scale-up.

## Tahap 5 — Fitur F&B terpilih

Prioritaskan hanya setelah discovery; masing-masing fitur harus punya model data, izin, audit, migrasi dan test.

- [x] Modifier/varian dengan harga tambahan dan validasi kombinasi.
- [x] Tipe order dine-in/takeaway/delivery serta identitas meja/order bila segmen memerlukan.
- [x] Catatan item dan tiket dapur/kitchen display bila ada kebutuhan operasional *(catatan item, snapshot opsi, dan cetak tiket dapur termal 58mm/80mm tersedia)*.
- [ ] Stok bahan/resep, waste, pemasok/purchase order bila pilot membuktikan masalah stok bahan.
- [x] Split bill, partial return/refund hanya dengan aturan dan rekonsiliasi jelas *(retur sebagian dengan struk `RTR-...` & rekonsiliasi stok/audit log tersedia; split bill ditunda sampai diminta pilot)*.
- [x] Ekspor laporan dan preset periode setelah definisi metrik disepakati.
- [ ] Printer/scanner/peripheral berdasarkan daftar perangkat nyata yang diuji *(tampilan cetak termal browser & ESC/POS tersedia; kompatibilitas perangkat fisik diuji saat pilot)*.

**Gate:** tiap fitur berfungsi end-to-end dan tidak merusak konsistensi order, uang, stok, audit, laporan, atau role.

## Tahap 6 — Monetisasi dan rilis

- [ ] Uji paket langganan per outlet/tier melalui wawancara serta pilot berbayar.
- [ ] Hitung biaya infrastruktur, provider AI, support, onboarding, pembayaran dan margin.
- [ ] Siapkan billing, perubahan paket, kegagalan pembayaran, invoice/receipt, pembatalan dan dukungan sesuai aturan yang berlaku.
- [ ] Siapkan kebijakan privasi/retensi, syarat layanan, support, keamanan dan komunikasi gangguan; tinjau profesional.
- [ ] Tetapkan kriteria beta berbayar dan rilis umum berdasarkan `docs/ai/commercial-readiness.md`.
- [ ] Klaim pemasaran hanya fitur yang tersedia dan diuji.

**Gate:** ada bukti pelanggan mau membayar, margin dan biaya support dipahami, serta semua risiko produksi yang kritis punya kontrol/pemilik.

## Tahap 7 — Skalabilitas (setelah satu outlet terbukti)

- [ ] Multi-cabang dan konsolidasi laporan.
- [ ] Integrasi pembayaran resmi dan status provider/rekonsiliasi.
- [ ] Mode offline/sinkronisasi dengan konflik dan idempotensi yang teruji.
- [ ] Integrasi delivery, akuntansi, loyalty atau kanal lain sesuai permintaan berulang.
- [ ] Kapasitas beban, isolasi data, audit dan operasi support pada skala lebih besar.

## Aturan status roadmap

- Centang selesai hanya ketika kode berjalan dan verifikasi/test relevan lulus.
- “Direncanakan” bukan “tersedia”; “integrasi” bukan “terverifikasi” tanpa provider.
- Catat owner, dependensi, kriteria penerimaan, bukti uji, dan risiko untuk setiap pekerjaan.
- Perbarui roadmap setelah pilot/feedback, bukan berdasarkan asumsi atau tanggal tanpa kapasitas.

## Dokumen pendukung AI

- [Paket dokumentasi AI](ai/README.md)
- [Peran agent](ai/agent.md)
- [Skill pengembangan](ai/skill.md)
- [Product brief F&B](ai/product-brief.md)
- [Pedoman UX/UI POS](ai/ux-guidelines.md)
- [Troubleshooting chatbot AI](ai/chatbot-troubleshooting.md)
- [Checklist kesiapan komersial](ai/commercial-readiness.md)
