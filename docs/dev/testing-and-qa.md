# Panduan Testing & Quality Assurance

Proyek menggunakan **Vitest 5 + JSDOM** untuk pengujian unit dan verifikasi otomatis sebelum merge.

---

## 1. Perintah Testing & Verifikasi

```bash
# Menjalankan seluruh unit test sekali jalan (CI / non-interactive)
npm run test:run

# Menjalankan mode watch saat mengembangkan fitur
npm run test:watch

# Menjalankan satu file test spesifik
npx vitest run src/lib/permissions.test.ts

# Verifikasi standar (TypeScript + Unit Test)
npm run verify

# Verifikasi penuh sebelum PR / rilis (TypeScript + Unit Test + Build)
npm run verify:all
```

> **Penting:** Selalu gunakan `npm run test:run` (bukan `vitest` tanpa `run`) pada pipeline CI atau automasi agar proses tidak tertahan di mode watch.

---

## 2. Daftar 10 File Unit Test Eksisting

| File Test | Fokus Pengujian |
| :--- | :--- |
| `src/components/kiosk/mobile/mobileKioskConfig.test.ts` | Routing mode Kiosk Mobile adaptif per role (`admin`, `guru_piket`, `kesiswaan`, publik) |
| `src/lib/audio.test.ts` | Utilitas synthesizer audio Web Audio API |
| `src/lib/dateUtils.test.ts` | Format & parsing tanggal lokal WIB (`formatLocalYYYYMMDD`, dll.) |
| `src/lib/permissions.test.ts` | Evaluasi 22 `PermissionKey`, role default, legacy map, dan admin override |
| `src/lib/schoolStatsUtils.test.ts` | Kalkulasi statistik & analitik profil sekolah |
| `src/lib/storage.userAuth.test.ts` | Logika autentikasi & manajemen sesi user |
| `src/services/earlyCheckoutService.test.ts` | Siklus tiket & log izin pulang awal |
| `src/services/kioskRemoteService.test.ts` | Kontrol remote & evaluasi heartbeat PC Kiosk |
| `src/services/parentStatusService.test.ts` | Hashing SHA-256 & pemetaan status Portal Orang Tua |
| `src/services/scheduleService.test.ts` | Evaluasi 5 fase jadwal (`locked`, `pre_entry`, `masuk`, `terlambat`, `pulang`), Night Lock & override |

---

## 3. Standar Menulis Test Baru

1. **Letakkan file test bersebelahan (*co-located*)** dengan file sumbernya (`*.test.ts` / `*.test.tsx`).
2. **Jangan pernah memanggil Firestore produksi di dalam unit test.** Gunakan mocking `vi.mock(...)` untuk modul Firebase dan reset `localStorage.clear()` pada `beforeEach`.
3. **Wajib uji kasus batas (*edge cases*):**
   - Pergantian hari sekitar tengah malam WIB (`00:00 - 06:59 WIB`).
   - Role tanpa izin yang mencoba mengakses rute/aksi terlarang.
   - Mode offline & duplikasi ID/UID.
