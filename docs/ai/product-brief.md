# Product Brief — SmartPOS untuk F&B

## Arah produk

SmartPOS adalah aplikasi point-of-sale dan operasional harian yang ditujukan untuk membantu usaha F&B Indonesia mencatat penjualan, mengelola produk/stok dan tim, memantau shift, serta memahami performa usaha. Produk harus terasa cepat dan mudah dipelajari saat toko ramai; laporan dan AI membantu keputusan tetapi tidak menggantikan pembukuan resmi.

## Fokus awal

Segmen discovery awal:
- kedai kopi/minuman dan kafe kecil;
- restoran/warung dengan menu sederhana;
- bakery atau usaha makanan dengan produk dan stok harian.

Mulai dari satu outlet agar masalah inti dan model operasional tervalidasi. Jangan mengejar semua tipe restoran sekaligus. Wawancarai pemilik dan kasir untuk memilih beachhead berdasarkan masalah frekuensi tinggi, bukan asumsi tim.

## Persona dan kebutuhan

| Persona | Kebutuhan | Hasil yang dicari |
| --- | --- | --- |
| Owner | Melihat penjualan, biaya, stok, dan performa; mengontrol akses dan proses kas | Operasi lebih terpantau, keputusan didukung data yang jelas |
| Manager | Menyiapkan katalog, memantau operasional, membantu tutup shift | Lebih sedikit pekerjaan manual dan selisih yang tak terjelaskan |
| Cashier | Membuat order dan menyelesaikan pembayaran dengan cepat saat ramai | Alur mudah dipelajari, kesalahan dan waktu antre turun |
| Kitchen (kandidat) | Menerima order/modifikasi dengan jelas dan berurutan | Order tidak hilang/tertukar; kebutuhan ini perlu discovery dan belum otomatis tersedia |

## Job utama

1. Sebelum buka: cek akun/shift, kesiapan produk dan harga.
2. Saat transaksi: cari item, pilih jumlah/opsi yang memang didukung, terapkan diskon berizin, konfirmasi pembayaran, cetak/kirim bukti sesuai kemampuan yang benar-benar tersedia.
3. Selama operasi: kelola stok, transaksi, pengeluaran, dan masalah jaringan/perangkat tanpa membuat transaksi ganda.
4. Saat tutup: bandingkan kas harapan dan kas aktual, jelaskan selisih, lalu tinjau ringkasan periode.
5. Saat berkembang: kelola anggota dan, setelah tervalidasi, cabang serta integrasi.

## Batas MVP yang harus dipertahankan

README repository menyebut fitur dasar produk, stok, checkout, transaksi, pengeluaran, laporan, shift, role/member, audit dan AI. Batas aktual harus dibaca ulang sebelum implementasi. Kebutuhan F&B seperti modifier, meja, split bill, kitchen display, resep/bahan, waste, printer dan offline adalah kandidat, bukan fakta yang sudah tersedia. Pembayaran transfer/QRIS tidak boleh disebut terverifikasi tanpa provider dan bukti status.

## Outcome dan metrik yang disarankan

Tetapkan baseline di pilot sebelum menjanjikan target:
- waktu dari mulai order sampai checkout selesai;
- tingkat transaksi gagal/duplikat dan jumlah koreksi transaksi;
- selisih kas per shift serta proporsi yang punya alasan;
- selisih stok dan produk yang sering out-of-stock;
- onboarding completion dan waktu sampai transaksi pertama;
- penggunaan mingguan per outlet, retensi outlet, dan tiket support per outlet;
- kesediaan membayar, konversi pilot ke berbayar, dan margin kontribusi.

Metrik harus punya definisi, sumber data, rentang waktu, dan persetujuan privasi. Jangan mengejar angka dengan mengurangi kontrol transaksi atau memanipulasi definisi.

## Hipotesis monetisasi untuk divalidasi

- Langganan per outlet/bulan dengan paket bertingkat sesuai skala dan kebutuhan dukungan.
- Paket dasar untuk POS dan laporan inti; paket lebih tinggi dapat mencakup staff, ekspor/integrasi, atau multi-outlet setelah fitur benar-benar siap.
- Masa uji/pilot terbatas untuk onboarding dan validasi; syarat, masa berlaku, serta batasannya harus jelas.
- Hindari mengambil persentase transaksi tanpa pemahaman biaya/payment regulation dan validasi pelanggan.

Belum ada harga yang dianggap benar. Uji beberapa rentang harga melalui wawancara dan pilot berbayar; ukur retensi dan biaya support, bukan hanya minat verbal.

## Non-goals awal

- Menjadi sistem akuntansi/ERP atau pemberi nasihat pajak.
- Menjanjikan pembayaran otomatis, konektivitas offline, atau hardware universal tanpa pengujian.
- Membangun fitur restoran kompleks sebelum segmentasi dan workflow dasar tervalidasi.
- Menyalin produk kompetitor. Pelajari prinsip UX umum dan bangun identitas SmartPOS.

## Pertanyaan discovery

- Jenis outlet, jumlah kasir, perangkat, jam ramai, konektivitas, dan cara kerja saat ini?
- Bagaimana order/modifier, meja/takeaway/delivery, split bill, diskon, pajak/service charge, dan pembatalan ditangani?
- Bagaimana stok bahan dan produk jadi dihitung? Siapa bertanggung jawab atas selisih?
- Perangkat printer/scanner/payment yang sudah dipakai dan kebutuhan integrasinya?
- Data apa yang dibutuhkan owner setiap hari, dan berapa waktu/biaya yang dihabiskan hari ini?
- Apa yang membuat pengguna bersedia pindah dan bersedia membayar? Apa yang menghalangi?

