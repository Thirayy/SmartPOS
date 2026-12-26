# Troubleshooting Chatbot AI SmartPOS

Panduan ini membantu mengisolasi error pada chat AI. Error yang dilihat pengguna belum cukup untuk menyimpulkan akar masalah. Jangan meminta atau menyalin API key, bearer token, data pelanggan, atau isi bisnis sensitif.

## Area implementasi yang perlu diperiksa

- UI chat: `frontend/src/app/dashboard/assistant/chat/page.tsx`.
- Klien API frontend: `frontend/src/lib/api.ts` (periksa cara request non-stream dan streaming ditangani aktual).
- Backend AI: `backend/app/ai/router.py`, `backend/app/ai/chat.py`, `backend/app/ai/context.py`, schema/model terkait.
- Konfigurasi: `backend/app/core/config.py` dan `backend/.env.example`.
- Test: telusuri direktori `backend/tests` untuk cakupan chat, provider, izin dan persistensi. Jangan berasumsi semua jalur telah punya test.

Path di atas berasal dari struktur repository yang diketahui; pastikan masih ada dan berubah sesuai kode terbaru.

## Data minimal untuk laporan bug

Minta pengguna mengirimkan:
- langkah reproduksi dan waktu kejadian (zona waktu);
- apakah error terjadi pada semua percakapan atau hanya satu pesan;
- pesan error yang terlihat dan screenshot dengan data sensitif disamarkan;
- browser/perangkat dan environment (lokal/staging/produksi);
- apakah pesan sempat muncul sebelum stream berhenti;
- request/correlation ID bila tersedia;
- versi/commit deployment bila diketahui.

Jangan meminta API key, token, cookie, password, dump database, atau isi prompt bisnis lengkap.

## Urutan triase

### 1. Reproduksi dari UI dan browser Network

- Pastikan login valid dan business aktif tersedia.
- Catat endpoint, method, status HTTP, durasi, content type, dan bentuk error yang sudah disanitasi.
- Bedakan kegagalan mengambil daftar conversation/memuat riwayat dari kegagalan mengirim pesan.
- Periksa console untuk error parsing, stream reader, abort/unmount, atau state UI.
- Hindari menekan kirim berkali-kali pada produksi karena bisa membuat pesan/percakapan berulang.

### 2. Autentikasi dan otorisasi

- Pastikan request menyertakan kredensial sesuai pola API saat ini.
- Periksa route menggunakan dependency autentikasi dan otorisasi bisnis yang benar.
- Verifikasi user memang anggota bisnis yang diminta; jangan mengandalkan `business_id` dari client.
- Bedakan 401 (sesi), 403 (hak akses), 404 (conversation/resource), dan 422 (payload) berdasarkan kontrak aktual.
- Uji bahwa pengguna satu bisnis tidak dapat membaca conversation bisnis lain.

### 3. Payload, schema, dan persistensi

- Cocokkan bentuk request frontend dengan Pydantic schema dan batas panjang/riwayat.
- Periksa validasi conversation ID, pesan kosong, batas pesan, transaksi database, commit/rollback, dan relasi user/business.
- Telusuri urutan simpan pesan pengguna, pemanggilan provider, dan simpan jawaban. Pastikan kegagalan provider tidak membuat histori tampak sukses atau meninggalkan state setengah jadi.
- Pertimbangkan retry dan duplikasi; gunakan deduplikasi hanya bila kontrak backend mendukungnya.

### 4. Provider dan konfigurasi

- Pastikan `AI_API_KEY` tersedia hanya di environment backend yang benar; jangan tampilkan nilainya.
- Verifikasi `AI_BASE_URL`, `AI_MODEL`, akses jaringan/DNS/TLS, timeout, kuota, rate limit, dan status provider.
- Log hanya host/provider, model non-rahasia bila sesuai, status HTTP, durasi, kategori error, dan correlation ID. Jangan log Authorization header, API key, atau prompt lengkap.
- Sediakan pesan yang berbeda untuk konfigurasi belum diatur, provider unavailable/rate limited, timeout, dan respons tidak valid tanpa membocorkan detail internal.

### 5. Streaming/SSE

- Cocokkan format event provider dengan parser backend; periksa `data:` chunks, JSON yang terpotong lintas chunk, terminator stream, encoding, dan event error.
- Pastikan headers/content type streaming sesuai, proxy tidak buffering/menutup koneksi, dan client dapat menangani disconnect.
- Periksa apakah stream berakhir setelah token, jawaban kosong, atau error provider; pastikan frontend selalu membersihkan state loading.
- Uji pesan pendek/panjang, Unicode Bahasa Indonesia, chunk terbelah, stream kosong, timeout, dan koneksi putus.
- Jangan mengirim status sukses sebelum jawaban valid tersimpan bila sistem mengandalkan persistensi.

### 6. Rendering dan state frontend

- Periksa parsing chunk dan penggabungan token, escaped Markdown, newline, scroll, tombol stop/retry, serta perubahan conversation aktif saat stream berjalan.
- Pastikan error tidak menghapus input atau jawaban parsial tanpa penjelasan.
- Hindari menampilkan raw stack trace atau body provider kepada pengguna.
- Pastikan perubahan route/unmount membatalkan request atau mengabaikan hasil lama secara aman.

## Matriks gejala → hipotesis (bukan diagnosis final)

| Gejala | Kemungkinan yang perlu diverifikasi |
| --- | --- |
| Chat gagal sebelum ada teks | sesi/otorisasi, payload/schema, konfigurasi provider, DNS/TLS, timeout |
| Jawaban berhenti di tengah | koneksi/proxy, provider stream error, parser chunk, timeout, unmount UI |
| Spinner terus berputar | stream tidak ditutup, branch error tidak membersihkan state, request menggantung |
| Error hanya pada bisnis tertentu | data/context bisnis, izin, ukuran konteks, data rusak atau konfigurasi lingkungan |
| History tidak muncul tetapi kirim berhasil | endpoint list/get, relasi conversation, commit/query, parsing response |
| Muncul error 5xx | backend/provider/database; perlu correlation ID dan log server yang disanitasi |
| Balasan kosong | provider response format, parser, token usage/finish reason, persistensi jawaban |

## Test regresi yang disarankan

- Provider sukses dan respons valid.
- API key tidak dikonfigurasi; provider 4xx/5xx, rate limit, timeout, koneksi gagal.
- Stream terpotong/invalid, Unicode, chunk JSON terbelah, event error dan disconnect.
- Pesan kosong/terlalu panjang, conversation tidak ditemukan, retry, histori panjang.
- Unauthorized, forbidden, role berbeda, isolasi bisnis dan ownership conversation.
- Database commit/rollback ketika provider gagal dan ketika koneksi client terputus.
- Frontend menangani loading/error/partial response, mempertahankan input yang aman, dan menghentikan spinner.

## Kriteria perbaikan

- Ada reproduksi/test yang menggambarkan gejala.
- Akar masalah didukung bukti log/test/kode, bukan tebakan.
- Pesan pengguna jelas dan tidak memaparkan rahasia/internal stack trace.
- Request dan stream selalu berakhir dengan state UI yang benar.
- Akses serta histori terisolasi per bisnis.
- Dokumentasi konfigurasi/operasional dan batas yang tersisa diperbarui.

