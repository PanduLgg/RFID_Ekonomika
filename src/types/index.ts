export type Role = 'kiosk' | 'guru_piket' | 'kesiswaan' | 'admin';

export type PermissionKey =
  | 'view_overview'
  | 'manage_school_profile'
  | 'manage_students'
  | 'manage_teachers'
  | 'manage_classes'
  | 'view_reports'
  | 'view_monthly_matrix'
  | 'view_teacher_monthly_matrix'
  | 'view_late_reports'
  | 'view_teacher_reports'
  | 'manage_alumni'
  | 'manage_backup'
  | 'manage_users'
  | 'manage_schedule'
  | 'manage_announcements'
  | 'access_kiosk'
  | 'manual_checkin'
  | 'view_leaderboard'
  | 'view_teacher_leaderboard'
  | 'test_simulator'
  | 'followup_actions'
  | 'manage_early_checkout';

export type FeaturePermission = PermissionKey | 'monitoring' | 'export_recap' | 'student_ranks' | 'backup_database';

export interface AuthUser {
  id?: string;
  username: string;
  role: Role;
  name: string;
  permissions?: string[];
  allowedFeatures?: string[];
}

export interface UserSession {
  sessionId: string; // Unique session ID
  deviceId: string; // Unique persistent device ID
  deviceName: string; // e.g. "Google Chrome (Windows)"
  browser: string;
  os: string;
  deviceType: 'desktop' | 'mobile' | 'tablet';
  loginAt: string; // ISO String
  lastSeenAt: string; // ISO String
  ip?: string;
}

export interface SystemUser {
  id: string;
  username: string; // Unique username in lowercase
  password?: string; // Legacy plain password (deleted via deleteField() on migration/update)
  passwordHash?: string; // Secure SHA-256 password hash in hex
  name: string; // Display name / full name
  role: Role;
  permissions: string[]; // Explicit permissions list stored in Firestore
  allowedFeatures?: string[]; // Alias for backward compatibility
  phone?: string;
  email?: string;
  isActive: boolean;
  deletedAt?: string; // ISO timestamp for soft-deleted accounts in Firebase Auth mode
  lastLogin?: string; // ISO timestamp
  activeSessions?: UserSession[]; // Max 2 devices/sessions allowed
  createdAt: string;
  updatedAt: string;
}

export type GateLocation = 'pintu_depan' | 'pintu_belakang';

export type AttendanceStatus = 'TEPAT_WAKTU' | 'TERLAMBAT' | 'PULANG' | 'PULANG_CEPAT' | 'DITOLAK' | 'IZIN' | 'SAKIT' | 'ALPHA' | 'HADIR';

export type AttendanceType = 'MASUK' | 'PULANG';

export type UserRoleType = 'STUDENT' | 'TEACHER' | 'student' | 'teacher';

export interface Student {
  id: string;
  name: string;
  nis?: string; // Nomor Induk Siswa lokal sekolah (e.g. "26270115")
  nisn: string; // Nomor Induk Siswa Nasional
  birthDate?: string; // Tanggal Lahir Siswa format YYYY-MM-DD (untuk verifikasi Portal Orang Tua)
  class: string; // e.g., "X MIPA 1", "XI IPS 2", "XII MIPA 1"
  rfidUid: string; // e.g., "0008451293", "A34F221C"
  gender?: 'L' | 'P';
  avatarUrl?: string;
  phone?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface Teacher {
  id: string;
  name: string;
  nip: string; // Nomor Induk Pegawai / NUPTK / NIK
  position: string; // Mata Pelajaran / Jabatan (e.g. "Guru Bahasa Indonesia", "Waka Kurikulum", "Kepala Sekolah")
  rfidUid: string; // e.g., "TCH-990182"
  gender?: 'L' | 'P';
  phone?: string;
  avatarUrl?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface AttendanceRecord {
  id: string;
  userType?: UserRoleType; // 'STUDENT' | 'TEACHER' | 'student' | 'teacher'
  // Student fields
  studentId?: string;
  studentName?: string;
  nis?: string;
  nisn?: string;
  studentClass?: string;
  // Teacher fields
  teacherId?: string;
  teacherName?: string;
  nip?: string;
  teacherPosition?: string;
  // Common fields
  rfidUid: string;
  timestamp: string; // ISO String
  timeFormatted: string; // e.g. "06:42:15"
  dateFormatted: string; // e.g. "2026-08-17"
  type: AttendanceType; // "MASUK" | "PULANG"
  status: AttendanceStatus;
  gateLocation: GateLocation;
  gateName: string; // "Pintu Depan" | "Pintu Belakang"
  lateMinutes?: number;
  workDurationMinutes?: number;
  arrivalRank?: number;
  notes?: string;
  note?: string; // Alias for backward compatibility
  isManualOverride?: boolean;
  isEarlyCheckout?: boolean;
  earlyCheckoutReason?: string;
  earlyCheckoutMethod?: EarlyCheckoutMethod;
  earlyCheckoutNotes?: string;
  approvedBy?: string;
}

export type EarlyCheckoutMethod = 'pre_approval_ticket' | 'dual_tap_teacher' | 'manual_piket';

export interface EarlyCheckoutTicket {
  id: string;
  studentId: string;
  studentName: string;
  studentClass: string;
  studentRfidUid: string;
  date: string; // YYYY-MM-DD
  reason: 'Sakit' | 'Izin Keluarga' | 'Dispensasi Sekolah' | 'Keperluan Lainnya' | string;
  notes?: string;
  issuedBy: string;
  issuedByRole: string;
  approvedByTeacher?: string;
  recordedByAccount?: string;
  pickupBy?: string;
  parentVerified?: boolean;
  evidenceType?: string;
  entryTime?: string;
  entryStatus?: string;
  createdAt: number;
  expiresAt: number;
  status: 'active' | 'used' | 'cancelled' | 'expired';
  usedAt?: number;
  usedGate?: string;
}

export interface EarlyCheckoutLog {
  id: string;
  attendanceRecordId?: string; // Tautan ID record PULANG_CEPAT di attendance_records untuk sinkronisasi hapus
  studentId: string;
  studentName: string;
  nis?: string;
  nisn?: string;
  studentClass: string;
  studentRfidUid?: string;
  date: string; // YYYY-MM-DD
  monthKey: string; // YYYY-MM
  entryTime: string; // HH:mm:ss atau '-'
  entryStatus: 'TEPAT_WAKTU' | 'TERLAMBAT' | 'BELUM_TAP_MASUK' | string;
  checkoutTimestamp: string; // ISO string
  checkoutTime: string; // HH:mm:ss
  durationAtSchoolMinutes?: number;
  reason: string;
  notes?: string;
  pickupBy?: string;
  parentVerified?: boolean;
  evidenceType?: string;
  approvedByTeacher: string;
  recordedByAccount?: string;
  method: EarlyCheckoutMethod;
  gateName?: string;
  ticketId?: string;
}

export interface PairedDailyAttendance {
  id: string;
  userType: UserRoleType; // 'STUDENT' | 'TEACHER'
  dateFormatted: string;
  // Student fields
  studentId?: string;
  studentName?: string;
  nis?: string;
  nisn?: string;
  studentClass?: string;
  // Teacher fields
  teacherId?: string;
  teacherName?: string;
  nip?: string;
  teacherPosition?: string;
  // Common UID
  rfidUid: string;
  // Masuk
  entryTime: string; // e.g. "06:45:10" or "-"
  entryTimestamp?: string;
  entryStatus: AttendanceStatus | 'BELUM_HADIR';
  entryGate: string;
  lateMinutes?: number;
  // Pulang
  exitTime: string; // e.g. "15:20:00" or "Belum Pulang"
  exitTimestamp?: string;
  exitGate: string;
  workDurationMinutes?: number;
  // Early Checkout metadata
  isEarlyCheckout?: boolean;
  earlyCheckoutReason?: string;
  earlyCheckoutMethod?: EarlyCheckoutMethod;
  earlyCheckoutNotes?: string;
  approvedBy?: string;
  // Summary
  summaryStatus: string;
  notes?: string;
  note?: string;
  isManualOverride?: boolean;
  recordIds?: string[]; // IDs of the underlying AttendanceRecord(s)
  isOrphan?: boolean; // True if no student/teacher matches this UID
}

export interface TeacherWorkSummary {
  teacherId: string;
  teacherName: string;
  nip: string;
  position: string;
  phone?: string;
  avatarUrl?: string;
  totalPresentDays: number;
  totalWorkingMinutes: number;
  avgDailyMinutes: number;
  earliestEntryTime: string;
  latestExitTime: string;
}

export type MarqueeDisplayMode = 'marquee_scroll' | 'center_pulse' | 'center_static';
export type MarqueeTheme = 
  | 'auto'
  | 'gold' 
  | 'emerald' 
  | 'merah_putih' 
  | 'cyber_blue' 
  | 'royal_purple' 
  | 'classic_dark'
  | 'teal_vokasi'
  | 'indigo_cendekia'
  | 'amber_disiplin'
  | 'rose_prestasi'
  | 'slate_minimal'
  | 'cyan_presisi';
export type MarqueeSpeed = 'slow' | 'normal' | 'fast' | 'ultra_fast';
export type MarqueeFontSize = 'sm' | 'base' | 'lg' | 'xl';
export type KioskClockAccent = 'emerald' | 'sapphire' | 'amber' | 'ruby' | 'cyan' | 'violet' | 'slate';

export interface SchoolSchedule {
  entryStartTime: string; // "06:00"
  entryDeadlineTime: string; // "07:15" (terlambat setelah ini)
  entryEndTime: string; // "08:30" (batas akhir absen masuk)
  exitStartTime: string; // "14:00" (mulai absen pulang)
  exitEndTime: string; // "17:00"
  cooldownSeconds: number; // e.g. 60 seconds to prevent double tap
  antiSpamCooldownSeconds?: number; // Alias for double tap cooldown in seconds
  activeDays: string[]; // ["Senin", "Selasa", "Rabu", "Kamis", "Jumat"]
  schoolName: string;
  foundationName?: string; // Nama Yayasan / Penyelenggara Pendidikan
  schoolLevel?: string; // Jenjang (SMK, SMA, SMP, SD, MA, dll.)
  npsn?: string; // Nomor Pokok Sekolah Nasional (8 digit)
  nss?: string; // NSS / Kode Sekolah (opsional)
  accreditation?: string; // Status Akreditasi (e.g. 'Terakreditasi "A" (Unggul)')
  schoolAddress: string;
  schoolCity?: string; // Kota / Kabupaten untuk baris tanggal TTD (e.g. "Kota Depok")
  schoolProvince?: string;
  schoolPostalCode?: string;
  schoolPhone?: string;
  schoolEmail?: string;
  schoolWebsite?: string;
  schoolSubtitle?: string; // Sub-judul instansi (e.g. "Sistem Presensi RFID Terpadu")
  schoolLogo?: string; // URL / Base64 logo instansi untuk Kiosk & Kop Surat
  academicSemester?: 'Ganjil' | 'Genap';
  principalName?: string; // Nama Lengkap + Gelar Kepala Sekolah
  principalNip?: string; // NIP / NUPTK Kepala Sekolah
  vicePrincipalStudentAffairsName?: string; // Nama Waka Bid. Kesiswaan / Koordinator BK (opsional)
  vicePrincipalStudentAffairsNip?: string; // NIP Waka Bid. Kesiswaan (opsional)
  announcementText: string;
  announcementTextEntry?: string; // Teks Berjalan khusus Sesi Masuk Pagi
  announcementTextExit?: string; // Teks Berjalan khusus Sesi Pulang Siang/Sore
  manualGateOverride?: boolean; // Admin Manual Gate Override untuk testing di luar jam operasional
  // Opsi Pengaturan Running Text & Marquee
  marqueeDisplayMode?: MarqueeDisplayMode;
  marqueeTheme?: MarqueeTheme;
  marqueeSpeed?: MarqueeSpeed;
  marqueeFontSize?: MarqueeFontSize;
  marqueeBadgeText?: string;
  marqueeBadgeIcon?: string;
  marqueeSubText?: string;
  kioskClockAccent?: KioskClockAccent; // Warna aksen jam digital Kiosk
  lateToleranceMinutes?: number; // Toleransi keterlambatan (menit)
  kioskPin?: string; // PIN Keamanan Kiosk Screen (Default: 1234)
  kioskPinHash?: string; // SHA-256 Hash PIN Keamanan Kiosk Screen
  academicYear?: string; // Tahun Ajaran Aktif (e.g. "2025/2026")
  isKioskLocked?: boolean; // Status gembok/kunci proteksi layar kiosk terpusat (PIN layar, fullscreen, ganti gerbang - TIDAK mematikan RFID)
  manualScannerLock?: boolean; // Kunci Operasional Scanner Manual (mematikan pemindaian kartu RFID Siswa & Guru serta memunculkan layar kunci malam)
  nightLockEnabled?: boolean; // Mode Kunci Keamanan Malam Anti-Spam (Default: true)
  nightLockStart?: string; // Jam Mulai Kunci Keamanan Malam (Default: "20:00")
  nightLockEnd?: string; // Jam Buka Otomatis Pagi (Default: "05:00")
  kioskRemoteNote?: string; // Pesan opsional yang tampil di layar kunci Kiosk saat ditutup remote
  kioskRemoteUpdatedAt?: string; // ISO timestamp terakhir kali status buka/tutup Kiosk diubah
  kioskRemoteUpdatedBy?: string; // Nama akun Admin/petugas yang mengubah status
}

export interface SchoolPrintAssets {
  letterheadHeaderImage?: string; // Gambar Kop Surat Header (opsional; fallback ke teks+logo jika kosong)
  letterheadFooterImage?: string; // Gambar Kop Surat Footer (opsional)
  principalSignatureImage?: string; // Gambar TTD Kepala Sekolah (PNG transparan)
  schoolStampImage?: string; // Gambar Stempel Sekolah (PNG transparan)
  showDigitalSignature: boolean; // Saklar global tampilkan TTD digital pada cetakan PDF
  showDigitalStamp: boolean; // Saklar global tampilkan Stempel pada cetakan PDF
  updatedAt?: string;
  updatedBy?: string;
}

export type KioskRemoteMode = 'auto' | 'close' | 'override';

export interface KioskRemoteCommandState {
  id: string; // 'active'
  commandId: string;
  mode: KioskRemoteMode;
  manualScannerLock: boolean;
  manualGateOverride: boolean;
  isKioskLocked?: boolean;
  remoteNote?: string;
  updatedAt: string; // ISO string
  updatedBy: string;
}

export interface KioskHeartbeat {
  deviceId: string;
  deviceLabel: string;
  gateLocation: GateLocation;
  lastSeenAt: number; // epoch ms
  lastSeenIso: string;
  lastAppliedCommandId?: string;
  effectivePhase: 'locked' | 'pre_entry' | 'masuk' | 'terlambat' | 'pulang';
  isKioskClosed: boolean;
  isKioskLocked: boolean;
  manualScannerLock: boolean;
  manualGateOverride: boolean;
  localUnlockOverride: boolean;
  isOnline: boolean;
}

export interface ParentDailyHistoryItem {
  date: string; // YYYY-MM-DD
  entryTime?: string;
  entryStatus?: string;
  lateMinutes?: number;
  exitTime?: string;
  exitStatus?: string;
}

export interface ParentAttendanceStatusDoc {
  lookupHash: string;
  studentId: string;
  studentName: string;
  studentClass: string;
  nisnMasked: string;
  todayDate: string; // YYYY-MM-DD
  entryTime: string;
  entryStatus: string; // 'TEPAT_WAKTU' | 'TERLAMBAT' | 'SAKIT' | 'IZIN' | 'ALPHA' | 'BELUM_MASUK'
  entryGate: string;
  entryLateMinutes: number;
  exitTime: string;
  exitStatus: string; // 'PULANG' | 'PULANG_CEPAT' | 'BELUM_PULANG'
  exitGate: string;
  isEarlyCheckout: boolean;
  earlyCheckoutReason: string;
  earlyCheckoutApprovedBy: string;
  recentHistory: ParentDailyHistoryItem[];
  updatedAt: string; // ISO string
}

export interface SavedParentChild {
  lookupHash: string;
  studentName: string;
  studentClass: string;
  nisnMasked: string;
  savedAt: string;
}

export type LateFollowUpStatus = 
  | 'BELUM_DITINDAK' 
  | 'BIMBINGAN_WALI_KELAS' 
  | 'PANGGILAN_ORTU_BK' 
  | 'SURAT_PERINGATAN_1' 
  | 'SURAT_PERINGATAN_2' 
  | 'SURAT_PERINGATAN_3' 
  | 'SKORSING' 
  | 'SELESAI_DIBINA';

export interface LateFollowUpAction {
  id: string;
  studentId: string;
  studentName: string;
  studentClass: string;
  status: LateFollowUpStatus;
  customNotes?: string;
  actionDate: string; // YYYY-MM-DD
  officerName: string; // Petugas BK / Guru Piket / Admin
  letterNumber?: string; // Nomor Surat Panggilan / SK
  updatedAt: string;
}

export interface StudentLateRankItem {
  rank: number;
  student: Student;
  studentId: string;
  studentName: string;
  nis?: string;
  nisn?: string;
  studentClass: string;
  lateCount: number;
  totalLateMinutes: number;
  avgLateMinutes: number;
  maxLateMinutes: number;
  latestLateDate: string;
  latestLateTime: string;
  severity: 'CRITICAL' | 'WARNING' | 'CAUTION';
  records: AttendanceRecord[];
  followUp?: LateFollowUpAction;
}

export interface StudentEarlyRankItem {
  rank: number;
  student: Student;
  studentId: string;
  studentName: string;
  nis?: string;
  nisn?: string;
  studentClass: string;
  onTimeCount: number;
  totalPresent: number;
  earliestTime: string;
  earliestDate: string;
  avgArrivalTime: string;
  topRankCount: number;
  records: AttendanceRecord[];
}

export interface TeacherLateRankItem {
  rank: number;
  teacher: Teacher;
  teacherId: string;
  teacherName: string;
  nip?: string;
  position: string;
  lateCount: number;
  totalLateMinutes: number;
  avgLateMinutes: number;
  maxLateMinutes: number;
  latestLateDate: string;
  latestLateTime: string;
  avgArrivalTime?: string;
  records: AttendanceRecord[];
}

export interface TeacherEarlyRankItem {
  rank: number;
  teacher: Teacher;
  teacherId: string;
  teacherName: string;
  nip?: string;
  position: string;
  onTimeCount: number;
  totalPresent: number;
  earliestTime: string;
  earliestDate: string;
  avgArrivalTime: string;
  topRankCount: number;
  records: AttendanceRecord[];
}

export interface AttendanceAttemptResult {
  success: boolean;
  message: string;
  userType?: UserRoleType; // 'STUDENT' | 'TEACHER'
  status?: AttendanceStatus;
  type?: AttendanceType; // 'MASUK' | 'PULANG'
  record?: AttendanceRecord;
  student?: Student;
  teacher?: Teacher;
  reason?: string;
  lateMinutes?: number;
  workDurationMinutes?: number;
  rfidUid?: string;
  scanTime?: string;
  arrivalRank?: number;
  arrivalRankText?: string;
  isOfflineSaved?: boolean;
  isOutsideHoursScan?: boolean;
  isEarlyCheckout?: boolean;
  earlyCheckoutMethod?: EarlyCheckoutMethod;
  earlyCheckoutReason?: string;
  earlyCheckoutNotes?: string;
  approvedBy?: string;
}

export interface AttendanceStats {
  totalStudents: number;
  totalPresentToday: number;
  totalOnTime: number;
  totalLate: number;
  totalCheckoutsToday: number;
  totalAlpha: number;
  frontGateCount: number;
  backGateCount: number;
}

export interface TeacherAttendanceStats {
  totalTeachers: number;
  totalPresentToday: number;
  totalOnTime: number;
  totalLate: number;
  totalCheckoutsToday: number;
  frontGateCount: number;
  backGateCount: number;
}

export type DisciplineGrade = 'A' | 'B' | 'C' | 'D';

export interface StudentDisciplineSummary {
  student: Student;
  periodLabel: string;
  totalEffectiveDays: number;
  presentDays: number;
  onTimeCount: number;
  lateCount: number;
  totalLateMinutes: number;
  permissionCount: number; // Izin
  sickCount: number; // Sakit
  alphaCount: number; // Tanpa keterangan
  attendanceRate: number; // percentage (0 - 100)
  punctualityRate: number; // percentage (0 - 100)
  disciplineScore: number; // score (0 - 100)
  grade: DisciplineGrade;
  predikat: string;
  recommendation: string;
  pairedRecords: PairedDailyAttendance[];
}

export interface ClassAttendanceSummary {
  className: string;
  totalStudents: number;
  presentCount: number;
  onTimeCount: number;
  lateCount: number;
  alphaCount: number;
  attendanceRate: number; // percentage (0 - 100)
}

export interface DailyAttendanceRecap {
  id: string; // e.g. "recap-2026-08-25"
  dateFormatted: string; // "2026-08-25"
  dayName: string; // "Senin", "Selasa", dll
  timestamp: string; // ISO string when archived/saved
  savedBy?: string; // "AUTO_DAY_ROLLOVER" | "MANUAL_BY_ADMIN" | "MANUAL_BY_GURU_PIKET"
  studentStats: AttendanceStats;
  teacherStats: TeacherAttendanceStats;
  classSummaries: ClassAttendanceSummary[];
  totalRecordsCount: number;
  records?: AttendanceRecord[];
  notes?: string;
}

export type OfflineSyncStatus = 'online_synced' | 'offline_auto_save' | 'syncing' | 'sync_error';

export interface OfflineSyncQueueItem {
  id: string;
  entity: 'ATTENDANCE_RECORD' | 'STUDENT' | 'TEACHER' | 'SCHEDULE' | 'DAILY_RECAP' | 'TEACHER_MONTHLY_MATRIX' | 'FOLLOWUP' | 'CLASS' | 'SYSTEM_USER' | 'ALUMNI' | 'KIOSK_PIN';
  action: 'CREATE' | 'UPDATE' | 'DELETE';
  payload: any;
  timestamp: string;
  retryCount: number;
  lastError?: string;
  isOfflineCreated: boolean;
}

export interface OfflineSyncSummary {
  isOnline: boolean;
  isSimulatedOffline: boolean;
  status: OfflineSyncStatus;
  pendingQueueCount: number;
  lastSyncTime?: string;
  lastSyncSuccessCount?: number;
  lastSyncError?: string;
}

export interface AlumniStudent {
  id: string;
  name: string;
  nis?: string;
  nisn: string;
  lastClass: string; // e.g. "XII DKV & AKL 1"
  graduationYear: string; // e.g. "2025/2026"
  graduatedAt: string; // ISO date string
  rfidUid?: string;
  phone?: string;
  gender?: 'L' | 'P';
  notes?: string;
}

export interface AcademicYearArchive {
  id: string; // e.g. "archive-ta-2025-2026"
  academicYear: string; // e.g. "2025/2026"
  nextAcademicYear: string; // e.g. "2026/2027"
  archivedAt: string; // ISO string
  archivedBy: string; // nama akun admin pelaksana
  totalStudentsActive: number;
  totalPromoted: number; // siswa yang naik kelas
  totalGraduated: number; // siswa kelas XII yang lulus
  totalArchivedRecords: number;
  studentRecordsSummary?: {
    totalPresent: number;
    totalLate: number;
    totalAlpha: number;
    totalPermission: number;
    totalSick: number;
  };
  teacherRecordsSummary?: {
    totalPresent: number;
    totalLate: number;
  };
  graduatedStudents?: AlumniStudent[];
  notes?: string;
}

export interface TeacherPeriodSummary {
  teacherId: string;
  nip: string;
  teacherName: string;
  teacherPosition: string;
  daysPresent: number;
  daysAbsent: number;
  totalEffectiveDays: number;
  onTimeCount: number;
  lateCount: number;
  totalLateMinutes: number;
  averageEntryTime: string;
  averageExitTime: string;
  attendancePercentage: number;
  summaryStatus: string;
}

export interface TeacherDailyAttendanceStatus {
  attended: boolean;
  status?: AttendanceStatus;
  checkInTime?: string;
  checkOutTime?: string;
  lateMinutes?: number;
}

export interface TeacherMonthlyAttendanceSummary {
  teacherId: string;
  teacherName: string;
  nip: string;
  position: string;
  gender?: 'L' | 'P';
  phone?: string;
  dailyStatus: Record<number, TeacherDailyAttendanceStatus>;
  totalPresent: number;
  totalAbsent: number;
  totalLate: number;
}

export interface TeacherMonthlyMatrixData {
  id: string; // e.g. "2026_08"
  year: number;
  month: number;
  monthName: string;
  totalTeachers: number;
  effectiveWorkDays: number;
  teachers: TeacherMonthlyAttendanceSummary[];
  lastUpdated: string;
}
