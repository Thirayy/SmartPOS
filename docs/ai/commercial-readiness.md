# Checklist Kesiapan Komersial SmartPOS

Gunakan checklist ini untuk menentukan gate pilot, beta berbayar, dan rilis umum. Status harus dibuktikan dengan kode, test, prosedur operasional, atau validasi pengguna. Jangan mencentang hanya karena ada dokumen atau komponen UI.

## Produk dan pasar

- [ ] Segmen F&B awal dipilih dari discovery pelanggan, bukan asumsi.
- [ ] Owner dan kasir menyelesaikan tugas utama pada perangkat target tanpa bantuan.
- [ ] Aturan order, harga, diskon, pembayaran, retur, pajak/service charge yang relevan ditetapkan dan ditinjau pihak kompeten.
- [ ] Proses onboarding, impor/migrasi katalog, dukungan, dan pemulihan akun jelas.
- [ ] Paket dan harga diuji willingness-to-pay; biaya support/infrastruktur/provider dihitung.
- [ ] Syarat layanan, kebijakan privasi, retensi/penghapusan data, mekanisme komplain, serta kewajiban bisnis ditinjau sesuai hukum yang berlaku.

## Keandalan transaksi

- [ ] Checkout aman terhadap retry, request paralel, stok habis, perubahan harga, dan kegagalan database.
- [ ] Perhitungan uang presisi; diskon, pembulatan, pajak/biaya (jika berlaku) punya definisi dan test.
- [ ] Status pembayaran membedakan pencatatan metode dari konfirmasi provider.
- [ ] Pembatalan/retur, stok balik, audit trail dan laporan tetap konsisten.
- [ ] Pengujian end-to-end alur kasir dan regresi berjalan pada browser/perangkat target.
- [ ] Kegagalan koneksi/timeout punya perilaku pemulihan yang tidak menduplikasi transaksi.

## Data dan keamanan

- [ ] Migrasi database terversi, diuji upgrade dan rollback; deployment tidak bergantung pada perubahan skema otomatis yang tak terkontrol.
- [ ] Backup dijadwalkan, dimonitor dan pemulihan diuji berkala dengan target RPO/RTO yang disepakati.
- [ ] Uji isolasi tenant dan matriks role untuk setiap endpoint sensitif.
- [ ] Secrets berada di secret manager/environment aman; rotasi dan akses dibatasi.
- [ ] Sesi, rate limiting, validasi input, CORS, log audit, dependency/security updates ditinjau.
- [ ] Data yang dikirim ke provider AI diminimalkan; consent, retention, dan failure mode dijelaskan.
- [ ] Penanganan insiden dan komunikasi kebocoran/kehilangan data disiapkan.

## Operasi dan dukungan

- [ ] Monitoring uptime/error/latency/DB dan alarm memiliki pemilik.
- [ ] Log terstruktur memiliki correlation ID, tidak memasukkan token, API key, atau data sensitif.
- [ ] Runbook untuk database, provider AI, pembayaran, backup, dan pemulihan tersedia.
- [ ] Kanal support, jam layanan, SLA (jika dijanjikan), severity, dan eskalasi diputuskan.
- [ ] Ada staging dan prosedur release/rollback; deployment diuji dengan data non-produksi.
- [ ] Kapasitas dan biaya per outlet dipantau; beban puncak disimulasikan.

## F&B dan perangkat

- [ ] Kebutuhan menu/varian/modifier/order/kitchen/meja/stok divalidasi terhadap segmen sasaran.
- [ ] Printer, scanner, laci kas, tablet/browser dan pembayaran yang diklaim didukung diuji pada model nyata.
- [ ] Jika offline menjadi klaim, ada antrean lokal terenkripsi, idempotensi, konflik, rekonsiliasi dan uji kehilangan jaringan; jika belum, UI menyatakan batasnya.
- [ ] Pajak, service charge, struk, dan praktik lokal ditinjau untuk wilayah yang dilayani.

## Gate rilis

### Pilot terbatas

Persetujuan tertulis outlet, data sensitif diminimalkan, prosedur support jelas, fitur dan batas dijelaskan, serta ada cara menghentikan pilot dan mengekspor/menghapus data sesuai ketentuan.

### Beta berbayar

Nilai produk dan harga tervalidasi awal, transaksi penting teruji, backup/restore dan monitoring aktif, support mampu menangani insiden, serta syarat pembayaran/pembatalan transparan.

### Rilis umum

Seluruh kontrol kritis punya bukti, risiko residual disetujui pemilik produk, kapasitas/support siap, kebijakan legal/privacy ditinjau profesional, dan klaim pemasaran sesuai perilaku yang diuji.

## Monetisasi dan metrik

Uji hipotesis langganan per outlet dan tier berdasarkan fitur/support. Hitung hosting/database, penyimpanan, AI per penggunaan, pembayaran pihak ketiga, onboarding dan support. Pantau aktivasi, retensi outlet, transaksi berhasil, tiket support, biaya per outlet, gross margin dan konversi berbayar. Jangan memilih harga hanya dari biaya pesaing atau menyembunyikan biaya provider.

