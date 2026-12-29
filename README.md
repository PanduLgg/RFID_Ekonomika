# Sistem Presensi RFID - SMK Ekonomika

Aplikasi web presensi berbasis kartu RFID untuk siswa serta Guru & PTK di **SMK Ekonomika Depok**. Dibangun dengan arsitektur SPA modern yang mendukung monitor Kiosk real-time, portal cek status orang tua di perangkat mobile, dashboard operasional multi-role, sinkronisasi Cloud Firestore, dan mode *offline-first*.

## Fitur Utama

- **Monitor Kiosk RFID (Desktop & Mobile)**
  - Integrasi scanner RFID *keyboard-wedge* (Mifare/UID) untuk gerbang depan dan belakang.
  - Feedback visual *real-time*, efek suara Web Audio API, jam digital, dan *running text* informasi sekolah.
  - Kunci layar Kiosk berbasis PIN, *night lock* otomatis sesuai jadwal, serta kontrol dan *heartbeat* Kiosk jarak jauh.
- **Portal Status Orang Tua (Mobile)**
  - Tampilan khusus perangkat mobile untuk mengecek status kehadiran siswa harian secara aman.
- **Dashboard Multi-Role & Manajemen Sesi**
  - Hak akses berbasis peran (`admin`, `guru_piket`, `kesiswaan`, `kiosk`) dengan kontrol permission granular.
  - Pembatasan sesi aktif multi-perangkat untuk akun staf serta manajemen sesi oleh Administrator.
- **Manajemen Master Data & Tahun Ajaran**
  - CRUD Siswa, Guru & PTK, Kelas, dan Pengguna Sistem.
  - Pairing kartu RFID, deteksi duplikasi NIS/NISN/NIP/UID, impor massal Excel/CSV, arsip Alumni, serta *rollover* kenaikan kelas & tahun ajaran.
- **Operasional Harian & Kedisiplinan**
  - Presensi manual (override), tiket & log izin pulang cepat (*early checkout*), serta pencatatan tindak lanjut siswa terlambat.
- **Laporan, Analitik & Ekspor**
  - Ringkasan harian, grafik kehadiran mingguan, *leaderboard* kedisiplinan, rekap keterlambatan, serta matriks presensi bulanan siswa dan guru.
  - Ekspor laporan dan template ke format Excel (`.xlsx`) dan CSV.
- **Offline-First & Integritas Data**
  - Sinkronisasi *real-time* Firebase Auth & Cloud Firestore dengan *persistent local cache* (IndexedDB) dan antrean sinkronisasi offline (*offline queue*).
  - Koleksi log presensi bersifat permanen (*append-only*) dan dilengkapi fitur backup/restore JSON.

## Tech Stack

- **Frontend:** React 19, TypeScript 5.8, Vite 6, React Router 7
- **Styling & UI:** Tailwind CSS v4, Lucide React, Motion, Recharts
- **Backend & Storage:** Firebase v12 (Firebase Authentication & Cloud Firestore)
- **Data & Pengujian:** SheetJS (`xlsx`), Vitest, JSDOM

## Prasyarat

- **Node.js** (disarankan v20 atau lebih baru)
- **npm**
- Proyek **Firebase** (Authentication Email/Password & Cloud Firestore)

## Instalasi & Menjalankan Secara Lokal

1. **Clone repositori dan masuk ke folder proyek:**
   ```bash
   git clone https://github.com/PanduLgg/RFID_Ekonomika.git
   cd RFID_Ekonomika
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Konfigurasi environment variable:**
   Salin file `.env.example` menjadi `.env.local`, lalu isi kredensial Web App dari **Firebase Console -> Project Settings -> General -> Your apps**:
   ```env
   VITE_FIREBASE_API_KEY=your_api_key_here
   VITE_FIREBASE_AUTH_DOMAIN=your_project_id.firebaseapp.com
   VITE_FIREBASE_PROJECT_ID=your_project_id
   VITE_FIREBASE_STORAGE_BUCKET=your_project_id.appspot.com
   VITE_FIREBASE_MESSAGING_SENDER_ID=your_messaging_sender_id
   VITE_FIREBASE_APP_ID=your_app_id
   ```
   *(Opsional: tambahkan `VITE_FIREBASE_DATABASE_ID` jika menggunakan named database Firestore selain `(default)`. Jika variabel Firebase tidak diisi, aplikasi tetap berjalan dalam mode lokal menggunakan `localStorage`.)*

4. **Jalankan server pengembangan:**
   ```bash
   npm run dev
   ```
   Aplikasi dapat diakses di `http://localhost:3000`.

## Daftar Script npm

| Script | Perintah | Keterangan |
| --- | --- | --- |
| `npm run dev` | `vite --port=3000 --host=0.0.0.0` | Menjalankan dev server lokal di port `3000` |
| `npm run build` | `vite build` | Membuat build produksi ke folder `dist/` |
| `npm run preview` | `vite preview --port=3000 --host=0.0.0.0` | Preview hasil build produksi secara lokal |
| `npm run typecheck` | `tsc --noEmit` | Memeriksa tipe TypeScript tanpa menghasilkan file output |
| `npm run lint` | `tsc --noEmit` | Alias untuk pengecekan tipe TypeScript |
| `npm run test` | `vitest run` | Menjalankan seluruh unit test Vitest sekali jalan |
| `npm run test:watch` | `vitest` | Menjalankan Vitest dalam mode *watch* |
| `npm run verify` | `npm run typecheck && npm run test:run` | Verifikasi otomatis typecheck + unit test |
| `npm run verify:all` | `npm run verify && npm run build` | Verifikasi penuh termasuk production build |
| `npm run clean` | Hapus `dist/` | Membersihkan hasil build `dist/` (lintas OS) |

## Struktur Proyek

```text
RFID_Ekonomika/
├── public/                 # Aset statis
├── src/
│   ├── components/
│   │   ├── auth/           # Halaman & form login
│   │   ├── dashboard/      # Dashboard Admin & Guru Piket
│   │   ├── kiosk/          # Monitor Kiosk desktop, mobile, scanner RFID & portal orang tua
│   │   ├── layout/         # Navbar, Sidebar, logo & avatar
│   │   ├── management/     # Manajemen Guru, Pengguna Sistem & Arsip Alumni
│   │   ├── modals/         # Modal presensi manual, pairing kartu, impor massal, rollover & sync offline
│   │   ├── reports/        # Ringkasan, grafik, leaderboard, matriks bulanan & izin pulang cepat
│   │   ├── settings/       # Jadwal Kiosk, tampilan, backup cloud & simulator RFID
│   │   ├── students/       # Manajemen Siswa & Kelas
│   │   └── ui/             # Komponen UI reusable (Modal, Badge, Toast, ErrorBoundary)
│   ├── config/             # Konfigurasi menu sidebar & pemetaan rute
│   ├── context/            # React Context (Auth, Toast, Confirm)
│   ├── data/               # Seed data awal & preset ucapan hari besar
│   ├── hooks/              # Custom React hooks
│   ├── lib/                # Firebase init, storage & sync, permission, crypto, parser impor/ekspor, utilitas tanggal WIB
│   ├── services/           # Layanan domain (attendance, schedule, early checkout, kiosk remote, parent status, offline sync)
│   ├── styles/             # Token tema & CSS khusus komponen/Kiosk
│   ├── types/              # Definisi tipe TypeScript domain
│   ├── App.tsx             # Root aplikasi, routing & lifecycle autentikasi
│   └── main.tsx            # Entry point React
├── architec.md             # Dokumentasi peta arsitektur proyek
├── design.md               # Panduan desain & UI
├── firestore.rules         # Aturan keamanan Cloud Firestore
├── vercel.json             # Konfigurasi SPA rewrite untuk Vercel
└── package.json
```

## Deployment

Aplikasi ini berupa Single Page Application (SPA) yang siap di-deploy ke **Vercel** (konfigurasi rewrite rute SPA sudah tersedia di `vercel.json`):

1. Hubungkan repositori ke proyek Vercel.
2. Masukkan seluruh variabel `VITE_FIREBASE_*` pada **Project Settings -> Environment Variables**.
3. Gunakan build command `npm run build` dan output directory `dist`.

## Dokumentasi

- **[Pusat Dokumentasi (`docs/index.md`)](./docs/index.md)** - Pintu masuk seluruh panduan pengguna dan teknis.
- **Panduan Pengguna (`docs/user/`):**
  - [Memulai & Cara Login](./docs/user/getting-started.md)
  - [Kamus Semua Menu & Sub-Menu](./docs/user/menu-reference.md)
  - Panduan per Role: [Admin](./docs/user/role-admin.md) | [Guru Piket](./docs/user/role-guru-piket.md) | [Kesiswaan](./docs/user/role-kesiswaan.md) | [Operator Kiosk](./docs/user/role-kiosk-operator.md) | [Orang Tua](./docs/user/role-orang-tua.md)
  - [Cheat Sheet Siap Cetak](./docs/user/printable-cheatsheets.md) & [Troubleshooting FAQ](./docs/user/troubleshooting-faq.md)
- **Panduan Multi-Developer (`docs/dev/`):**
  - [CONTRIBUTING.md](./CONTRIBUTING.md) - Standar branch, PR checklist, dan aturan Docs-in-PR.
  - [Onboarding Developer](./docs/dev/onboarding.md) | [Arsitektur](./docs/dev/architecture.md) | [Model Data](./docs/dev/data-model-firestore.md) | [RBAC & Keamanan](./docs/dev/rbac-and-security.md) | [Panduan Ekstensi Fitur](./docs/dev/how-to-extend.md) | [Testing & QA](./docs/dev/testing-and-qa.md) | [Deployment & Ops](./docs/dev/deployment-and-ops.md)
- **Dokumen Internal Eksisting:**
  - [architec.md](./architec.md) - Peta arsitektur aktual, struktur Firestore, dan analisis risiko multi-tenant.
  - [design.md](./design.md) - Panduan desain antarmuka, warna, dan tata letak.
