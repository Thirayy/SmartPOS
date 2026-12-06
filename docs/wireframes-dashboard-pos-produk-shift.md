# Wireframe: Dashboard, Kasir, Produk & Stok, Shift

Dokumen ini adalah wireframe tata letak (low-fidelity) untuk persetujuan struktur sebelum desain visual detail dan implementasi.

## Keputusan dasar (usulan)
- **Tema awal:** terang (light). Toggle tema boleh ada, tetapi tidak mengikuti preferensi sistem secara otomatis.
- **Desktop/tablet lebar:** sidebar kiri persisten dengan ikon + label teks.
- **Mobile:** navigasi bawah + menu “Lainnya” dipertahankan.
- **Kasir:** halaman prioritas transaksi; total dan aksi bayar selalu mudah ditemukan.
- **Asisten AI:** label “Asisten AI” dengan ikon + teks; jika backend belum siap tampilkan status “Belum tersedia” (bukan error saat diklik tanpa konteks).

## A. Layout utama

### Desktop / tablet lebar
```
+----------------------------------------------------------------------------------+
| [Sidebar kiri] | [Header halaman]                                                 |
|                | Judul halaman | Status shift | Nama bisnis (ops) | Profil     |
| SmartPOS       |--------------------------------------------------------------|
| Nama bisnis    | [Area konten halaman]                                        |
|                |                                                              |
| OPERASIONAL    |                                                              |
| > Ringkasan    |                                                              |
|   Kasir        |                                                              |
|   Penjualan    |                                                              |
|   Shift        |                                                              |
|                |                                                              |
| INVENTARIS     |                                                              |
|   Produk & Stok|                                                              |
|                |                                                              |
| MANAJEMEN*     |                                                              |
|   Pengeluaran  |                                                              |
|   Anggota Tim  |                                                              |
|   Audit Log    |                                                              |
|                |                                                              |
| LAINNYA        |                                                              |
|   Asisten AI   |                                                              |
|   Pengaturan   |                                                              |
|                |                                                              |
| [Profil/Keluar]|                                                              |
+----------------------------------------------------------------------------------+
*Manajemen tampil sesuai role (OWNER/MANAGER). Role kasir hanya melihat menu yang diizinkan.
```

**Aturan sidebar**
- Menu aktif: latar aksen lembut + indikator jelas + teks kontras.
- Semua item wajib ikon + label (tidak ikon saja).
- Versi awal: lebar tetap dan mudah dibaca (collapsible bisa tahap lanjut).

### Mobile
```
+--------------------------------------+
| Header ringkas: judul | shift | akun |
+--------------------------------------+
|                                      |
| Konten halaman (scroll)              |
|                                      |
|                                      |
+--------------------------------------+
| Kasir | Beranda | Produk | Lainnya   |  (nav bawah, ikon+label)
+--------------------------------------+
```
- “Lainnya” berisi: Penjualan, Shift, Pengeluaran*, Anggota*, Audit*, Asisten AI, Pengaturan (*sesuai role).
- Aksi utama halaman (mis. Bayar, Tambah Produk) harus tetap terlihat/terjangkau.

## B. Ringkasan (Dashboard)
**Tujuan:** pemilik cepat memahami kondisi usaha.

```
[Judul: Ringkasan usaha]                         [Filter periode v] [Refresh]

+----------------+ +----------------+ +----------------+ +----------------+
| Total penjualan| | Transaksi      | | Pengeluaran    | | Perlu perhatian|
| Rp ...         | | ...            | | Rp ...         | | ... item       |
| vs periode lalu| | periode        | | periode        | | stok rendah    |
+----------------+ +----------------+ +----------------+ +----------------+

+-------------------------------------------+ +-----------------------------+
| Grafik penjualan (sederhana)              | | Stok perlu perhatian        |
| [garis/batang, label periode jelas]       | | - Produk A (sisa 2)         |
|                                           | | - Produk B (habis)          |
+-------------------------------------------+ | [Lihat Produk & Stok]       |
                                              +-----------------------------+

+-------------------------------------------------------------------------+
| Aktivitas / transaksi terbaru                                            |
| Waktu | No. transaksi | Total | Status/Metode | Kasir                   |
| ...                                                                      |
|                                                   [Lihat semua Penjualan]|
+-------------------------------------------------------------------------+
```
**Catatan:** tampilkan hanya metrik yang datanya tersedia/valid; label periode wajib jelas.

## C. Kasir / POS
**Tujuan:** pilih produk, cek total, bayar dengan cepat dan minim salah.

### Desktop
```
[Judul: Kasir]                    [Status Shift: Aktif/Tutup + tombol Buka/Tutup]

+----------------------------------------------+ +---------------------------+
| [Cari produk...] [Filter kategori] [Stok v]  | | Keranjang (n item)        |
|----------------------------------------------| |---------------------------|
| Katalog produk (grid/list)                   | | Item A  [-] 2 [+]  Rp..   |
| +----------+ +----------+ +----------+      | | Item B  [-] 1 [+]  Rp..   |
| |Nama      | |Nama      | |Nama      |      | | ...                       |
| |Rp harga  | |Rp harga  | |Rp harga  |      | |---------------------------|
| |Stok: 12  | |Stok: 2 ! | |Habis     |      | | Subtotal        Rp..      |
| |[Tambah]  | |[Tambah]  | |[Disabled]|      | | Diskon          Rp..      |
| +----------+ +----------+ +----------+      | | TOTAL           Rp..      |
|                                              | | [ Bayar sekarang ] (utama)|
+----------------------------------------------+ +---------------------------+
```

### Mobile
```
[Status shift ringkas] [Cari produk]
[Katalog produk - scroll]
--------------------------------------
Bar bawah konteks (di atas nav):
  Total Rp..  [Lihat keranjang / Bayar]
--------------------------------------
Sheet/modal keranjang: daftar item, qty, subtotal/diskon/total, [Bayar sekarang]
```

**Aturan penting**
- Nama & harga produk lebih dominan daripada badge stok; stok tetap terlihat (teks + warna, bukan warna saja).
- Jika shift wajib: blokir/arahkan checkout dengan pesan jelas + tombol “Buka shift”.
- Fokus keyboard, urutan tab, dan label tombol jelas (tanpa mouse).

## D. Produk & Stok
**Tujuan:** kelola katalog dan pantau ketersediaan dengan aman.

```
[Judul: Produk & Stok]                                      [ + Tambah Produk ]

[Cari produk...] [Filter status/stok] [Kategori bila ada]

+-------------------------------------------------------------------------+
| Nama produk        | Harga     | Stok | Status        | Tindakan         |
|--------------------|-----------|------|---------------|------------------|
| Kopi Susu          | Rp 18.000 | 24   | Tersedia      | Edit | Stok | ...|
| Roti Bakar         | Rp 15.000 | 2    | Stok rendah   | Edit | Stok | ...|
| Teh Manis          | Rp 8.000  | 0    | Habis         | Edit | Stok | ...|
+-------------------------------------------------------------------------+
[Kosong: ilustrasi/teks netral + ajakan Tambah Produk]
```
**Aturan:** pisahkan aksi edit, penyesuaian stok, dan nonaktifkan/hapus (konfirmasi untuk tindakan destruktif/berisiko).

## E. Shift
**Tujuan:** kontrol buka/tutup kas dan rekonsiliasi uang kas jelas.

```
[Judul: Shift Kasir]

+-------------------------------------------------------------------------+
| Status shift aktif                                                       |
| Aktif sejak 08:10 oleh Kasir A | Kas awal Rp... | [ Tutup shift ]        |
| (atau: Tidak ada shift aktif   |                | [ Buka shift ] )       |
+-------------------------------------------------------------------------+

+-------------------------------------------------------------------------+
| Riwayat shift                                                            |
| Dibuka | Ditutup | Kas awal | Kas diharapkan | Kas aktual | Selisih |    |
| ...                                                                      |
+-------------------------------------------------------------------------+
```

**Alur tutup shift (modal/halaman konfirmasi):**
- Ringkasan: kas awal, penjualan tunai/non-tunai (jika tersedia), kas diharapkan.
- Input kas aktual.
- Selisih ditampilkan jelas sebelum konfirmasi akhir.
- Tombol konfirmasi terpisah dari batal.

## F. Asisten AI (status halaman)
- Menu: ikon bot/sparkles + teks “Asisten AI”.
- Jika belum siap: halaman berisi deskripsi singkat manfaat + badge/status “Belum tersedia” + info kapan/aksi alternatif; tidak menampilkan input chat aktif seolah berfungsi.
- Hindari floating button yang menutupi checkout/nav.

## Checklist review (untuk approval)
- [ ] Menu per role (owner/manager/kasir) sudah disepakati.
- [ ] Sidebar desktop & nav mobile disetujui.
- [ ] Dashboard: metrik & urutan informasi disetujui.
- [ ] Kasir: posisi katalog, keranjang, total, bayar disetujui (desktop & mobile).
- [ ] Produk & Stok: kolom, filter, dan pemisahan aksi disetujui.
- [ ] Shift: status, riwayat, dan alur tutup shift disetujui.
- [ ] Perlakuan Asisten AI saat belum siap disetujui.

Setelah checklist disetujui: lanjut tetapkan fondasi visual lalu implementasi bertahap mulai dari layout/navigasi.
