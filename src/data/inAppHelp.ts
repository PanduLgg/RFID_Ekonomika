import { Role } from '../types';

export interface TabHelpGuide {
  id: string;
  title: string;
  category: string;
  summary: string;
  subMenus?: string[];
  steps: string[];
  tips?: string[];
}

export interface RoleHelpGuide {
  role: Role;
  roleLabel: string;
  summary: string;
  dailyFlow: { phase: string; detail: string }[];
  mobileNote: string;
}

export interface HelpFaqItem {
  id: string;
  question: string;
  answer: string;
  roles: Role[];
  keywords: string[];
}

export const TAB_HELP_GUIDES: Record<string, TabHelpGuide> = {
  overview: {
    id: 'overview',
    title: 'Ringkasan Dashboard',
    category: 'Operasional',
    summary: 'Pusat pemantauan cepat statistik kehadiran hari ini, grafik tren mingguan, dan panel aksi cepat.',
    subMenus: ['Kartu KPI Harian', 'Grafik Kehadiran Mingguan', 'Panel Siswa Terlambat & Tiket Pulang Awal'],
    steps: [
      'Cek kartu KPI di bagian atas untuk melihat jumlah siswa hadir, terlambat, izin/sakit, dan belum hadir.',
      'Pantau grafik mingguan untuk membandingkan tingkat kehadiran beberapa hari terakhir.',
      'Klik item pada Panel Aksi untuk langsung menindaklanjuti siswa terlambat atau tiket pulang awal.'
    ],
    tips: [
      'Gunakan tombol Presensi Manual di sidebar jika ada siswa lupa kartu atau mengirim surat sakit/izin.'
    ]
  },
  early_checkout: {
    id: 'early_checkout',
    title: 'Izin Pulang Awal',
    category: 'Operasional',
    summary: 'Mengelola penerbitan tiket pulang lebih awal sebelum jam pulang sekolah beserta riwayat dan akumulasinya.',
    subMenus: [
      'Terbitkan Tiket & Hari Ini',
      'Riwayat Harian',
      'Riwayat Bulanan',
      'Akumulasi Bulanan'
    ],
    steps: [
      'Pada sub-tab Terbitkan Tiket & Hari Ini, pilih nama siswa dan alasan (Sakit, Izin Keluarga, Dispensasi Sekolah, Lainnya).',
      'Isi nama penjemput, bukti verifikasi, guru pemberi izin, dan masa berlaku tiket (15/30/60 menit atau sepanjang hari).',
      'Klik Terbitkan Tiket agar siswa bisa tap di Kiosk gerbang, atau pilih Eksekusi Pulang Manual jika siswa tidak membawa kartu.'
    ],
    tips: [
      'Cek sub-tab Akumulasi Bulanan untuk memantau siswa yang paling sering izin pulang awal sebagai bahan evaluasi BK.'
    ]
  },
  leaderboard: {
    id: 'leaderboard',
    title: 'Urutan & Peringkat Siswa',
    category: 'Operasional',
    summary: 'Menampilkan urutan kedatangan harian, peringkat siswa paling rajin (terpagi), dan siswa paling sering terlambat.',
    subMenus: ['Urutan Hari Ini (Admin/Kesiswaan)', 'Top Siswa Terpagi', 'Top Siswa Terlambat'],
    steps: [
      'Pilih sub-tab yang ingin dilihat sesuai kebutuhan pemantauan.',
      'Gunakan filter periode atau kelas untuk mempersempit daftar peringkat.'
    ]
  },
  teacher_leaderboard: {
    id: 'teacher_leaderboard',
    title: 'Kehadiran & Jam Kerja Guru',
    category: 'Operasional',
    summary: 'Memantau urutan kedatangan Guru & PTK hari ini beserta peringkat kedisiplinan dan akumulasi durasi jam kerja.',
    steps: [
      'Pantau daftar Guru & PTK yang sudah tap masuk maupun belum hadir hari ini.',
      'Lihat ringkasan durasi jam kerja sebagai bahan pemantauan KBM harian.'
    ]
  },
  reports: {
    id: 'reports',
    title: 'Rekap Siswa',
    category: 'Laporan & Matriks',
    summary: 'Menampilkan log presensi siswa harian atau rentang tanggal lengkap dengan filter kelas, status, dan ekspor Excel/PDF.',
    steps: [
      'Tentukan tanggal atau rentang tanggal yang ingin direkap.',
      'Filter berdasarkan kelas, status kehadiran, atau ketik nama/NIS di kotak pencarian.',
      'Klik Ekspor Excel (.xlsx) atau Cetak PDF resmi dengan kop surat sekolah.'
    ],
    tips: [
      'Log presensi bersifat permanen (append-only) demi integritas audit sehingga tidak dapat dihapus.'
    ]
  },
  monthly_matrix: {
    id: 'monthly_matrix',
    title: 'Matriks Bulanan Siswa',
    category: 'Laporan & Matriks',
    summary: 'Menampilkan tabel matriks kehadiran siswa tanggal 1 sampai 31 per kelas untuk satu bulan penuh.',
    steps: [
      'Pilih Bulan, Tahun, dan Kelas yang diinginkan.',
      'Periksa kolom ringkasan total Hadir, Terlambat, Sakit, Izin, Alpa, dan Pulang Cepat di sisi kanan.',
      'Gunakan tombol Cetak A4 atau Ekspor Excel untuk arsip wali kelas dan buku induk.'
    ]
  },
  late_reports: {
    id: 'late_reports',
    title: 'Rekap Keterlambatan',
    category: 'Laporan & Matriks',
    summary: 'Menganalisis frekuensi serta total menit keterlambatan siswa dan mencatat tindak lanjut pembinaan BK/Kesiswaan.',
    steps: [
      'Pilih rentang tanggal dan filter kelas untuk melihat daftar siswa terlambat.',
      'Bagi Admin dan Kesiswaan, klik tombol Tindak Lanjut pada baris siswa untuk mencatat pembinaan atau panggilan orang tua.'
    ]
  },
  teacher_reports: {
    id: 'teacher_reports',
    title: 'Kehadiran & Rekap Guru',
    category: 'Laporan & Matriks',
    summary: 'Pemantauan kehadiran harian fleksibel, akumulasi durasi jam kerja, serta ekspor laporan resmi (Excel, CSV, PDF) Guru & PTK tanpa status keterlambatan.',
    steps: [
      'Gunakan tab Kehadiran Harian untuk melihat siapa yang sudah masuk, sedang bertugas, hadir lengkap, atau belum presensi.',
      'Beralih ke tab Rekap & Jam Kerja untuk melihat akumulasi jam kerja mingguan/bulanan dan peringkat dedikasi jam kerja.',
      'Klik Ekspor & Cetak untuk mengunduh Excel, CSV, atau mencetak PDF ber-kop surat resmi.'
    ]
  },
  teacher_monthly_matrix: {
    id: 'teacher_monthly_matrix',
    title: 'Matriks Bulanan Guru',
    category: 'Laporan & Matriks',
    summary: 'Blangko matriks kehadiran tanggal 1 sampai 31 khusus Guru & PTK dalam satu bulan.',
    steps: [
      'Pilih Bulan dan Tahun yang ingin ditampilkan.',
      'Cetak atau ekspor ke Excel untuk keperluan rekapitulasi bulanan.'
    ]
  },
  school_profile: {
    id: 'school_profile',
    title: 'Profil Sekolah',
    category: 'Data Master',
    summary: 'Mengelola identitas sekolah, pejabat penandatangan, analitik profil, serta aset cetak resmi (Kop Surat, TTD, Stempel).',
    subMenus: ['Identitas & Pejabat', 'Analitik Profil (4 Grafik)', 'Aset Cetak & Live A4 Preview'],
    steps: [
      'Lengkapi nama sekolah, NPSN, alamat, tahun ajaran aktif, dan nama pejabat penandatangan.',
      'Unggah Kop Surat, Tanda Tangan Digital, dan Stempel pada bagian Aset Cetak.',
      'Periksa tampilan akhir dokumen pada Live A4 Preview lalu simpan perubahan.'
    ],
    tips: [
      'Aset cetak (TTD & stempel) disimpan terpisah secara privat khusus staf, tidak terekspos ke publik.'
    ]
  },
  students: {
    id: 'students',
    title: 'Data Siswa',
    category: 'Data Master',
    summary: 'Mengelola master data siswa aktif, pairing kartu RFID/Mifare, impor massal Excel/CSV, dan rebuild indeks Portal Orang Tua.',
    subMenus: ['CRUD Siswa', 'Pairing Kartu RFID & Mifare', 'Impor Massal Excel/CSV', 'Rebuild Indeks Portal Ortu'],
    steps: [
      'Klik Tambah Siswa untuk input satuan, atau gunakan Impor Massal Excel/CSV untuk banyak siswa sekaligus.',
      'Pastikan NISN dan Tanggal Lahir diisi akurat agar Portal Wali Murid dapat menemukan data anak.',
      'Klik ikon Pairing Kartu pada baris siswa lalu tempelkan kartu RFID pada reader USB.',
      'Setelah perubahan massal NISN/tanggal lahir, klik Rebuild Indeks Portal Orang Tua.'
    ]
  },
  teachers: {
    id: 'teachers',
    title: 'Data Guru',
    category: 'Data Master',
    summary: 'Mengelola master data Guru & PTK, pairing kartu RFID, validasi duplikasi NIP/UID, dan impor massal Excel/CSV.',
    steps: [
      'Tambahkan data Guru & PTK secara satuan atau gunakan Impor Massal Excel/CSV.',
      'Lakukan Pairing Kartu RFID pada setiap guru agar dapat melakukan tap masuk dan pulang di Kiosk.'
    ]
  },
  classes: {
    id: 'classes',
    title: 'Data Kelas',
    category: 'Data Master',
    summary: 'Mengelola daftar rombongan belajar (Rombel/Kelas) dan memicu wizard kenaikan kelas tahun ajaran baru.',
    steps: [
      'Tambah kelas baru sebelum mengimpor data siswa.',
      'Jika mengubah nama kelas, sistem otomatis memperbarui nama kelas pada siswa terkait.',
      'Gunakan tombol Kenaikan Kelas saat pergantian tahun ajaran (wajib backup JSON terlebih dahulu).'
    ]
  },
  alumni_archive: {
    id: 'alumni_archive',
    title: 'Arsip & Alumni',
    category: 'Data Master',
    summary: 'Menyimpan daftar lulusan kelas XII (Alumni) dan arsip ringkasan presensi tahun ajaran sebelumnya.',
    subMenus: ['Daftar Alumni', 'Arsip Tahun Ajaran', 'Wizard Rollover Tahun Ajaran'],
    steps: [
      'Unduh Backup JSON terlebih dahulu di menu Cloud Backup sebelum menjalankan Rollover.',
      'Buka wizard Rollover Tahun Ajaran dan tinjau pratinjau promosi kelas X -> XI -> XII serta kelulusan XII ke Alumni.',
      'Konfirmasi eksekusi dan perbarui tahun ajaran aktif di Profil Sekolah.'
    ]
  },
  schedule: {
    id: 'schedule',
    title: 'Jadwal & Kunci Kiosk',
    category: 'Sistem',
    summary: 'Mengatur jam masuk/terlambat/pulang, cooldown tap, Night Lock, PIN Kiosk, serta remote control & heartbeat PC Kiosk.',
    subMenus: ['Jam Operasional & Toleransi', 'Night Lock & PIN Kiosk', 'Remote Control & Heartbeat PC', 'Arsip Harian Manual'],
    steps: [
      'Atur jam buka gerbang, batas masuk, batas terlambat, jam pulang, dan durasi cooldown anti-double-tap.',
      'Aktifkan Night Lock untuk mengunci layar otomatis di luar jam sekolah dan atur PIN Kiosk rahasia.',
      'Gunakan panel Remote Control untuk melihat PC Kiosk online dan mengirim mode Auto, Tutup, atau Override.'
    ]
  },
  announcements: {
    id: 'announcements',
    title: 'Tampilan Kiosk',
    category: 'Sistem',
    summary: 'Mengatur tema layar Kiosk, warna jam digital, teks berjalan (Running Text) per sesi, dan preset ucapan hari besar.',
    subMenus: ['Sesi Masuk', 'Sesi Pulang', 'Semua Sesi', 'Preset Ucapan Hari Besar'],
    steps: [
      'Pilih sub-tab Sesi Masuk, Sesi Pulang, atau Semua Sesi untuk mengatur teks berjalan yang tampil di layar gerbang.',
      'Gunakan Preset Ucapan Hari Besar untuk memasang pengumuman hari nasional atau agenda ujian secara instan.'
    ]
  },
  users: {
    id: 'users',
    title: 'Kelola Akun',
    category: 'Sistem',
    summary: 'Mengelola akun login staf, kustomisasi 22 izin RBAC granular, reset password, dan memutus sesi perangkat aktif.',
    steps: [
      'Buat akun terpisah untuk Admin, Guru Piket, Kesiswaan, dan Operator Kiosk.',
      'Centang atau lepas 22 izin granular sesuai tugas masing-masing akun.',
      'Jika staf gagal login karena batas 2 perangkat penuh, buka daftar Sesi Aktif akun tersebut lalu putus (revoke) perangkat lama.'
    ]
  },
  backup: {
    id: 'backup',
    title: 'Cloud Backup',
    category: 'Sistem',
    summary: 'Mengunduh salinan database penuh (JSON), memulihkan data ke Cloud dengan pratinjau, dan mengelola sinkronisasi offline.',
    steps: [
      'Klik Unduh Backup JSON secara rutin (minimal seminggu sekali) dan simpan di penyimpanan aman.',
      'Untuk memulihkan data, unggah file JSON backup, periksa Pratinjau Data, lalu konfirmasi Restore.',
      'Gunakan Pusat Kontrol Offline jika ada transaksi tertunda saat koneksi internet terputus.'
    ]
  },
  rfid_simulator: {
    id: 'rfid_simulator',
    title: 'Simulator RFID',
    category: 'Sistem',
    summary: 'Alat uji coba tap kartu RFID tanpa scanner fisik untuk memastikan jadwal, status, dan gerbang bekerja normal.',
    steps: [
      'Pilih siswa/guru dari daftar atau ketik nomor UID kartu.',
      'Pilih lokasi gerbang (Pintu Depan / Pintu Belakang) lalu tekan Simulasi Tap.',
      'Periksa hasil log debugging untuk memverifikasi respons sistem.'
    ]
  }
};

export const ROLE_HELP_GUIDES: Record<Role, RoleHelpGuide> = {
  admin: {
    role: 'admin',
    roleLabel: 'Administrator',
    summary: 'Memiliki akses penuh ke 19 menu Dashboard, 22 izin RBAC, konfigurasi Kiosk, backup cloud, dan kontrol remote gerbang.',
    dailyFlow: [
      { phase: 'Pagi', detail: 'Pastikan PC Kiosk gerbang berstatus online melalui Jadwal & Kunci Kiosk atau Admin Mobile Kiosk di HP.' },
      { phase: 'Siang', detail: 'Kelola permintaan ubah akun/sesi penuh di Kelola Akun serta perbarui Running Text jika ada pengumuman.' },
      { phase: 'Mingguan', detail: 'Unduh Backup JSON di menu Cloud Backup sebagai arsip cadangan sekolah.' },
      { phase: 'Tahunan', detail: 'Jalankan Backup JSON lalu eksekusi Kenaikan Kelas & Rollover Tahun Ajaran di Arsip & Alumni.' }
    ],
    mobileNote: 'Saat login sebagai Admin di HP lalu membuka /kiosk, Anda otomatis masuk ke Admin Mobile Kiosk untuk cek heartbeat PC gerbang dan kirim perintah 1-tap (Auto / Tutup / Override).'
  },
  guru_piket: {
    role: 'guru_piket',
    roleLabel: 'Guru Piket',
    summary: 'Fokus pada operasional kehadiran harian siswa & guru, presensi manual, izin pulang awal, serta ekspor laporan.',
    dailyFlow: [
      { phase: 'Pagi (06.30 - 08.00)', detail: 'Pantau KPI di Ringkasan, catat siswa lupa kartu/sakit/izin lewat tombol Presensi Manual di Sidebar.' },
      { phase: 'Siang (Jam KBM)', detail: 'Terbitkan tiket di menu Izin Pulang Awal jika ada siswa sakit atau dijemput sebelum jam pulang.' },
      { phase: 'Sore', detail: 'Cek Rekap Siswa & Rekap Guru, cetak/ekspor laporan bila diperlukan, dan pastikan status Cloud Synced.' }
    ],
    mobileNote: 'Saat login di HP lalu membuka /kiosk, Anda masuk ke Piket Mobile Kiosk dengan 4 kartu KPI read-only (Siswa Masuk/Absen & Guru Hadir/Absen) plus filter kelas.'
  },
  kesiswaan: {
    role: 'kesiswaan',
    roleLabel: 'Kesiswaan / BK',
    summary: 'Fokus pada pembinaan keterlambatan (tindak lanjut BK), izin pulang awal, serta pengelolaan data induk siswa & kartu RFID.',
    dailyFlow: [
      { phase: 'Pagi', detail: 'Pantau siswa terlambat di Ringkasan dan Rekap Keterlambatan, lalu catat Tindak Lanjut BK.' },
      { phase: 'Siang', detail: 'Kelola Data Siswa baru/pindahan, pairing kartu RFID, dan pantau Akumulasi Bulanan Izin Pulang Awal.' },
      { phase: 'Berkala', detail: 'Jalankan Rebuild Indeks Portal Orang Tua di Data Siswa setelah memperbaiki NISN/tanggal lahir massal.' }
    ],
    mobileNote: 'Saat login di HP lalu membuka /kiosk, Anda masuk ke Kesiswaan Mobile Kiosk khusus siswa (Riwayat Masuk, Belum Masuk, Telat & Izin).'
  },
  kiosk: {
    role: 'kiosk',
    roleLabel: 'Operator Kiosk',
    summary: 'Terminal khusus komputer gerbang depan dan belakang untuk menerima tap kartu RFID sepanjang hari.',
    dailyFlow: [
      { phase: 'Pagi', detail: 'Pastikan kabel USB RFID Reader terpasang, pilih Pintu Depan/Belakang, tekan Fullscreen (F11), dan aktifkan speaker.' },
      { phase: 'Saat Internet Putus', detail: 'Jangan tutup browser dan jangan hapus cache. Lanjutkan tap seperti biasa; data otomatis tersinkron saat online.' },
      { phase: 'Sore', detail: 'Pastikan antrean offline 0 sebelum mematikan komputer; Night Lock mengunci layar otomatis di luar jam sekolah.' }
    ],
    mobileNote: 'Akun kiosk tidak terkena batas maksimal 2 perangkat sehingga gerbang depan dan belakang dapat beroperasi bersamaan.'
  }
};

export const IN_APP_FAQ_ITEMS: HelpFaqItem[] = [
  {
    id: 'faq-session-limit',
    question: 'Gagal login karena batas 2 perangkat aktif penuh?',
    answer: 'Setiap akun staf dibatasi maksimal 2 perangkat aktif bersamaan. Klik Keluar di perangkat lama atau minta Admin memutus (revoke) sesi perangkat lama melalui menu Kelola Akun.',
    roles: ['admin', 'guru_piket', 'kesiswaan'],
    keywords: ['login', 'sesi', 'perangkat', 'device', 'penuh', 'revoke']
  },
  {
    id: 'faq-offline',
    question: 'Bagaimana jika internet sekolah putus saat jam masuk?',
    answer: 'Tetap lanjutkan presensi seperti biasa dan jangan hapus cache browser. Data tersimpan di antrean offline lokal dan otomatis dikirim ke Cloud saat internet kembali. Klik indikator Cloud Sync di Topbar untuk memantau antrean.',
    roles: ['admin', 'guru_piket', 'kesiswaan', 'kiosk'],
    keywords: ['offline', 'internet', 'putus', 'antrean', 'sync', 'cloud']
  },
  {
    id: 'faq-rfid-no-response',
    question: 'Kartu RFID ditempel tetapi Kiosk tidak merespons?',
    answer: 'Pastikan jendela browser /kiosk aktif paling depan (klik area layar sekali), cek apakah fase sedang terkunci (Night Lock), dan pastikan kabel USB reader terpasang baik.',
    roles: ['admin', 'guru_piket', 'kesiswaan', 'kiosk'],
    keywords: ['rfid', 'kartu', 'scan', 'kiosk', 'reader', 'usb']
  },
  {
    id: 'faq-forgot-card',
    question: 'Apa yang dilakukan jika siswa lupa membawa kartu RFID?',
    answer: 'Klik tombol Presensi Manual di Sidebar, cari nama siswa, pilih status (Hadir, Sakit, Izin, atau Dispensasi), tambahkan keterangan singkat, lalu simpan.',
    roles: ['admin', 'guru_piket', 'kesiswaan'],
    keywords: ['lupa', 'kartu', 'manual', 'sakit', 'izin', 'dispensasi']
  },
  {
    id: 'faq-mobile-staff-login',
    question: 'Di HP muncul Portal Wali Murid, bagaimana cara login staf?',
    answer: 'Ketuk tautan "Portal Petugas" di bagian bawah halaman, atau ketuk logo sekolah 5 kali berturut-turut, atau buka langsung alamat /login.',
    roles: ['admin', 'guru_piket', 'kesiswaan'],
    keywords: ['hp', 'mobile', 'login', 'portal', 'petugas', 'logo']
  },
  {
    id: 'faq-parent-not-found',
    question: 'Orang tua melaporkan data anak tidak ditemukan di Portal Wali Murid?',
    answer: 'Periksa NISN dan Tanggal Lahir siswa pada menu Data Siswa. Setelah diperbaiki, tekan tombol Rebuild Indeks Portal Orang Tua agar data langsung terbaca.',
    roles: ['admin', 'kesiswaan'],
    keywords: ['orang tua', 'wali', 'nisn', 'tanggal lahir', 'rebuild', 'portal']
  },
  {
    id: 'faq-print-assets',
    question: 'Kop surat, tanda tangan, atau stempel belum muncul saat cetak PDF?',
    answer: 'Admin dapat mengunggah Kop Surat, TTD Digital, dan Stempel pada menu Profil Sekolah bagian Aset Cetak lalu memastikannya di Live A4 Preview.',
    roles: ['admin'],
    keywords: ['kop', 'stempel', 'ttd', 'tanda tangan', 'pdf', 'cetak']
  },
  {
    id: 'faq-delete-log',
    question: 'Bisakah menghapus log presensi yang sudah tercatat?',
    answer: 'Koleksi log presensi dan log pulang cepat bersifat permanen (append-only) demi integritas audit sekolah sehingga tidak dapat dihapus.',
    roles: ['admin', 'guru_piket', 'kesiswaan'],
    keywords: ['hapus', 'delete', 'log', 'permanen', 'audit']
  }
];

export const PARENT_PORTAL_HELP_STEPS = [
  {
    step: '1',
    title: 'Masukkan NISN & Tanggal Lahir',
    description: 'Ketik NISN siswa tanpa spasi, lalu pilih Tanggal Lahir sesuai data resmi sekolah.'
  },
  {
    step: '2',
    title: 'Ketuk Cek Status Kehadiran',
    description: 'Status jam masuk, pulang, terlambat, atau izin hari ini beserta riwayat 7 hari akan langsung tampil.'
  },
  {
    step: '3',
    title: 'Simpan Otomatis di HP',
    description: 'Data anak tersimpan di HP ini agar besok cukup mengetuk nama anak tanpa mengetik ulang.'
  }
];

export const LOGIN_HELP_ITEMS = [
  {
    title: 'Cukup Masukkan Username',
    description: 'Ketik username akun staf Anda (contoh: piket1), tidak perlu mengetik alamat email lengkap.'
  },
  {
    title: 'Batas Maksimal 2 Perangkat',
    description: 'Akun staf aktif maksimal di 2 perangkat bersamaan. Jika ditolak, keluar di perangkat lama atau hubungi Admin untuk memutus sesi.'
  },
  {
    title: 'Lupa Password atau Akun Nonaktif?',
    description: 'Hubungi Administrator sekolah untuk melakukan reset password melalui menu Kelola Akun.'
  }
];

export function getHelpForTab(tabId?: string): TabHelpGuide {
  if (tabId && TAB_HELP_GUIDES[tabId]) {
    return TAB_HELP_GUIDES[tabId];
  }
  return TAB_HELP_GUIDES.overview;
}

export function getRoleHelpGuide(role?: string): RoleHelpGuide {
  if (role === 'admin' || role === 'super_admin') return ROLE_HELP_GUIDES.admin;
  if (role === 'kesiswaan') return ROLE_HELP_GUIDES.kesiswaan;
  if (role === 'kiosk') return ROLE_HELP_GUIDES.kiosk;
  return ROLE_HELP_GUIDES.guru_piket;
}

export function getFilteredFaqItems(role?: string, query: string = ''): HelpFaqItem[] {
  const normalizedRole: Role =
    role === 'admin' || role === 'super_admin'
      ? 'admin'
      : role === 'kesiswaan'
        ? 'kesiswaan'
        : role === 'kiosk'
          ? 'kiosk'
          : 'guru_piket';

  const q = query.trim().toLowerCase();

  return IN_APP_FAQ_ITEMS.filter((item) => {
    if (!item.roles.includes(normalizedRole)) return false;
    if (!q) return true;
    return (
      item.question.toLowerCase().includes(q) ||
      item.answer.toLowerCase().includes(q) ||
      item.keywords.some((kw) => kw.toLowerCase().includes(q))
    );
  });
}
