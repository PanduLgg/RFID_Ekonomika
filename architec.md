# Peta Arsitektur Aktual — `RFID_Ekonomika`

> **Tanggal Audit:** 18 Desember 2026  
> **Cakupan:** Audit *read-only* terhadap seluruh struktur repositori, konfigurasi Firebase, pohon `src/`, penyimpanan Firestore & `localStorage`, peta monolith `src/lib/storage.ts`, sisa artefak AI Studio, serta kesiapan sebelum refactor multi-tenant (Opsi A — 5 unit sekolah).

---

## 1. Ringkasan Stack, Versi Library, Script npm, dan Alur Inisialisasi Firebase

### 1.1 Tech Stack & Versi Library Utama (`package.json`)
- **Nama paket:** `react-example` (`type: "module"`, `private: true`)
- **UI & Routing:**
  - `react`: `^19.0.1`, `react-dom`: `^19.0.1`
  - `react-router-dom`: `^7.18.7`
  - `tailwindcss`: `^4.1.14`, `@tailwindcss/vite`: `^4.1.14`, `autoprefixer`: `^10.4.21`
  - `lucide-react`: `^0.546.0` (ikon), `motion`: `^12.23.24` (animasi), `recharts`: `^3.10.1` (grafik)
- **Backend / Cloud & Utilitas Data:**
  - `firebase`: `^12.17.1` (Firebase Auth + Cloud Firestore SDK v12)
  - `xlsx`: `^0.18.5` (impor/ekspor Excel)
- **Build & Tooling:**
  - `vite`: `^6.2.3`, `@vitejs/plugin-react`: `^5.0.4`, `esbuild`: `^0.25.0`
  - `typescript`: `~5.8.2`, `tsx`: `^4.21.0`, `@types/node`: `^22.14.0`
- **Dependency Sisa / Non-SPA (lihat Bagian 5):**
  - `@google/genai`: `^2.4.0` *(tidak dipakai di kode)*
  - `express`: `^4.21.2`, `@types/express`: `^4.17.21`, `dotenv`: `^17.2.3` *(hanya untuk `server.ts`/`server.js` Cloud Run)*

### 1.2 Script npm (`package.json`)
| Script | Perintah | Fungsi Aktual |
|---|---|---|
| `dev` | `vite --port=3000 --host=0.0.0.0` | Menjalankan dev server Vite |
| `build` | `vite build` | Build produksi SPA ke `dist/` |
| `preview` | `vite preview --port=3000 --host=0.0.0.0` | Preview hasil build lokal |
| `start` | `node server.ts` | Menjalankan server Express statis (artefak Cloud Run / AI Studio) |
| `clean` | `rm -rf dist` | Menghapus folder build (syntax POSIX) |
| `lint` | `tsc --noEmit` | Type-check TypeScript tanpa emit |

### 1.3 Alur Inisialisasi Firebase (`src/lib/firebase.ts`)
Alur resolusi konfigurasi pada `src/lib/firebase.ts` (L60–L155):
1. **Impor statis `firebase-applet-config.json` (L60):** File JSON artefak AI Studio diimpor langsung ke bundle klien sebagai `rawConfig` (`projectId: "imagined-chiller-9q6d2"`, `firestoreDatabaseId: "ai-studio-absensirfidstude-..."`).
2. **Prioritas `import.meta.env.VITE_FIREBASE_*` (L73–L94):**
   - Jika `VITE_FIREBASE_API_KEY` **dan** `VITE_FIREBASE_PROJECT_ID` terisi di environment (`.env`), aplikasi memakai 6 variabel `VITE_FIREBASE_*` (`API_KEY`, `AUTH_DOMAIN`, `PROJECT_ID`, `STORAGE_BUCKET`, `MESSAGING_SENDER_ID`, `APP_ID`).
   - Jika tidak terisi, fallback ke `firebase-applet-config.json`.
   - Jika keduanya kosong, `isFirebaseConfigured = false` dan aplikasi memakai konfigurasi *dummy* (`local-app`) agar `initializeApp` tidak crash, lalu berjalan dalam mode lokal (`localStorage`).
3. **Database ID Firestore (L96–L98):**
   - `firestoreDatabaseId` **hanya** membaca `import.meta.env.VITE_FIREBASE_DATABASE_ID` (bila ada dan bukan `'(default)'`). Nilai `rawConfig.firestoreDatabaseId` dari `firebase-applet-config.json` **tidak** dijadikan fallback, padahal `firebase.json` masih menunjuk ke named database AI Studio (`ai-studio-absensirfidstude-54d7ba9c-d3d4-40c4-98b8-df8aaf65150b`).
   - Catatan tambahan: `src/vite-env.d.ts` belum mendeklarasikan tipe `VITE_FIREBASE_DATABASE_ID`.
4. **Auth & Secondary Auth (L24–L32, L126–L136):**
   - `INTERNAL_AUTH_DOMAIN = 'presensi.ekonomika.local'` dipakai oleh `usernameToAuthEmail()` untuk mengonversi `username` menjadi email Firebase Auth (`<username>@presensi.ekonomika.local`).
   - `getSecondaryAuth()` membuat instance Firebase App kedua bernama `'SecondaryUserCreator'` agar admin dapat membuat akun Firebase Auth baru (`createUserWithEmailAndPassword`) tanpa mengganti sesi login admin saat ini.
5. **Firestore Persistent Cache (L139–L155):**
   - Diinisialisasi dengan `initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) }, firestoreDatabaseId?)`, dengan fallback ke `getFirestore(...)` bila IndexedDB tidak tersedia atau sudah terinisialisasi.

---

## 2. Pohon Direktori `src/` dan Fungsi Tiap File Utama

```text
src/
├── main.tsx                        # Entry point React (BrowserRouter + App)
├── App.tsx                         # Root app, listener Firebase Auth, enforce sesi 2 perangkat, routing role/permission, lazy-load dashboard
├── index.css                       # Entry stylesheet global (Tailwind v4 + impor styles/)
├── vite-env.d.ts                   # Deklarasi tipe Vite & VITE_FIREBASE_* (belum termasuk VITE_FIREBASE_DATABASE_ID)
├── config/
│   └── sidebarMenu.ts              # Definisi menu sidebar, pemetaan URL <-> tab, filter akses berbasis role & permission
├── context/
│   ├── AuthContext.tsx             # React Context state auth, login/logout, helper hasPermission
│   └── ToastContext.tsx            # Global toast notification (maks 3 toast, auto-dismiss)
├── data/
│   ├── initialData.ts              # Seed awal: akun default admin (SHA-256 hash), jadwal default sekolah, sample log awal
│   └── holidayGreetings.ts         # Preset ucapan hari besar / agenda sekolah untuk running text Kiosk
├── types/
│   └── index.ts                    # Seluruh interface & type domain (Role, PermissionKey, Student, Teacher, AttendanceRecord, SchoolSchedule, SystemUser, EarlyCheckoutTicket/Log, DailyAttendanceRecap, AlumniStudent, AcademicYearArchive, TeacherMonthlyMatrix, dll.)
├── styles/
│   ├── theme-tokens.css            # Variabel CSS light/dark theme
│   ├── ui-components.css           # Utility & styling komponen UI umum
│   └── kiosk.css                   # Styling khusus tampilan layar monitor Kiosk
├── lib/
│   ├── firebase.ts                 # Inisialisasi Firebase App, Auth, SecondaryAuth, Firestore (IndexedDB cache), sanitizeForFirestore, testFirestoreConnection
│   ├── storage.ts                  # Monolith utama AttendanceStorage (6.348 baris): sync Firestore <-> localStorage, offline queue, auth/sesi, tap RFID, rekap & rollover
│   ├── permissions.ts              # Daftar PermissionKey, default permission per role (admin, guru_piket, kesiswaan, kiosk), helper hasPermission
│   ├── crypto.ts                   # SHA-256 hashing & verifikasi Web Crypto API untuk password & Kiosk PIN
│   ├── deviceDetector.ts           # Generator UUID perangkat (localStorage) & deteksi browser/OS/device untuk sesi multi-perangkat
│   ├── dateUtils.ts                # Formatting & parsing tanggal/waktu lokal WIB (YYYY-MM-DD, DD-MM-YYYY)
│   ├── duplicateValidator.ts       # Validasi duplikasi NIS, NISN, NIP, RFID UID, dan kemiripan nama lintas siswa/guru
│   ├── exportUtils.ts              # Pairing log MASUK/PULANG & ekspor laporan/template ke Excel (.xlsx) & CSV (~2.555 baris)
│   ├── importParser.ts             # Parser Excel/CSV/teks berdelimiter untuk bulk import siswa & guru
│   ├── imageUtils.ts               # Kompresi & resize foto profil ke Base64 di klien
│   └── audio.ts                    # Synthesizer Web Audio API untuk efek suara tap RFID (sukses, terlambat, error, pulang)
├── services/
│   ├── index.ts                    # Barrel export seluruh service
│   ├── firestoreCore.ts            # Pembungkus Firestore + skeleton resolver multi-tenant (masih passthrough/single-tenant)
│   ├── attendanceService.ts        # Facade layanan presensi yang mendelegasikan ke AttendanceStorage
│   ├── earlyCheckoutService.ts     # Layanan mandiri (tanpa impor storage.ts) untuk tiket & log izin pulang cepat + antrean offline
│   ├── scheduleService.ts          # Evaluasi status operasional real-time (locked, pre_entry, masuk, terlambat, pulang), night lock & override
│   └── offlineSyncService.ts       # Facade inspeksi & pemrosesan antrean offline
└── components/
    ├── AdminDashboard.tsx          # Shell dashboard Admin & navigasi antar tab manajemen/laporan/pengaturan
    ├── GuruPiketDashboard.tsx      # Dashboard operasional harian untuk Guru Piket & Kesiswaan
    ├── KioskMonitor.tsx            # Halaman monitor Kiosk 2 gerbang (desktop & mobile) + integrasi scanner RFID
    ├── LoginPage.tsx               # Halaman login penuh
    ├── LoginModal.tsx              # Modal login cepat
    ├── LogoutConfirmModal.tsx      # Modal konfirmasi logout
    ├── Navbar.tsx                  # Header navigasi atas, status koneksi, tema, profil user
    ├── Sidebar.tsx                 # Navigasi samping dinamis sesuai role & permission
    ├── SchoolLogo.tsx              # Komponen logo sekolah
    ├── UserAvatar.tsx              # Komponen avatar pengguna/siswa/guru
    ├── TablePagination.tsx         # Kontrol paginasi tabel
    ├── ErrorBoundary.tsx           # React ErrorBoundary (tombol reset memanggil localStorage.clear())
    ├── TeacherManagement.tsx       # CRUD master data Guru & PTK
    ├── UserManagement.tsx          # CRUD akun sistem (system_users), permission & manajemen sesi aktif
    ├── AlumniArchiveManagement.tsx # Daftar alumni & riwayat arsip tahun ajaran
    ├── TeacherLeaderboard.tsx      # Papan peringkat kedisiplinan/keterlambatan guru
    ├── TeacherReports.tsx          # Laporan kehadiran & jam kerja guru
    ├── TeacherMonthlyMatrixReport.tsx # Blangko matriks presensi bulanan guru & PTK
    ├── StudentLateRecapReport.tsx  # Rekap siswa terlambat & integrasi tindak lanjut
    ├── StudentMonthlyMatrixReport.tsx # Matriks presensi bulanan siswa
    ├── WeeklyAttendanceBarChart.tsx # Grafik batang kehadiran mingguan (Recharts)
    ├── KioskPinModal.tsx           # Modal verifikasi PIN untuk kunci/buka layar Kiosk
    ├── ManualCheckinModal.tsx      # Modal input presensi manual oleh Guru Piket/Admin
    ├── CardPairingModal.tsx        # Modal pairing/tautkan kartu RFID ke siswa/guru
    ├── LateFollowUpModal.tsx       # Modal pencatatan tindak lanjut siswa terlambat
    ├── DayRolloverModal.tsx        # Modal arsip & reset pergantian hari
    ├── AcademicRolloverModal.tsx   # Modal pratinjau & eksekusi kenaikan kelas / pergantian tahun ajaran
    ├── EarlyCheckoutModal.tsx      # Re-export dari components/modals/EarlyCheckoutModal.tsx
    ├── auth/
    │   └── LoginForm.tsx           # Form input username & password login
    ├── kiosk/
    │   ├── index.ts                # Barrel export komponen kiosk
    │   ├── useRfidScanner.ts       # Hook penangkap input keyboard-wedge RFID reader
    │   ├── AnimatedDigitalClock.tsx # Jam digital real-time Kiosk
    │   ├── KioskDesktopPanel.tsx   # Panel tampilan Kiosk layar lebar/desktop
    │   ├── KioskMobileMonitor.tsx  # Tampilan monitor Kiosk untuk layar kecil/mobile
    │   ├── KioskNightLock.tsx      # Layar kunci malam / kunci scanner manual
    │   ├── KioskRunningText.tsx    # Marquee teks berjalan info/ucapan sekolah
    │   ├── KioskTapPopup.tsx       # Popup feedback visual hasil tap kartu RFID
    │   └── kioskStatusBadge.ts     # Helper status & warna badge fase operasional Kiosk
    ├── modals/
    │   ├── BulkImportModal.tsx     # Modal impor massal siswa (Excel/CSV)
    │   ├── TeacherBulkImportModal.tsx # Modal impor massal guru (Excel/CSV)
    │   ├── EarlyCheckoutModal.tsx  # Modal penerbitan tiket / eksekusi izin pulang cepat
    │   ├── MifareScannerModal.tsx  # Modal pembaca/simulasi UID kartu Mifare
    │   └── OfflineSyncManager.tsx  # Modal inspeksi antrean offline, simulasi offline, & ekspor backup darurat
    ├── reports/
    │   ├── OverviewTab.tsx         # Tab ringkasan statistik harian & grafik
    │   ├── StudentAttendanceRecap.tsx # Rekap kehadiran harian/rentang siswa
    │   ├── StudentLeaderboard.tsx  # Papan peringkat siswa rajin & terlambat
    │   └── EarlyCheckoutPage.tsx   # Halaman manajemen tiket, log, & analitik izin pulang cepat
    ├── settings/
    │   ├── KioskScheduleSettings.tsx   # Pengaturan jadwal masuk/pulang, cooldown, night lock, remote lock
    │   ├── KioskAppearanceSettings.tsx # Pengaturan tampilan Kiosk, running text, profil sekolah
    │   ├── CloudBackupTab.tsx          # Backup & restore JSON database penuh ke/dari Firestore
    │   └── RfidSimulatorTab.tsx        # Simulator tap RFID untuk pengujian
    ├── students/
    │   ├── StudentManagement.tsx   # CRUD master data siswa, filter kelas, pairing kartu
    │   ├── StudentFormModal.tsx    # Form tambah/edit siswa + kompresi foto
    │   └── ClassManagement.tsx     # CRUD daftar kelas (termasuk rename/hapus massal)
    └── ui/
        ├── BaseModal.tsx           # Wrapper modal dasar
        ├── SortableTh.tsx          # Header kolom tabel sortable
        ├── StatusBadge.tsx         # Badge status presensi
        └── ToastContainer.tsx      # Renderer notifikasi toast
```

---

## 3. Daftar Koleksi Firestore, Subkoleksi, dan Key `localStorage` Aktual

### 3.1 Koleksi & Subkoleksi Firestore
Saat ini **seluruh 11 koleksi berada di top-level root Firestore** (belum ada subkoleksi bersarang seperti `schools/{schoolId}/...`).

| # | Nama Koleksi Root | Dokumen Spesifik / Pola ID | Dipakai Di File |
|---|---|---|---|
| 1 | `students` | `{studentId}` | `src/lib/storage.ts` |
| 2 | `teachers` | `{teacherId}` | `src/lib/storage.ts` |
| 3 | `classes` | `{normalizedClassName}` | `src/lib/storage.ts` |
| 4 | `settings` | `school_schedule`, `alumni_data`, `academic_archives`, `connection-test` | `src/lib/storage.ts`, `src/lib/firebase.ts` |
| 5 | `attendance_records` | `att_{YYYY-MM-DD}_{STD\|TCH}_{entityId}_{MASUK\|PULANG}` | `src/lib/storage.ts` |
| 6 | `system_users` | `{uid}` (Firebase Auth UID atau legacy `usr-*`) | `src/lib/storage.ts`, `src/App.tsx`, `src/components/UserManagement.tsx` |
| 7 | `late_followups` | `{studentId}` | `src/lib/storage.ts` |
| 8 | `daily_attendance_recap` | `recap-{YYYY-MM-DD}` | `src/lib/storage.ts` |
| 9 | `teacher_monthly_matrix` | `{YYYY}_{MM}` | `src/lib/storage.ts` |
| 10 | `early_checkout_tickets` | `{ticketId}` | `src/services/earlyCheckoutService.ts` |
| 11 | `early_checkout_logs` | `ecl_{studentId}_{YYYY-MM-DD}` | `src/services/earlyCheckoutService.ts` |

- **Subkoleksi:** **Tidak ada** (`0` subkoleksi aktif saat ini).

### 3.2 Daftar Lengkap Key `localStorage` & `sessionStorage`
- **`sessionStorage`:** Tidak digunakan sama sekali di seluruh codebase (`0` kemunculan).
- **`localStorage`:** Total **31 key** (tidak ada satu pun yang memiliki prefix `schoolId`):

| Kelompok | Key `localStorage` | Lokasi Sumber |
|---|---|---|
| **Master & Operasional (`STORAGE_KEYS` di `src/lib/storage.ts`)** | `rfid_app_students_v1`, `rfid_app_teachers_v1`, `rfid_app_classes_v1`, `rfid_app_schedule_v1`, `rfid_app_attendance_v1`, `rfid_app_system_users_v1`, `rfid_app_late_followups_v1`, `rfid_app_daily_recaps_v1`, `rfid_app_last_active_date_v1`, `rfid_app_alumni_students_v1`, `rfid_app_academic_archives_v1`, `rfid_app_teacher_monthly_matrix_v1` | `src/lib/storage.ts` (L76–L99), `src/components/UserManagement.tsx` (L158) |
| **Kiosk & Tema (`STORAGE_KEYS`)** | `rfid_app_kiosk_pin_v1`, `rfid_app_kiosk_locked_v1`, `rfid_theme_preference_v1` | `src/lib/storage.ts` (L87–L88, L98) |
| **Sesi & Perangkat** | `rfid_current_session_id`, `rfid_current_user_id`, `rfid_app_device_uuid_v1` | `src/lib/storage.ts` (L89–L90), `src/App.tsx`, `src/lib/deviceDetector.ts` (L8–L11) |
| **Cleanup Sesi Legacy** | `rfid_app_current_session_id_v1`, `rfid_app_current_user_id_v1` | `src/lib/storage.ts` (L3035–L3036), `src/App.tsx` (L69–L70, L84–L85, L105–L106) |
| **Offline Queue & Sync (`STORAGE_KEYS`)** | `rfid_app_cloud_sync_v1`, `rfid_offline_pending_queue_v1`, `rfid_offline_sync_logs_v1`, `rfid_simulate_offline_mode_v1`, `rfid_last_sync_time_v1` | `src/lib/storage.ts` (L86, L91–L94) |
| **Early Checkout Service** | `presensi_rfid_early_checkout_tickets`, `presensi_rfid_early_checkout_logs`, `presensi_rfid_pending_early_checkout_tickets`, `presensi_rfid_pending_early_checkout_logs` | `src/services/earlyCheckoutService.ts` (L29–L32 via `resolveStorageKey`) |
| **Tenant Placeholder & HTML Preload** | `active_tenant_id`, `attendance_theme_preference` | `src/services/firestoreCore.ts` (L36), `index.html` (L34) |

---

## 4. Peta Isi `src/lib/storage.ts` (Total 6.348 Baris)

`src/lib/storage.ts` merupakan monolith tunggal (`export class AttendanceStorage`) yang memadukan state lokal, sinkronisasi Firestore, autentikasi, business logic presensi, dan agregasi laporan.

| Domain | Rentang Baris | Konstanta / Fungsi Publik Utama |
|---|---|---|
| **Konstanta, Helper Key, Date & Storage Guard** | L72–L318 | `FirestoreBatchOp`, `STORAGE_KEYS` (L76–L99), `getLocalTodayDateString`, `buildDeterministicAttendanceId`, `getIndonesianDayName`, `isTeacherAttendance`, `isStudentAttendance`, `safeStorageGet`, `safeStorageSet` (pruning 14 hari saat `QuotaExceededError`), `safeStorageRemove`, `BroadcastChannel('rfid_attendance_sync_channel')`, `SESSION_MAX_DURATION_MS`, `MAX_ACTIVE_DEVICES_PER_ACCOUNT`, `DatabaseBackup` |
| **Chunked Batch & Cloud Sync (`onSnapshot` 11 Listener)** | L319–L977 | `commitBatchOperations`, `upsertStudentsBatch`, `upsertTeachersBatch`, `stopCloudSync`, `initCloudSync` (mendaftarkan 11 listener real-time: `students`, `teachers`, `classes`, `settings/school_schedule`, `attendance_records` 7 hari terakhir, `system_users` [full untuk admin / 1 doc untuk non-admin], `late_followups`, `daily_attendance_recap`, `settings/alumni_data`, `settings/academic_archives`, `teacher_monthly_matrix` + event listener `online`/`offline`) |
| **Offline Queue, Background Sync & Cloud Seeders** | L979–L1424 | `getPendingSyncQueue`, `savePendingSyncQueue`, `addToSyncQueue`, `removeFromSyncQueue`, `clearSyncQueue`, `getSimulateOffline`, `setSimulateOffline`, `isNetworkOnline`, `getLastSyncTime`, `setLastSyncTime`, `getSyncSummary`, `processOfflineSyncQueue`, `exportOfflineBackupJson`, `exportOfflinePendingCsv`, plus private seeders (`seedSystemUsersToCloud`, `seedStudentsToCloud`, `seedTeachersToCloud`, `seedClassesToCloud`, `seedAttendanceToCloud`, `syncScheduleToCloud`) |
| **Master Data Siswa, Guru, RFID & Kelas** | L1425–L2355 | **Siswa:** `getStudents`, `saveStudents`, `addStudent`, `updateStudent` (cascade ke log presensi), `deleteStudent`, `bulkDeleteStudents`, `clearAllStudents`. **Guru:** `getTeachers`, `saveTeachers`, `addTeacher`, `updateTeacher`, `deleteTeacher`, `bulkDeleteTeachers`, `clearAllTeachers`. **UID Check:** `isRfidUidTaken`. **Kelas:** `getClasses`, `saveClasses`, `addClass`, `addClasses`, `updateClass`/`renameClass`, `deleteClass`, `bulkDeleteClasses` |
| **Auth, `system_users` & Session Management** | L2356–L3076 | `getSystemUsers`, `saveSystemUsers`, `addSystemUser` (via `getSecondaryAuth`), `updateSystemUser`, `resetUserPasswordWithAdminCheck`, `deleteSystemUser`, `toggleUserStatus`, `authenticateUser` (Firebase Auth + fetch `system_users/{uid}` + aturan 2 perangkat/1 jam untuk staf & sesi permanen untuk `kiosk`), `getCurrentSessionId`, `getCurrentUserId`, `getActiveAuthUser`, `validateActiveSession`, `touchSessionActivity`, `recordUserLogin`, `logoutCurrentUser`, `revokeUserSession`, `getUserActiveSessions` |
| **Tindak Lanjut Keterlambatan (`late_followups`)** | L3077–L3175 | `getLateFollowUps`, `getLateFollowUpForStudent`, `setLateFollowUp`, `deleteLateFollowUp` |
| **Jadwal Sekolah & Device Auth (Deprecated)** | L3176–L3249 | `normalizeSchedule` *(hardcode fallback `"SMK EKONOMIKA DEPOK"`)*, `getSchedule`, `saveSchedule`, serta stub deprecated `isDeviceVerifiedToday`, `verifyDevicePin`, `deauthorizeDevice`, `getDeviceVerificationInfo` |
| **Log Presensi, Historical Fetch, Day Rollover & Event Bus** | L3250–L3833 | `fetchAttendanceByDateRange` (on-demand query >7 hari), `getAttendanceRecords`, `isStudentAttendance`, `isTeacherAttendance`, `getStudentAttendanceRecords`, `getTeacherAttendanceRecords`, `saveAttendanceRecords`, `clearAllAttendanceData`/`deleteAttendanceRecordByIds`/`cleanOrphanAttendanceRecords` *(dinonaktifkan/immutable)*, `autoHealAttendanceRecords`, `getTodayDate`, `checkAndProcessDayRollover`, `triggerManualArchiveAndReset`, `saveDailyRecapSnapshot`, `getDailyRecaps`, `getDailyRecapByDate`, `resetTodayAttendance` *(dinonaktifkan)*, `subscribeToSync`, `onSyncEvent`, `getTeacherSalutation`, `formatTeacherNameWithTitle` |
| **Mesin Tap RFID, Pulang Cepat & Override Manual** | L3834–L4515 | `processRfidTap` (guard lock, cooldown, alur MASUK/PULANG guru & siswa, ID deterministik, auto-sync matriks guru), `recordEarlyCheckout` / `processEarlyCheckout` (menulis ke `attendance_records` + memanggil `createEarlyCheckoutLog`), `createManualAttendance` |
| **Backup/Restore, Statistik Harian & Kiosk Lock/PIN** | L4516–L4902 | `generateBackupData`, `downloadBackupFile`, `restoreBackupData`, `getStatsToday`, `getTeacherStatsToday`, `getArrivalRankingToday`, **Kiosk Lock/PIN:** `getKioskPin`, `setKioskPin` (hash SHA-256 + `deleteField` plaintext), `isKioskLocked`, `setKioskLocked`, `updateKioskLockStatus`, `verifyKioskPinAsync`, `verifyKioskPin` |
| **Laporan, Leaderboard, Rollover Tahun Ajaran, Matriks Guru & Tema** | L4903–L6348 | `getStudentLateRankings`, `getStudentEarlyRankings`, `getTeacherLateRankings`, `getTeacherEarlyRankings`, `getTeacherWorkAnalytics`, `getTeacherDailyHistory`, **Alumni & Academic Rollover:** `getAlumniStudents`, `saveAlumniStudents`, `addAlumniStudent`, `deleteAlumniStudent`, `getAcademicYearArchives`, `saveAcademicYearArchives`, `promoteClassName`, `previewAcademicRollover`, `executeAcademicYearRollover`, **Matriks Bulanan Guru:** `calculateTeacherMonthlyMatrix`, `getTeacherMonthlyMatrix`, `saveTeacherMonthlyMatrix`, `syncTeacherMonthlyMatrix`, **Tema:** `getTheme`, `setTheme` + standalone exports `getTeacherSalutation`, `formatTeacherNameWithTitle` |

---

## 5. Daftar Sisa Artefak AI Studio yang Ditemukan

| Artefak | Lokasi | Kondisi Aktual |
|---|---|---|
| **Express static server duplikat** | `server.ts` & `server.js` | Identik 100% (41 baris); server Express untuk Cloud Run (`/healthz`, `/_healthz`, serve `dist/`). Tidak diperlukan jika deploy murni ke Firebase Hosting / Vercel. |
| **Script `start` & dependency server/AI** | `package.json` (L10, L15, L21, L40) | `"start": "node server.ts"`, `"@google/genai": "^2.4.0"` *(tidak pernah diimpor di mana pun)*, `"express": "^4.21.2"`, `"@types/express": "^4.17.21"`, `"dotenv": "^17.2.3"`. |
| **Konfigurasi Firebase AI Studio** | `firebase-applet-config.json` & `firebase.json` | Menyimpan `projectId: "imagined-chiller-9q6d2"` dan named database `"ai-studio-absensirfidstude-54d7ba9c-d3d4-40c4-98b8-df8aaf65150b"`. Diimpor langsung di `src/lib/firebase.ts:60`. |
| **Blueprint & Metadata AI Studio** | `firebase-blueprint.json`, `metadata.json` | `firebase-blueprint.json` sudah tidak sinkron (belum memuat `late_followups` dan `early_checkout_logs`); `metadata.json` mencantumkan `"MAJOR_CAPABILITY_SERVER_SIDE_GEMINI_API"`. |
| **Referensi `GEMINI_API_KEY`** | `.env` (L8), `README.md` (L18) | Variabel `GEMINI_API_KEY` ada di `.env` dan panduan `README.md`, tetapi **0 referensi** di `vite.config.ts`, `src/`, maupun `server.*`. |
| **Konfigurasi HMR AI Studio** | `vite.config.ts` (L15–L19) | Menyimpan komentar dan guard `process.env.DISABLE_HMR` bawaan AI Studio. |
| **Folder artefak & aset AI Studio** | `.aistudio/`, `public/assets/aistudio/` | Berisi rencana implementasi lama AI Studio dan 4 gambar PNG (`image_*.png`). |

---

## 6. Titik Rawan Sebelum Refactor Multi-Tenant (Opsi A)

### 6.1 File di Luar `src/lib/storage.ts` yang Mengakses Firestore / Web Storage Langsung

| File | Akses Langsung | Baris | Dampak Multi-Tenant |
|---|---|---|---|
| `src/App.tsx` | `doc(db, 'system_users', uid)` + `localStorage.removeItem(...)` (4 key sesi) | L69–72, L84–87, L105–108, L139 | Lookup profil user di root `system_users` (bisa tetap global sebagai direktori pemetaan `uid -> schoolId` pada Opsi A, tetapi penghapusan key sesi lokal masih global/hardcoded). |
| `src/components/UserManagement.tsx` | `collection(db, 'system_users')` + `localStorage.setItem('rfid_app_system_users_v1', ...)` | L150, L158 | **Kritis:** Membuka listener `onSnapshot` langsung ke seluruh koleksi `system_users` tanpa filter `schoolId` dan menimpa cache lokal — admin 1 sekolah akan melihat & memodifikasi akun 4 sekolah lain! |
| `src/services/earlyCheckoutService.ts` | `doc(db, ...)` & `collection(db, ...)` untuk `early_checkout_tickets` & `early_checkout_logs` + 4 key `localStorage` | L44, L56, L86, L167, L182, L303, L309, L351, L396, L437, L501, L516, L527, L542, L628, L658, L721 | Sudah memakai `resolveCollectionPath`/`resolveDocPath`/`resolveStorageKey`, tetapi helper di `firestoreCore.ts` masih **passthrough tanpa `schoolId`**. |
| `src/services/firestoreCore.ts` | `localStorage.getItem('active_tenant_id')` | L29, L36, L50–74 | `resolveCollectionPath` & `resolveStorageKey` belum benar-benar menyisipkan `schoolId`/`tenantId` ke path Firestore maupun namespace `localStorage`. |
| `src/lib/firebase.ts` | `doc(db, 'settings', 'connection-test')` | L227 | Ping koneksi ke dokumen root `settings/connection-test`; perlu disesuaikan jika koleksi `settings` dipindah ke bawah `schools/{schoolId}/settings` atau rules dikunci. |
| `src/lib/deviceDetector.ts` | `localStorage.getItem/setItem('rfid_app_device_uuid_v1')` | L8, L11 | UUID perangkat bersifat device-level (aman dibagikan lintas tenant, namun perlu disadari saat reset lokal). |
| `src/components/ErrorBoundary.tsx` | `localStorage.clear()` | L65 | Menghapus seluruh `localStorage` termasuk antrean offline & konfigurasi tenant lain di browser yang sama. |
| `index.html` | `localStorage.getItem('attendance_theme_preference')` + polyfill `window.localStorage` | L20–21, L34, L41 | Key tema di `index.html` (`attendance_theme_preference`) berbeda dari key tema di `storage.ts` (`rfid_theme_preference_v1`). |

### 6.2 Status Keamanan `firestore.rules` Saat Ini
**SANGAT TERBUKA DAN BELUM MULTI-TENANT:**
- Seluruh 11 koleksi di `firestore.rules` (L16–L90) menggunakan `allow read: if true;` dan `allow create, update: if isValidId(...);` (sebagian besar juga `allow delete: if true;`, kecuali 4 koleksi immutable yang `allow delete: if false;`).
- **Tidak ada** pengecekan `request.auth != null` di satu pun rule.
- **Tidak ada** validasi role (`admin`, `guru_piket`, `kesiswaan`, `kiosk`) maupun kepemilikan `schoolId` / tenant isolation.
- Siapa pun yang mengetahui `projectId` / `apiKey` (yang terekspos di bundle klien) dapat membaca seluruh `system_users`, data siswa/guru, mengubah `settings/school_schedule`, atau menghapus master data tanpa login.

### 6.3 Titik Rawan Tambahan di `storage.ts` & `firebase.ts`
- **Hardcoded domain auth (`src/lib/firebase.ts:24`):** `INTERNAL_AUTH_DOMAIN = 'presensi.ekonomika.local'` menyebabkan username seperti `admin`, `piket1`, atau `kiosk` **bentrok lintas 5 sekolah** di Firebase Auth jika tidak diberi namespace sekolah (mis. `<username>.<schoolSlug>@...` atau login email unik).
- **Hardcoded identitas sekolah (`src/lib/storage.ts`):** `"SMK EKONOMIKA DEPOK"` masih di-hardcode di `normalizeSchedule` (L3183), `generateBackupData` (L4528), dan nama file backup (L4553).
- **Campuran `safeStorage*` vs `localStorage.*` langsung di `storage.ts`:** Banyak method di `storage.ts` masih memanggil `localStorage.getItem/setItem` langsung tanpa namespace `schoolId`, sehingga berpindah akun antar sekolah pada browser yang sama akan mencampur cache lokal dan antrean offline (`rfid_offline_pending_queue_v1`).
- **Perhatian khusus pada `executeAcademicYearRollover` (L6081):** Memanggil `saveAttendanceRecords([])` yang hanya mengosongkan cache lokal, sementara `onSnapshot` 7 hari terakhir akan menarik ulang data cloud jika tidak dibatasi per tahun ajaran / tenant.

---

## 7. Ringkasan Urutan Risiko Tertinggi Sebelum Migrasi ke 5 Unit Sekolah

1. **[KRITIS — Keamanan & Isolasi Data] `firestore.rules` Terbuka Total Tanpa Auth & Tanpa `schoolId`:**  
   Semua koleksi dapat dibaca/ditulis secara anonim dan bercampur di root. **Wajib** mengunci `request.auth != null`, menerapkan struktur isolasi `schools/{schoolId}/...` (atau klaim/dokumen `schoolId`), dan membatasi akses tulis berbasis role sebelum 1 pun sekolah tambahan masuk.
2. **[KRITIS — Kebocoran Lintas Tenant] Query & Listener Global Tanpa Scoping `schoolId`:**  
   Seluruh 11 `onSnapshot` di `src/lib/storage.ts`, listener langsung `collection(db, 'system_users')` di `src/components/UserManagement.tsx`, dan path passthrough di `src/services/firestoreCore.ts` + `earlyCheckoutService.ts` akan membuat data 5 sekolah saling timpa dan saling terlihat secara real-time.
3. **[KRITIS — Tabrakan Identitas Auth] Domain Username Tunggal (`presensi.ekonomika.local`):**  
   Firebase Auth berbagi 1 pool akun untuk 1 project. Tanpa prefix/suffix unit sekolah pada email auth (atau penggunaan email asli), 5 sekolah tidak bisa sama-sama memakai username generik seperti `admin` atau `kiosk`.
4. **[TINGGI — Kontaminasi Cache Lokal & Antrean Offline] Key `localStorage` & `BroadcastChannel` Tanpa Namespace `schoolId`:**  
   Semua 31 key `localStorage` dan channel `rfid_attendance_sync_channel` belum diprefiks `schoolId`. Jika satu PC/browser dipakai admin yayasan untuk berpindah antar unit sekolah, cache siswa/guru dan `rfid_offline_pending_queue_v1` bisa terkirim ke sekolah yang salah.
5. **[TINGGI — Drift Konfigurasi Firebase & Named Database]:**  
   `src/lib/firebase.ts` masih mengimpor `firebase-applet-config.json` (project AI Studio) sebagai fallback, `firebase.json` menunjuk ke named database AI Studio, sedangkan `firestoreDatabaseId` hanya membaca `VITE_FIREBASE_DATABASE_ID`. Salah konfigurasi env saat deploy bisa diam-diam mengarahkan produksi ke database AI Studio atau `(default)` yang berbeda.
6. **[MENENGAH — Monolith `src/lib/storage.ts` (6.348 Baris) & Duplikasi Jalur Akses]:**  
   Modifikasi path koleksi dan key `localStorage` tersebar di ratusan titik pada `storage.ts` plus beberapa komponen (`UserManagement.tsx`, `App.tsx`, `earlyCheckoutService.ts`). Refactor langsung tanpa memusatkan path resolver (mengaktifkan `firestoreCore.ts` untuk seluruh entitas) sangat rentan menyisakan 1–2 operasi yang masih menulis ke koleksi root lama.
7. **[RENDAH — Sisa Artefak AI Studio & Hardcoded Branding]:**  
   Keberadaan `server.ts`/`server.js`, `@google/genai`, `express`, `GEMINI_API_KEY` di `.env`, `firebase-blueprint.json` yang usang, serta string `"SMK EKONOMIKA DEPOK"` yang di-hardcode di `storage.ts` perlu dibersihkan agar tidak membingungkan tim dan tidak memunculkan nama sekolah yang salah pada 4 unit sekolah lainnya.
