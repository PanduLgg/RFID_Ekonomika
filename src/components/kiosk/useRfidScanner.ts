import { useState, useEffect, useRef, useCallback } from 'react';
import { 
  GateLocation, 
  SchoolSchedule, 
  AttendanceAttemptResult, 
  Student, 
  Teacher, 
  EarlyCheckoutTicket 
} from '../../types';
import { attendanceService } from '../../services/attendanceService';
import { 
  findActiveTicketForStudent, 
  consumeEarlyCheckoutTicket, 
  getTodayEarlyCheckoutTicketsLocal 
} from '../../services/earlyCheckoutService';
import { formatTeacherNameWithTitle } from '../../lib/storage';
import { soundEngine } from '../../lib/audio';
import { detectDeviceInfo } from '../../lib/deviceDetector';

export interface PendingEarlyAuth {
  student: Student;
  startedAt: number;
  expiresAt: number;
  remainingSeconds: number;
}

export interface UseRfidScannerOptions {
  gateLocation: GateLocation;
  schedule: SchoolSchedule;
  isMuted: boolean;
  isLocked: boolean;
  isKioskLocked?: boolean;
  localUnlockOverride?: boolean;
  isModalOpen?: boolean;
  isCheckoutSession?: boolean;
  teacherMap?: Map<string, Teacher>;
  studentMap?: Map<string, Student>;
  todayTickets?: EarlyCheckoutTicket[];
  onRefreshLogsAndStats?: () => void;
  onEarlyCheckoutTriggered?: (student: Student) => void;
}

export interface UseRfidScannerReturn {
  activeOverlay: AttendanceAttemptResult | null;
  setActiveOverlay: React.Dispatch<React.SetStateAction<AttendanceAttemptResult | null>>;
  keystrokeBuffer: string;
  isSpamCooldownActive: boolean;
  pendingEarlyAuth: PendingEarlyAuth | null;
  cancelPendingEarlyAuth: () => void;
  handleRfidCardTap: (rfidUid: string) => void;
  dismissOverlay: () => void;
}

/**
 * Custom Hook for USB HID RFID Card Scanner in Kiosk Monitor.
 * Handles keyboard wedge buffering, mobile guards, modal guards, rate limiting, audio cues,
 * and 100% keyboardless / mouseless Early Checkout (Pre-Approval Tickets + 30s Dual-Tap Teacher Authorization).
 */
export function useRfidScanner({
  gateLocation,
  schedule,
  isMuted,
  isLocked,
  isKioskLocked = false,
  localUnlockOverride = false,
  isModalOpen = false,
  isCheckoutSession = false,
  teacherMap,
  studentMap,
  todayTickets,
  onRefreshLogsAndStats,
  onEarlyCheckoutTriggered
}: UseRfidScannerOptions): UseRfidScannerReturn {
  const [activeOverlay, setActiveOverlay] = useState<AttendanceAttemptResult | null>(null);
  const [keystrokeBuffer, setKeystrokeBuffer] = useState<string>('');
  const [isSpamCooldownActive, setIsSpamCooldownActive] = useState<boolean>(false);
  const [pendingEarlyAuth, setPendingEarlyAuth] = useState<PendingEarlyAuth | null>(null);

  const bufferTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const overlayTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const antiSpamCooldownUntilRef = useRef<number>(0);
  const unregisteredTapTimestampsRef = useRef<number[]>([]);

  // Dismiss helper
  const dismissOverlay = useCallback(() => {
    if (overlayTimerRef.current) {
      clearTimeout(overlayTimerRef.current);
      overlayTimerRef.current = null;
    }
    setActiveOverlay(null);
  }, []);

  const cancelPendingEarlyAuth = useCallback(() => {
    setPendingEarlyAuth(null);
    if (activeOverlay?.reason === 'PENDING_EARLY_AUTH') {
      dismissOverlay();
    }
  }, [activeOverlay?.reason, dismissOverlay]);

  // 30-Second Countdown timer for Dual-Tap Teacher Authorization
  useEffect(() => {
    if (!pendingEarlyAuth) return;

    const interval = setInterval(() => {
      setPendingEarlyAuth(prev => {
        if (!prev) return null;
        const remaining = Math.max(0, Math.ceil((prev.expiresAt - Date.now()) / 1000));
        if (remaining <= 0) {
          // Timeout reached: Auto-cancel and notify
          if (!isMuted) {
            soundEngine.playError();
            soundEngine.speakText('Waktu otorisasi izin pulang habis. Silakan hubungi Guru Piket.');
          }

          if (overlayTimerRef.current) clearTimeout(overlayTimerRef.current);
          setActiveOverlay({
            success: false,
            message: 'Waktu Otorisasi Habis: Silakan Hubungi Guru Piket',
            reason: 'EARLY_AUTH_TIMEOUT',
            student: prev.student,
            scanTime: `${new Date().toLocaleTimeString('id-ID')} WIB`
          });

          overlayTimerRef.current = setTimeout(() => {
            setActiveOverlay(null);
          }, 2500);

          return null;
        }

        return { ...prev, remainingSeconds: remaining };
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [isMuted, pendingEarlyAuth]);

  // Auto-dismiss standard attendance tap overlay (not pending authorization)
  useEffect(() => {
    if (!activeOverlay) return;
    if (activeOverlay.reason === 'PENDING_EARLY_AUTH') return; // Handled by countdown

    const duration = activeOverlay.reason === 'EARLY_APPROVED' ? 4000 : 3000;
    const timer = setTimeout(() => {
      setActiveOverlay(null);
    }, duration);
    return () => clearTimeout(timer);
  }, [activeOverlay]);

  // Main tap handling logic
  const handleRfidCardTap = useCallback((rfidUid: string) => {
    // PROTEKSI 1: SAAT MESIN TERKUNCI (MODE MALAM / MANUAL SCANNER LOCK)
    if (isLocked) {
      return;
    }

    const cleanUid = rfidUid.trim().toUpperCase();
    if (!cleanUid) return;

    // PROTEKSI 2: RATE-LIMITER ANTI-SPAM LOKAL
    const nowMs = Date.now();
    if (nowMs < antiSpamCooldownUntilRef.current) {
      return;
    }

    // Check teacher cache / live storage
    const liveTeachers = attendanceService.getTeachers();
    const liveTeacher = liveTeachers.find(t => t.rfidUid && t.rfidUid.trim().toUpperCase() === cleanUid);
    const teacher = liveTeacher || teacherMap?.get(cleanUid);
    const isTeacher = Boolean(teacher);

    // =========================================================================
    // JALUR DUAL-TAP GURU: JIKA SEDANG MENUNGGU OTORISASI GURU PIKET
    // =========================================================================
    if (pendingEarlyAuth) {
      if (isTeacher && teacher) {
        // Kartu Guru Piket Ditempelkan -> Otorisasi Sukses!
        const targetStudent = pendingEarlyAuth.student;
        const gateTitle = gateLocation === 'pintu_depan' ? 'Pintu Depan' : 'Pintu Belakang';

        const checkoutRes = attendanceService.processEarlyCheckout({
          studentId: targetStudent.id,
          rfidUid: targetStudent.rfidUid,
          reason: 'Otorisasi Langsung Guru Piket (Dual-Tap)',
          notes: `Disetujui oleh: ${teacher.name}`,
          gateLocation,
          officerName: teacher.name,
          earlyCheckoutMethod: 'dual_tap_teacher',
          approvedBy: teacher.name,
          approvedByTeacher: teacher.name
        });

        // Bersihkan state tunggu
        setPendingEarlyAuth(null);

        // Suara & TTS Otorisasi Berhasil
        if (!isMuted) {
          soundEngine.playSuccess();
          soundEngine.speakText(`Izin pulang cepat disetujui untuk ${targetStudent.name}. Disetujui oleh ${teacher.name}. Hati-hati di jalan.`);
        }

        if (overlayTimerRef.current) clearTimeout(overlayTimerRef.current);
        setActiveOverlay({
          ...checkoutRes,
          success: true,
          reason: 'EARLY_APPROVED',
          message: `IZIN PULANG CEPAT DISETUJUI: ${targetStudent.name} (${targetStudent.class})`,
          student: targetStudent,
          teacher,
          isEarlyCheckout: true,
          earlyCheckoutMethod: 'dual_tap_teacher',
          earlyCheckoutReason: 'Otorisasi Langsung Guru Piket (Dual-Tap)',
          approvedBy: teacher.name,
          scanTime: `${new Date().toLocaleTimeString('id-ID')} WIB`
        });

        if (onRefreshLogsAndStats) {
          onRefreshLogsAndStats();
        }

        overlayTimerRef.current = setTimeout(() => {
          setActiveOverlay(null);
        }, 4000);

        // ATURAN KERAS: Tap Guru dalam mode Dual-Tap HANYA untuk otorisasi,
        // DILARANG KERAS dicatat sebagai presensi untuk Guru tersebut.
        return;
      }

      // Jika kartu yang sama (siswa yang sama) di-tap ulang saat menunggu
      if (
        pendingEarlyAuth.student.rfidUid &&
        pendingEarlyAuth.student.rfidUid.trim().toUpperCase() === cleanUid
      ) {
        if (!isMuted) {
          soundEngine.playNotification();
          soundEngine.speakText('Menunggu kartu Guru Piket. Silakan tempelkan kartu Guru Piket.');
        }
        return;
      }

      // Jika kartu lain di-tap (misal siswa lain atau kartu lain), batalkan tunggu sebelumnya dan proses kartu baru
      setPendingEarlyAuth(null);
    }

    // Check student cache / live storage
    const liveStudents = attendanceService.getStudents();
    const liveStudent = liveStudents.find(s => s.rfidUid && s.rfidUid.trim().toUpperCase() === cleanUid);
    const student = liveStudent || studentMap?.get(cleanUid);
    const isStudent = Boolean(student);

    // PRIORITAS 1: KARTU TIDAK DIKENAL / BELUM TERDAFTAR
    if (!isTeacher && !isStudent) {
      unregisteredTapTimestampsRef.current = unregisteredTapTimestampsRef.current.filter(t => nowMs - t <= 15000);
      unregisteredTapTimestampsRef.current.push(nowMs);

      // Jika terjadi >= 5 tap kartu tidak terdaftar dalam 15 detik, aktifkan jeda lokal 30 detik
      if (unregisteredTapTimestampsRef.current.length >= 5) {
        antiSpamCooldownUntilRef.current = nowMs + 30000;
        setIsSpamCooldownActive(true);
        setTimeout(() => setIsSpamCooldownActive(false), 30000);
        return;
      }

      if (!isMuted) {
        soundEngine.playError();
        soundEngine.speakText('Presensi Ditolak. Kartu RFID belum terdaftar di sistem.');
      }

      if (overlayTimerRef.current) clearTimeout(overlayTimerRef.current);
      setActiveOverlay({
        success: false,
        message: 'Presensi Ditolak: Kartu RFID Belum Terdaftar di Sistem',
        reason: 'UNREGISTERED_CARD',
        rfidUid: cleanUid,
        scanTime: `${new Date().toLocaleTimeString('id-ID')} WIB`,
      });

      overlayTimerRef.current = setTimeout(() => {
        setActiveOverlay(null);
      }, 2500);
      return;
    }

    // =========================================================================
    // JALUR 1: PRE-APPROVAL TIKET IZIN PULANG CEPAT (SEBELUM JAM PULANG)
    // Jika siswa memiliki tiket aktif yang disetujui Guru Piket, langsung eksekusi
    // izin pulang cepat tanpa merekam absensi masuk baru atau terhambat status masuk.
    // =========================================================================
    if (isStudent && student && !isCheckoutSession) {
      const effectiveTickets = todayTickets || getTodayEarlyCheckoutTicketsLocal();
      const activeTicket = findActiveTicketForStudent(effectiveTickets, student.id, student.rfidUid);

      if (activeTicket) {
        // Guard: Tiket pulang cepat HANYA diproses jika siswa SUDAH absen masuk dan BELUM absen pulang hari ini
        const todayRecords = attendanceService.getTodayRecords().filter(r => r.studentId === student.id);
        const todayEntry = todayRecords.find(r => r.type === 'MASUK');
        const todayExit = todayRecords.find(r => r.type === 'PULANG');

        if (todayEntry && !todayExit) {
          // Cek jeda anti-spam cooldown antara tap masuk dan tap izin pulang
          const entryTimeMs = new Date(todayEntry.timestamp).getTime();
          const diffSeconds = Math.floor((nowMs - entryTimeMs) / 1000);
          if (diffSeconds < schedule.cooldownSeconds) {
            if (!isMuted) {
              soundEngine.playWarning();
              soundEngine.speakText(`Mohon tunggu ${schedule.cooldownSeconds - diffSeconds} detik sebelum tap izin pulang.`);
            }
            if (overlayTimerRef.current) clearTimeout(overlayTimerRef.current);
            setActiveOverlay({
              success: false,
              userType: 'STUDENT',
              student,
              rfidUid: cleanUid,
              scanTime: `${new Date().toLocaleTimeString('id-ID')} WIB`,
              message: `DITOLAK: Mohon tunggu ${schedule.cooldownSeconds - diffSeconds} detik untuk tap ulang kartu.`,
              reason: 'COOLDOWN_ACTIVE'
            });
            overlayTimerRef.current = setTimeout(() => {
              setActiveOverlay(null);
            }, 2500);
            return;
          }

          const gateTitle = gateLocation === 'pintu_depan' ? 'Pintu Depan' : 'Pintu Belakang';
          const approvedBy = activeTicket.approvedByTeacher || activeTicket.issuedBy;
          const checkoutRes = attendanceService.processEarlyCheckout({
            studentId: student.id,
            rfidUid: student.rfidUid,
            reason: activeTicket.reason,
            notes: activeTicket.notes,
            gateLocation,
            officerName: activeTicket.issuedBy,
            earlyCheckoutMethod: 'pre_approval_ticket',
            approvedBy,
            approvedByTeacher: approvedBy,
            recordedByAccount: activeTicket.recordedByAccount,
            pickupBy: activeTicket.pickupBy,
            parentVerified: activeTicket.parentVerified,
            evidenceType: activeTicket.evidenceType,
            ticketId: activeTicket.id
          });

          if (checkoutRes.success) {
            // Tandai tiket telah digunakan
            consumeEarlyCheckoutTicket(activeTicket.id, gateTitle);

            if (!isMuted) {
              soundEngine.playSuccess();
              soundEngine.speakText(`Izin pulang cepat disetujui untuk ${student.name}. Alasan: ${activeTicket.reason}. Hati-hati di jalan.`);
            }

            if (overlayTimerRef.current) clearTimeout(overlayTimerRef.current);
            setActiveOverlay({
              ...checkoutRes,
              success: true,
              reason: 'EARLY_APPROVED',
              message: `IZIN PULANG CEPAT DISETUJUI: ${student.name} (${student.class})`,
              student,
              isEarlyCheckout: true,
              earlyCheckoutMethod: 'pre_approval_ticket',
              earlyCheckoutReason: activeTicket.reason,
              earlyCheckoutNotes: activeTicket.notes,
              approvedBy,
              scanTime: `${new Date().toLocaleTimeString('id-ID')} WIB`
            });

            if (onRefreshLogsAndStats) {
              onRefreshLogsAndStats();
            }

            overlayTimerRef.current = setTimeout(() => {
              setActiveOverlay(null);
            }, 4000);
            return;
          } else if (checkoutRes.reason === 'ALREADY_CHECKED_OUT') {
            if (!isMuted) {
              soundEngine.playWarning();
              soundEngine.speakText(`Siswa ${student.name} sudah tercatat pulang sebelumnya.`);
            }
            if (overlayTimerRef.current) clearTimeout(overlayTimerRef.current);
            setActiveOverlay(checkoutRes);
            overlayTimerRef.current = setTimeout(() => {
              setActiveOverlay(null);
            }, 3000);
            return;
          }
        }
      }
    }

    // PRIORITAS 2: PROSES ABSENSI SISWA & GURU (FLEKSIBEL SEPANJANG HARI)
    const result = attendanceService.processRfidTap(cleanUid, gateLocation, { localUnlockOverride });

    // =========================================================================
    // JALUR 2: PULANG CEPAT SISWA SEBELUM JAM PULANG - DUAL-TAP GURU PIKET (30 DETIK)
    // =========================================================================
    if (result.reason === 'ALREADY_CHECKED_IN' && result.student && !isCheckoutSession) {
      const studentData = result.student;

      // JALUR 2: DUAL-TAP GURU PIKET (HITUNG MUNDUR 30 DETIK)
      const now = Date.now();
      setPendingEarlyAuth({
        student: studentData,
        startedAt: now,
        expiresAt: now + 30000,
        remainingSeconds: 30
      });

      if (!isMuted) {
        soundEngine.playNotification();
        soundEngine.speakText(`Perhatian. Belum jam pulang. Tempelkan kartu Guru Piket untuk izin pulang cepat.`);
      }

      if (overlayTimerRef.current) clearTimeout(overlayTimerRef.current);
      setActiveOverlay({
        success: false,
        reason: 'PENDING_EARLY_AUTH',
        message: `MENUNGGU OTORISASI GURU PIKET: ${studentData.name}`,
        student: studentData,
        scanTime: `${new Date().toLocaleTimeString('id-ID')} WIB`
      });

      return;
    }

    // Clear existing timer if any
    if (overlayTimerRef.current) clearTimeout(overlayTimerRef.current);

    // Show presentation overlay
    setActiveOverlay({
      ...result,
      isOutsideHoursScan: false,
      scanTime: `${new Date().toLocaleTimeString('id-ID')} WIB`,
    });

    if (result.success) {
      // Audio & TTS Greeting Feedback
      if (!isMuted) {
        if (result.userType === 'TEACHER' && result.teacher) {
          soundEngine.playSuccess();
          const displayNameWithTitle = formatTeacherNameWithTitle(result.teacher);
          if (result.type === 'PULANG' || result.record?.type === 'PULANG') {
            soundEngine.speakText(`Terima kasih ${displayNameWithTitle}. Selamat beristirahat.`);
          } else {
            soundEngine.speakText(`Selamat bertugas, ${displayNameWithTitle}. Presensi masuk berhasil.`);
          }
        } else {
          if (result.status === 'TERLAMBAT') {
            soundEngine.playWarning();
            if (result.student) {
              soundEngine.speakText(`Perhatian! ${result.student.name}, Absen Terlambat`);
            }
          } else if (result.record?.type === 'PULANG') {
            soundEngine.playSuccess();
            if (result.student) {
              soundEngine.speakText(`SELAMAT SIANG, ${result.student.name}! Hati-hati di jalan.`);
            }
          } else {
            soundEngine.playSuccess();
            if (result.student) {
              soundEngine.speakText(`Selamat PAGI, ${result.student.name}! Absen Diterima.`);
            }
          }
        }
      }

      // Immediately refresh recent logs feed and dashboard stats
      if (onRefreshLogsAndStats) {
        onRefreshLogsAndStats();
      }
    } else {
      // Rejection feedback with clear audio explanation
      if (!isMuted) {
        soundEngine.playError();
        if (result.reason === 'BEFORE_ENTRY_OPEN') {
          soundEngine.speakText(`Presensi masuk siswa belum dibuka. Dibuka mulai pukul ${schedule.entryStartTime || '06:00'} WIB.`);
        } else if (result.reason === 'KIOSK_CLOSED') {
          soundEngine.speakText('Presensi Ditolak. Mesin Kiosk sedang ditutup.');
        } else if (result.reason === 'COOLDOWN_ACTIVE') {
          soundEngine.speakText(`Presensi Ditolak. Mohon tunggu beberapa detik sebelum tap ulang.`);
        } else if (result.reason === 'NO_CHECKIN_FOUND') {
          soundEngine.speakText('Perhatian. Data Absen Masuk Pagi Tidak Ditemukan. Silakan lapor Guru Piket.');
        } else if (result.reason === 'ALREADY_COMPLETED_TODAY') {
          const displayNameWithTitle = result.teacher ? formatTeacherNameWithTitle(result.teacher) : (result.student?.name || '');
          soundEngine.speakText(`Presensi Ditolak. Presensi ${displayNameWithTitle} hari ini sudah lengkap, sudah absen masuk dan absen pulang.`);
        } else if (result.reason === 'ALREADY_CHECKED_IN') {
          soundEngine.speakText(`Anda sudah absen masuk. Sesi pulang dibuka pukul ${schedule.exitStartTime || '14:00'} WIB.`);
        } else if (result.reason === 'ALREADY_CHECKED_OUT') {
          soundEngine.speakText(`Presensi Ditolak. Sudah tercatat absen pulang hari ini.`);
        } else if (result.reason === 'UNREGISTERED_CARD') {
          soundEngine.speakText(`Presensi Ditolak. Kartu RFID belum terdaftar di sistem.`);
        } else {
          soundEngine.speakText(`Presensi Ditolak.`);
        }
      }
    }

    // Auto dismiss overlay after exactly 3 seconds
    overlayTimerRef.current = setTimeout(() => {
      setActiveOverlay(null);
    }, 3000);
  }, [
    gateLocation,
    isCheckoutSession,
    isLocked,
    isMuted,
    localUnlockOverride,
    onRefreshLogsAndStats,
    pendingEarlyAuth,
    schedule.cooldownSeconds,
    schedule.entryStartTime,
    schedule.exitStartTime,
    studentMap,
    teacherMap,
    todayTickets
  ]);

  // Global Keypress Listener for USB RFID Card Readers & Simulator Tap Event
  useEffect(() => {
    const handleCustomTap = (e: Event) => {
      const customEvt = e as CustomEvent;
      if (customEvt.detail && customEvt.detail.uid) {
        handleRfidCardTap(customEvt.detail.uid);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      // Don't capture when explicitly typing in form inputs (search bars, modal text fields)
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement)?.tagName)) {
        return;
      }

      // If any modal is open, don't capture RFID keystrokes
      if (isModalOpen) {
        return;
      }

      // Mobile check (< 768px): don't interfere with mobile keyboard
      if (typeof window !== 'undefined') {
        const isMobileScreen = window.innerWidth < 768;
        const info = detectDeviceInfo();
        if (isMobileScreen || info.deviceType === 'mobile') {
          return;
        }
      }

      // PROTEKSI ANTI-SPAM: Abaikan seluruh input keyboard/pemindai saat mode terkunci malam / manual scanner lock aktif
      if (isLocked) {
        return;
      }

      if (e.key === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        if (keystrokeBuffer.trim().length > 0) {
          try {
            window.focus();
          } catch {
            // Ignore focus error
          }
          handleRfidCardTap(keystrokeBuffer.trim());
          setKeystrokeBuffer('');
        }
      } else if (e.key.length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey) {
        setKeystrokeBuffer(prev => prev + e.key);

        if (bufferTimerRef.current) clearTimeout(bufferTimerRef.current);
        bufferTimerRef.current = setTimeout(() => {
          setKeystrokeBuffer('');
        }, 1500);
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('rfid_tap_event', handleCustomTap);

    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('rfid_tap_event', handleCustomTap);
    };
  }, [
    handleRfidCardTap,
    isKioskLocked,
    isLocked,
    isModalOpen,
    keystrokeBuffer
  ]);

  // Cleanup timers on unmount
  useEffect(() => {
    return () => {
      if (bufferTimerRef.current) clearTimeout(bufferTimerRef.current);
      if (overlayTimerRef.current) clearTimeout(overlayTimerRef.current);
    };
  }, []);

  return {
    activeOverlay,
    setActiveOverlay,
    keystrokeBuffer,
    isSpamCooldownActive,
    pendingEarlyAuth,
    cancelPendingEarlyAuth,
    handleRfidCardTap,
    dismissOverlay
  };
}
