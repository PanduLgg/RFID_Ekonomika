# ADR 003: Pencarian Portal Orang Tua Menggunakan Hash SHA-256 (`parent_status`)

- **Status:** Diterima (Aktif)
- **Konteks:** Orang tua perlu mengecek status kehadiran anak dari HP tanpa harus dibuatkan ratusan akun login terpisah, namun data pribadi siswa (PII) tidak boleh bisa dilihat atau di-scrape oleh pihak luar.

## Keputusan
Menyediakan koleksi proyeksi khusus `parent_status/{lookupHash}` di mana `lookupHash` adalah hash SHA-256 dari kombinasi `NISN|birthDate` siswa. Pada `firestore.rules`, koleksi ini hanya mengizinkan `allow get: if true;` (membaca tepat 1 dokumen bila mengetahui hash) dan melarang `allow list: if false;` (mencegah enumerasi seluruh koleksi).

## Konsekuensi
- **Positif:** Pengalaman orang tua sangat mudah (tanpa login/password), nol kebocoran daftar siswa, dan hanya membaca 1 dokumen Firestore per permintaan.
- **Negatif / Perhatian Developer:**
  - Setiap perubahan NISN atau tanggal lahir siswa harus menyinkronkan ulang dokumen `parent_status` (tersedia tombol *Rebuild Indeks Portal Orang Tua* di halaman Data Siswa untuk sinkronisasi massal).
  - Tampilan mobile publik `/kiosk` tidak boleh menampilkan live feed kehadiran siswa lain.
