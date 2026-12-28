import { useState, useEffect, useRef, useCallback, startTransition } from 'react';
import { hasOpenOverlays } from '../../lib/overlayStack';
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
import {
  soundEngine,
  formatNameForSpeech,
  getStudentSpeechLabel,
  getTeacherSpeechSalutation,
  getTimeGreetingWib
} from '../../lib/audio';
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

  const keystrokeBufferRef = useRef<string>('');
  const pendingEarlyAuthRef = useRef<PendingEarlyAuth | null>(null);
  const lastTapRef = useRef<{ uid: string; at: number; cooldownMs: number } | null>(null);
  const bufferTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const antiSpamCooldownUntilRef = useRef<number>(0);
  const unregisteredTapTimestampsRef = useRef<number[]>([]);

  const updatePendingEarlyAuth = useCallback((next: PendingEarlyAuth | null) => {
    pendingEarlyAuthRef.current = next;
    setPendingEarlyAuth(next);
  }, []);

  // Dismiss helper
  const dismissOverlay = useCallback(() => {
    setActiveOverlay(null);
  }, []);

  const cancelPendingEarlyAuth = useCallback(() => {
    updatePendingEarlyAuth(null);
    if (activeOverlay?.reason === 'PENDING_EARLY_AUTH') {
      dismissOverlay();
    }
  }, [activeOverlay?.reason, dismissOverlay, updatePendingEarlyAuth]);

  // 30-Second Countdown timer for Dual-Tap Teacher Authorization
  useEffect(() => {
    if (!pendingEarlyAuth) return;

    const interval = setInterval(() => {
      setPendingEarlyAuth(prev => {
        if (!prev) {
          pendingEarlyAuthRef.current = null;
          return null;
        }
        const remaining = Math.max(0, Math.ceil((prev.expiresAt - Date.now()) / 1000));
        if (remaining <= 0) {
          // Timeout reached: Auto-cancel and notify
          if (!isMuted) {
            soundEngine.playError();
            soundEngine.speakText('Waktu otorisasi izin pulang habis. Silakan hubungi Guru Piket.');
          }

          pendingEarlyAuthRef.current = null;
          setActiveOverlay({
            success: false,
            message: 'Waktu Otorisasi Habis: Silakan Hubungi Guru Piket',
            reason: 'EARLY_AUTH_TIMEOUT',
            student: prev.student,
            scanTime: `${new Date().toLocaleTimeString('id-ID')} WIB`
          });

          return null;
        }

        const updated = { ...prev, remainingSeconds: remaining };
        pendingEarlyAuthRef.current = updated;
        return updated;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [isMuted, pendingEarlyAuth !== null]);

  // Single unified auto-dismiss timer for all non-pending overlays (eliminates competing timers)
  useEffect(() => {
    if (!activeOverlay) return;
    if (activeOverlay.reason === 'PENDING_EARLY_AUTH') return; // Handled by countdown

    const duration =
      activeOverlay.reason === 'EARLY_APPROVED'
        ? 4000
        : activeOverlay.reason === 'UNREGISTERED_CARD' ||
          activeOverlay.reason === 'COOLDOWN_ACTIVE' ||
          activeOverlay.reason === 'EARLY_AUTH_TIMEOUT'
          ? 2500
          : 3000;
    const timer = setTimeout(() => {
      setActiveOverlay(null);
    }, duration);
    return () => clearTimeout(timer);
  }, [activeOverlay]);

  // Defer non-visual heavy work (localStorage re-parse, stats/feed re-render, SpeechSynthesis TTS)
  // to the next animation frame so the tap modal paints & animates at 60fps on frame 1 (<16ms).
  const scheduleDeferredSideEffects = useCallback((fn: () => void) => {
    if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
      window.requestAnimationFrame(() => {
        startTransition(() => {
          fn();
        });
      });
    } else {
      setTimeout(fn, 0);
    }
  }, []);

  // Main tap handling logic
  const handleRfidCardTap = useCallback((rfidUid: string) => {
    // PROTEKSI 1: SAAT MESIN TERKUNCI (MODE MALAM / MANUAL SCANNER LOCK)
    if (isLocked) {
      return;
    }

    const cleanUid = rfidUid.trim().toUpperCase();
    if (!cleanUid) return;

    // PROTEKSI 2: RATE-LIMITER ANTI-SPAM LOKAL & PER-UID SYNCHRONOUS DEBOUNCE
    const nowMs = Date.now();
    if (nowMs < antiSpamCooldownUntilRef.current) {
      return;
    }
    if (
      lastTapRef.current &&
      lastTapRef.current.uid === cleanUid &&
      nowMs - lastTapRef.current.at < lastTapRef.current.cooldownMs
    ) {
      return;
    }
    lastTapRef.current = { uid: cleanUid, at: nowMs, cooldownMs: 1800 };

    // O(1) instant lookup from in-memory Map first; fallback to storage only on cache miss
    const teacher =
      teacherMap?.get(cleanUid) ||
      attendanceService.getTeachers().find(t => t.rfidUid && t.rfidUid.trim().toUpperCase() === cleanUid);
    const isTeacher = Boolean(teacher);

    // =========================================================================
    // JALUR DUAL-TAP GURU: JIKA SEDANG MENUNGGU OTORISASI GURU PIKET
    // =========================================================================
    const currentPendingEarlyAuth = pendingEarlyAuthRef.current;
    if (currentPendingEarlyAuth) {
      if (isTeacher && teacher) {
        // Segera bersihkan state tunggu secara sinkron agar double-read tidak memicu 2x
        // dan perpanjang per-UID debounce kartu guru (3.5 detik) agar tidak jatuh ke presensi guru
        updatePendingEarlyAuth(null);
        lastTapRef.current = { uid: cleanUid, at: nowMs, cooldownMs: 3500 };

        // Kartu Guru Piket Ditempelkan -> Otorisasi Sukses!
        const targetStudent = currentPendingEarlyAuth.student;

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

        // Paint-first: tampilkan modal & beep instan, tunda TTS + refresh KPI/Feed ke frame berikutnya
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

        if (!isMuted) {
          soundEngine.playSuccess();
        }

        scheduleDeferredSideEffects(() => {
          if (!isMuted) {
            const studentName = formatNameForSpeech(targetStudent.name, { gender: targetStudent.gender });
            const teacherName = formatNameForSpeech(teacher.name, { isTeacher: true, gender: teacher.gender });
            soundEngine.speakText(`Izin pulang cepat untuk ${studentName} disetujui oleh ${teacherName}. Hati-hati di jalan.`);
          }
          if (onRefreshLogsAndStats) {
            onRefreshLogsAndStats();
          }
        });

        // ATURAN KERAS: Tap Guru dalam mode Dual-Tap HANYA untuk otorisasi,
        // DILARANG KERAS dicatat sebagai presensi untuk Guru tersebut.
        return;
      }

      // Jika kartu yang sama (siswa yang sama) di-tap ulang saat menunggu
      if (
        currentPendingEarlyAuth.student.rfidUid &&
        currentPendingEarlyAuth.student.rfidUid.trim().toUpperCase() === cleanUid
      ) {
        if (!isMuted) {
          soundEngine.playNotification();
          soundEngine.speakText('Menunggu kartu Guru Piket. Silakan tempelkan kartu Guru Piket.');
        }
        return;
      }

      // Jika kartu lain di-tap (misal siswa lain atau kartu lain), batalkan tunggu sebelumnya dan proses kartu baru
      updatePendingEarlyAuth(null);
    }

    // O(1) instant lookup from in-memory studentMap first; fallback to storage only on cache miss
    const student =
      studentMap?.get(cleanUid) ||
      attendanceService.getStudents().find(s => s.rfidUid && s.rfidUid.trim().toUpperCase() === cleanUid);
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

      setActiveOverlay({
        success: false,
        message: 'Presensi Ditolak: Kartu RFID Belum Terdaftar di Sistem',
        reason: 'UNREGISTERED_CARD',
        rfidUid: cleanUid,
        scanTime: `${new Date().toLocaleTimeString('id-ID')} WIB`,
      });

      if (!isMuted) {
        soundEngine.playError();
        scheduleDeferredSideEffects(() => {
          soundEngine.speakText('Presensi ditolak. Kartu presensi belum terdaftar di sistem.');
        });
      }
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
              soundEngine.speakText(`Mohon tunggu ${schedule.cooldownSeconds - diffSeconds} detik sebelum menempelkan kartu izin pulang.`);
            }
            setActiveOverlay({
              success: false,
              userType: 'STUDENT',
              student,
              rfidUid: cleanUid,
              scanTime: `${new Date().toLocaleTimeString('id-ID')} WIB`,
              message: `DITOLAK: Mohon tunggu ${schedule.cooldownSeconds - diffSeconds} detik untuk tap ulang kartu.`,
              reason: 'COOLDOWN_ACTIVE'
            });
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
            // Paint-first: tampilkan modal & beep segera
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

            if (!isMuted) {
              soundEngine.playSuccess();
            }

            scheduleDeferredSideEffects(() => {
              // Tandai tiket telah digunakan, TTS, dan refresh KPI/Feed non-blocking
              consumeEarlyCheckoutTicket(activeTicket.id, gateTitle);
              if (!isMuted) {
                const studentName = formatNameForSpeech(student.name, { gender: student.gender });
                soundEngine.speakText(`Izin pulang cepat untuk ${studentName} disetujui. Hati-hati di jalan.`);
              }
              if (onRefreshLogsAndStats) {
                onRefreshLogsAndStats();
              }
            });
            return;
          } else if (checkoutRes.reason === 'ALREADY_CHECKED_OUT') {
            if (!isMuted) {
              soundEngine.playWarning();
              const studentName = formatNameForSpeech(student.name, { gender: student.gender });
              soundEngine.speakText(`${studentName} sudah tercatat pulang sebelumnya.`);
            }
            setActiveOverlay(checkoutRes);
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
      updatePendingEarlyAuth({
        student: studentData,
        startedAt: now,
        expiresAt: now + 30000,
        remainingSeconds: 30
      });

      setActiveOverlay({
        success: false,
        reason: 'PENDING_EARLY_AUTH',
        message: `MENUNGGU OTORISASI GURU PIKET: ${studentData.name}`,
        student: studentData,
        scanTime: `${new Date().toLocaleTimeString('id-ID')} WIB`
      });

      if (!isMuted) {
        soundEngine.playNotification();
        scheduleDeferredSideEffects(() => {
          soundEngine.speakText(`Perhatian. Belum jam pulang. Tempelkan kartu Guru Piket untuk izin pulang cepat.`);
        });
      }

      return;
    }

    // Paint-First: render presentation overlay & play ultra-fast WebAudio cue immediately (<1ms)
    setActiveOverlay({
      ...result,
      isOutsideHoursScan: false,
      scanTime: `${new Date().toLocaleTimeString('id-ID')} WIB`,
    });

    if (result.success) {
      if (!isMuted) {
        if (result.userType === 'TEACHER' && result.teacher) {
          soundEngine.playSuccess();
        } else if (result.status === 'TERLAMBAT') {
          soundEngine.playWarning();
        } else {
          soundEngine.playSuccess();
        }
      }

      // Defer SpeechSynthesis TTS & heavy KPI/feed localStorage refresh to next animation frame
      // so the modal entrance transition never drops frames on standard school PCs.
      scheduleDeferredSideEffects(() => {
        if (!isMuted) {
          const greeting = getTimeGreetingWib();
          if (result.userType === 'TEACHER' && result.teacher) {
            const teacherName = formatNameForSpeech(result.teacher.name, {
              isTeacher: true,
              gender: result.teacher.gender
            });
            if (result.type === 'PULANG' || result.record?.type === 'PULANG') {
              soundEngine.speakText(`Terima kasih, ${teacherName}. Presensi pulang Anda berhasil. Selamat beristirahat.`);
            } else {
              soundEngine.speakText(`Selamat bertugas, ${teacherName}. Presensi masuk Anda berhasil.`);
            }
          } else if (result.status === 'TERLAMBAT') {
            if (result.student) {
              const studentName = formatNameForSpeech(result.student.name, { gender: result.student.gender });
              soundEngine.speakText(`Perhatian. ${studentName}, Anda tercatat terlambat.`);
            }
          } else if (result.record?.type === 'PULANG') {
            if (result.student) {
              const studentName = formatNameForSpeech(result.student.name, { gender: result.student.gender });
              soundEngine.speakText(`${greeting}, ${studentName}. Presensi pulang berhasil. Hati-hati di jalan.`);
            }
          } else {
            if (result.student) {
              const studentName = formatNameForSpeech(result.student.name, { gender: result.student.gender });
              soundEngine.speakText(`${greeting}, ${studentName}. Presensi masuk berhasil.`);
            }
          }
        }

        if (onRefreshLogsAndStats) {
          onRefreshLogsAndStats();
        }
      });
    } else {
      if (!isMuted) {
        soundEngine.playError();
        scheduleDeferredSideEffects(() => {
          const studentLabel = getStudentSpeechLabel(result.student?.gender);
          const teacherSalutation = getTeacherSpeechSalutation(result.teacher?.gender);

          if (result.reason === 'BEFORE_ENTRY_OPEN') {
            soundEngine.speakText(`Presensi masuk belum dibuka. Dibuka mulai pukul ${schedule.entryStartTime || '06:00'}.`);
          } else if (result.reason === 'KIOSK_CLOSED') {
            soundEngine.speakText('Presensi ditolak. Mesin presensi sedang ditutup.');
          } else if (result.reason === 'COOLDOWN_ACTIVE') {
            soundEngine.speakText('Presensi ditolak. Mohon tunggu beberapa detik sebelum menempelkan kartu kembali.');
          } else if (result.reason === 'NO_CHECKIN_FOUND') {
            soundEngine.speakText('Perhatian. Data presensi masuk pagi tidak ditemukan. Silakan lapor Guru Piket.');
          } else if (result.reason === 'ALREADY_COMPLETED_TODAY') {
            if (result.userType === 'TEACHER' || result.teacher) {
              const teacherName = result.teacher
                ? formatNameForSpeech(result.teacher.name, { isTeacher: true, gender: result.teacher.gender })
                : (teacherSalutation || 'Anda');
              soundEngine.speakText(`Presensi ditolak. Presensi ${teacherName} hari ini sudah lengkap.`);
            } else {
              const studentName = result.student
                ? formatNameForSpeech(result.student.name, { gender: result.student.gender })
                : studentLabel;
              soundEngine.speakText(`Presensi ditolak. Presensi ${studentName} hari ini sudah lengkap.`);
            }
          } else if (result.reason === 'ALREADY_CHECKED_IN') {
            if (result.userType === 'TEACHER' || result.teacher) {
              const target = teacherSalutation || 'Anda';
              soundEngine.speakText(`${target} sudah presensi masuk. Sesi pulang dibuka pukul ${schedule.exitStartTime || '14:00'}.`);
            } else {
              soundEngine.speakText(`${studentLabel} sudah presensi masuk. Sesi pulang dibuka pukul ${schedule.exitStartTime || '14:00'}.`);
            }
          } else if (result.reason === 'ALREADY_CHECKED_OUT') {
            if (result.userType === 'TEACHER' || result.teacher) {
              soundEngine.speakText('Presensi ditolak. Anda sudah tercatat presensi pulang hari ini.');
            } else {
              soundEngine.speakText(`Presensi ditolak. ${studentLabel} sudah tercatat pulang hari ini.`);
            }
          } else if (result.reason === 'UNREGISTERED_CARD') {
            soundEngine.speakText('Presensi ditolak. Kartu presensi belum terdaftar di sistem.');
          } else {
            soundEngine.speakText('Presensi ditolak.');
          }
        });
      }
    }
  }, [
    gateLocation,
    isCheckoutSession,
    isLocked,
    isMuted,
    localUnlockOverride,
    onRefreshLogsAndStats,
    schedule.cooldownSeconds,
    schedule.entryStartTime,
    schedule.exitStartTime,
    scheduleDeferredSideEffects,
    studentMap,
    teacherMap,
    todayTickets,
    updatePendingEarlyAuth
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

      // If any modal or overlay is open, don't capture RFID keystrokes
      if (isModalOpen || hasOpenOverlays()) {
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

      // PROTEKSI ANTI-SPAM: Abaikan seluruh input pemindai saat mode terkunci malam / manual scanner lock aktif,
      // namun tetap cegah Enter agar tidak mengklik tombol "Buka Kunci" yang kebetulan sedang fokus.
      if (isLocked) {
        if (e.key === 'Enter' || e.key === 'NumpadEnter') {
          e.preventDefault();
          e.stopPropagation();
        }
        return;
      }

      const isTerminator =
        e.key === 'Enter' ||
        e.key === 'NumpadEnter' ||
        (e.key === 'Tab' && keystrokeBufferRef.current.trim().length > 0);

      if (isTerminator) {
        e.preventDefault();
        e.stopPropagation();
        const bufferedUid = keystrokeBufferRef.current.trim();
        keystrokeBufferRef.current = '';
        setKeystrokeBuffer('');
        if (bufferTimerRef.current) {
          clearTimeout(bufferTimerRef.current);
          bufferTimerRef.current = null;
        }
        if (bufferedUid.length > 0) {
          try {
            window.focus();
          } catch {
            // Ignore focus error
          }
          handleRfidCardTap(bufferedUid);
        }
      } else if (e.key.length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey) {
        // Zero-render keystroke buffering: accumulate characters purely in ref.
        // Only flip React state once on the very first character so the main thread stays
        // 100% idle while the USB RFID reader bursts 8-10 digits before Enter.
        const wasEmpty = keystrokeBufferRef.current.length === 0;
        keystrokeBufferRef.current += e.key;
        if (wasEmpty) {
          setKeystrokeBuffer('•');
        }

        if (bufferTimerRef.current) clearTimeout(bufferTimerRef.current);
        bufferTimerRef.current = setTimeout(() => {
          keystrokeBufferRef.current = '';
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
    isModalOpen
  ]);

  // Cleanup timers on unmount
  useEffect(() => {
    return () => {
      if (bufferTimerRef.current) clearTimeout(bufferTimerRef.current);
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
