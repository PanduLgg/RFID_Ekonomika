# Panduan Mengembangkan & Menambah Fitur Baru

Dokumen ini berisi "resep" langkah demi langkah bagi developer untuk menambah menu, permission, layanan domain, atau fitur baru tanpa melanggar konvensi proyek.

---

## 1. Menambah Menu & Halaman Dashboard Baru

Setiap menu Dashboard terhubung di **4 titik wajib** agar navigasi, guard rute, dan RBAC tetap sinkron:

1. **Tambahkan `PermissionKey`** *(jika butuh izin baru)*:
   - Tambah union type di `src/types/index.ts`.
   - Daftarkan definisi + kategori di `ALL_PERMISSIONS`, masukkan ke `DEFAULT_ROLE_PERMISSIONS`, `ROUTE_PERMISSION_MAP`, dan `TAB_PERMISSION_MAP` di `src/lib/permissions.ts`.
2. **Daftarkan di `src/config/sidebarMenu.ts`**:
   - Tambahkan entri pada `SIDEBAR_MENU_ITEMS` (`id`, `label`, `subtitle`, `path`, `icon`, `section`, `requiredPermission`, `allowedRoles`).
   - Pastikan `getTabFromPath()` dan `getPathFromTab()` mengenali rute baru tersebut.
3. **Daftarkan Route di `src/App.tsx`**:
   - Tambahkan `<Route path="/rute-baru" ... />` pada daftar rute Dashboard terproteksi.
4. **Render Komponen di `AdminDashboard.tsx` (dan `GuruPiketDashboard.tsx` jika relevan)**:
   - Hubungkan `activeTab === 'id_tab_baru'` dengan komponen halaman yang diletakkan di subfolder domain yang sesuai (`src/components/reports/`, `settings/`, `management/`, dll.).
5. **Perbarui Test & Dokumentasi**:
   - Tambahkan test di `src/lib/permissions.test.ts` dan perbarui `docs/user/menu-reference.md`.

---

## 2. Menambah Service Domain Baru (Hindari Menambah ke `storage.ts`)

Pola standar yang digunakan pada `earlyCheckoutService.ts`, `kioskRemoteService.ts`, `parentStatusService.ts`, dan `schoolProfileService.ts`:

1. Buat file baru `src/services/<domain>Service.ts` dan ekspor di `src/services/index.ts`.
2. Gunakan helper path/key dari `src/services/firestoreCore.ts` (`resolveCollectionPath`, `resolveDocPath`, `resolveStorageKey`) agar siap untuk migrasi multi-tenant.
3. Gunakan `sanitizeForFirestore()` dari `src/lib/firebase.ts` sebelum menulis objek ke Firestore agar tidak gagal karena field `undefined`.
4. Tambahkan unit test pendamping di `src/services/<domain>Service.test.ts`.

---

## 3. Konvensi Tanggal & Waktu (WIB)

- Selalu impor utilitas tanggal dari `src/lib/dateUtils.ts` (misalnya `formatLocalYYYYMMDD`).
- **Dilarang** memakai `new Date().toISOString().split('T')[0]` untuk tanggal presensi atau ID dokumen karena pada pukul `00.00 - 06.59 WIB` nilai UTC masih menunjuk tanggal hari sebelumnya.

---

## 4. Mencegah Klik Ganda (Double-Submit) & Menjaga UI Konsisten

- Bungkus aksi submit/simpan penting dengan `useActionLock` (`src/hooks/useActionLock.ts`).
- Gunakan komponen dasar yang sudah tersedia di `src/components/ui/` (`BaseModal`, `StatusBadge`, `SortableTh`, `TablePagination`) serta token warna di `src/styles/theme-tokens.css` (rujuk [design.md](../../design.md)).
- Gunakan `useToast()` (`src/context/ToastContext.tsx`) untuk umpan balik sukses/error dan `useConfirm()` (`src/context/ConfirmContext.tsx`) untuk konfirmasi aksi berisiko.
