# Memulai & Cara Login (Semua Role)

Panduan ini membantu pengguna baru memahami struktur peran, cara masuk ke aplikasi, serta fitur dasar yang selalu tersedia di layar.

---

## 1. Mengenal 5 Tipe Pengguna

Aplikasi **Sistem Presensi RFID SMK Ekonomika** menyesuaikan tampilan secara otomatis berdasarkan **peran (role)** dan **ukuran layar perangkat** (Komputer/Laptop vs HP):

1. **Administrator (`admin`)** - Pemegang kendali penuh sistem: pengaturan jadwal, kelola akun staf & hak akses, data master (profil sekolah, siswa, guru, kelas, alumni), backup cloud, simulator RFID, dan kontrol remote PC Kiosk dari HP.
2. **Guru Piket (`guru_piket`)** - Petugas operasional harian: memantau kehadiran siswa & guru, menginput absensi manual, menerbitkan izin pulang awal, mencetak rekap/matriks bulanan, dan memantau kehadiran KBM lewat HP.
3. **Kesiswaan / BK (`kesiswaan`)** - Fokus pembinaan disiplin dan data siswa: mencatat tindak lanjut siswa terlambat, mengelola data siswa & pairing kartu RFID, menerbitkan izin pulang awal, serta memantau kehadiran khusus siswa di HP.
4. **Operator Kiosk (`kiosk`)** - Akun khusus komputer gerbang depan/belakang untuk menerima tap kartu RFID sepanjang hari.
5. **Orang Tua / Publik (Tanpa Login)** - Cukup membuka alamat aplikasi dari HP untuk mengecek status kehadiran anak harian dan riwayat 7 hari menggunakan **NISN + Tanggal Lahir**.

---

## 2. Cara Login ke Aplikasi

### A. Login dari Komputer / Laptop (Desktop)
1. Buka alamat aplikasi di browser (disarankan Google Chrome atau Microsoft Edge).
2. Jika halaman terbuka di layar Kiosk (`/kiosk`), klik tombol **Login Staf** (atau buka langsung alamat `/login`).
3. Masukkan **Username** dan **Password** yang diberikan oleh Administrator.
   - *Catatan:* Anda cukup mengetik **username** saja (misalnya `piket1`), tidak perlu mengetik alamat email lengkap.
4. Klik tombol **Masuk**.
   - Akun `admin`, `guru_piket`, dan `kesiswaan` otomatis masuk ke **Dashboard** (`/dashboard`).
   - Akun `kiosk` otomatis masuk ke **Layar Kiosk** (`/kiosk`).

### B. Login Staf dari HP (Mobile)
Ketika alamat utama aplikasi dibuka dari HP dalam keadaan belum login, sistem menampilkan **Portal Orang Tua** agar privasi data sekolah tetap terjaga. Untuk masuk sebagai staf dari HP:
- Ketuk tautan login halus di bagian bawah (*footer*) layar, **atau**
- Ketuk **logo sekolah sebanyak 5 kali berturut-turut**, **atau**
- Buka langsung alamat `/login` di browser HP.

Setelah login di HP, halaman `/kiosk` otomatis berubah menjadi **Mode Mobile Khusus Role Anda** (Admin Remote, Monitor Piket, atau Monitor Kesiswaan).

---

## 3. Aturan Keamanan Sesi (Maksimal 2 Perangkat)

- Setiap akun staf (`admin`, `guru_piket`, `kesiswaan`) dibatasi **maksimal 2 perangkat aktif bersamaan** (misalnya 1 laptop ruang piket + 1 HP pribadi).
- Jika Anda mencoba login di perangkat ke-3, sistem akan menolak login sampai Anda keluar (*Logout*) di salah satu perangkat sebelumnya, atau meminta Admin memutus sesi lama di menu **Kelola Akun**.
- Sesi diverifikasi secara *real-time*. Jika Admin menonaktifkan akun atau memutus sesi Anda, layar akan otomatis keluar demi keamanan.
- **Pengecualian:** Akun dengan role `kiosk` tidak terkena batas 2 perangkat agar gerbang depan dan belakang dapat beroperasi bersamaan tanpa terputus.

---

## 4. Navigasi Dasar Dashboard

Di bagian atas (*Topbar*) dan sisi kiri (*Sidebar*) Dashboard, Anda akan selalu menemukan tombol berikut:

- **Toggle Sidebar (ikon garis tiga):** Menyembunyikan atau menampilkan daftar menu samping agar tabel lebih luas.
- **Indikator Cloud Sync / Offline:** Menunjukkan apakah perangkat terhubung ke server Cloud Firestore. Jika berwarna kuning/merah atau menampilkan angka antrean, klik indikator tersebut untuk membuka **Pusat Kontrol Sinkronisasi Offline**.
- **Tombol Layar Kiosk:** Pintasan cepat untuk berpindah ke monitor Kiosk (`/kiosk`).
- **Toggle Tema (Terang / Gelap):** Mengubah tampilan antara *Light Mode* dan *Dark Mode*.
- **Toggle Layar Penuh (*Fullscreen*):** Memaksimalkan tampilan di monitor lebar.
- **Tombol Presensi Manual (di Sidebar):** Aksi cepat mencatat kehadiran siswa tanpa kartu (Hadir, Sakit, Izin, atau Dispensasi).

---

## 5. Langkah Selanjutnya

- Baca panduan lengkap sesuai peran Anda di [Beranda Dokumentasi](../index.md).
- Lihat penjelasan detail seluruh 19 menu di [Kamus Semua Menu & Sub-Menu](./menu-reference.md).
