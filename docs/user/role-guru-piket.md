# Panduan Pengguna - Role Guru Piket (`guru_piket`)

Role **Guru Piket (`guru_piket`)** dirancang untuk operasional harian di meja piket maupun pemantauan keliling kelas menggunakan HP.

---

## 1. Hak Akses Default Guru Piket

- **Operasional:** Ringkasan (`/dashboard`), Izin Pulang Awal (`/izin-pulang-awal`), Urutan & Peringkat Siswa (`/peringkat-siswa`), Kehadiran & Jam Kerja Guru (`/riwayat-guru`), serta akses Layar Kiosk (`/kiosk`).
- **Laporan & Matriks:** Rekap Siswa (`/laporan`), Matriks Bulanan Siswa (`/matriks-bulanan`), Rekap Keterlambatan (`/laporan/keterlambatan`), Rekap Guru (`/laporan/guru`), dan Matriks Bulanan Guru (`/matriks-guru`).
- **Aksi Cepat:** Presensi Manual (tombol di Sidebar) dan Rincian Arsip Harian.
- **Mode Mobile (`/kiosk` di HP):** **Piket Mobile Kiosk** (read-only 4 KPI: *Siswa Masuk*, *Siswa Absen*, *Guru Hadir*, *Guru Absen*).

---

## 2. Alur Kerja Harian (Day-in-the-Life)

### Pagi Hari (06.30 - 08.00 WIB)
1. Login ke Dashboard (`/dashboard`) di komputer ruang piket.
2. Pantau kartu KPI kehadiran di menu **Ringkasan** dan cek daftar siswa terlambat di Panel Aksi.
3. Jika ada siswa yang **lupa membawa kartu RFID**, atau ada surat **Sakit / Izin / Dispensasi**:
   - Klik tombol **Presensi Manual** di Sidebar.
   - Cari nama siswa, pilih status (*Hadir*, *Sakit*, *Izin*, atau *Dispensasi*), tambahkan keterangan singkat, lalu simpan.
4. Cek kehadiran guru yang mengajar pada jam pertama melalui menu **Kehadiran & Jam Kerja Guru (`/riwayat-guru`)** atau lewat HP di **Piket Mobile Kiosk**.

### Siang Hari (Jam Pelajaran Berlangsung)
Jika ada siswa yang perlu **pulang lebih awal** (sakit, dijemput orang tua, atau dispensasi sekolah):
1. Buka menu **Izin Pulang Awal (`/izin-pulang-awal`)** -> sub-tab **Terbitkan Tiket & Hari Ini**.
2. Pilih nama siswa, pilih kategori alasan (*Sakit*, *Izin Keluarga*, *Dispensasi Sekolah*, *Lainnya*).
3. Isi nama penjemput, bukti verifikasi (misalnya telepon orang tua/surat UKS), nama guru pemberi izin, dan masa berlaku tiket (`15/30/60 menit` atau `sepanjang hari`).
4. Pilih salah satu metode:
   - **Terbitkan Tiket:** Siswa berjalan ke gerbang dan tap kartu RFID di Kiosk (tiket otomatis terpakai).
   - **Eksekusi Pulang Manual:** Gunakan bila siswa tidak membawa kartu atau langsung dijemput dari ruang piket.

### Sore Hari (Selesai KBM)
1. Buka **Rekap Siswa (`/laporan`)** atau **Rekap Guru (`/laporan/guru`)** untuk memastikan data kehadiran hari ini lengkap.
2. Gunakan tombol **Ekspor Excel** atau **Cetak PDF** jika diperlukan laporan harian untuk pimpinan/kurikulum.
3. Pastikan indikator **Cloud Sync** di Topbar dalam status *Online* dan tidak ada antrean offline yang tersisa sebelum menutup browser.

---

## 3. Menggunakan Mode HP (Piket Mobile Kiosk)

Saat berkeliling kelas atau rapat, Guru Piket dapat memantau kehadiran langsung dari HP:
1. Login di browser HP (buka `/login` atau ketuk logo sekolah 5x di halaman `/kiosk`).
2. Buka `/kiosk` di HP - tampilan otomatis masuk ke **Piket Mobile Kiosk**.
3. Ketuk salah satu dari 4 kartu KPI:
   - **Siswa Masuk** / **Siswa Absen**
   - **Guru Hadir** / **Guru Absen**
4. Gunakan kotak pencarian atau filter kelas untuk mengecek kelas tertentu.

---

## 4. Tips Penting
- Di Topbar Dashboard Guru Piket tersedia tombol **Mute/Unmute Suara** dan **Refresh Real-Time**.
- Jika gagal login karena muncul peringatan batas 2 perangkat, pastikan Anda sudah logout dari HP/komputer lama atau hubungi Admin untuk memutus sesi perangkat lama.
