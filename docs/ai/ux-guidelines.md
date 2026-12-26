# Panduan UX/UI — SmartPOS F&B

## Tujuan

Membuat antarmuka yang terasa seperti alat kerja POS profesional dan familiar, tanpa meniru merek atau tampilan proprietary produk lain. Ukuran suksesnya adalah tugas kasir selesai cepat, akurat, dan mudah dipulihkan—bukan kemiripan visual dengan aplikasi yang laris.

## Prinsip

1. **Transaksi utama selalu jelas:** katalog/menu dan kategori di satu sisi, keranjang dan total selalu terlihat pada layar POS besar.
2. **Cepat saat ramai:** pencarian responsif, kategori mudah dipindai, kontrol jumlah besar, dan jumlah langkah minimal.
3. **Cegah kesalahan:** total/discount/payment terlihat sebelum konfirmasi; tombol transaksi ganda dinonaktifkan saat proses; state loading dan hasil akhir tidak ambigu.
4. **Toleran terhadap kesalahan:** konfirmasi untuk tindakan tak dapat dibatalkan, pesan error menjelaskan langkah pemulihan, dan input tidak hilang tanpa alasan.
5. **Status dapat dipahami:** produk habis/nonaktif, shift wajib, pembayaran menunggu/gagal/berhasil, serta sinkronisasi memiliki label yang berbeda.
6. **Aksesibel dan sentuh:** target sentuh memadai, fokus keyboard tampak, label pembaca layar, kontras cukup, tidak mengandalkan warna saja.
7. **Responsif:** uji ukuran tablet dan desktop yang realistis. Tentukan mode mobile melalui pengujian penggunaan, bukan mengecilkan desktop begitu saja.
8. **Konsisten lokal:** rupiah, pemisah angka, tanggal dan zona waktu bisnis, Bahasa Indonesia yang ringkas.

## Layout kasir yang disarankan untuk dievaluasi

- Header konteks toko, pengguna, shift, status koneksi dan tindakan akun.
- Area katalog: pencarian/SKU, kategori, kartu produk yang mudah disentuh, indikator stok.
- Area keranjang: item, jumlah, opsi/modifier bila sudah didukung, catatan yang relevan, subtotal, diskon dan total.
- Aksi pembayaran menonjol: tunai/metode yang benar-benar didukung, nominal diterima, kembalian, konfirmasi.
- State kosong yang membantu memulai; jangan tampilkan data demo seolah transaksi nyata.
- Pada layar kecil, pertimbangkan panel/step yang tetap menampilkan total dan memungkinkan koreksi sebelum bayar.

Ini panduan target, bukan pernyataan bahwa layout atau fitur tersebut sudah tersedia di seluruh layar.

## Pola interaksi F&B yang perlu diputuskan

- Item biasa vs item dengan varian/modifier; harga tambahan dan kombinasi wajib.
- Order dine-in, takeaway, delivery jika relevan; nomor meja/order dan perubahan status.
- Catatan item dan tiket dapur bila ada kitchen workflow.
- Pajak, service charge, diskon, pembulatan dan split bill: butuh kebijakan bisnis yang eksplisit serta validasi domain; jangan menanam asumsi legal/tax ke UI.
- Stok barang jadi vs bahan/resep/waste: jelaskan model data dan kapan stok berubah.

Sebelum implementasi, putuskan alur berdasarkan wawancara/pilot, lalu dokumentasikan keputusan dan test-nya.

## Sistem visual

- Gunakan hierarki jelas: total/aksi utama paling menonjol; informasi sekunder tidak mengganggu kasir.
- Palet, tipografi, ikon, jarak, radius, state disabled/error/success didefinisikan konsisten dalam design tokens.
- Gunakan ikon bersama label untuk tindakan yang berisiko ambigu.
- Hindari animasi dan dekorasi yang menambah latency atau mengalihkan perhatian di alur checkout.
- Jangan menggunakan logo, screenshot, teks, aset, atau layout khas kompetitor tanpa hak/izin.

## State dan error yang wajib didesain

- Memuat produk, katalog kosong, pencarian tanpa hasil, stok berubah saat checkout.
- Sesi hilang/kedaluwarsa atau role tidak punya izin.
- Checkout sedang diproses, sukses, timeout dengan hasil belum diketahui, gagal yang aman untuk dicoba ulang.
- Koneksi putus/pulih; jangan mengklaim order tersimpan offline bila belum ada mekanisme sinkronisasi yang aman.
- Shift belum dibuka, sudah ditutup, atau ada konflik kasir.
- Produk nonaktif/harga berubah setelah ditambahkan ke keranjang.

Untuk timeout checkout, hindari retry dengan key baru sebelum memastikan apakah transaksi pertama tersimpan; deduplikasi harus mengikuti kontrak backend.

## Validasi UX

Lakukan pengujian tugas tanpa mengajari langkah: login/shift, cari item, koreksi jumlah, diskon yang diizinkan, checkout, buka struk, dan tutup shift. Rekam waktu, kesalahan, titik kebingungan, perangkat, serta komentar pengguna dengan persetujuan. Sertakan kasir baru dan kondisi simulasi ramai. Perbaiki masalah paling sering/berisiko terlebih dahulu.

