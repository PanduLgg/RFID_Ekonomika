# Sistem Desain: Modern Soft Slate & Midnight Slate

Dokumentasi arsitektur desain antarmuka, token visual, spesifikasi geometri, dan kelas CSS bersama untuk aplikasi **Smart RFID Attendance & Monitoring System (RFID_Ekonomika)**.

---

## 1. Filosofi & Arah Desain (Modern Soft Slate)

Sistem desain **Modern Soft Slate** mendukung penuh **Light Mode (Soft Porcelain Slate)** dan **Dark Mode (Midnight Slate)** dengan prioritas keterbacaan tinggi, hierarki visual bersih, dan konsistensi lintas perangkat (Monitor Kiosk 16:9, Desktop Dashboard, hingga Mobile).

### Prinsip Utama:
1. **Kelembutan Terstruktur**: Kontainer dan kartu menggunakan radius **12px (`rounded-xl`)** atau **16px (`rounded-2xl`)** untuk panggung utama/modal, sedangkan tombol dan kontrol input menggunakan **8px (`rounded-lg`)**.
2. **Dukungan Dual-Theme Adaptif**: Seluruh komponen Dashboard wajib adaptif terhadap `.dark` menggunakan CSS variables atau kelas Tailwind `dark:` tanpa override `!important` yang rapuh.
3. **Kiosk Full-Width Hero-First**: Layar Kiosk Desktop menggunakan layout 1 kolom penuh (*Minimalist Self-Check-in*) tanpa *split screen* agar Jam Digital dan Area Tempel Kartu selalu dominan.
4. **Disiplin Warna Semantik**:
   - **Blue (`#2563eb`)** sebagai aksen primer navigasi dan aksi utama Dashboard.
   - **Emerald (`#10b981`)** untuk status hadir tepat waktu & koneksi aktif.
   - **Amber (`#f59e0b`)** untuk status terlambat, peringatan, & antrean offline.
   - **Rose (`#ef4444`)** untuk status ditolak, alpa, dan aksi destruktif.

---

## 2. Palet Token Warna (CSS Variables)

| Token | Light Mode (Soft Porcelain) | Dark Mode (Midnight Slate) | Penggunaan |
| :--- | :--- | :--- | :--- |
| `--canvas-bg` | `#f1f5f9` | `#0b1120` | Latar belakang kanvas utama aplikasi |
| `--sidebar-bg` | `#ffffff` | `#0f172a` | Latar belakang panel navigasi samping |
| `--surface-bg` | `#ffffff` | `#151f32` | Kartu kontainer (`.ui-card`), modal, header |
| `--bg-surface-muted` | `#f8fafc` | `rgba(15, 23, 42, 0.6)` | Permukaan sekunder, sub-card, footer modal |
| `--border-color` | `#e2e8f0` | `#334155` | Garis tepi kartu, pemisah, dan tabel |
| `--text-primary` | `#0f172a` | `#f8fafc` | Judul halaman, nilai KPI, nama siswa/guru |
| `--text-secondary` | `#475569` | `#cbd5e1` | Label, metadata, deskripsi |
| `--text-muted` | `#64748b` | `#94a3b8` | Placeholder, caption, timestamp |
| `--brand-primary` | `#2563eb` | `#2563eb` | Tombol aksi utama & state aktif navigasi |

---

## 3. Aturan Geometri & Skala Kontrol

```text
[ Hero Stage / Modal Dialog ] -> 16px (rounded-2xl)
[ Cards & Table Wrappers    ] -> 12px (rounded-xl)
[ Buttons, Inputs, Selects  ] ->  8px (rounded-lg), tinggi standar h-9 (36px) atau h-10 (40px)
[ Badges & Status Pills     ] ->  6px (rounded-md) atau rounded-full untuk status live
[ Avatars & Status Dots     ] ->  rounded-lg (square) / rounded-full (dot)
```

---

## 4. Tipografi & Disiplin Numerik

Font utama seragam: **Plus Jakarta Sans** (`system-ui`, `sans-serif`), dengan **font-mono + tabular-nums** wajib pada seluruh angka (Jam Digital, NISN, NIP, UID RFID, statistik KPI, durasi keterlambatan) untuk mencegah pergeseran layout saat diperbarui real-time.

---

## 5. Kelas Utility Bersama (`src/styles/ui-components.css`)

- `.ui-canvas`: Latar belakang kanvas adaptif Light/Dark.
- `.ui-card`: Kontainer kartu standar (`rounded-xl`, border halus, adaptif Light/Dark).
- `.ui-input`: Input & select seragam (`h-10`, `rounded-lg`, focus ring biru).
- `.ui-btn-secondary`: Tombol netral/sekunder seragam.
- `.ui-surface-muted`: Kontainer sub-panel.
- `.ui-label`: Label form standar (`12px`, `font-semibold`).
