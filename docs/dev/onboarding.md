# Onboarding Developer Baru

Panduan cepat agar developer baru dapat menjalankan, memahami, dan menguji proyek **RFID Ekonomika** di komputer lokal dalam waktu kurang dari 10 menit.

---

## 1. Prasyarat Lingkungan

- **Node.js:** v20 LTS atau lebih baru.
- **npm:** v10 atau lebih baru.
- **Git** dan editor **VS Code** (disarankan ekstensi TypeScript & Tailwind CSS IntelliSense).
- *(Opsional untuk mode Cloud)* Akses ke proyek **Firebase Development/Staging** (Authentication Email/Password + Cloud Firestore).

---

## 2. Instalasi Lokal

```bash
# 1. Clone repositori
git clone https://github.com/PanduLgg/RFID_Ekonomika.git
cd RFID_Ekonomika

# 2. Install seluruh dependency
npm install

# 3. Verifikasi awal (typecheck + unit test)
npm run verify
```

---

## 3. Konfigurasi Mode Lokal vs Mode Cloud Firebase

Aplikasi mendukung dua mode otomatis berdasarkan `src/lib/firebase.ts`:

### A. Mode Lokal (`localStorage`) - Tanpa Firebase
- Jika Anda **tidak** membuat `.env.local` (atau `VITE_FIREBASE_API_KEY` / `VITE_FIREBASE_PROJECT_ID` kosong), aplikasi otomatis berjalan dalam **mode lokal** menggunakan `localStorage` dan seed data dari `src/data/initialData.ts`.
- Mode ini sangat cocok untuk pengembangan UI, eksplorasi menu, dan pengujian cepat tanpa risiko menyentuh database Cloud.

### B. Mode Cloud (Firebase Dev/Staging)
1. Salin `.env.example` menjadi `.env.local` (jangan pernah commit `.env.local`).
2. Isi 6 variabel utama dari Firebase Console proyek **staging/dev** (bukan produksi):
   ```env
   VITE_FIREBASE_API_KEY=...
   VITE_FIREBASE_AUTH_DOMAIN=...
   VITE_FIREBASE_PROJECT_ID=...
   VITE_FIREBASE_STORAGE_BUCKET=...
   VITE_FIREBASE_MESSAGING_SENDER_ID=...
   VITE_FIREBASE_APP_ID=...
   ```
3. *(Opsional)* Tambahkan `VITE_FIREBASE_DATABASE_ID` jika menggunakan named database selain `(default)`.

---

## 4. Menjalankan Aplikasi & Verifikasi

| Perintah | Kegunaan |
| :--- | :--- |
| `npm run dev` | Menjalankan dev server Vite di `http://localhost:3000` (pastikan tidak ada server lain di port 3000) |
| `npm run typecheck` | Memeriksa tipe TypeScript (`tsc --noEmit`) |
| `npm run test:run` | Menjalankan seluruh unit test Vitest sekali jalan |
| `npm run test:watch` | Menjalankan Vitest dalam mode interaktif (*watch*) saat coding |
| `npm run verify` | Menjalankan `typecheck` + `test:run` |
| `npm run verify:all` | Menjalankan `typecheck` + `test:run` + `vite build` (wajib lulus sebelum PR) |

---

## 5. Peta Bacaan Wajib Hari Pertama

1. [CONTRIBUTING.md](../../CONTRIBUTING.md) - Aturan kolaborasi, branch, dan PR checklist.
2. [architecture.md](./architecture.md) - Struktur folder, aliran data `storage.ts` vs `services/`.
3. [data-model-firestore.md](./data-model-firestore.md) - Daftar 14 koleksi Firestore dan 31 key `localStorage`.
4. [rbac-and-security.md](./rbac-and-security.md) - 22 `PermissionKey` dan guard rute.
5. [design.md](../../design.md) - Sistem desain UI & token tema (`theme-tokens.css`).
