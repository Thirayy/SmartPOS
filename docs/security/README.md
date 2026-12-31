# Security Architecture & Vulnerability Defense — SmartPOS

Dokumentasi arsitektur keamanan berlapis (*defense-in-depth*) pada **SmartPOS**, terbagi per domain kerentanan:

| Dokumen | Kerentanan / Domain | Mekanisme Pertahanan Utama |
| :--- | :--- | :--- |
| **[session-hijacking.md](session-hijacking.md)** | Session Hijacking & Token Theft | Cookie `HttpOnly` (`smartpos_access_token`), penghapusan `localStorage`, `Secure` + `SameSite`, validasi `HS256`, terminasi `/auth/logout`. |
| **[sql-injection.md](sql-injection.md)** | SQL Injection & Query Layer | Query terparameterisasi SQLAlchemy 2.0 ORM, validasi tipe ketat Pydantic v2, pencarian vektor `pgvector` terikat parameter. |
| **[xss.md](xss.md)** | Cross-Site Scripting & Upload | JSX auto-escaping React/Next.js, blokir `dangerouslySetInnerHTML`, validasi MIME + binary *magic bytes* pada avatar (blokir SVG/HTML). |
| **[csrf.md](csrf.md)** | Cross-Site Request Forgery | Double-submit cookie (`smartpos_csrf_token` + `X-CSRF-Token`), perbandingan konstan `secrets.compare_digest()`, `SameSite=Lax`, strict CORS. |
| **[idor-and-rbac.md](idor-and-rbac.md)** | IDOR, Multi-Tenant & RBAC | Tenant scoping terpusat (`get_business_access`), anti-enumerasi `404`, guard `require_roles`, proteksi *last active owner*, audit trail. |
