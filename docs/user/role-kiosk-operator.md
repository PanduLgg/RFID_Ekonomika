# Panduan Pengguna - Operator Kiosk / Petugas Gerbang (`kiosk`)

Panduan ini ditujukan untuk petugas gerbang / satpam / operator yang menyiapkan dan menjaga komputer **Kiosk RFID** di `Pintu Depan` dan `Pintu Belakang`.

---

## 1. Persiapan Pagi Sebelum Siswa Datang

1. Nyalakan PC/Laptop Kiosk dan pastikan kabel **USB RFID Reader** terpasang dengan baik.
2. Buka browser (Chrome/Edge) dan masuk ke alamat aplikasi (`/kiosk`).
3. Jika diminta login, masuk menggunakan akun khusus role **`kiosk`** (atau biarkan layar Kiosk publik aktif sesuai kebijakan sekolah).
   - *Catatan:* Akun `kiosk` tidak terkena batas 2 perangkat sehingga gerbang depan dan belakang dapat memakai akun yang sama.
4. Pastikan pilihan gerbang di layar sesuai lokasi fisik: **`Pintu Depan`** atau **`Pintu Belakang`**.
5. Tekan tombol **Fullscreen** (atau `F11`) agar tampilan penuh dan rapi di monitor.
6. Pastikan speaker komputer menyala agar siswa dan petugas mendengar bunyi konfirmasi saat tap kartu.

---

## 2. Memahami 5 Status (Fase) Layar Kiosk

Layar Kiosk berpindah fase secara otomatis mengikuti jadwal dari Admin:

| Fase | Arti di Lapangan | Tindakan Petugas |
| :--- | :--- | :--- |
| **Terkunci (`locked` / Night Lock)** | Di luar jam operasional atau dikunci oleh Admin | Biarkan terkunci. Jika perlu dibuka di luar jadwal, hubungi Admin atau masukkan **PIN Kiosk**. |
| **Pra-Masuk (`pre_entry`)** | Gerbang belum mulai menerima presensi masuk | Tunggu hingga jam masuk dibuka otomatis. |
| **Masuk (`masuk`)** | Jam masuk normal (tepat waktu) | Arahkan siswa & guru menempelkan kartu satu per satu. |
| **Terlambat (`terlambat`)** | Sudah melewati batas jam masuk | Tap kartu tetap diterima, status tercatat **Terlambat** dengan warna & bunyi khusus. |
| **Pulang (`pulang`)** | Jam pulang sekolah | Arahkan siswa & guru tap kartu pulang sebelum meninggalkan sekolah. |

---

## 3. Aturan Tap Kartu & Pulang Cepat

- **Satu per Satu (*Cooldown*):** Jika siswa menempelkan kartu dua kali berturut-turut dalam jeda singkat, sistem otomatis mengabaikan tap ganda (*cooldown*) agar data tidak duplikat.
- **Kartu Tidak Dikenal:** Jika muncul popup merah (*Kartu belum terdaftar*), arahkan siswa/guru ke ruang Piket atau Kesiswaan untuk dicek/pairing ulang, dan catat sementara lewat **Presensi Manual**.
- **Siswa Pulang Cepat di Jam Belajar:** Siswa yang membawa izin pulang awal dari Guru Piket/Kesiswaan dapat langsung menempelkan kartu di Kiosk. Jika tiketnya masih aktif, layar akan menerima tap pulang cepat dan menandai tiket sudah terpakai.
- **Global Listener:** Usahakan jendela browser Kiosk selalu aktif di depan (tidak tertutup aplikasi lain seperti Word/Notepad) karena RFID reader bekerja seperti keyboard.

---

## 4. Jika Internet Sekolah Putus (Mode Offline)

**Jangan panik dan jangan tutup browser!** Aplikasi dilengkapi fitur *offline-first*:
1. Tetap lanjutkan proses tap kartu siswa dan guru seperti biasa.
2. Data tap akan tersimpan aman di antrean lokal perangkat (*offline queue*).
3. Begitu internet kembali normal, aplikasi akan otomatis menyinkronkan antrean ke Cloud Firestore.
4. **Larangan:** Jangan klik *Clear Cache / Clear Browser Data* saat masih ada antrean offline yang belum tersinkronisasi.

---

## 5. Penutupan Sore Hari

- Saat jam operasional selesai, layar Kiosk akan otomatis masuk mode **Night Lock** sesuai jadwal Admin.
- Anda juga dapat mengunci layar secara manual menggunakan tombol kunci (memerlukan **PIN Kiosk** untuk membuka kembali).
- Sebelum mematikan komputer, pastikan tidak ada indikator antrean offline yang tertunda.
