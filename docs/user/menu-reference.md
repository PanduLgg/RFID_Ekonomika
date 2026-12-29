# Kamus Lengkap Menu & Sub-Menu Aplikasi

Dokumen ini menjadi referensi menyeluruh atas seluruh halaman, menu sidebar, sub-menu/sub-tab internal, layar Kiosk, dan tombol utilitas yang tersedia pada **Sistem Presensi RFID SMK Ekonomika**.

---

## 1. Halaman Publik, Login & Layar Kiosk

### 1.1 Halaman Login (`/login`)
- **Akses:** Semua role (`admin`, `guru_piket`, `kesiswaan`, `kiosk`).
- **Fungsi:** Autentikasi menggunakan `username` dan `password`. Memvalidasi status aktif akun serta batas maksimal 2 perangkat untuk akun staf.

### 1.2 Monitor Kiosk RFID Desktop (`/kiosk` pada layar `>= 1024px`)
- **Akses:** Publik (tanpa login), akun `kiosk`, dan staf yang memiliki izin `access_kiosk`.
- **Komponen & Fitur Utama:**
  - **Pemilih Gerbang:** `Pintu Depan` atau `Pintu Belakang`.
  - **5 Fase Operasional Otomatis:**
    1. `locked` - Gerbang terkunci (di luar jam operasional / *Night Lock* / dikunci manual atau remote).
    2. `pre_entry` - Pra-masuk (gerbang belum menerima tap masuk).
    3. `masuk` - Jam masuk normal (status tercatat `HADIR` / tepat waktu).
    4. `terlambat` - Melewati batas jam masuk (status tercatat `TERLAMBAT` beserta menit keterlambatan).
    5. `pulang` - Jam pulang sekolah (tap kartu dicatat sebagai presensi `PULANG`).
  - **Feedback Visual & Audio:** Popup identitas siswa/guru (`KioskTapPopup`), indikator warna status, efek suara Web Audio API (berbeda untuk sukses, terlambat, pulang, dan error), jam digital animasi, dan *running text* pengumuman sekolah.
  - **Perlindungan PIN & Night Lock:** Tindakan sensitif di Kiosk (buka/kunci layar, ubah gerbang saat terkunci) memerlukan **PIN Kiosk**.
  - **Dukungan Pulang Cepat (Early Checkout):** Siswa dengan tiket izin pulang awal aktif dapat tap kartu saat jam belajar; status tiket otomatis berubah menjadi terpakai (`used`).
  - **Heartbeat & Remote Control:** Mengirim status aktif (*heartbeat*) ke Cloud secara berkala dan langsung mengeksekusi perintah jarak jauh dari Admin (`Auto`, `Tutup`, `Override`).

### 1.3 Monitor Kiosk Mobile Adaptif (`/kiosk` pada layar `< 1024px`)
Tampilan `/kiosk` di layar HP otomatis berubah sesuai role pengguna:

| Status Login / Role | Mode Tampilan Mobile | Sub-Tab / Fitur Utama |
| :--- | :--- | :--- |
| **Belum Login (Publik)** | **Portal Orang Tua** | Form cek kehadiran menggunakan **NISN + Tanggal Lahir**, daftar anak tersimpan di HP, *bottom sheet* status hari ini & riwayat 7 hari. Privasi terjaga (tidak menampilkan live feed siswa lain). |
| **Admin** | **Admin Mobile Kiosk** | 2 Tab: (1) *Live Monitor & Remote* - cek status online/offline PC Kiosk gerbang, kirim perintah 1-tap `Auto`/`Tutup`/`Override`, dan pantau live mirror feed; (2) *Ringkasan Gerbang* - statistik kehadiran hari ini. |
| **Guru Piket** | **Piket Mobile Kiosk** | 4 Kartu KPI interaktif (read-only): *Siswa Masuk*, *Siswa Absen*, *Guru Hadir*, *Guru Absen*, lengkap dengan kotak pencarian dan filter kelas. |
| **Kesiswaan** | **Kesiswaan Mobile Kiosk** | 3 Kartu KPI khusus siswa (*zero teacher data*): *Riwayat Masuk*, *Belum Masuk*, *Telat & Izin*, lengkap dengan pencarian dan filter kelas. |

---

## 2. Utilitas Topbar & Aksi Cepat Sidebar (Dashboard)

### 2.1 Utilitas Topbar
- **Toggle Sidebar:** Membuka/menutup navigasi samping.
- **Indikator Cloud Sync / Offline:** Menampilkan status online/offline dan jumlah antrean transaksi lokal. Klik untuk membuka **Pusat Kontrol Sinkronisasi Offline** (sinkronisasi manual, ekspor backup antrean, atau simulasi offline).
- **Tombol Layar Kiosk:** Pindah langsung ke `/kiosk`.
- **Toggle Tema (Light / Dark Mode):** Mengganti palet warna tampilan.
- **Toggle Fullscreen:** Mode layar penuh.
- **Khusus Dashboard Guru Piket:** Tombol *Mute/Unmute* notifikasi suara dan tombol *Refresh Real-Time*.

### 2.2 Aksi Cepat Sidebar
- **Presensi Manual** *(Admin, Guru Piket, Kesiswaan)*: Membuka modal `ManualCheckinModal` untuk mencatat kehadiran siswa yang lupa/tidak membawa kartu dengan pilihan status (*Hadir*, *Sakit*, *Izin*, *Dispensasi*) beserta keterangan.
- **Rincian Arsip Harian** *(Khusus Guru Piket)*: Membuka modal `DayRolloverModal` untuk melihat ringkasan rekap harian atau pergantian hari.

---

## 3. Matriks Akses Default 19 Menu Dashboard

| Kategori | Menu | Route | Admin | Guru Piket | Kesiswaan |
| :--- | :--- | :--- | :---: | :---: | :---: |
| **1. Operasional** | Ringkasan | `/dashboard` | Ya | Ya | Ya |
| **1. Operasional** | Izin Pulang Awal | `/izin-pulang-awal` | Ya | Ya | Ya |
| **1. Operasional** | Urutan & Peringkat Siswa | `/peringkat-siswa` | Ya | Ya | Ya |
| **1. Operasional** | Kehadiran & Jam Kerja Guru | `/riwayat-guru` | Ya | Ya | Tidak |
| **2. Laporan & Matriks** | Rekap Siswa | `/laporan` | Ya | Ya | Ya |
| **2. Laporan & Matriks** | Matriks Bulanan Siswa | `/matriks-bulanan` | Ya | Ya | Ya |
| **2. Laporan & Matriks** | Rekap Keterlambatan | `/laporan/keterlambatan` | Ya | Ya | Ya |
| **2. Laporan & Matriks** | Rekap Guru | `/laporan/guru` | Ya | Ya | Tidak |
| **2. Laporan & Matriks** | Matriks Bulanan Guru | `/matriks-guru` | Ya | Ya | Ya* |
| **3. Data Master** | Profil Sekolah | `/profil-sekolah` | Ya | Tidak | Tidak* |
| **3. Data Master** | Data Siswa | `/siswa` | Ya | Tidak | Ya |
| **3. Data Master** | Data Guru | `/guru` | Ya | Tidak | Tidak |
| **3. Data Master** | Data Kelas | `/kelas` | Ya | Tidak | Tidak |
| **3. Data Master** | Arsip & Alumni | `/alumni` | Ya | Tidak | Tidak |
| **4. Sistem** | Jadwal & Kunci Kiosk | `/pengaturan` | Ya | Tidak | Tidak |
| **4. Sistem** | Tampilan Kiosk | `/pengumuman` | Ya | Tidak | Tidak |
| **4. Sistem** | Kelola Akun | `/pengguna` | Ya | Tidak | Tidak |
| **4. Sistem** | Cloud Backup | `/backup` | Ya | Tidak | Tidak |
| **4. Sistem** | Simulator RFID | `/simulator` | Ya | Tidak | Tidak |

*\*Catatan perilaku aktual:* Admin dapat mengustomisasi izin per akun di menu **Kelola Akun**. Pada konfigurasi `sidebarMenu.ts`, *Profil Sekolah* dibatasi ke `admin`, sedangkan *Matriks Bulanan Guru* mengizinkan `admin`, `guru_piket`, dan `kesiswaan`.

---

## 4. Panduan Detail Setiap Menu & Sub-Menu

### Kategori 1: Operasional

#### 1.1 Ringkasan (`/dashboard`)
- **Fungsi:** Pusat pemantauan cepat kondisi kehadiran hari ini.
- **Bagian di Dalam Halaman:**
  - **Kartu KPI Harian:** Total hadir, terlambat, izin/sakit, pulang awal, dan belum hadir.
  - **Grafik Tren Mingguan:** Grafik batang perbandingan kehadiran selama beberapa hari terakhir.
  - **Panel Aksi Cepat:** Menampilkan daftar siswa terlambat hari ini serta tiket izin pulang awal yang sedang aktif agar petugas bisa langsung menindaklanjuti.

#### 1.2 Izin Pulang Awal (`/izin-pulang-awal`)
- **Fungsi:** Mengelola perizinan siswa yang harus meninggalkan sekolah sebelum jam pulang resmi.
- **4 Sub-Tab Internal:**
  1. **Terbitkan Tiket & Hari Ini (`form_today`):**
     - Pilih siswa, pilih kategori alasan (*Sakit*, *Izin Keluarga*, *Dispensasi Sekolah*, *Lainnya*), masukkan nama penjemput, catatan/bukti verifikasi, guru pemberi izin, dan masa berlaku tiket (`15 menit`, `30 menit`, `60 menit`, atau `sepanjang hari`).
     - Pilih **Terbitkan Tiket** (agar siswa tap kartu di gerbang Kiosk) atau **Eksekusi Pulang Manual** (langsung tercatat tanpa tap).
     - Memantau daftar tiket aktif dan siswa pulang awal hari ini di sisi yang sama.
  2. **Riwayat Harian (`daily_history`):** Menampilkan seluruh catatan izin pulang awal pada tanggal tertentu.
  3. **Riwayat Bulanan (`monthly_history`):** Menampilkan log izin pulang awal dalam rentang satu bulan penuh.
  4. **Akumulasi Bulanan (`monthly_accumulation`):** Peringkat siswa berdasarkan jumlah izin pulang awal terbanyak dalam satu bulan untuk keperluan evaluasi BK/Kesiswaan.

#### 1.3 Urutan & Peringkat Siswa (`/peringkat-siswa`)
- **Fungsi:** Menampilkan papan kedisiplinan kedatangan siswa.
- **Sub-Tab Internal:**
  1. **Urutan Hari Ini** *(tersedia di tampilan Admin & Kesiswaan)*: Daftar siswa berdasarkan urutan waktu tap masuk tercepat hari ini.
  2. **Top Siswa Terpagi:** Peringkat siswa yang paling konsisten datang paling pagi.
  3. **Top Siswa Terlambat:** Peringkat siswa dengan akumulasi keterlambatan tertinggi.

#### 1.4 Kehadiran & Jam Kerja Guru (`/riwayat-guru`)
- **Fungsi:** Memantau daftar kedatangan Guru & PTK hari ini, peringkat kedisiplinan guru, serta akumulasi durasi jam kerja (selisih jam masuk dan jam pulang).

---

### Kategori 2: Laporan & Matriks

#### 2.1 Rekap Siswa (`/laporan`)
- **Fungsi:** Melihat dan mengunduh log presensi siswa harian maupun rentang tanggal.
- **Fitur Utama:** Filter tanggal/rentang tanggal, filter kelas, filter status (*Hadir*, *Terlambat*, *Sakit*, *Izin*, *Dispensasi*, *Pulang Cepat*, *Alpa*), pencarian nama/NIS, serta tombol **Ekspor Excel (`.xlsx`)** dan **Cetak PDF** dengan kop surat resmi sekolah.

#### 2.2 Matriks Bulanan Siswa (`/matriks-bulanan`)
- **Fungsi:** Menghasilkan blangko matriks kehadiran siswa tanggal **1 sampai 31** per kelas untuk satu bulan penuh.
- **Fitur Utama:** Filter bulan, tahun, dan kelas; ringkasan total per status di sisi kanan tabel; ekspor ke Excel dan cetak format A4 resmi.

#### 2.3 Rekap Keterlambatan (`/laporan/keterlambatan`)
- **Fungsi:** Menganalisis keterlambatan siswa berdasarkan periode, frekuensi, dan total menit terlambat.
- **Aksi Tindak Lanjut BK (`followup_actions` - Admin & Kesiswaan):** Petugas dapat membuka modal tindak lanjut pada tiap siswa untuk mencatat tindakan pembinaan, panggilan orang tua, dan catatan konseling.

#### 2.4 Rekap Guru (`/laporan/guru`)
- **Fungsi:** Laporan presensi harian/rentang tanggal khusus Guru & PTK lengkap dengan jam masuk, jam pulang, status keterlambatan, dan total jam kerja. Mendukung ekspor Excel dan cetak PDF resmi.

#### 2.5 Matriks Bulanan Guru (`/matriks-guru`)
- **Fungsi:** Tabel matriks kehadiran tanggal **1 sampai 31** khusus Guru & PTK per bulan, siap cetak atau ekspor Excel untuk kebutuhan administrasi kepegawaian.

---

### Kategori 3: Data Master

#### 3.1 Profil Sekolah (`/profil-sekolah`)
- **Fungsi:** Mengelola identitas lembaga dan aset cetak dokumen resmi.
- **3 Bagian Utama:**
  1. **Identitas Sekolah & Pejabat:** Nama sekolah, yayasan, NPSN, alamat, tahun ajaran aktif, nama Kepala Sekolah dan pejabat penandatangan laporan.
  2. **Analitik Profil:** 4 grafik statistik profil sekolah (sebaran siswa, rombel, dan data pendukung).
  3. **Aset Cetak & Live A4 Preview:** Mengunggah gambar Kop Surat, Tanda Tangan Digital, dan Stempel Sekolah (disimpan privat khusus staf) dengan pratinjau langsung tampilan halaman A4.

#### 3.2 Data Siswa (`/siswa`)
- **Fungsi:** Mengelola seluruh master data siswa aktif.
- **Fitur & Modal Pendukung:**
  - **Tambah / Edit / Hapus Siswa:** Dilengkapi pengecekan otomatis duplikasi NIS, NISN, dan UID RFID.
  - **Pairing Kartu RFID & Scanner Mifare:** Menautkan UID kartu fisik ke data siswa langsung dengan menempelkan kartu pada reader.
  - **Impor Massal Excel / CSV (`BulkImportModal`):** Unduh template, unggah file Excel/CSV siswa baru, tinjau hasil validasi duplikasi sebelum disimpan ke Cloud.
  - **Ekspor Data Siswa:** Mengunduh daftar siswa ke Excel.
  - **Rebuild Indeks Portal Orang Tua:** Memperbarui indeks hash SHA-256 (`parent_status`) secara massal bila terjadi perubahan besar pada NISN atau tanggal lahir siswa.

#### 3.3 Data Guru (`/guru`)
- **Fungsi:** Mengelola master data Guru & PTK.
- **Fitur Utama:** Tambah/edit/hapus guru, pairing kartu RFID, pengecekan duplikasi NIP & UID, serta **Impor Massal Excel/CSV (`TeacherBulkImportModal`)**.

#### 3.4 Data Kelas (`/kelas`)
- **Fungsi:** Mengelola daftar kelas / rombongan belajar (Rombel).
- **Fitur Utama:** Tambah kelas baru, ubah nama kelas (otomatis memperbarui kelas pada seluruh siswa terkait), hapus kelas tunggal/massal, serta tombol pemicu **Kenaikan Kelas & Tahun Ajaran (`AcademicRolloverModal`)**.

#### 3.5 Arsip & Alumni (`/alumni`)
- **Fungsi:** Menyimpan data lulusan dan riwayat presensi tahun ajaran sebelumnya.
- **2 Sub-Tab Internal:**
  1. **Daftar Alumni (`alumni`):** Daftar siswa kelas XII yang sudah lulus (termasuk filter angkatan dan ekspor data).
  2. **Arsip Tahun Ajaran (`archives`):** Ringkasan arsip tahun ajaran terdahulu serta wizard **Rollover Tahun Ajaran** untuk mempromosikan kelas X -> XI -> XII, meluluskan kelas XII menjadi Alumni, dan mengaktifkan tahun ajaran baru.

---

### Kategori 4: Sistem (Khusus Admin)

#### 4.1 Jadwal & Kunci Kiosk (`/pengaturan`)
- **Fungsi:** Mengatur seluruh aturan operasional waktu dan keamanan gerbang Kiosk.
- **Bagian Utama:**
  - **Jam Operasional & Toleransi:** Atur jam buka gerbang, batas jam masuk, toleransi terlambat, jam pulang, dan durasi *cooldown* anti-double-tap.
  - **Night Lock & PIN Kiosk:** Aktifkan/atur jadwal kunci layar malam otomatis serta ubah PIN otorisasi Kiosk.
  - **Remote Control & Heartbeat Monitor:** Melihat daftar PC Kiosk gerbang yang sedang aktif/online secara *real-time* dan mengirim perintah kontrol jarak jauh (`Auto`, `Tutup Paksa`, `Override Buka`).
  - **Arsip Harian Manual:** Memicu pengarsipan rekap harian secara manual apabila dibutuhkan.

#### 4.2 Tampilan Kiosk (`/pengumuman`)
- **Fungsi:** Mengatur estetika layar monitor gerbang dan pesan informasi sekolah.
- **Sub-Menu / Pengaturan:**
  - Pengaturan tema dan warna jam digital Kiosk.
  - **Running Text Pengumuman** dengan **3 Sub-Tab:**
    1. *Sesi Masuk* - teks berjalan yang tampil pada jam masuk pagi.
    2. *Sesi Pulang* - teks berjalan yang tampil pada jam pulang.
    3. *Semua Sesi* - teks berjalan yang tampil sepanjang hari.
  - **Preset Ucapan Hari Besar:** Daftar template siap pakai untuk hari besar nasional/keagamaan atau agenda ujian sekolah.

#### 4.3 Kelola Akun (`/pengguna`)
- **Fungsi:** Manajemen akun login staf dan hak akses granular.
- **Fitur Utama:**
  - Tambah, edit, nonaktifkan, atau hapus akun staf (`admin`, `guru_piket`, `kesiswaan`, `kiosk`).
  - **Kustomisasi 22 Izin RBAC:** Centang atau lepas hak akses spesifik per akun (terbagi dalam 4 kategori: *Dashboard & Operasional*, *Data Master*, *Laporan & Rekap*, *Pengaturan & Keamanan*).
  - **Reset Password** akun staf.
  - **Manajemen Sesi Aktif:** Melihat perangkat yang sedang login pada suatu akun dan memutus (*revoke*) sesi perangkat secara jarak jauh.

#### 4.4 Cloud Backup (`/backup`)
- **Fungsi:** Cadangan dan pemulihan data sistem.
- **Fitur Utama:**
  - **Unduh Backup JSON:** Mengekspor seluruh data sistem menjadi satu berkas `.json`.
  - **Pratinjau & Restore Database:** Mengunggah berkas backup `.json`, memeriksa ringkasan isi data sebelum memulihkan ke Cloud Firestore.
  - **Pusat Kontrol Sinkronisasi Offline:** Mengelola antrean transaksi offline dan mode uji simulasi offline.

#### 4.5 Simulator RFID (`/simulator`)
- **Fungsi:** Alat uji coba internal bagi Admin tanpa memerlukan perangkat scanner USB fisik.
- **Cara Pakai:** Pilih siswa/guru dari daftar atau ketik UID kartu secara manual, pilih gerbang (`Pintu Depan` / `Pintu Belakang`), klik **Simulasi Tap**, dan pantau log respons sistem untuk memastikan jadwal serta pencatatan bekerja normal.
