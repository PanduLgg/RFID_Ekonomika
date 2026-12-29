# Cheat Sheet Siap Cetak (1 Halaman per Area)

Halaman ini berisi ringkasan 1 lembar yang dapat langsung dicetak (A4/A5) dan ditempel di **Pos Gerbang Kiosk** serta **Meja Guru Piket**.

---

## LEMBAR 1: Tempel di Samping PC Kiosk Gerbang

### Checklist Pagi Kiosk RFID
- [ ] Kabel **USB RFID Reader** terpasang kencang.
- [ ] Browser terbuka di `/kiosk` dalam mode **Fullscreen (`F11`)** dan berada paling depan.
- [ ] Gerbang sudah benar: **`Pintu Depan`** atau **`Pintu Belakang`**.
- [ ] Speaker menyala (uji bunyi saat tap pertama).

### Arti Warna & Tindakan Cepat
- **Hijau (Hadir / Pulang):** Presensi berhasil dicatat.
- **Kuning / Oranye (Terlambat):** Presensi tetap tercatat dengan keterangan terlambat.
- **Merah (Tidak Dikenal):** Kartu belum terhubung -> arahkan ke **Guru Piket / Kesiswaan** untuk presensi manual & pairing ulang.
- **Layar Terkunci (Night Lock):** Di luar jam operasional -> gunakan **PIN Kiosk** atau hubungi Admin.

### Darurat Internet Putus
1. **JANGAN tutup browser dan JANGAN hapus cache!**
2. Tetap lanjutkan tap kartu seperti biasa (tersimpan otomatis di antrean lokal).
3. Saat internet kembali menyala, data akan tersinkronisasi otomatis ke Cloud.

---

## LEMBAR 2: Tempel di Meja Ruang Guru Piket

### 4 Tugas Utama Harian Guru Piket
1. **Siswa Lupa Kartu / Sakit / Izin / Dispensasi:**
   - Klik tombol **Presensi Manual** di Sidebar -> cari nama -> pilih status -> simpan.
2. **Siswa Pulang Sebelum Jam Pulang:**
   - Buka **Izin Pulang Awal (`/izin-pulang-awal`)** -> isi siswa, alasan, penjemput, guru pemberi izin -> **Terbitkan Tiket** (untuk tap di gerbang) atau **Eksekusi Pulang Manual**.
3. **Pantau Kehadiran Saat Keliling (Lewat HP):**
   - Buka `/login` di HP -> masuk akun Piket -> buka `/kiosk` -> pilih 4 kartu KPI (*Siswa Masuk/Absen*, *Guru Hadir/Absen*).
4. **Cetak Rekap Harian / Bulanan:**
   - Buka **Rekap Siswa (`/laporan`)** atau **Matriks Bulanan (`/matriks-bulanan`)** -> pilih tanggal/kelas -> klik **Excel / Cetak PDF**.

### Catatan Akun
- Maksimal **2 perangkat aktif bersamaan** per akun staf. Jika perangkat ke-3 ditolak, logout di perangkat lama atau hubungi Admin.
