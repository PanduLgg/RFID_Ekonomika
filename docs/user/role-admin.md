# Panduan Pengguna - Role Administrator (`admin`)

Role **Administrator (`admin`)** memiliki kendali penuh atas seluruh 19 menu Dashboard, 22 izin RBAC, data master, konfigurasi Kiosk, backup cloud, serta kontrol remote PC Kiosk dari HP.

---

## 1. Setup Awal (Wajib Dilakukan Pertama Kali)

1. **Lengkapi Profil Sekolah (`/profil-sekolah`)**
   - Isi nama sekolah, NPSN, alamat, tahun ajaran aktif, dan nama Kepala Sekolah/pejabat penandatangan.
   - Unggah **Kop Surat**, **Tanda Tangan Digital**, dan **Stempel Sekolah**, lalu cek hasilnya melalui **Live A4 Preview**.
2. **Atur Jadwal & Kunci Kiosk (`/pengaturan`)**
   - Tentukan jam buka gerbang, batas jam masuk, batas terlambat, jam pulang, dan *cooldown* tap.
   - Atur **Night Lock** (kunci otomatis di luar jam sekolah) dan ganti **PIN Kiosk** standar ke PIN rahasia sekolah.
3. **Siapkan Data Kelas, Guru & Siswa (`/kelas`, `/guru`, `/siswa`)**
   - Tambahkan daftar kelas terlebih dahulu di **Data Kelas**.
   - Gunakan **Impor Massal Excel/CSV** di **Data Guru** dan **Data Siswa** agar cepat (unduh template dari modal impor).
   - Lakukan **Pairing Kartu RFID** untuk setiap siswa dan guru menggunakan modal *Pairing Kartu* / *Scanner Mifare*.
   - Jika ada perubahan besar pada NISN/tanggal lahir siswa, jalankan tombol **Rebuild Indeks Portal Orang Tua** di halaman **Data Siswa**.
4. **Buat Akun Staf & Kiosk (`/pengguna`)**
   - Buat akun terpisah untuk `kiosk` (PC gerbang), `guru_piket`, dan `kesiswaan`.
   - Sesuaikan centang izin granular (22 izin) bila ada staf yang membutuhkan akses tambahan.
5. **Uji Coba di Simulator RFID (`/simulator`)**
   - Sebelum dipakai di gerbang asli, lakukan simulasi tap siswa/guru pada `Pintu Depan` dan `Pintu Belakang` untuk memastikan jadwal, status, dan suara berjalan tepat.

---

## 2. Rutinitas Operasional Admin

### Harian
- Pantau kesehatan gerbang dari **Jadwal & Kunci Kiosk (`/pengaturan`)** atau dari HP melalui **Admin Mobile Kiosk (`/kiosk`)**.
- Pada HP (layar `< 1024px`), buka `/kiosk` setelah login sebagai Admin untuk menggunakan tab **Live Monitor & Remote**:
  - Cek status online/offline setiap PC Kiosk (*heartbeat*).
  - Kirim perintah 1-tap: **Auto** (ikuti jadwal), **Tutup** (kunci gerbang paksa), atau **Override** (buka paksa saat ada acara khusus/ujian).
- Atur pengumuman atau ucapan hari besar di **Tampilan Kiosk (`/pengumuman`)** pada sub-tab *Sesi Masuk*, *Sesi Pulang*, atau *Semua Sesi*.

### Mingguan / Bulanan
- Unduh salinan cadangan database secara berkala melalui **Cloud Backup (`/backup`) -> Unduh Backup JSON** dan simpan di Google Drive / komputer TU.
- Periksa sesi aktif staf di **Kelola Akun (`/pengguna`)** jika ada staf yang melaporkan gagal login karena batas 2 perangkat penuh, lalu putus (*revoke*) sesi perangkat yang sudah tidak dipakai.

### Tahunan (Pergantian Tahun Ajaran)
1. **Wajib unduh Backup JSON** di **Cloud Backup (`/backup`)** sebelum memulai.
2. Buka **Arsip & Alumni (`/alumni`)** atau **Data Kelas (`/kelas`)**, lalu klik **Kenaikan Kelas / Rollover Tahun Ajaran**.
3. Tinjau pratinjau promosi otomatis:
   - Kelas `X` naik ke `XI`, kelas `XI` naik ke `XII`.
   - Kelas `XII` otomatis dipindahkan ke sub-tab **Daftar Alumni**.
   - Ringkasan tahun ajaran lama tersimpan di sub-tab **Arsip Tahun Ajaran**.
4. Konfirmasi eksekusi dan perbarui tahun ajaran aktif di **Profil Sekolah**.

---

## 3. Batasan Penting & Keamanan

- **Log Presensi Permanen:** Data presensi (`attendance_records`), log pulang cepat (`early_checkout_logs`), rekap harian, dan matriks bulanan guru bersifat *append-only* (tidak dapat dihapus sembarangan) demi integritas audit.
- **Restore Backup:** Selalu cek pratinjau isi file JSON di menu **Cloud Backup** sebelum menekan konfirmasi pulihkan (*restore*).
- **Akses Multi-Perangkat:** Akun Admin juga dibatasi maksimal 2 perangkat aktif bersamaan; selalu klik **Keluar** jika meminjam komputer lain.

---

## Referensi Terkait
- [Kamus Lengkap Semua Menu & Sub-Menu](./menu-reference.md)
- [Troubleshooting & FAQ](./troubleshooting-faq.md)
