# Indeks Dokumentasi SmartPOS

Seluruh dokumentasi teknis, produk, operasional, dan pedoman pengembangan terorganisasi di bawah folder `docs/`:

## 1. Spesifikasi, Arsitektur & Kode Sumber
* **[SRS.md](SRS.md)** — *Software Requirements Specification* (kebutuhan fungsional, non-fungsional & matriks RBAC)
* **[PRD.md](PRD.md)** — *Product Requirement Document* & spesifikasi fitur inti
* **[ARCHITECTURE.md](ARCHITECTURE.md)** — Desain arsitektur 3-tier, modul backend & alur checkout atomik
* **[DATABASE.md](DATABASE.md)** — Skema database PostgreSQL, ERD & relasi tabel
* **[API.md](API.md)** — Dokumentasi lengkap endpoint REST API `/api/v1`
* **[SOURCE_CODE.md](SOURCE_CODE.md)** — Peta struktur kode `backend/`, `frontend/` & 42 *automated tests*

## 2. Keamanan, Skalabilitas & Operasional
* **[SECURITY.md](security/README.md)** — Arsitektur keamanan (Cookie `HttpOnly` + CSRF, anti-IDOR, audit trail)
* **[SCALABILITY.md](SCALABILITY.md)** — Strategi performa, penguncian baris & peta jalan multi-cabang
* **[RUNBOOK.md](RUNBOOK.md)** — SOP deployment, migrasi Alembic, backup/restore & penanganan insiden
* **[DEMO.md](DEMO.md)** — Panduan demonstrasi aplikasi (alur 5 menit)
* **[roadmap.md](roadmap.md)** — Peta jalan pengembangan & *gate* setiap tahap
* **[wireframes-dashboard-pos-produk-shift.md](wireframes-dashboard-pos-produk-shift.md)** — Wireframe antarmuka utama

## 3. Pedoman AI, UX & Kesiapan Komersial (`docs/ai/`)
* **[ai/README.md](ai/README.md)** — Indeks paket dokumentasi AI & pengembangan
* **[ai/agent.md](ai/agent.md)** — Mandat, batasan & aturan kerja agent
* **[ai/skill.md](ai/skill.md)** — *Workflow* & standar eksekusi pengembangan fitur
* **[ai/product-brief.md](ai/product-brief.md)** — Arah produk & fokus segmen UMKM F&B
* **[ai/ux-guidelines.md](ai/ux-guidelines.md)** — Standar desain UX/UI layar kasir POS
* **[ai/commercial-readiness.md](ai/commercial-readiness.md)** — Checklist kesiapan komersial & rilis produksi
* **[ai/chatbot-troubleshooting.md](ai/chatbot-troubleshooting.md)** — Panduan investigasi & *troubleshooting* asisten AI
