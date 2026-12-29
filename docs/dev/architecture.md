# Arsitektur Aplikasi (Multi-Developer Reference)

Dokumen ini memetakan arsitektur aktual **RFID Ekonomika** sehingga setiap developer memahami batas modul, aliran data, dan pola komunikasi antar-lapisan.

---

## 1. Gambaran Besar Sistem

Aplikasi adalah **Single Page Application (SPA)** berbasis **React 19 + TypeScript 5.8 + Vite 6 + Tailwind CSS v4** yang berkomunikasi langsung dengan **Firebase v12 (Auth & Cloud Firestore)** tanpa custom backend server. Keamanan akses data ditegakkan di sisi server oleh `firestore.rules`.

```mermaid
flowchart LR
    UI["React UI (Dashboard & Kiosk)"] --> Context["Context (Auth, Toast, Confirm)"]
    UI --> Services["src/services/* (Modular Domain Services)"]
    UI --> Storage["src/lib/storage.ts (AttendanceStorage)"]
    Services --> Core["src/services/firestoreCore.ts"]
    Storage --> Local["localStorage + BroadcastChannel"]
    Storage --> Firestore["Cloud Firestore (IndexedDB Cache)"]
    Core --> Firestore
    Firestore --> Rules["firestore.rules (RBAC & Immutability)"]
```

---

## 2. Struktur Folder `src/` Aktual

```text
src/
├── main.tsx                    # Entry point React (BrowserRouter + App)
├── App.tsx                     # Root routing, listener Firebase Auth, enforce sesi 2 perangkat, global RFID listener
├── config/
│   └── sidebarMenu.ts          # Single source of truth menu sidebar, path <-> tab, filter RBAC
├── context/                    # AuthContext, ToastContext, ConfirmContext
├── hooks/                      # useActionLock (anti double-submit), useChartTheme
├── data/                       # initialData.ts (seed lokal), holidayGreetings.ts
├── types/index.ts              # Seluruh kontrak tipe TypeScript domain
├── styles/                     # theme-tokens.css, ui-components.css, kiosk.css
├── lib/                        # Utilitas inti & monolith storage
│   ├── firebase.ts             # Init Firebase App, Auth, SecondaryAuth, Firestore persistentLocalCache
│   ├── storage.ts              # Monolith AttendanceStorage (~6.300 baris): 11 onSnapshot, offline queue, auth, tap RFID
│   ├── permissions.ts          # 22 PermissionKey, DEFAULT_ROLE_PERMISSIONS, hasPermission, ROUTE/TAB_PERMISSION_MAP
│   ├── dateUtils.ts            # Utilitas tanggal/waktu lokal WIB
│   ├── crypto.ts               # SHA-256 hashing Web Crypto API
│   ├── duplicateValidator.ts   # Validasi duplikasi NIS, NISN, NIP, RFID UID
│   ├── exportUtils.ts          # Pairing MASUK/PULANG & ekspor Excel/CSV
│   ├── importParser.ts         # Parser impor massal Excel/CSV
│   ├── audio.ts                # Web Audio API feedback Kiosk
│   ├── deviceDetector.ts       # UUID perangkat & info browser/OS
│   ├── imageUtils.ts           # Kompresi foto profil klien
│   ├── overlayStack.ts         # Manajemen tumpukan modal/overlay
│   └── schoolStatsUtils.ts     # Agregasi statistik profil sekolah
├── services/                   # Layanan domain modular (WAJIB untuk fitur baru)
│   ├── firestoreCore.ts        # Pembungkus Firestore & resolver path/key multi-tenant
│   ├── attendanceService.ts    # Facade presensi
│   ├── earlyCheckoutService.ts # Layanan mandiri tiket & log izin pulang awal
│   ├── kioskRemoteService.ts   # Heartbeat & kontrol remote PC Kiosk
│   ├── offlineSyncService.ts   # Inspeksi & pemrosesan antrean offline
│   ├── parentStatusService.ts  # Indeks & lookup SHA-256 Portal Orang Tua
│   ├── scheduleService.ts      # Evaluasi 5 fase jadwal, Night Lock & override
│   └── schoolProfileService.ts # Identitas sekolah & aset cetak privat (kop, TTD, stempel)
└── components/
    ├── auth/                   # LoginPage, LoginForm, LoginModal, LogoutConfirmModal
    ├── dashboard/              # AdminDashboard, GuruPiketDashboard
    ├── kiosk/                  # KioskMonitor, KioskDesktopPanel, KioskMobileMonitor, mobile/*, modules/*, useRfidScanner
    ├── layout/                 # DashboardShell, Navbar, Sidebar, SchoolLogo, UserAvatar
    ├── management/             # TeacherManagement, UserManagement, AlumniArchiveManagement
    ├── modals/                 # ManualCheckin, CardPairing, MifareScanner, BulkImport, AcademicRollover, DayRollover, OfflineSyncManager, dll.
    ├── reports/                # OverviewTab, StudentAttendanceRecap, StudentLeaderboard, EarlyCheckoutPage, matriks & rekap guru/siswa
    ├── settings/               # KioskScheduleSettings, KioskAppearanceSettings, SchoolProfilePage, profile-charts/*, CloudBackupTab, RfidSimulatorTab
    ├── students/               # StudentManagement, StudentFormModal, ClassManagement
    └── ui/                     # BaseModal, SortableTh, StatusBadge, TablePagination, ToastContainer, ErrorBoundary
```

---

## 3. State Management & Aliran Sinkronisasi

1. **Firestore Persistent Cache:** `src/lib/firebase.ts` mengaktifkan `persistentLocalCache` dengan `persistentMultipleTabManager()` (IndexedDB) agar data tetap dapat dibaca antar-tab saat koneksi tidak stabil.
2. **Pub-Sub Lokal & Real-Time:** `AttendanceStorage.initCloudSync()` memasang **11 listener `onSnapshot`**, menyalin hasilnya ke `localStorage`, lalu memancarkan event sinkronisasi (`AttendanceStorage.subscribeToSync` / `window` event `rfid_storage_sync` & `BroadcastChannel('rfid_attendance_sync_channel')`).
3. **Antrean Offline (*Offline Queue*):** Saat offline (atau simulasi offline aktif), operasi tulis disimpan ke `rfid_offline_pending_queue_v1` dan diproses ulang otomatis saat event `online` aktif atau lewat `OfflineSyncManager`.
4. **Pemisahan Tanggung Jawab untuk Multi-Developer:**
   - **Hindari menambah method baru di `src/lib/storage.ts`** karena file ini besar dan rawan konflik merge.
   - Buat/kembangkan service mandiri di `src/services/` (mengikuti pola `earlyCheckoutService.ts`, `kioskRemoteService.ts`, `parentStatusService.ts`, `schoolProfileService.ts`) dan gunakan helper dari `firestoreCore.ts`.

---

## 4. Arsitektur Kiosk & Global RFID Listener

- `src/App.tsx` memasang listener keyboard global untuk menangkap input cepat *keyboard-wedge* RFID reader. Jika kartu di-tap saat staf berada di rute lain (dan tidak sedang mengetik di input/modal), aplikasi otomatis berpindah ke `/kiosk`.
- `KioskMonitor.tsx` memisahkan tampilan berdasarkan breakpoint `1024px`:
  - `>= 1024px` -> `KioskDesktopPanel` (terminal scan gerbang).
  - `< 1024px` -> `KioskMobileMonitor` yang memilih komponen sesuai role (`ParentMobileKiosk`, `AdminMobileKiosk`, `PiketMobileKiosk`, `KesiswaanMobileKiosk`).

---

## 5. Catatan Kesiapan Multi-Tenant

Proyek ini sedang dipersiapkan menuju arsitektur multi-tenant (Opsi A - isolasi `/schools/{schoolId}/...`). Rincian titik rawan dan langkah migrasi didokumentasikan secara mendalam pada [architec.md](../../architec.md).
