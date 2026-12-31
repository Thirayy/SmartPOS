# Cross-Site Scripting (XSS) & Malicious File Upload Protection — SmartPOS

## 1. Model Ancaman & Skenario Serangan
Pada aplikasi kasir multi-peran (*Owner*, *Manager*, *Cashier*), input teks bebas dari satu pengguna sering ditampilkan ulang ke pengguna lain pada layar kasir, struk transaksi, laporan, maupun riwayat audit. Vektor serangan XSS utama meliputi:

1. **Stored XSS via Input Operasional:** Penyisipan tag `<script>`, *event handler* (`onerror=`, `onload=`), atau skema `javascript:` pada nama produk, opsi/varian, catatan item pesanan (`note`), alasan pembatalan/retur (`reason`), deskripsi pengeluaran, nama toko, atau nama anggota tim.
2. **Stored XSS via Unggahan File Berbahaya (SVG / HTML Polyglot):** Penyerang mengunggah file `.svg` atau `.html` berisi JavaScript yang disamarkan dengan header `Content-Type: image/png` melalui endpoint foto profil (`/auth/me/avatar`).
3. **DOM-Based & Reflected XSS:** Manipulasi parameter query URL, respons percakapan Asisten AI (`ai/chat`), atau template tampilan cetak struk (*receipt preview*).
4. **Dampak Pascaserangan (Session Theft):** Jika XSS berhasil dieksekusi, skrip berbahaya berupaya membaca token autentikasi dari `localStorage` atau `document.cookie`.

---

## 2. Arsitektur Pertahanan Berlapis (*Defense-in-Depth*)

### 2.1 Automatic Context-Aware Escaping di Frontend (React 19 & Next.js 16)
* **JSX Auto-Escaping:** Seluruh data dinamis dari API (nama produk, catatan kasir, alasan retur, deskripsi pengeluaran, log audit, dan respons chat AI) dirender melalui ekspresi JSX standar React (`{value}`), yang secara otomatis mengubah karakter khusus HTML (`<`, `>`, `&`, `"`, `'`) menjadi entitas aman.
* **Larangan Raw HTML Injection:** Kode antarmuka (`frontend/src/`) menghindari penggunaan `dangerouslySetInnerHTML`, `innerHTML`, `document.write()`, maupun evaluasi dinamis (`eval()`, `new Function()`).
* **Validasi Skema URL:** Tautan dan sumber gambar (`avatar_url`) hanya merender skema yang tervalidasi (`data:image/jpeg;base64,...`, `data:image/png;base64,...`, `data:image/webp;base64,...`) dan menolak skema `javascript:` atau `data:text/html`.

### 2.2 Validasi Ketat File Unggahan Avatar (`backend/app/auth/router.py`)
Endpoint `POST /api/v1/auth/me/avatar` menerapkan empat lapis penyaringan sebelum menyimpan foto profil:

1. **Pembatasan Ukuran File:** Ukuran maksimal dibatasi pada `MAX_PROFILE_IMAGE_SIZE = 2 * 1024 * 1024` (2 MB); file lebih besar langsung ditolak (`400 Bad Request`).
2. **Whitelist Tipe MIME:** Hanya menerima `ALLOWED_PROFILE_IMAGE_TYPES = {"image/jpeg", "image/png", "image/webp"}`. Format `image/svg+xml` dan `text/html` ditolak secara eksplisit karena dapat mengeksekusi skrip di browser.
3. **Inspeksi Binary Magic Bytes (`PROFILE_IMAGE_SIGNATURES`):** Server memeriksa header biner aktual pada payload byte file, tidak hanya mempercayai `Content-Type` atau ekstensi file dari klien:
   * `image/jpeg`: Wajib diawali byte `\xff\xd8\xff`
   * `image/png`: Wajib diawali signature 8-byte `\x89PNG\r\n\x1a\n`
   * `image/webp`: Wajib diawali `RIFF` (offset 0..4) dan `WEBP` (offset 8..12)
4. **Penyimpanan Data URI Terikat MIME:** File yang lolos di-encode menjadi Base64 dan diawali prefix `data:{validated_mime};base64,...` sehingga browser selalu menafsirkannya sebagai gambar biner, bukan dokumen HTML/XML.

### 2.3 Pembatasan Dampak via Cookie `HttpOnly`
* Walaupun seluruh lapisan rendering telah di-escape, token sesi utama (`smartpos_access_token`) tetap disimpan dalam cookie **`HttpOnly`** (`backend/app/auth/router.py`). Artinya, skrip JavaScript tidak pernah memiliki akses baca ke kredensial sesi melalui `document.cookie` maupun `localStorage`.

---

## 3. Verifikasi Otomatis & Hardening Produksi

### 3.1 Cakupan Pengujian Otomatis (`backend/tests/test_qa_01_smoke_and_auth.py`)
* Menguji unggahan file teks/HTML/SVG palsu yang dikirim dengan `Content-Type: image/png` ke `POST /api/v1/auth/me/avatar` dan memastikan server menolaknya (`400 Bad Request`).
* Menguji unggahan melebihi batas ukuran 2 MB serta unggahan gambar PNG/JPEG valid.

### 3.2 Checklist Hardening Header HTTP Produksi
* [ ] Pasang header **`X-Content-Type-Options: nosniff`** pada *reverse proxy* (Nginx/Caddy) untuk mencegah browser melakukan *MIME-sniffing*.
* [ ] Pasang header **`Content-Security-Policy` (CSP)** ketat, misalnya:
      `default-src 'self'; img-src 'self' data: blob:; script-src 'self'; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'`
* [ ] Pasang header **`X-Frame-Options: DENY`** untuk mencegah aplikasi dimuat di dalam `<iframe>` situs eksternal (*clickjacking*).
