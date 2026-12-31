# Cross-Site Request Forgery (CSRF) Protection — SmartPOS

## 1. Model Ancaman & Skenario Serangan
Karena SmartPOS menyimpan token sesi utama pada cookie `HttpOnly` (`smartpos_access_token`), browser akan melampirkan cookie tersebut secara otomatis pada setiap permintaan HTTP ke domain backend API. Tanpa mekanisme anti-CSRF, tab browser berbahaya yang dibuka oleh kasir atau pemilik toko dapat memicu aksi tidak sah atas nama pengguna yang sedang login:

1. **Cross-Site Form / Fetch Forgery:** Situs eksternal mengirimkan permintaan `POST`, `PATCH`, atau `DELETE` tersembunyi ke endpoint SmartPOS (misalnya membatalkan transaksi `cancel`, mengubah harga produk, menghapus pengeluaran, atau menambahkan anggota tim baru).
2. **Timing Side-Channel Attack pada Token CSRF:** Penyerang mencoba menebak nilai token CSRF karakter demi karakter dengan mengukur selisih waktu respons server apabila perbandingan string dilakukan secara tidak konstan (`==`).
3. **Subdomain / Cross-Origin Credential Abuse:** Konfigurasi CORS wildcard (`*`) bersamaan dengan `allow_credentials=True` yang berpotensi membuka akses lintas origin.

---

## 2. Arsitektur Pertahanan Berlapis (*Defense-in-Depth*)

### 2.1 Stateless Double-Submit Cookie Pattern
SmartPOS mengimplementasikan validasi **Double-Submit Cookie** yang memadukan cookie yang dapat dibaca JavaScript origin resmi dengan header kustom HTTP:

```text
[1. Login / Register]
   Backend (_set_auth_cookies):
   ├── Set-Cookie: smartpos_access_token=<JWT>; HttpOnly; SameSite=Lax; Path=/
   └── Set-Cookie: smartpos_csrf_token=<secrets.token_urlsafe(32)>; SameSite=Lax; Path=/

[2. Mutasi Data: POST / PUT / PATCH / DELETE]
   Frontend (frontend/src/lib/api.ts):
   ├── getCsrfToken() membaca cookie smartpos_csrf_token
   ├── buildHeaders() menyisipkan header X-CSRF-Token: <token>
   └── fetchApi() / streamApi() mengirim request dengan credentials: "include"
          |
          v
   Backend (backend/app/auth/dependencies.py -> get_current_user):
   ├── Cek metode HTTP di luar SAFE_HTTP_METHODS = {"GET", "HEAD", "OPTIONS"}
   ├── Validasi secrets.compare_digest(csrf_cookie, csrf_header)
   └── Gagal / Hilang -> HTTP 403 Forbidden ("Token CSRF tidak valid atau hilang")
2.2 Implementasi Backend (backend/app/auth/router.py & dependencies.py)
Generasi Token Entropi Tinggi: Pada _set_auth_cookies(), server membuat token acak 256-bit menggunakan secrets.token_urlsafe(32) dan menyimpannya pada cookie smartpos_csrf_token (httponly=False, samesite=settings.COOKIE_SAMESITE, secure=settings.COOKIE_SECURE, path="/").

Pengecualian Metode Aman: Metode baca murni (SAFE_HTTP_METHODS = {"GET", "HEAD", "OPTIONS"}) tidak mengubah state server sehingga diizinkan tanpa header CSRF (seluruh operasi pengubah data di SmartPOS wajib menggunakan POST, PUT, PATCH, atau DELETE).

Perbandingan Constant-Time (secrets.compare_digest): Pada get_current_user(), jika autentikasi berasal dari cookie (if cookie_token and not bearer_token), server menjalankan:

Python
if not csrf_cookie or not csrf_header or not secrets.compare_digest(csrf_cookie, csrf_header):
    raise HTTPException(
        status_code=403,
        detail="Token CSRF tidak valid atau hilang",
    )
Fungsi secrets.compare_digest() memastikan waktu eksekusi perbandingan selalu konstan terlepas dari posisi perbedaan karakter, sehingga menutup celah timing attack.

Rotasi & Pembersihan Saat Logout: Endpoint POST /api/v1/auth/logout menghapus cookie smartpos_csrf_token bersamaan dengan smartpos_access_token.

2.3 Implementasi Frontend (frontend/src/lib/api.ts)
getCsrfToken() mem-parsing document.cookie secara aman dan mendekode nilai smartpos_csrf_token.

buildHeaders() menyertakan header X-CSRF-Token secara otomatis pada seluruh permintaan non-GET/HEAD/OPTIONS, mencakup JSON payload, unggahan FormData (/auth/me/avatar), maupun koneksi streaming (streamApi).

2.4 Pertahanan Tambahan: SameSite & Strict CORS
Cookie SameSite=Lax: Mencegah browser mengirimkan smartpos_access_token maupun smartpos_csrf_token pada permintaan mutasi lintas-situs (cross-site POST/PUT/PATCH/DELETE).

Same-Origin Policy & CORS Whitelist (backend/app/main.py): CORSMiddleware hanya mengizinkan origin eksplisit yang terdaftar pada settings.CORS_ORIGINS dengan allow_credentials=True. Domain luar tidak dapat membaca cookie smartpos_csrf_token milik domain SmartPOS maupun melewati pemeriksaan CORS preflight untuk menyisipkan header kustom X-CSRF-Token.

3. Verifikasi Otomatis & Hardening Produksi
3.1 Cakupan Pengujian Otomatis (backend/tests/test_qa_01_smoke_and_auth.py)
Memverifikasi permintaan POST/PATCH/DELETE menggunakan cookie smartpos_access_token tanpa header X-CSRF-Token ditolak dengan 403 Forbidden.

Memverifikasi permintaan mutasi dengan header X-CSRF-Token yang salah/dimanipulasi ditolak dengan 403 Forbidden.

Memverifikasi permintaan mutasi dengan pasangan cookie + header X-CSRF-Token yang cocok berhasil diproses (200 OK).

3.2 Checklist Hardening Produksi
[ ] Pastikan CORS_ORIGINS di backend/.env hanya berisi URL origin frontend produksi yang sah (jangan gunakan wildcard *).

[ ] Set COOKIE_SECURE=true dan COOKIE_SAMESITE=lax (atau strict jika seluruh alur navigasi berada pada satu domain).

[ ] Pasang header X-Frame-Options: DENY dan CSP frame-ancestors 'none' pada reverse proxy untuk mencegah serangan clickjacking yang mencoba memanipulasi aksi pengguna di dalam <iframe>.
