---
trigger: always_on
---

# Aturan Always-On Proyek RFID_Ekonomika

## 1. Dokumen Acuan Wajib
- Sebelum merancang atau mengubah logika, struktur data, Firestore, auth, atau service: baca `architec.md`.
- Sebelum membuat atau mengubah UI, layout, warna, tabel, atau kelas Tailwind: baca `design.md`.
- Jika `refactor-plan.md` sudah ada di root, baca bagian milestone aktif agar perubahan tetap sesuai urutan refactor.

## 2. Arsitektur & Batasan Keamanan (Wajib)
- Stack utama: Vite + React + TypeScript + Tailwind CSS + Firebase (`presensi-yayasan-ghama`) + Vitest.
- Arsitektur multi-tenant Opsi A: data per unit berada di subkoleksi `/schools/{schoolId}/...`, akun login global di `system_users/{uid}`, serta namespace `schoolId` untuk key `localStorage` dan channel `BroadcastChannel`.
- Gunakan tanggal lokal WIB (`formatLocalYYYYMMDD`), jangan ganti ke UTC.
- Koleksi log (`attendance_records`, `daily_attendance_recap`, `teacher_monthly_matrix`, `early_checkout_logs`) bersifat permanen (`allow delete: if false`).
- Gunakan tanda hubung standar (`-`) sebagai pengganti em-dash dan en-dash pada dokumen maupun teks UI.
- Jangan membaca, mengedit, atau menimpa `.env.local`.
- Jangan mengubah atau men-deploy `firestore.rules` tanpa instruksi eksplisit dari pengguna.
- Jangan menulis, mengubah, atau menghapus data siswa asli di Firestore produksi saat pengujian.
- Jangan menjalankan server dev kedua jika sudah ada server aktif di port `3000`.

## 3. Verifikasi Otomatis Sebelum Melaporkan Selesai
- Setiap selesai mengubah file `.ts`, `.tsx`, atau konfigurasi proyek, jalankan sendiri di terminal:
  1. `npx tsc --noEmit`
  2. `npx vitest run` (wajib memakai `run` agar tidak tertahan di mode watch; ganti ke `npm run verify` jika script tersebut sudah ditambahkan ke `package.json`)
- Jika ada perubahan dependency, konfigurasi build, atau saat menutup milestone besar, jalankan juga `npm run build`.
- Jangan menyatakan tugas selesai sebelum perintah verifikasi lulus tanpa error. Jika error muncul akibat perubahan yang Anda buat, perbaiki dulu lalu jalankan ulang.
- Tutup respons dengan ringkasan singkat berisi file yang diubah dan hasil verifikasi.