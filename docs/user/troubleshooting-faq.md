# Troubleshooting & FAQ (Kendala Lapangan)

Kumpulan solusi cepat untuk kendala operasional yang paling sering terjadi di gerbang, ruang piket, maupun Portal Orang Tua.

---

## 1. Kendala Kiosk & RFID Reader

### Q: Kartu RFID sudah ditempel tetapi layar Kiosk tidak merespons sama sekali.
**Penyebab & Solusi:**
1. **Fokus jendela browser hilang:** RFID reader bekerja seperti keyboard USB. Pastikan jendela browser `/kiosk` berada paling depan (klik area kosong layar Kiosk sekali).
2. **Layar sedang terkunci (`locked` / Night Lock):** Cek badge fase di layar. Jika terkunci di luar jadwal, buka dengan **PIN Kiosk** atau minta Admin mengirim perintah **Override** dari menu **Jadwal & Kunci Kiosk** / **Admin Mobile Kiosk**.
3. **Kabel USB longgar:** Cabut dan pasang kembali USB RFID reader. Uji dengan membuka Notepad lalu tempelkan kartu - jika tidak muncul angka UID, masalah ada pada perangkat keras reader.
4. **Cooldown aktif:** Jika siswa menempelkan kartu dua kali berturut-turut dalam jeda singkat, sistem sengaja mengabaikan tap kedua untuk mencegah duplikasi.

### Q: Muncul pesan "Kartu belum terdaftar" saat tap.
**Solusi:**
- Cek di menu **Data Siswa (`/siswa`)** atau **Data Guru (`/guru`)** apakah UID kartu sudah di-pairing.
- Sementara waktu, Guru Piket/Kesiswaan dapat mencatat kehadiran lewat tombol **Presensi Manual** di Sidebar, lalu lakukan pairing ulang kartu menggunakan modal **Pairing Kartu**.

### Q: Tidak ada suara beep/konfirmasi saat tap kartu di Kiosk.
**Solusi:**
- Periksa volume speaker PC dan pastikan tab browser tidak di-*mute*.
- Browser modern memblokir audio otomatis sebelum ada interaksi pertama: klik area layar Kiosk sekali setelah membuka browser agar Web Audio API aktif.

---

## 2. Kendala Login & Sesi Multi-Perangkat

### Q: Muncul pesan gagal login karena batas perangkat / sesi penuh.
**Penyebab:** Akun staf (`admin`, `guru_piket`, `kesiswaan`) dibatasi maksimal **2 perangkat aktif bersamaan**.
**Solusi:**
- Klik **Keluar (Logout)** di salah satu perangkat lama Anda, **atau**
- Minta **Admin** membuka menu **Kelola Akun (`/pengguna`)**, pilih akun Anda, lalu putus (*revoke*) sesi perangkat lama yang sudah tidak digunakan.

### Q: Saya membuka alamat aplikasi dari HP tetapi yang muncul Portal Orang Tua, bagaimana cara login staf?
**Solusi:**
- Ketuk tautan login halus di bagian bawah (*footer*) layar, **atau**
- Ketuk **logo sekolah 5 kali berturut-turut**, **atau**
- Akses langsung alamat `/login` di browser HP.

### Q: Mengapa saya tiba-tiba keluar (auto-logout) dari Dashboard?
**Penyebab:** Sesi login staf diverifikasi *real-time*. Auto-logout terjadi jika sesi sudah kedaluwarsa (batas idle 1 jam), Admin memutus sesi perangkat Anda, atau status akun dinonaktifkan. Silakan login kembali atau konfirmasi ke Admin.

---

## 3. Kendala Jaringan & Sinkronisasi Offline

### Q: Internet sekolah terputus saat jam masuk pagi. Apakah data tap hilang?
**Jawaban:** Tidak. Data tersimpan otomatis di **antrean offline lokal** perangkat (`localStorage`).
- **Yang harus dilakukan:** Biarkan browser tetap terbuka dan lanjutkan presensi seperti biasa.
- **Saat internet menyala kembali:** Klik indikator **Cloud Sync / Offline** di Topbar (atau biarkan sinkronisasi otomatis berjalan) hingga jumlah antrean menjadi `0`.
- **Peringatan:** Jangan menghapus *site data / cache browser* sebelum seluruh antrean offline berhasil terkirim ke Cloud.

### Q: Data di PC Piket berbeda dengan PC Kiosk.
**Solusi:**
1. Periksa indikator **Cloud Sync** di Topbar kedua perangkat - pastikan keduanya berstatus *Online* dan antrean offline `0`.
2. Pada Dashboard Guru Piket, tekan tombol **Refresh Real-Time** di Topbar.
3. Jika tetap belum sinkron, pastikan kedua perangkat mengakses URL produksi yang sama (bukan mode lokal tanpa Firebase).

---

## 4. Kendala Portal Orang Tua

### Q: Orang tua sudah memasukkan NISN dan Tanggal Lahir, tetapi data tidak ditemukan.
**Solusi:**
1. Pastikan tidak ada kesalahan ketik pada NISN atau format tanggal lahir.
2. Minta Admin/Kesiswaan memeriksa biodata siswa di **Data Siswa (`/siswa`)** untuk memastikan NISN dan Tanggal Lahir sudah terisi benar.
3. Setelah diperbaiki, jalankan tombol **Rebuild Indeks Portal Orang Tua** di halaman **Data Siswa**.

---

## 5. Kendala Data & Laporan

### Q: Bisakah menghapus catatan presensi siswa yang salah tap?
**Jawaban:** Koleksi log presensi (`attendance_records`) dan log pulang cepat (`early_checkout_logs`) dikunci permanen (*append-only*) demi integritas audit sekolah sehingga tidak dapat dihapus. Jika terjadi kesalahan status, koordinasikan dengan Admin/Guru Piket untuk pencatatan koreksi/manual yang sesuai SOP sekolah.

### Q: Kop surat, tanda tangan, atau stempel belum muncul saat mencetak PDF laporan.
**Solusi:** Minta **Admin** membuka menu **Profil Sekolah (`/profil-sekolah`)**, unggah gambar Kop Surat, TTD Digital, dan Stempel, lalu pastikan hasilnya sudah tampil benar di **Live A4 Preview**.
