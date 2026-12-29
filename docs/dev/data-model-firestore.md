# Model Data: Cloud Firestore & localStorage

Dokumen ini merangkum seluruh koleksi Cloud Firestore dan key `localStorage` yang digunakan aplikasi saat ini beserta aturan integritas datanya.

---

## 1. Daftar 14 Koleksi Cloud Firestore

Seluruh koleksi saat ini berada di root Firestore dan dijaga ketat oleh `firestore.rules` (default deny-all + validator schema).

| # | Koleksi | Pola Document ID | Sifat Integritas | Akses Utama |
| :--- | :--- | :--- | :--- | :--- |
| 1 | `students` | `{studentId}` | Mutable (CRUD) | `storage.ts` |
| 2 | `teachers` | `{teacherId}` | Mutable (CRUD) | `storage.ts` |
| 3 | `classes` | `{normalizedClassName}` | Mutable (CRUD) | `storage.ts` |
| 4 | `settings` | `school_schedule`, `school_print_assets` *(private staff-only)*, `alumni_data`, `academic_archives`, `connection-test` | Konfigurasi & arsip | `storage.ts`, `schoolProfileService.ts`, `firebase.ts` |
| 5 | `attendance_records` | `att_{YYYY-MM-DD}_{STD\|TCH}_{entityId}_{MASUK\|PULANG}` | **Append-Only (`delete: false`)** | `storage.ts` |
| 6 | `system_users` | `{uid}` (Firebase Auth UID) | Staff/Admin only | `storage.ts`, `App.tsx`, `UserManagement.tsx` |
| 7 | `late_followups` | `{studentId}` | Staff only | `storage.ts` |
| 8 | `daily_attendance_recap` | `recap-{YYYY-MM-DD}` | **Immutable (`delete: false`)** | `storage.ts` |
| 9 | `teacher_monthly_matrix` | `{YYYY}_{MM}` | **Immutable (`delete: false`)** | `storage.ts` |
| 10 | `early_checkout_tickets` | `{ticketId}` | Lifecycle (`active` -> `used`/`expired`) | `earlyCheckoutService.ts` |
| 11 | `early_checkout_logs` | `ecl_{studentId}_{YYYY-MM-DD}` | **Append-Only (`delete: false`)** | `earlyCheckoutService.ts` |
| 12 | `kiosk_remote_control` | `active` | Admin write, Kiosk listen | `kioskRemoteService.ts` |
| 13 | `kiosk_heartbeats` | `{deviceId}` | Kiosk upsert, Staff read | `kioskRemoteService.ts` |
| 14 | `parent_status` | `{lookupHash}` (SHA-256 `NISN\|birthDate`) | `get: true`, **`list: false`** | `parentStatusService.ts` |

### Aturan Kritis Model Data
- **ID Deterministik Presensi:** `att_{YYYY-MM-DD}_{STD|TCH}_{entityId}_{MASUK|PULANG}` mencegah duplikasi data saat tap berulang atau saat sinkronisasi antrean offline diputar ulang (*idempotent*).
- **Zona Waktu WIB:** Seluruh field tanggal (`YYYY-MM-DD`) wajib dibuat melalui helper di `src/lib/dateUtils.ts` (`formatLocalYYYYMMDD`), bukan UTC.
- **Koleksi Permanen:** Jangan pernah menulis kode yang memanggil `deleteDoc` pada `attendance_records`, `early_checkout_logs`, `daily_attendance_recap`, atau `teacher_monthly_matrix`.
- **Privasi Aset Cetak:** Kop surat, tanda tangan digital, dan stempel disimpan di `settings/school_print_assets` (terpisah dari `school_schedule` yang dibaca Kiosk publik) agar aset resmi sekolah hanya dapat dibaca oleh staf terautentikasi.

---

## 2. Daftar Key `localStorage` (31 Key)

Aplikasi tidak menggunakan `sessionStorage`. Seluruh cache lokal disimpan di `localStorage`:

| Kelompok | Daftar Key | Sumber |
| :--- | :--- | :--- |
| **Master & Operasional (12)** | `rfid_app_students_v1`, `rfid_app_teachers_v1`, `rfid_app_classes_v1`, `rfid_app_schedule_v1`, `rfid_app_attendance_v1`, `rfid_app_system_users_v1`, `rfid_app_late_followups_v1`, `rfid_app_daily_recaps_v1`, `rfid_app_last_active_date_v1`, `rfid_app_alumni_students_v1`, `rfid_app_academic_archives_v1`, `rfid_app_teacher_monthly_matrix_v1` | `src/lib/storage.ts` |
| **Kiosk & Tema (3)** | `rfid_app_kiosk_pin_v1`, `rfid_app_kiosk_locked_v1`, `rfid_theme_preference_v1` | `src/lib/storage.ts` |
| **Sesi & Perangkat (3)** | `rfid_current_session_id`, `rfid_current_user_id`, `rfid_app_device_uuid_v1` | `storage.ts`, `App.tsx`, `deviceDetector.ts` |
| **Cleanup Legacy (2)** | `rfid_app_current_session_id_v1`, `rfid_app_current_user_id_v1` | `storage.ts`, `App.tsx` |
| **Offline Queue & Sync (5)** | `rfid_app_cloud_sync_v1`, `rfid_offline_pending_queue_v1`, `rfid_offline_sync_logs_v1`, `rfid_simulate_offline_mode_v1`, `rfid_last_sync_time_v1` | `src/lib/storage.ts` |
| **Early Checkout (4)** | `presensi_rfid_early_checkout_tickets`, `presensi_rfid_early_checkout_logs`, `presensi_rfid_pending_early_checkout_tickets`, `presensi_rfid_pending_early_checkout_logs` | `earlyCheckoutService.ts` |
| **Lainnya (2)** | `active_tenant_id`, `attendance_theme_preference` | `firestoreCore.ts`, `index.html` |

> **Catatan Developer:** `safeStorageSet` di `src/lib/storage.ts` memiliki mekanisme pemangkasan otomatis (*pruning* 14 hari) ketika `QuotaExceededError` terjadi. Untuk fitur baru, bungkus key `localStorage` melalui `resolveStorageKey` di `src/services/firestoreCore.ts` agar siap menghadapi namespace multi-tenant.
