# Session Hijacking & Token Management Protection — SmartPOS

## 1. Model Ancaman & Skenario Serangan di Lingkungan POS
Aplikasi Point of Sale (POS) memiliki karakteristik risiko sesi yang berbeda dari aplikasi konsumen biasa karena tablet/PC kasir sering dipakai bergantian oleh beberapa staf dalam satu hari operasional:

1. **Token Theft via XSS / Malicious Browser Extension:** Jika token sesi (JWT) disimpan di `localStorage` atau `sessionStorage`, skrip JavaScript apa pun yang berjalan pada origin yang sama dapat mencuri token dan menggunakannya dari perangkat penyerang.
2. **Network Sniffing / Man-in-the-Middle (MitM):** Pengiriman cookie autentikasi melalui jaringan Wi-Fi toko tanpa enkripsi TLS memungkinkan intersepsi paket HTTP.
3. **Session Replay pada Perangkat Bersama (*Shared POS Terminal*):** Sesi kasir yang tidak diakhiri saat pergantian shift atau memiliki masa berlaku (*TTL*) terlalu panjang membuka peluang penyalahgunaan akun oleh pengguna berikutnya.
4. **Weak JWT Secret / Algorithm Confusion:** Kunci penandatangan token yang lemah atau algoritma yang tidak dikunci secara eksplisit memungkinkan pemalsuan *payload* JWT (`sub`).

---

## 2. Arsitektur Pertahanan Berlapis (*Defense-in-Depth*)

### 2.1 Penyimpanan JWT pada Cookie `HttpOnly` (`backend/app/auth/router.py`)
Saat pengguna berhasil melakukan `POST /api/v1/auth/login` atau `POST /api/v1/auth/register`, server membuat JWT bertanda tangan HMAC (`HS256`) dan menyimpannya ke dalam cookie **`smartpos_access_token`** melalui `_set_auth_cookies()`:

* **`httponly=True`:** Memblokir akses baca/tulis dari JavaScript (`document.cookie`) maupun Web API lainnya. Token hanya dikirim otomatis oleh browser pada layer protokol HTTP.
* **`secure=settings.COOKIE_SECURE`:** Saat bernilai `True` (wajib pada lingkungan produksi HTTPS), browser dilarang mengirimkan cookie melalui koneksi HTTP tidak terenkripsi.
* **`samesite=settings.COOKIE_SAMESITE` (`"lax"`):** Membatasi pengiriman cookie pada permintaan sub-resource lintas-situs (*cross-site POST/fetch/iframe*).
* **`path="/"` & `max_age`:** Berlaku konsisten pada seluruh endpoint API dengan masa hidup eksplisit (`ACCESS_TOKEN_EXPIRE_MINUTES * 60`).

### 2.2 Eliminasi Token dari `localStorage` (`frontend/src/lib/api.ts`)
* Klien frontend **tidak pernah** menyimpan `access_token` ke `localStorage` ataupun `sessionStorage`.
* Seluruh panggilan HTTP (`fetchApi`) dan *Server-Sent Events* (`streamApi`) menggunakan **`credentials: "include"`** sehingga browser mengelola siklus hidup cookie secara aman.
* `localStorage` hanya menyimpan `smartpos_business_id` (ID numerik toko aktif untuk kebutuhan UI), yang otorisasinya tetap diverifikasi ulang di server via `get_business_access()` pada setiap request.

### 2.3 Validasi Kriptografis JWT (`backend/app/auth/dependencies.py` & `config.py`)
* **Kunci Rahasia Kuat:** `Settings` (`backend/app/core/config.py`) memvalidasi panjang minimal `SECRET_KEY` (32 karakter) pada saat startup aplikasi.
* **Algorithm Pinning:** `jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])` mengunci algoritma verifikasi secara eksplisit ke `HS256` untuk mencegah serangan *algorithm substitution* (`alg: none`).
* **Verifikasi Keberadaan Akun:** Setelah `sub` diekstrak dari klaim JWT, server tetap memeriksa keberadaan `User` aktif di database sebelum mengizinkan akses.

### 2.4 Terminasi Sesi Eksplisit & Rotasi Kata Sandi
* **Logout Terkontrol (`POST /api/v1/auth/logout`):** Server menghapus cookie `smartpos_access_token` dan `smartpos_csrf_token` menggunakan `response.delete_cookie()` dengan parameter `path`, `samesite`, dan `secure` yang identik agar browser langsung membuang cookie sesi.
* **Rotasi Kata Sandi (`PATCH /api/v1/auth/password`):** Mewajibkan verifikasi `current_password` melalui `pwd_context.verify()` (`bcrypt`) sebelum menyimpan hash kata sandi baru.

---

## 3. Verifikasi Otomatis & Hardening Produksi

### 3.1 Cakupan Pengujian Otomatis (`backend/tests/test_qa_01_smoke_and_auth.py`)
* Memverifikasi respons `/auth/login` dan `/auth/register` menyetel atribut `HttpOnly` pada `smartpos_access_token`.
* Memverifikasi akses endpoint terproteksi berhasil menggunakan sesi cookie dan langsung ditolak (`401 Unauthorized`) setelah `POST /auth/logout` dipanggil.
* Memverifikasi penolakan token JWT yang dimodifikasi *signature*-nya atau sudah melewati klaim `exp`.

### 3.2 Checklist Hardening Produksi
* [ ] Set `COOKIE_SECURE=true` di `backend/.env` dan wajibkan HTTPS di *reverse proxy* (Nginx/Caddy).
* [ ] Pasang header `Strict-Transport-Security: max-age=31536000; includeSubDomains` untuk mencegah *SSL stripping*.
* [ ] Perkecil `ACCESS_TOKEN_EXPIRE_MINUTES` menjadi `480` (8 jam) untuk perangkat kasir bersama dan terapkan SOP tutup shift + logout setiap akhir shift.
