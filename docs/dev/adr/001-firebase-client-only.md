# ADR 001: Arsitektur SPA Client-Only dengan Firebase Auth & Cloud Firestore

- **Status:** Diterima (Aktif)
- **Konteks:** Aplikasi presensi sekolah membutuhkan pembaruan *real-time* antara PC Kiosk gerbang, ruang Guru Piket, Kesiswaan, dan HP Orang Tua dengan biaya operasional rendah serta dukungan *offline-first* saat koneksi internet sekolah terputus.

## Keputusan
Menggunakan arsitektur Single Page Application (React + Vite di Vercel) yang berkomunikasi langsung dengan Firebase Client SDK (Authentication + Cloud Firestore dengan `persistentLocalCache` IndexedDB) tanpa custom backend server, dan menegakkan keamanan akses data melalui `firestore.rules`.

## Konsekuensi
- **Positif:** Biaya infrastruktur sangat rendah, sinkronisasi *real-time* `onSnapshot` langsung tersedia, dukungan offline bawaan + antrean lokal (`localStorage`), dan tidak ada server backend yang perlu dipelihara 24/7.
- **Negatif / Perhatian Developer:**
  - Seluruh aturan keamanan wajib dijaga ketat di `firestore.rules` (tidak boleh hanya mengandalkan validasi UI).
  - Pembuatan akun baru oleh Admin memerlukan `getSecondaryAuth()` agar sesi Admin saat ini tidak tertimpa.
  - Migrasi multi-tenant harus menambahkan isolasi path `/schools/{schoolId}/...` secara menyeluruh di client dan `firestore.rules`.
