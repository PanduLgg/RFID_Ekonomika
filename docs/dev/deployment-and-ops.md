# Deployment & Operasional Produksi

Panduan untuk men-deploy, memantau, dan melakukan pemulihan darurat aplikasi **RFID Ekonomika** pada Vercel dan Firebase.

---

## 1. Deployment ke Vercel (SPA)

Konfigurasi rewrite SPA sudah tersedia di `vercel.json` agar seluruh rute React Router (`/dashboard`, `/kiosk`, `/izin-pulang-awal`, dll.) tidak menghasilkan 404 saat di-refresh.

### Checklist Deploy Pertama Kali
1. Hubungkan repositori Git ke proyek Vercel.
2. Konfigurasi Build Settings:
   - **Framework Preset:** Vite
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
3. Isi **Environment Variables** pada Vercel Project Settings:
   - `VITE_FIREBASE_API_KEY`
   - `VITE_FIREBASE_AUTH_DOMAIN`
   - `VITE_FIREBASE_PROJECT_ID`
   - `VITE_FIREBASE_STORAGE_BUCKET`
   - `VITE_FIREBASE_MESSAGING_SENDER_ID`
   - `VITE_FIREBASE_APP_ID`
   - *(Opsional)* `VITE_FIREBASE_DATABASE_ID` jika menggunakan named database.

---

## 2. Pengelolaan `firestore.rules`

- File `firestore.rules` di root repositori merupakan sumber kebenaran aturan keamanan server Firestore.
- **Aturan Tim:** Perubahan dan deployment `firestore.rules` hanya boleh dilakukan oleh maintainer/owner proyek setelah ditinjau bersama, terutama karena koleksi log presensi dikunci `allow delete: if false` dan `parent_status` dikunci `allow list: if false`.

---

## 3. Strategi Backup & Pemulihan Darurat

### Backup Berkala (SOP Mingguan)
- Admin mengunduh file cadangan penuh melalui menu **Cloud Backup (`/backup`) -> Unduh Backup JSON**.
- Simpan file cadangan di penyimpanan terpisah (misalnya Google Drive resmi sekolah dengan format nama tanggal).

### Pemulihan Saat Terjadi Insiden Data
1. Pastikan seluruh perangkat Kiosk sementara diarahkan ke mode terkunci atau tidak sedang melakukan restore bersamaan.
2. Login sebagai `admin`, buka **Cloud Backup (`/backup`)**.
3. Unggah berkas JSON backup terakhir, periksa **Pratinjau Data** (jumlah siswa, guru, kelas, jadwal), lalu konfirmasi pemulihan.
4. Jika terjadi ketidaksinkronan Portal Orang Tua setelah pemulihan, buka **Data Siswa (`/siswa`)** dan jalankan **Rebuild Indeks Portal Orang Tua**.

---

## 4. Pemantauan Kesehatan Lapangan

- Gunakan **Jadwal & Kunci Kiosk (`/pengaturan`)** atau **Admin Mobile Kiosk (`/kiosk` di HP)** untuk memantau *heartbeat* setiap PC Kiosk gerbang.
- Pastikan seluruh PC Kiosk tidak mengalami `QuotaExceededError` dengan tidak menyimpan data tidak perlu di browser yang sama dan memastikan indikator antrean offline selalu kembali ke `0` saat online.
