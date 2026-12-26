# Pedoman Kerja Coding Agent — SmartPOS

1. **Rujukan Utama:** Baca `README.md` dan `docs/DOCUMENTATION.md` sebelum mengubah arsitektur, aturan bisnis, atau skema data.
2. **Keterpaduan Dokumentasi:** Jangan membuat file markdown baru yang terpisah-pisah di root atau `docs/`. Perbarui `README.md` atau `docs/DOCUMENTATION.md` bila ada perubahan fitur atau endpoint.
3. **Integritas Keuangan & Stok:** Gunakan `Decimal` untuk perhitungan uang, pertahankan `with_for_update()` dan `idempotency_key` pada checkout/mutasi stok, serta catat jejak audit (`record_audit`) pada perubahan sensitif.
4. **Keamanan Multi-Tenant & Auth:** Validasi akses melalui `get_business_access` / `require_roles` dan jaga kompatibilitas cookie `HttpOnly` + `X-CSRF-Token` maupun header `Authorization: Bearer`.
5. **Verifikasi Wajib:** Setelah perubahan kode, jalankan `cd backend && ../venv/bin/python -m pytest -v` dan `cd frontend && npm run build`.
