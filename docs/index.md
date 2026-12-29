# Dokumentasi Sistem Presensi RFID - SMK Ekonomika

Selamat datang di pusat dokumentasi **Sistem Presensi RFID SMK Ekonomika**. Dokumentasi ini dibagi menjadi dua jalur utama agar mudah dibaca oleh **pengguna aplikasi (semua role)** maupun **tim multi-developer**.

---

## 1. Dokumentasi Pengguna (End-User)

Pilih panduan sesuai peran Anda di sekolah:

| Role / Kebutuhan | Dokumen | Ringkasan Isi |
| :--- | :--- | :--- |
| **Semua Pengguna** | [Memulai & Cara Login](./user/getting-started.md) | Pengenalan aplikasi, cara masuk, aturan 2 perangkat aktif, dan navigasi dasar |
| **Administrator (`admin`)** | [Panduan Role Admin](./user/role-admin.md) | Konfigurasi jadwal, kelola akun & 22 izin RBAC, master data, backup/restore, kenaikan kelas |
| **Guru Piket (`guru_piket`)** | [Panduan Role Guru Piket](./user/role-guru-piket.md) | Operasional harian, presensi manual, izin pulang awal, monitoring HP read-only, laporan |
| **Kesiswaan / BK (`kesiswaan`)** | [Panduan Role Kesiswaan](./user/role-kesiswaan.md) | Pembinaan keterlambatan (follow-up BK), kelola data siswa & kartu RFID, monitoring khusus siswa |
| **Operator Kiosk (`kiosk`)** | [Panduan Operator Kiosk](./user/role-kiosk-operator.md) | Menjalankan PC gerbang, pilih pintu depan/belakang, PIN Kiosk, Night Lock, dan mode offline |
| **Orang Tua (Publik)** | [Panduan Portal Orang Tua](./user/role-orang-tua.md) | Cara cek kehadiran anak dari HP menggunakan NISN + Tanggal Lahir (tanpa login) |
| **Referensi Lengkap** | [Kamus Semua Menu & Sub-Menu](./user/menu-reference.md) | Penjelasan detail seluruh 19 menu Dashboard, Kiosk Desktop/Mobile, dan utilitas Topbar |
| **Siap Cetak** | [Cheat Sheet Cetak (Gerbang, Piket, Ortu)](./user/printable-cheatsheets.md) | Ringkasan 1 halaman siap cetak/bagikan via WhatsApp |
| **Kendala Lapangan** | [Troubleshooting & FAQ](./user/troubleshooting-faq.md) | Solusi cepat masalah RFID, koneksi internet putus, sesi login penuh, hingga data tidak muncul |

---

## 2. Dokumentasi Multi-Developer

Panduan teknis untuk tim pengembang yang bekerja secara kolaboratif di repositori ini:

| Topik | Dokumen | Ringkasan Isi |
| :--- | :--- | :--- |
| **Panduan Kontribusi** | [CONTRIBUTING.md](../CONTRIBUTING.md) | Alur Git/Branch, standar PR, gate `npm run verify:all`, dan aturan Docs-in-PR |
| **Onboarding Developer** | [Setup Lokal & Onboarding](./dev/onboarding.md) | Prasyarat, konfigurasi `.env.local`, mode lokal vs Firebase, dan perintah verifikasi |
| **Arsitektur Sistem** | [Arsitektur Aplikasi](./dev/architecture.md) | Struktur SPA React + Firebase, batas `storage.ts` vs `services/`, dan aliran data real-time |
| **Model Data** | [Skema Firestore & localStorage](./dev/data-model-firestore.md) | 14 koleksi Firestore, 31 key `localStorage`, aturan koleksi permanen (*append-only*), dan kesiapan multi-tenant |
| **RBAC & Keamanan** | [RBAC, Sesi & Keamanan](./dev/rbac-and-security.md) | 22 `PermissionKey`, matriks 4 role, validasi sesi 2 perangkat, dan mekanisme SHA-256 Portal Orang Tua |
| **Pengembangan Fitur** | [Panduan Menambah Fitur Baru](./dev/how-to-extend.md) | Resep tambah menu/route, tambah permission, tambah service baru, konvensi tanggal WIB, dan `useActionLock` |
| **Testing & QA** | [Panduan Testing (Vitest)](./dev/testing-and-qa.md) | Daftar 10 unit test eksisting, pola mocking, dan standar verifikasi sebelum merge |
| **Deploy & Operasional** | [Deployment & Operasional](./dev/deployment-and-ops.md) | Deploy Vercel, setup environment, backup/restore darurat, dan penanganan insiden |
| **Keputusan Arsitektur** | [ADR 001](./dev/adr/001-firebase-client-only.md), [ADR 002](./dev/adr/002-append-only-attendance-logs.md), [ADR 003](./dev/adr/003-parent-status-sha256-lookup.md) | Catatan alasan keputusan desain utama proyek |

---

## 3. Dokumen Internal Lainnya

- [README.md](../README.md) - Ringkasan repositori dan instalasi cepat.
- [architec.md](../architec.md) - Peta arsitektur historis dan analisis risiko multi-tenant.
- [design.md](../design.md) - Panduan sistem desain antarmuka (*Modern Soft Slate & Midnight Slate*).
