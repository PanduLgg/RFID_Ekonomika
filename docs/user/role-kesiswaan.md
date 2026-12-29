# Panduan Pengguna - Role Kesiswaan / BK (`kesiswaan`)

Role **Kesiswaan (`kesiswaan`)** difokuskan pada pembinaan kedisiplinan siswa, pengelolaan data induk siswa & kartu RFID, serta penanganan izin pulang awal.

---

## 1. Hak Akses Default Kesiswaan

- **Operasional:** Ringkasan (`/dashboard`), Izin Pulang Awal (`/izin-pulang-awal`), Urutan & Peringkat Siswa (`/peringkat-siswa`), Presensi Manual, serta Layar Kiosk (`/kiosk`).
- **Pembinaan & Laporan:** Rekap Keterlambatan (`/laporan/keterlambatan`) lengkap dengan fitur **Tindak Lanjut BK (`followup_actions`)**, Rekap Siswa (`/laporan`), Matriks Bulanan Siswa (`/matriks-bulanan`), dan Matriks Bulanan Guru (`/matriks-guru`).
- **Data Master:** Data Siswa (`/siswa`) - tambah/edit siswa, pairing kartu RFID, impor/ekspor Excel, dan rebuild indeks Portal Orang Tua.
- **Mode Mobile (`/kiosk` di HP):** **Kesiswaan Mobile Kiosk** khusus siswa (*zero teacher data*) dengan 3 KPI: *Riwayat Masuk*, *Belum Masuk*, dan *Telat & Izin*.

---

## 2. Alur Kerja Utama Kesiswaan / BK

### A. Pembinaan Siswa Terlambat (Tindak Lanjut BK)
1. Buka menu **Rekap Keterlambatan (`/laporan/keterlambatan`)** atau lihat peringkat di **Urutan & Peringkat Siswa (`/peringkat-siswa`) -> Top Siswa Terlambat**.
2. Filter rentang tanggal atau kelas untuk melihat siswa dengan frekuensi/menit keterlambatan tertinggi.
3. Klik aksi **Tindak Lanjut** pada siswa terkait untuk membuka modal pencatatan BK.
4. Catat tindakan yang dilakukan (teguran lisan, pembinaan BK, pemanggilan orang tua, atau catatan konseling) lalu simpan. Riwayat tindak lanjut tersimpan di Cloud agar seluruh tim kesiswaan dapat memantaunya.

### B. Pemantauan Akumulasi Izin Pulang Awal
1. Buka **Izin Pulang Awal (`/izin-pulang-awal`)**.
2. Selain menerbitkan tiket pada sub-tab **Terbitkan Tiket & Hari Ini**, gunakan sub-tab **Akumulasi Bulanan (`monthly_accumulation`)** untuk mengidentifikasi siswa yang terlalu sering meminta izin pulang awal dalam satu bulan.

### C. Pengelolaan Data Siswa & Kartu RFID (`/siswa`)
1. **Siswa Baru / Pindahan:** Klik **Tambah Siswa**, isi biodata (pastikan **NISN** dan **Tanggal Lahir** benar agar Portal Orang Tua berfungsi), lalu simpan.
2. **Pairing Kartu RFID:**
   - Klik ikon kartu/pairing pada baris siswa.
   - Tempelkan kartu RFID baru pada reader USB; sistem otomatis memeriksa apakah UID kartu sudah terpakai oleh siswa/guru lain.
   - Simpan pairing. Jika kartu lama hilang, cukup ganti UID dengan kartu baru.
3. **Rebuild Indeks Portal Orang Tua:** Jika baru saja mengimpor banyak siswa atau memperbaiki banyak NISN/tanggal lahir, klik tombol **Rebuild Indeks Portal Orang Tua** agar orang tua langsung dapat mengecek status anaknya di HP.

### D. Monitoring Siswa di Lapangan via HP
1. Login sebagai `kesiswaan` di browser HP dan buka `/kiosk`.
2. Gunakan 3 kartu KPI **Kesiswaan Mobile Kiosk**:
   - **Riwayat Masuk** - melihat urutan kedatangan siswa hari ini.
   - **Belum Masuk** - mengecek siswa yang belum melakukan tap untuk dikonfirmasi ke wali kelas/orang tua.
   - **Telat & Izin** - memantau langsung siswa terlambat dan izin pulang awal hari ini.

---

## 3. Referensi Terkait
- [Kamus Lengkap Semua Menu & Sub-Menu](./menu-reference.md)
- [Troubleshooting & FAQ](./troubleshooting-faq.md)
