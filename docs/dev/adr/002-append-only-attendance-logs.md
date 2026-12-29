# ADR 002: Koleksi Log Presensi Bersifat Append-Only / Immutable

- **Status:** Diterima (Aktif)
- **Konteks:** Data kehadiran siswa dan guru/PTK merupakan catatan resmi sekolah yang digunakan untuk laporan kedisiplinan, rapor, dan administrasi kepegawaian. Penghapusan log secara tidak sengaja atau tidak sah dapat merusak integritas audit.

## Keputusan
Mengunci koleksi `attendance_records`, `early_checkout_logs`, `daily_attendance_recap`, dan `teacher_monthly_matrix` sebagai *append-only / immutable* dengan aturan `allow delete: if false` di `firestore.rules`, serta menonaktifkan operasi hapus destruktif pada kode aplikasi. Selain itu, ID dokumen presensi dibuat deterministik (`att_{YYYY-MM-DD}_{STD|TCH}_{entityId}_{MASUK|PULANG}`) untuk mencegah duplikasi saat retry offline.

## Konsekuensi
- **Positif:** Jejak audit terlindungi dari penghapusan tidak sengaja maupun manipulasi, serta sinkronisasi antrean offline bersifat *idempotent*.
- **Negatif / Perhatian Developer:**
  - Fitur koreksi kehadiran harus dilakukan melalui pembaruan status atau catatan manual yang sah, bukan menghapus dokumen log.
  - Saat rollover tahun ajaran, data historis diarsipkan ke `academic_archives` tanpa menghapus koleksi log secara destruktif dari client.
