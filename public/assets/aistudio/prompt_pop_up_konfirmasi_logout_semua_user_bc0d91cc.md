# PROMPT PENAMBAHAN POP-UP KONFIRMASI LOGOUT (SEMUA USER)

*(Salin seluruh teks mulai dari bagian **PERINTAH UTAMA** di bawah ini dan tempelkan ke Google AI Studio.)*

---

## PERINTAH UTAMA UNTUK GOOGLE AI STUDIO

Tambahkan fitur **Pop-Up / Modal Konfirmasi Logout** untuk **seluruh role user** (Super Admin, Admin, Guru Piket, Wali Kelas, Kepala Sekolah, dan seluruh akun terautentikasi lainnya) sehingga ketika pengguna mengklik ikon atau tombol Logout di Sidebar maupun Navbar, sesi **tidak langsung terputus**, melainkan memunculkan dialog konfirmasi terlebih dahulu.

### ATURAN KEAMANAN KODE
- **JANGAN** mengubah mekanisme autentikasi inti di `src/context/AuthContext.tsx`, hak akses di `src/lib/permissions.ts`, atau menghapus antrean data absensi offline di `localStorage` (`src/lib/storage.ts`) saat user logout.
- Pastikan komponen baru tidak menimbulkan error TypeScript saat `npm run build`.

---

### LANGKAH 1: BUAT KOMPONEN REUSABLE `src/components/LogoutConfirmModal.tsx`

Buat komponen modal baru `src/components/LogoutConfirmModal.tsx` dengan spesifikasi berikut:

1. **Props:**
   - `isOpen: boolean`
   - `onClose: () => void`
   - `onConfirm: () => Promise<void> | void`
   - `userName?: string` (nama user yang sedang login)
   - `userRole?: string` (peran/jabatan user yang sedang login)
   - `pendingOfflineCount?: number` *(opsional: jumlah antrean absensi offline belum tersinkron jika tersedia)*

2. **Desain & Kontras Visual:**
   - Overlay menutupi seluruh layar dengan z-index tertinggi agar berada di atas Sidebar & Mobile Drawer: `fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-sm`.
   - Kartu modal responsif (`w-full max-w-md rounded-2xl shadow-2xl border p-6`) dengan warna yang selaras dengan tema Dashboard (gunakan kontras tegas, ikon `LogOut` dari `lucide-react` di dalam lingkaran aksen merah lembut `bg-rose-500/15 text-rose-500 border border-rose-500/25`).
   - **Judul:** `"Konfirmasi Keluar Sesi"`
   - **Informasi Sesi Aktif:** Tampilkan ringkasan singkat akun yang sedang login (Nama & Role, jika tersedia) agar pengguna yakin sesi mana yang akan diakhiri.
   - **Pesan Utama:** `"Apakah Anda yakin ingin mengakhiri sesi saat ini dan keluar dari aplikasi? Anda perlu login kembali untuk mengakses dashboard."`
   - **Peringatan Tambahan (Kondisional):** Jika `pendingOfflineCount > 0`, tampilkan kotak peringatan amber kecil bahwa masih ada data presensi offline yang belum tersinkron ke server (namun data antrean lokal tetap aman tersimpan).
   - **Tombol Aksi (2 Tombol Sejajar):**
     1. **`Batal`** (tombol netral/sekunder, memanggil `onClose`, otomatis fokus atau mudah dijangkau).
     2. **`Ya, Keluar`** (tombol merah tegas `bg-rose-600 hover:bg-rose-700 text-white font-bold`, menampilkan spinner loading `"Mengakhiri sesi..."` dan `disabled` selama proses logout berjalan agar tidak terjadi klik ganda).

3. **Interaksi & Aksesibilitas:**
   - Tekan tombol keyboard `Escape` atau klik area backdrop di luar kartu modal untuk membatalkan (`onClose`), **kecuali** saat proses `isSubmitting/isLoggingOut` sedang berjalan.
   - Beri animasi transisi masuk yang halus (fade & scale ringan).

---

### LANGKAH 2: AUDIT & SENTRALISASI SEMUA TOMBOL LOGOUT DI SELURUH APLIKASI

Lakukan pengecekan menyeluruh pada seluruh file yang memiliki tombol atau aksi logout, termasuk:
- `src/components/Sidebar.tsx` (baik mode sidebar melebar, mode *collapsed/mini*, maupun mode *mobile drawer*)
- `src/components/Navbar.tsx` (jika terdapat tombol logout di header atas atau dropdown profil)
- `src/components/AdminDashboard.tsx`
- `src/components/GuruPiketDashboard.tsx`
- `src/App.tsx`

Terapkan aturan berikut:
1. **Jangan ada satu pun tombol Logout yang langsung memanggil fungsi `logout()` / `signOut()` tanpa konfirmasi.**
2. Idealnya, kelola state `isLogoutModalOpen` secara terpusat di `src/App.tsx` (atau di dalam `src/context/AuthContext.tsx` lewat fungsi `requestLogout()`) dan render `<LogoutConfirmModal />` satu kali di level teratas aplikasi agar berlaku otomatis untuk **semua role & semua halaman dashboard** tanpa duplikasi modal.
3. Hubungkan seluruh handler tombol klik ikon Logout pada `Sidebar.tsx`, `Navbar.tsx`, `AdminDashboard.tsx`, dan `GuruPiketDashboard.tsx` untuk memicu pembukaan `LogoutConfirmModal` terlebih dahulu.
4. Setelah pengguna mengklik **`Ya, Keluar`**:
   - Jalankan proses logout asli dari `AuthContext.tsx` (termasuk membersihkan sesi login & Firebase `signOut` jika aktif).
   - Tutup modal secara otomatis dan arahkan pengguna kembali ke halaman login (`LoginPage.tsx`) dengan bersih.
   - Pastikan tidak ada sisa state dashboard atau *mobile sidebar drawer* yang masih terbuka setelah logout.

---

### LANGKAH 3: VERIFIKASI WAJIB

Setelah selesai melakukan perubahan:
1. Pastikan **tidak ada error TypeScript maupun gagal build** (`tsc` / `npm run build`).
2. Pastikan seluruh tombol logout (ikon di sidebar desktop, sidebar *collapsed*, *mobile drawer*, dan navbar jika ada) seluruhnya membuka `LogoutConfirmModal`.
3. Berikan ringkasan singkat daftar file yang diubah dan seluruh titik tombol logout yang telah dipastikan melewati pop-up konfirmasi.