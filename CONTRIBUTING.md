# Panduan Kontribusi & Kolaborasi Multi-Developer

Dokumen ini menetapkan standar kerja bersama agar beberapa developer dapat mengembangkan **RFID Ekonomika** secara paralel tanpa konflik arsitektur atau regresi data produksi.

---

## 1. Alur Branch & Commit

- **`main`**: Branch produksi yang selalu siap deploy ke Vercel. Dilarang push langsung ke `main` tanpa review/verifikasi.
- **Penamaan Branch:**
  - Fitur baru: `feat/<nama-fitur>` (contoh: `feat/export-rekap-pdf-v2`)
  - Perbaikan bug: `fix/<nama-bug>` (contoh: `fix/kiosk-cooldown-race`)
  - Refactor: `refactor/<area>` (contoh: `refactor/extract-student-service`)
  - Dokumentasi: `docs/<topik>` (contoh: `docs/user-guide-kesiswaan`)
- **Konvensi Pesan Commit (Conventional Commits):**
  - `feat: ...`, `fix: ...`, `refactor: ...`, `test: ...`, `docs: ...`, `chore: ...`

---

## 2. Aturan Arsitektur & Batasan Wajib

Seluruh developer wajib mematuhi aturan inti proyek (selaras dengan `.agent/rules/rfid-ekonomika-core.md`):

1. **Jangan Memperbesar `src/lib/storage.ts`:**
   - `storage.ts` adalah monolith legacy (~6.300 baris). Logika domain atau integrasi Firestore baru **wajib** ditempatkan di `src/services/` dengan unit test terpisah agar meminimalkan *merge conflict*.
2. **Tanggal Lokal WIB (`dateUtils.ts`):**
   - Selalu gunakan helper tanggal lokal WIB seperti `formatLocalYYYYMMDD` di `src/lib/dateUtils.ts`. Dilarang memakai `new Date().toISOString().split('T')[0]` karena rentan bergeser hari pada pukul 00.00 - 06.59 WIB.
3. **Koleksi Log Bersifat Permanen (*Append-Only / Immutable*):**
   - `attendance_records`, `early_checkout_logs`, `daily_attendance_recap`, dan `teacher_monthly_matrix` memiliki `allow delete: if false` di `firestore.rules`. Jangan menambah tombol/fungsi hapus pada koleksi ini.
4. **Anti Double-Submit:**
   - Gunakan hook `src/hooks/useActionLock.ts` untuk aksi mutasi penting agar klik ganda tidak memicu duplikasi transaksi.
5. **Kerahasiaan & Keamanan:**
   - **Dilarang** meng-commit `.env.local` atau kredensial Firebase pribadi.
   - **Dilarang** mengubah atau men-deploy `firestore.rules` tanpa persetujuan maintainer/owner proyek.
   - **Dilarang** menguji fitur dengan menulis atau menghapus data siswa asli di Firestore produksi.
6. **Gaya Teks & UI:**
   - Baca [design.md](./design.md) sebelum mengubah tampilan/kelas Tailwind.
   - Gunakan tanda hubung standar (`-`) sebagai pengganti em-dash dan en-dash pada dokumen maupun teks UI.

---

## 3. Gate Verifikasi Wajib Sebelum Pull Request

Setiap perubahan pada file `.ts`, `.tsx`, atau konfigurasi proyek wajib lulus seluruh pengecekan berikut sebelum membuka/me-merge PR:

```bash
npm run verify:all
```

Perintah tersebut menjalankan secara berurutan:
1. `npm run typecheck` (`tsc --noEmit`)
2. `npm run test:run` (`vitest run` - non-interactive, tidak tertahan di mode watch)
3. `npm run build` (`vite build`)

---

## 4. Aturan Docs-in-PR (Menjaga Dokumentasi Tetap Akurat)

Setiap PR dianggap belum lengkap (*Definition of Done*) apabila belum memperbarui dokumentasi terkait dalam PR yang sama:

- Menambah/mengubah menu, sub-tab, atau alur pengguna -> perbarui `docs/user/menu-reference.md` dan panduan role terkait di `docs/user/`.
- Menambah `PermissionKey` atau mengubah `allowedRoles` -> perbarui `docs/dev/rbac-and-security.md` dan unit test `src/lib/permissions.test.ts`.
- Menambah koleksi Firestore atau key `localStorage` -> perbarui `docs/dev/data-model-firestore.md`.
- Membuat keputusan desain besar -> tambahkan berkas baru di `docs/dev/adr/`.

---

## 5. Checklist Pull Request

- [ ] Perubahan hanya menyentuh ruang lingkup tiket/fitur terkait.
- [ ] Tidak ada file `.env.local` atau perubahan `firestore.rules` yang tidak disetujui.
- [ ] Tanggal menggunakan helper lokal WIB (`src/lib/dateUtils.ts`).
- [ ] Unit test baru/terkait ditambahkan untuk logic service/utilitas.
- [ ] `npm run verify:all` lulus tanpa error.
- [ ] Dokumentasi di `docs/` sudah diperbarui sesuai perubahan.
