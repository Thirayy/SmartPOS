# Script Demo SmartPOS MVP

Dokumen ini adalah alur demo yang bisa diulang. Semua data bersifat fiktif dan hanya untuk demonstrasi. Jalankan seluruh langkah sebelum presentasi atau uji coba.

## 1. Siapkan data demo

Dari root repository:

```bash
./scripts/demo.sh
```

Script akan:

1. Menghapus data demo lama (hanya akun `owner@demo.smartpos.id`).
2. Membuat bisnis **Toko Demo SmartPOS**, 6 produk (termasuk contoh varian & add-on pada *Kopi Susu Gula Aren* dan *Roti Bakar Cokelat*), stok awal, dan 1 pengeluaran.
3. Menjalankan backend di `http://localhost:8000`.
4. Menjalankan frontend di `http://localhost:3000`.

Jika ingin menyiapkan data saja tanpa menjalankan server:

```bash
./venv/bin/python backend/scripts/seed_demo.py --reset
```

Akun demo:

| Peran | Email | Password |
| --- | --- | --- |
| Owner | `owner@demo.smartpos.id` | `DemoSmartPOS123!` |

> Akun manajer/kasir dapat dibuat dari halaman **Anggota** saat demo (owner mengisi email, nama, sandi, dan peran). Kasir hanya melihat POS, riwayat, shift, dan setelan pribadi; dashboard/laporan/pengeluaran/audit dibatasi untuk owner/manajer.

## 2. Alur demo (sekitar 5 menit)

### Langkah 1 — Login owner

1. Buka `http://localhost:3000/auth/login`.
2. Masuk dengan akun demo di atas.
3. Buka **Dashboard**.

Yang dijelaskan:

- Tanpa filter, dashboard mengakumulasi **seluruh transaksi** dan menampilkan badge **Semua data**. Filter **Dari/Sampai** tersedia untuk membatasi periode.
- Sebelum ada penjualan: omzet `Rp 0`, transaksi `0`, HPP `Rp 0`, laba kotor `Rp 0`, pengeluaran `Rp 20.000`, hasil operasional **-Rp 20.000**.
- **Hasil operasional** adalah estimasi laba kotor dikurangi pengeluaran tercatat, bukan laba bersih akuntansi.

### Langkah 2 — Buka shift kasir

1. Masuk sebagai kasir, lalu buka **Shift Kasir**. Halaman **Kasir** akan menampilkan ajakan **Buka shift dulu, yuk** sampai shift dibuka.
2. Klik **Mulai shift**, isi kas awal `100000`, lalu simpan.
3. Badge di halaman **Kasir** berubah menjadi **Shift aktif**.

Yang dijelaskan:

- Backend menolak checkout kasir jika belum ada shift terbuka. Owner/manajer tetap dapat checkout tanpa shift.
- Saat tutup shift, aplikasi membandingkan kas aktual dengan perkiraan (`kas awal + penjualan tunai − retur tunai`) dan menampilkan selisih.

### Langkah 3 — Buka POS dan periksa stok & varian awal

1. Buka **Kasir** (`/dashboard/pos`).
2. Cari "Kopi" atau periksa kartu katalog.
3. Catat stok awal dan varian:
   - **Kopi Susu Gula Aren**: stok **40** (`Rp 18.000` | varian: `Less Sugar +Rp0`, `Extra Espresso +Rp4.000`, `Oat Milk +Rp6.000`)
   - **Roti Bakar Cokelat**: stok **25** (`Rp 15.000` | varian: `Cokelat +Rp0`, `Keju +Rp3.000`, `Peach +Rp3.000`, `Stroberi +Rp3.000`)
   - **Keripik Singkong**: stok **6** (stok menipis)
   - **Nasi Goreng Spesial**: stok **0** (habis, untuk demo validasi stok)

### Langkah 4 — Transaksi dengan 1× pop-up varian & edit keranjang

1. Ketuk **Roti Bakar Cokelat**, atur jumlah keseluruhan di kanan atas menjadi **4**, lalu ketuk varian **Peach** 2× (`Rp 18.000 × 2`) dan **Stroberi** 2× (`Rp 18.000 × 2`) hingga indikator terisi **4 / 4**, lalu tekan **Tambah 4 Item** (`Rp 72.000`).
2. Ketuk **Kopi Susu Gula Aren**, atur jumlah keseluruhan menjadi **2**, ketuk **Less Sugar** 2×, lalu tekan **Tambah 2 Item** (`Rp 36.000`).
3. Tunjukkan bahwa keranjang mengelompokkan item per produk (**Roti Bakar Cokelat × 4** dengan indikator kecil **Peach 2**, **Stroberi 2**, serta **Kopi Susu Gula Aren × 2**).
4. Klik tombol **Edit** pada kartu **Roti Bakar Cokelat × 4** untuk menunjukkan pop-up terbuka dengan pilihan sebelumnya yang sudah terisi, lalu simpan perubahan.
5. Pilih tipe pesanan (**Dine-in** beserta nomor meja, **Takeaway**, atau **Delivery**).
6. Pilih metode pembayaran **Tunai**, gunakan tombol prediksi nominal tunai dinamis (mis. `110rb` atau `150rb` di atas tagihan `Rp 108.000`), lalu klik **Selesaikan Pembayaran**.
7. Tunjukkan banner struk terkelompok di atas katalog beserta nomor transaksi, rincian varian, total `Rp 108.000`, uang diterima, dan kembalian.

Yang dijelaskan:

- Stok berkurang otomatis setelah transaksi tercatat.
- Tombol konfirmasi dinonaktifkan saat proses berjalan. Backend juga memakai `idempotency_key`, sehingga request ulang dengan kunci yang sama tidak membuat transaksi kedua.
- Pembayaran **transfer/QRIS hanya dicatat metodenya**, bukan diverifikasi otomatis oleh bank atau penyedia pembayaran.

### Langkah 5 — Bukti transaksi & detail struk

1. Buka **Transaksi** (`/dashboard/sales`).
2. Pilih transaksi terbaru pada tabel.
3. Tunjukkan nomor transaksi, waktu, tipe order & nomor meja, kasir, rincian item terkelompok per produk beserta indikator varian, pajak (jika PB1 diaktifkan di Pengaturan), total, metode bayar, uang diterima, dan kembalian.
4. Tunjukkan filter tanggal/metode/status, lalu buka kembali detail dari daftar.
5. Dengan akun owner/manajer, tunjukkan tombol **Batalkan** dan **Retur**. Keduanya meminta alasan, mengubah status menjadi `CANCELLED`, dan mengembalikan stok. Setelah itu transaksi tidak lagi dihitung di laporan.

### Langkah 6 — Stok berkurang

Buka kembali **Kasir** atau **Produk**, lalu tunjukkan stok berkurang sesuai jumlah terjual:

- **Kopi Susu Gula Aren**: **38**
- **Roti Bakar Cokelat**: **21**

### Langkah 7 — Catat pengeluaran

1. Buka **Pengeluaran**.
2. Tambahkan pengeluaran hari ini:
   - Kategori: `SUPPLIES`
   - Jumlah: `5.000`
   - Deskripsi: `Gas dan kebersihan (demo)`
3. Simpan. Tunjukkan juga tombol edit/hapus dan filter tanggal di halaman yang sama.

### Langkah 8 — Jelaskan perubahan laporan

Buka **Dashboard**. Dengan skenario Langkah 4 di atas (PB1 nonaktif), angka yang diharapkan:

| Angka | Nilai |
| --- | --- |
| Omzet | `Rp 108.000` |
| Transaksi | `1` |
| HPP | `Rp 52.000` |
| Laba kotor | `Rp 56.000` |
| Pengeluaran | `Rp 25.000` |
| Hasil operasional (estimasi) | `Rp 31.000` |

Jelaskan bahwa:

- Omzet memakai total penjualan bersih setelah diskon (tidak termasuk pajak titipan PB1).
- HPP memakai harga modal produk saat transaksi.
- Hasil operasional adalah estimasi laba kotor dikurangi pengeluaran tercatat, dan belum memasukkan penyusutan atau biaya non-operasional lain.
- Filter **Dari/Sampai** bisa dipakai untuk membatasi laporan; preset periode dan ekspor laporan dijadwalkan pada tahap berikutnya.

### Langkah 9 — Demonstrasi kegagalan stok

1. Buka **Kasir**.
2. Tambahkan **Keripik Singkong ×7** (stok hanya 6), lalu coba bayar.
3. Aplikasi menampilkan pesan stok tidak mencukupi dan transaksi tidak tercatat.
4. Ulangi dengan **Nasi Goreng Spesial** (stok 0); produk tidak bisa ditambahkan.

### Langkah 10 — Anggota dan audit

1. Buka **Anggota** sebagai owner. Buat akun kasir demo, lalu login di jendela privat untuk menunjukkan navigasi yang lebih ringkas.
2. Buka **Audit** sebagai owner/manajer, filter berdasarkan entitas `PRODUCT`/`SALE`/`EXPENSE`, dan perluas entri untuk melihat nilai sebelum/sesudah.

## 3. Reset demo

```bash
./venv/bin/python backend/scripts/seed_demo.py --reset
```

## 4. Hal yang jangan diklaim saat demo

- Jangan sebut pembayaran QRIS/transfer sudah terintegrasi atau terverifikasi.
- Jangan sebut laporan punya preset periode, ekspor, atau perbandingan periode. Filter rentang tanggal dasar di dashboard boleh disebut.
- Jangan sebut retur/refund **sebagian** atau refund terintegrasi bank/QRIS; batal/retur saat ini penuh dan mengembalikan stok.
- Jangan sebut shift otomatis terhubung ke mesin kasir fisik atau laci uang.
- Jangan sebut ada mode offline, barcode scanner, atau multi-cabang.
- Jangan menyebut AI sebagai laporan akuntansi resmi.
