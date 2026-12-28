import { Student, Teacher, SchoolSchedule, AttendanceRecord, SystemUser } from '../types';

export const initialSystemUsers: SystemUser[] = [
  {
    id: "usr-admin-1",
    username: "admin",
    passwordHash: "240be518fabd2724ddb6f04eeb1da5967448d7e831c08c8fa822809f74c720a9",
    name: "Super Administrator",
    role: "admin",
    permissions: [
      'view_overview',
      'view_leaderboard',
      'view_teacher_leaderboard',
      'manual_checkin',
      'followup_actions',
      'access_kiosk',
      'manage_students',
      'manage_teachers',
      'manage_classes',
      'manage_alumni',
      'view_reports',
      'view_monthly_matrix',
      'view_teacher_monthly_matrix',
      'view_late_reports',
      'view_teacher_reports',
      'manage_schedule',
      'manage_announcements',
      'test_simulator',
      'manage_backup',
      'manage_users'
    ],
    allowedFeatures: [
      'view_overview',
      'view_leaderboard',
      'view_teacher_leaderboard',
      'manual_checkin',
      'followup_actions',
      'access_kiosk',
      'manage_students',
      'manage_teachers',
      'manage_classes',
      'manage_alumni',
      'view_reports',
      'view_monthly_matrix',
      'view_teacher_monthly_matrix',
      'view_late_reports',
      'view_teacher_reports',
      'manage_schedule',
      'manage_announcements',
      'test_simulator',
      'manage_backup',
      'manage_users'
    ],
    phone: "081234567890",
    email: "admin@sekolah.sch.id",
    isActive: true,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z"
  },
  {
    id: "usr-piket-1",
    username: "gurupiket",
    passwordHash: "73a28f589b034f7b600aeeab9d1fb91e34571694e50cea4958a0648dc8e9ee7e",
    name: "Petugas Guru Piket",
    role: "guru_piket",
    permissions: [
      'view_overview',
      'view_leaderboard',
      'view_teacher_leaderboard',
      'manual_checkin',
      'access_kiosk',
      'view_reports',
      'view_monthly_matrix',
      'view_teacher_monthly_matrix',
      'view_late_reports',
      'view_teacher_reports'
    ],
    allowedFeatures: [
      'view_overview',
      'view_leaderboard',
      'view_teacher_leaderboard',
      'manual_checkin',
      'access_kiosk',
      'view_reports',
      'view_monthly_matrix',
      'view_teacher_monthly_matrix',
      'view_late_reports',
      'view_teacher_reports'
    ],
    phone: "081298765432",
    email: "gurupiket@sekolah.sch.id",
    isActive: true,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z"
  },
  {
    id: "usr-kesiswaan-1",
    username: "kesiswaan",
    passwordHash: "6fbf59d2480301231b5555ff8d3b51cc1aaad2d0a391829c04fd274a440f026e",
    name: "Tim Kesiswaan & Bimbingan Konseling (BK)",
    role: "kesiswaan",
    permissions: [
      'view_overview',
      'view_leaderboard',
      'manual_checkin',
      'followup_actions',
      'access_kiosk',
      'manage_students',
      'view_reports',
      'view_monthly_matrix',
      'view_teacher_monthly_matrix',
      'view_late_reports'
    ],
    allowedFeatures: [
      'view_overview',
      'view_leaderboard',
      'manual_checkin',
      'followup_actions',
      'access_kiosk',
      'manage_students',
      'view_reports',
      'view_monthly_matrix',
      'view_teacher_monthly_matrix',
      'view_late_reports'
    ],
    phone: "081234567891",
    email: "kesiswaan@sekolah.sch.id",
    isActive: true,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z"
  }
];

export const initialSchedule: SchoolSchedule = {
  schoolName: "SMK EKONOMIKA DEPOK",
  foundationName: "YAYASAN PENDIDIKAN EKONOMIKA DEPOK",
  schoolLevel: "SMK",
  schoolSubtitle: "SMART SYSTEM RFID ATTENDANCE",
  npsn: "20268492",
  accreditation: 'TERAKREDITASI "A" (UNGGUL)',
  academicYear: "2026/2027",
  academicSemester: "Ganjil",
  schoolAddress: "Jl. Raya Sawangan No. 45, Pancoran Mas, Kota Depok, Jawa Barat",
  schoolCity: "Kota Depok",
  schoolProvince: "Jawa Barat",
  schoolPostalCode: "16436",
  schoolPhone: "(021) 7788-9900",
  schoolEmail: "info@smkekonomika.sch.id",
  schoolWebsite: "www.smkekonomika.sch.id",
  principalName: "Drs. H. Bambang Sujarwo, M.Pd.",
  principalNip: "196805121994031005",
  entryStartTime: "06:00",
  entryDeadlineTime: "07:15",
  entryEndTime: "08:30",
  exitStartTime: "14:00",
  exitEndTime: "17:00",
  cooldownSeconds: 60, // 60 detik pencegahan double tap
  activeDays: ["Senin", "Selasa", "Rabu", "Kamis", "Jumat"],
  announcementText: "Selamat Datang di SMK EKONOMIKA DEPOK. Harap selalu melakukan Tap Kartu RFID saat Masuk Pagi & Pulang Sore. Utamakan Kedisiplinan & Keselamatan.",
  announcementTextEntry: "SESI MASUK PAGI: Selamat Datang di SMK EKONOMIKA DEPOK. Awali hari dengan penuh semangat dan disiplin. Harap lakukan Tap Kartu RFID pada sensor gerbang.",
  manualGateOverride: false,
  marqueeTheme: "emerald",
  marqueeSpeed: "normal",
  marqueeDisplayMode: "marquee_scroll",
  marqueeFontSize: "base",
  nightLockEnabled: true,
  nightLockStart: "20:00",
  nightLockEnd: "05:00"
};

export const initialTeachers: Teacher[] = [
  {
    id: "tch-001",
    name: "Drs. H. Bambang Sujarwo, M.Pd.",
    nip: "196805121994031005",
    position: "Kepala Sekolah & Guru PKn",
    rfidUid: "TCH-990182",
    gender: "L",
    phone: "081234567890"
  },
  {
    id: "tch-002",
    name: "Siti Rahmawati, S.Pd.",
    nip: "198207192008012015",
    position: "Waka Kurikulum & Guru Matematika",
    rfidUid: "TCH-882190",
    gender: "P",
    phone: "081298765432"
  },
  {
    id: "tch-003",
    name: "Ahmad Fauzi, S.Kom., M.TI.",
    nip: "198903142015021008",
    position: "Kepala Program & Guru Produktif RPL",
    rfidUid: "TCH-773821",
    gender: "L",
    phone: "085611223344"
  },
  {
    id: "tch-004",
    name: "Nurul Aini, S.E., M.M.",
    nip: "198511252010012019",
    position: "Waka Kesiswaan & Guru Akuntansi",
    rfidUid: "TCH-664912",
    gender: "P",
    phone: "087788990011"
  },
  {
    id: "tch-005",
    name: "Budi Hendrawan, S.Pd.",
    nip: "199104082019031011",
    position: "Guru Bahasa Inggris",
    rfidUid: "TCH-551982",
    gender: "L",
    phone: "081399887766"
  }
];

export const initialStudents: Student[] = [
  {
    id: "std-001",
    name: "Ahmad Rizky Pratama",
    nisn: "0068492011",
    class: "X MIPA 1",
    rfidUid: "0008451293",
    gender: "L",
    avatarUrl: ""
  },
  {
    id: "std-002",
    name: "Siti Nurhaliza",
    nisn: "0072849102",
    class: "X MIPA 1",
    rfidUid: "A34F221C",
    gender: "P",
    avatarUrl: ""
  },
  {
    id: "std-003",
    name: "Budi Santoso",
    nisn: "0061928475",
    class: "X MIPA 2",
    rfidUid: "0009988771",
    gender: "L",
    avatarUrl: ""
  },
  {
    id: "std-004",
    name: "Dewi Anggraini",
    nisn: "0073918204",
    class: "X MIPA 2",
    rfidUid: "B891002F",
    gender: "P",
    avatarUrl: ""
  },
  {
    id: "std-005",
    name: "Fajar Hidayat",
    nisn: "0059281740",
    class: "XI IPS 1",
    rfidUid: "0012849201",
    gender: "L",
    avatarUrl: ""
  },
  {
    id: "std-006",
    name: "Gita Permata",
    nisn: "0064829103",
    class: "XI IPS 1",
    rfidUid: "0039281048",
    gender: "P",
    avatarUrl: ""
  },
  {
    id: "std-007",
    name: "Hendrik Wijaya",
    nisn: "0058192847",
    class: "XI IPS 2",
    rfidUid: "0048291048",
    gender: "L",
    avatarUrl: ""
  },
  {
    id: "std-008",
    name: "Indah Lestari",
    nisn: "0061829401",
    class: "XI IPS 2",
    rfidUid: "0009823145",
    gender: "P",
    avatarUrl: ""
  },
  {
    id: "std-009",
    name: "Joko Kusuma",
    nisn: "0049281039",
    class: "XII MIPA 2",
    rfidUid: "0007738210",
    gender: "L",
    avatarUrl: ""
  },
  {
    id: "std-010",
    name: "Kania Putri",
    nisn: "0051829472",
    class: "XII MIPA 2",
    rfidUid: "0006284910",
    gender: "P",
    avatarUrl: ""
  },
  {
    id: "std-011",
    name: "Lukman Hakim",
    nisn: "0048192048",
    class: "XII IPS 1",
    rfidUid: "0005519382",
    gender: "L",
    avatarUrl: ""
  },
  {
    id: "std-012",
    name: "Maya Saphira",
    nisn: "0059182740",
    class: "XII IPS 1",
    rfidUid: "0004928103",
    gender: "P",
    avatarUrl: ""
  }
];

export const getInitialAttendanceLogs = (_students?: Student[]): AttendanceRecord[] => {
  return [];
};

