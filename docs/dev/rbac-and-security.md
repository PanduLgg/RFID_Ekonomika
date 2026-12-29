# RBAC, Manajemen Sesi & Keamanan

Dokumen ini menjelaskan mekanisme autentikasi, 22 izin granular (`PermissionKey`), kontrol sesi multi-perangkat, serta privasi Portal Orang Tua.

---

## 1. Role & Evaluasi Izin (`src/lib/permissions.ts`)

Sistem mengenal 4 role terautentikasi: `admin`, `guru_piket`, `kesiswaan`, dan `kiosk`.
Fungsi terpusat `hasPermission(user, permissionKey)` menerapkan urutan evaluasi:
1. Jika `user.role === 'admin' || user.role === 'super_admin'`, selalu mengembalikan `true`.
2. Jika dokumen user memiliki array `permissions` (atau legacy `allowedFeatures`), evaluasi menggunakan array tersebut.
3. Jika array izin kosong/belum ada, fallback ke `DEFAULT_ROLE_PERMISSIONS[role]`.
4. Mendukung pemetaan kode izin legacy melalui `LEGACY_PERMISSION_MAP`.

---

## 2. Daftar Lengkap 22 `PermissionKey`

### A. Dashboard & Operasional (7)
| `PermissionKey` | Default `admin` | Default `guru_piket` | Default `kesiswaan` |
| :--- | :---: | :---: | :---: |
| `view_overview` | Ya | Ya | Ya |
| `view_leaderboard` | Ya | Ya | Ya |
| `view_teacher_leaderboard` | Ya | Ya | Tidak |
| `manual_checkin` | Ya | Ya | Ya |
| `followup_actions` | Ya | Tidak | Ya |
| `access_kiosk` | Ya | Ya | Ya |
| `manage_early_checkout` | Ya | Ya | Ya |

### B. Data Master (5)
| `PermissionKey` | Default `admin` | Default `guru_piket` | Default `kesiswaan` |
| :--- | :---: | :---: | :---: |
| `manage_school_profile` | Ya | Tidak | Ya* |
| `manage_students` | Ya | Tidak | Ya |
| `manage_teachers` | Ya | Tidak | Tidak |
| `manage_classes` | Ya | Tidak | Tidak |
| `manage_alumni` | Ya | Tidak | Tidak |

### C. Laporan & Rekap (5)
| `PermissionKey` | Default `admin` | Default `guru_piket` | Default `kesiswaan` |
| :--- | :---: | :---: | :---: |
| `view_reports` | Ya | Ya | Ya |
| `view_monthly_matrix` | Ya | Ya | Ya |
| `view_late_reports` | Ya | Ya | Ya |
| `view_teacher_reports` | Ya | Ya | Tidak |
| `view_teacher_monthly_matrix` | Ya | Ya | Ya |

### D. Pengaturan & Keamanan (5)
| `PermissionKey` | Default `admin` | Default `guru_piket` | Default `kesiswaan` |
| :--- | :---: | :---: | :---: |
| `manage_schedule` | Ya | Tidak | Tidak |
| `manage_announcements` | Ya | Tidak | Tidak |
| `test_simulator` | Ya | Tidak | Tidak |
| `manage_backup` | Ya | Tidak | Tidak |
| `manage_users` | Ya | Tidak | Tidak |

*\*Catatan Sinkronisasi Kode Aktual:*
- `DEFAULT_ROLE_PERMISSIONS.kesiswaan` mencantumkan `manage_school_profile`, tetapi item `school_profile` di `src/config/sidebarMenu.ts` membatasi `allowedRoles: ['admin']` sehingga menu tersebut tersembunyi bagi `kesiswaan`.
- Perubahan pada salah satu file (`permissions.ts` vs `sidebarMenu.ts`) harus selalu menyinkronkan keduanya dan memperbarui `src/lib/permissions.test.ts`.

---

## 3. Autentikasi & Pembatasan Sesi 2 Perangkat

- **Konversi Username -> Email Internal:** `usernameToAuthEmail()` di `src/lib/firebase.ts` memetakan `username` menjadi `<username>@presensi.ekonomika.local`.
- **Secondary Auth untuk Pembuatan Akun:** `getSecondaryAuth()` membuat instance Firebase App terpisah (`SecondaryUserCreator`) agar Admin dapat membuat akun baru tanpa kehilangan sesi login Admin yang sedang aktif.
- **Batas Sesi Staf:** `MAX_ACTIVE_DEVICES_PER_ACCOUNT = 2` dengan masa aktif sesi (`SESSION_MAX_DURATION_MS = 1 jam` idle). `src/App.tsx` mendengarkan dokumen `system_users/{uid}` secara *real-time* dan otomatis melakukan logout jika `sessionId` lokal tidak lagi ada di `activeSessions` atau status akun dinonaktifkan.
- **Pengecualian Role `kiosk`:** Sesi `kiosk` bersifat permanen dan tidak terkena batas 2 perangkat.

---

## 4. Keamanan Portal Orang Tua & Kiosk PIN

- **Portal Orang Tua (`parentStatusService.ts`):**
  - Mencocokkan anak dengan hash SHA-256 (`NISN|birthDate`) untuk membaca **1 dokumen spesifik** `parent_status/{lookupHash}`.
  - Pada `firestore.rules`, `parent_status` hanya mengizinkan `allow get: if true;` dan **melarang `allow list: if false;`** sehingga tidak ada pihak luar yang dapat melakukan enumerasi daftar siswa.
- **Kiosk PIN (`crypto.ts`):**
  - PIN Kiosk disimpan sebagai hash SHA-256 (bukan plaintext) dan diverifikasi secara asinkron via Web Crypto API (`verifyKioskPinAsync`).
