import React, { useState, useEffect, useMemo } from 'react';
import { BaseModal } from '../ui/BaseModal';
import { useActionLock, useKeyedActionLock } from '../../hooks/useActionLock';
import { StatusBadge } from '../ui/StatusBadge';
import { useToast } from '../../context/ToastContext';
import { Student, AuthUser, SystemUser, EarlyCheckoutTicket } from '../../types';
import { AttendanceStorage } from '../../lib/storage';
import { 
  createEarlyCheckoutTicket, 
  cancelEarlyCheckoutTicket, 
  subscribeTodayEarlyCheckoutTickets 
} from '../../services/earlyCheckoutService';
import { maskSensitiveId } from '../kiosk/KioskTapPopup';
import { 
  Ticket, 
  Plus, 
  Search, 
  HeartPulse, 
  Home, 
  Award, 
  HelpCircle, 
  X, 
  Trash2, 
  Clock, 
  AlertCircle, 
  CheckCircle2, 
  ShieldCheck, 
  AlertTriangle,
  Radio,
  UserCheck,
  SendHorizontal
} from 'lucide-react';

export interface EarlyCheckoutModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser?: AuthUser | SystemUser | null;
  onSuccess?: (msg: string) => void;
}

const REASON_OPTIONS = [
  { 
    id: 'Sakit', 
    label: 'Sakit', 
    desc: 'Dispensasi UKS / Tidak enak badan / Sakit mendadak',
    icon: HeartPulse, 
    color: 'text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800/40' 
  },
  { 
    id: 'Izin Keluarga', 
    label: 'Izin Keluarga', 
    desc: 'Dijemput orang tua / Urusan keluarga mendesak',
    icon: Home, 
    color: 'text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800/40' 
  },
  { 
    id: 'Dispensasi Sekolah', 
    label: 'Dispensasi Sekolah', 
    desc: 'Lomba, olimpiade, duta sekolah, atau dinas luar',
    icon: Award, 
    color: 'text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/40 border-blue-200 dark:border-blue-800/40' 
  },
  { 
    id: 'Keperluan Lainnya', 
    label: 'Keperluan Lainnya', 
    desc: 'Izin khusus lainnya dengan surat/keterangan jelas',
    icon: HelpCircle, 
    color: 'text-slate-600 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700' 
  }
];

const DURATION_OPTIONS = [
  { label: '15 Menit', value: 15 },
  { label: '30 Menit', value: 30, isDefault: true },
  { label: '60 Menit', value: 60 },
  { label: 'Sepanjang Hari Ini', value: 720 }
];

export const EarlyCheckoutModal: React.FC<EarlyCheckoutModalProps> = ({
  isOpen,
  onClose,
  currentUser,
  onSuccess
}) => {
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState<'create' | 'list'>('create');
  const [students, setStudents] = useState<Student[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStudent, setSelectedStudent] = useState<Student | null>(null);
  const [selectedReason, setSelectedReason] = useState<string>('Sakit');
  const [notes, setNotes] = useState<string>('');
  const [durationMinutes, setDurationMinutes] = useState<number>(30);
  const [isEmergencyCardless, setIsEmergencyCardless] = useState<boolean>(false);
  const { isLocked: isSubmitting, runLocked: runSubmitLocked } = useActionLock();
  const { isKeyLocked: isTicketCancelling, runKeyLocked: runCancelTicketLocked } = useKeyedActionLock();
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [todayTickets, setTodayTickets] = useState<EarlyCheckoutTicket[]>([]);
  const [currentTime, setCurrentTime] = useState<number>(Date.now());

  const todayStr = AttendanceStorage.getTodayDate();

  // Update timer every 10 seconds for countdown badges
  useEffect(() => {
    if (!isOpen) return;
    const interval = setInterval(() => {
      setCurrentTime(Date.now());
    }, 10000);
    return () => clearInterval(interval);
  }, [isOpen]);

  // Load students & subscribe to today's tickets
  useEffect(() => {
    if (isOpen) {
      setStudents(AttendanceStorage.getStudents());
      const unsub = subscribeTodayEarlyCheckoutTickets(todayStr, (tickets) => {
        setTodayTickets(tickets);
      });
      return () => {
        unsub();
      };
    }
  }, [isOpen, todayStr]);

  // Determine which students checked in today and haven't checked out
  const { checkedInSet, checkedOutSet } = useMemo(() => {
    const records = AttendanceStorage.getAttendanceRecords().filter(r => r.dateFormatted === todayStr);
    const checkedIn = new Set(records.filter(r => r.type === 'MASUK').map(r => r.studentId));
    const checkedOut = new Set(records.filter(r => r.type === 'PULANG').map(r => r.studentId));
    return { checkedInSet: checkedIn, checkedOutSet: checkedOut };
  }, [todayStr, isOpen]);

  // Filter & prioritize students who are currently at school (checked in, not checked out)
  const filteredStudents = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    const candidateList = students.filter(s => {
      if (!q) {
        // If query is empty, prioritize students currently at school
        return checkedInSet.has(s.id) && !checkedOutSet.has(s.id);
      }
      return (
        s.name.toLowerCase().includes(q) ||
        (s.class && s.class.toLowerCase().includes(q)) ||
        (s.nisn && s.nisn.includes(q)) ||
        (s.rfidUid && s.rfidUid.toLowerCase().includes(q))
      );
    });

    // Sort: currently at school first, then alphabetically
    return candidateList.sort((a, b) => {
      const aPresent = checkedInSet.has(a.id) && !checkedOutSet.has(a.id) ? 1 : 0;
      const bPresent = checkedInSet.has(b.id) && !checkedOutSet.has(b.id) ? 1 : 0;
      if (aPresent !== bPresent) return bPresent - aPresent;
      return a.name.localeCompare(b.name);
    }).slice(0, 10);
  }, [students, searchQuery, checkedInSet, checkedOutSet]);

  const activeTickets = useMemo(() => {
    return todayTickets.filter(t => t.status === 'active' && (!t.expiresAt || currentTime < t.expiresAt));
  }, [todayTickets, currentTime]);

  const pastTickets = useMemo(() => {
    return todayTickets.filter(t => t.status !== 'active' || (t.expiresAt && currentTime >= t.expiresAt));
  }, [todayTickets, currentTime]);

  const issuerName = currentUser?.name || 'Petugas Piket';
  const issuerRole = currentUser?.role === 'admin' ? 'Super Admin' : 'Guru Piket';

  // Handle Create Ticket (Pre-Approval)
  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!selectedStudent) {
      setErrorMsg('Silakan pilih siswa yang akan diberikan izin pulang cepat.');
      return;
    }

    await runSubmitLocked(async () => {
      try {
        if (isEmergencyCardless) {
          // Emergency Cardless Mode: Direct early checkout without tapping card
          const result = AttendanceStorage.recordEarlyCheckout({
            studentId: selectedStudent.id,
            rfidUid: selectedStudent.rfidUid || '',
            reason: selectedReason,
            notes: notes.trim() ? `[Tanpa Kartu] ${notes.trim()}` : '[Tanpa Kartu RFID]',
            gateLocation: 'pintu_depan',
            officerName: issuerName,
            earlyCheckoutMethod: 'manual_piket',
            approvedBy: issuerName
          });

          if (result.success) {
            toast.success(
              'Pulang Cepat Dicatat', 
              `${selectedStudent.name} berhasil dicatat pulang awal secara manual (tanpa tap kartu).`
            );
            onSuccess?.(`Pulang cepat untuk ${selectedStudent.name} dicatat manual.`);
            onClose();
          } else {
            setErrorMsg(result.message || 'Gagal memproses izin pulang cepat.');
          }
        } else {
          // Normal Mode: Issue Pre-Approval Ticket for gate tap
          await createEarlyCheckoutTicket({
            studentId: selectedStudent.id,
            studentName: selectedStudent.name,
            studentClass: selectedStudent.class,
            studentRfidUid: selectedStudent.rfidUid || '',
            date: todayStr,
            reason: selectedReason,
            notes: notes.trim(),
            issuedBy: issuerName,
            issuedByRole: issuerRole,
            durationMinutes
          });

          toast.success(
            'Tiket Izin Aktif', 
            `Tiket untuk ${selectedStudent.name} aktif selama ${durationMinutes >= 720 ? 'hari ini' : `${durationMinutes} menit`}. Siswa dapat langsung tap di gerbang.`
          );
          onSuccess?.(`Tiket Izin Pulang Cepat berhasil diterbitkan untuk ${selectedStudent.name}.`);
          
          // Reset and switch to tab 2
          setSelectedStudent(null);
          setSearchQuery('');
          setNotes('');
          setIsEmergencyCardless(false);
          setActiveTab('list');
        }
      } catch (err) {
        console.error(err);
        setErrorMsg('Terjadi kesalahan saat memproses permintaan.');
      }
    });
  };

  // Handle Cancel Ticket
  const handleCancelTicket = async (ticketId: string, studentName: string) => {
    await runCancelTicketLocked(ticketId, async () => {
      try {
        await cancelEarlyCheckoutTicket(ticketId);
        toast.info('Tiket Dibatalkan', `Tiket izin pulang siswa ${studentName} telah dibatalkan.`);
      } catch (err) {
        console.error(err);
        toast.error('Gagal Membatalkan', 'Terjadi kesalahan saat membatalkan tiket.');
      }
    });
  };

  return (
    <BaseModal
      isOpen={isOpen}
      onClose={() => { if (!isSubmitting) onClose(); }}
      title="Izin Pulang Cepat (Tiket Gerbang)"
      subtitle="Terbitkan tiket agar siswa cukup tap kartu di gerbang tanpa PIN."
      size="lg"
    >
      <div className="space-y-4">
        {/* Segmented Tab Switcher (Mobile Responsive Grid) */}
        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700/80 w-full">
          <button
            type="button"
            onClick={() => setActiveTab('create')}
            className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              activeTab === 'create'
                ? 'bg-white dark:bg-[#151F32] text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Buat Tiket Izin</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('list')}
            className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              activeTab === 'list'
                ? 'bg-white dark:bg-[#151F32] text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Ticket className="w-3.5 h-3.5" />
            <span>Tiket Hari Ini</span>
            {activeTickets.length > 0 && (
              <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-emerald-600 text-white font-mono font-bold ml-1">
                {activeTickets.length}
              </span>
            )}
          </button>
        </div>

        {/* TAB 1: FORM BUAT TIKET IZIN */}
        {activeTab === 'create' && (
          <form onSubmit={handleCreateTicket} className="space-y-4">
            {errorMsg && (
              <div className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 rounded-xl text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Step 1: Pilih Siswa */}
            <div className="space-y-1.5">
              <label className="ui-label block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Pilih Siswa <span className="text-rose-500">*</span>
              </label>

              {selectedStudent ? (
                <div className="p-3 bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800/50 rounded-xl flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center font-bold text-sm shrink-0 shadow-xs">
                      {selectedStudent.name.slice(0, 2).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                          {selectedStudent.name}
                        </span>
                        <StatusBadge variant="kelas" label={selectedStudent.class} size="sm" />
                      </div>
                      <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 flex-wrap">
                        <span>NISN: {selectedStudent.nisn || '-'}</span>
                        <span>•</span>
                        {selectedStudent.rfidUid ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-mono text-emerald-700 dark:text-emerald-400 bg-emerald-100/70 dark:bg-emerald-950/50 px-1.5 py-0.5 rounded border border-emerald-300 dark:border-emerald-800/60 font-semibold">
                            RFID: {maskSensitiveId(selectedStudent.rfidUid)}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[10px] text-amber-700 dark:text-amber-400 bg-amber-100/70 dark:bg-amber-950/50 px-1.5 py-0.5 rounded border border-amber-300 dark:border-amber-800/60 font-semibold">
                            <AlertTriangle className="w-3 h-3 text-amber-500" />
                            Belum Ada RFID
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setSelectedStudent(null)}
                    className="h-8 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium cursor-pointer shrink-0"
                  >
                    Ganti
                  </button>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === 'NumpadEnter') {
                          e.preventDefault();
                          const q = searchQuery.trim().toUpperCase();
                          if (!q) return;
                          const exactMatch = students.find(
                            (s) =>
                              (s.rfidUid && s.rfidUid.trim().toUpperCase() === q) ||
                              (s.nisn && s.nisn.trim().toUpperCase() === q)
                          );
                          if (exactMatch) {
                            setSelectedStudent(exactMatch);
                            setSearchQuery('');
                          }
                        }
                      }}
                      placeholder="Cari nama siswa, kelas, NISN, atau tap kartu..."
                      className="ui-input w-full pl-9 pr-3 h-10 text-xs"
                      autoFocus
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {/* Smart Search List */}
                  {filteredStudents.length > 0 && (
                    <div className="max-h-48 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80 border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-[#151F32] shadow-sm">
                      <div className="px-3 py-1.5 bg-slate-50 dark:bg-slate-800/40 text-[10px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center justify-between">
                        <span>Pilih Siswa (Diprioritaskan yang Sedang Masuk Sekolah)</span>
                        <span className="font-mono">{filteredStudents.length} siswa</span>
                      </div>
                      {filteredStudents.map((s) => {
                        const isAtSchool = checkedInSet.has(s.id) && !checkedOutSet.has(s.id);
                        return (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => {
                              setSelectedStudent(s);
                              setSearchQuery('');
                            }}
                            className="w-full px-3 py-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800/70 flex items-center justify-between text-xs transition-colors cursor-pointer group"
                          >
                            <div className="min-w-0 pr-2">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="font-semibold text-slate-900 dark:text-white truncate">
                                  {s.name}
                                </span>
                                <StatusBadge variant="kelas" label={s.class} size="xs" />
                                {isAtSchool && (
                                  <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                                    Sedang Masuk
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-2 text-[10px] text-slate-400 mt-0.5">
                                <span>NISN: {s.nisn || '-'}</span>
                                {s.rfidUid && <span>• RFID: {maskSensitiveId(s.rfidUid)}</span>}
                              </div>
                            </div>
                            <span className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 group-hover:translate-x-0.5 transition-transform shrink-0">
                              Pilih →
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {searchQuery.trim().length > 0 && filteredStudents.length === 0 && (
                    <div className="p-3 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
                      <p className="text-xs text-slate-500">Tidak ada siswa yang cocok dengan kata kunci &quot;{searchQuery}&quot;.</p>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Step 2: Alasan Izin Pulang (Grid 2x2) */}
            <div className="space-y-1.5">
              <label className="ui-label block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Alasan Izin Pulang <span className="text-rose-500">*</span>
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {REASON_OPTIONS.map((item) => {
                  const Icon = item.icon;
                  const isSelected = selectedReason === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSelectedReason(item.id)}
                      className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex items-start gap-2.5 ${
                        isSelected
                          ? 'border-blue-500 bg-blue-50/70 dark:bg-blue-950/40 text-blue-950 dark:text-blue-100 ring-1 ring-blue-500 shadow-xs'
                          : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151F32] text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                      }`}
                    >
                      <div className={`p-1.5 rounded-lg border shrink-0 ${item.color}`}>
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold leading-tight block truncate">
                            {item.label}
                          </span>
                          {isSelected && <CheckCircle2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0 ml-1" />}
                        </div>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-tight mt-0.5 line-clamp-2">
                          {item.desc}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Step 3: Durasi Berlaku Tiket */}
            {!isEmergencyCardless && (
              <div className="space-y-1.5">
                <label className="ui-label flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300">
                  <span className="flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-slate-400" />
                    Durasi Berlaku Tiket di Gerbang:
                  </span>
                  <span className="text-[10px] text-slate-400 font-normal">
                    (Otomatis kedaluwarsa jika tidak di-tap)
                  </span>
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                  {DURATION_OPTIONS.map((opt) => {
                    const isSelected = durationMinutes === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setDurationMinutes(opt.value)}
                        className={`h-9 px-2 rounded-lg text-xs font-medium border text-center transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-blue-600 text-white border-blue-600 shadow-xs font-semibold'
                            : 'bg-white dark:bg-[#151F32] border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Step 4: Catatan / Keterangan Penjemput (Opsional) */}
            <div className="space-y-1">
              <label className="ui-label block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Catatan / Keterangan Penjemput (Opsional)
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Contoh: Dijemput Ibu Ani (Ibu Kandung) / Surat Izin No. 04/BK"
                className="ui-input w-full h-10 text-xs"
              />
            </div>

            {/* Emergency Option: Siswa tidak membawa kartu RFID */}
            <div className="p-3 bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200/80 dark:border-amber-800/40 rounded-xl">
              <label className="flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isEmergencyCardless}
                  onChange={(e) => setIsEmergencyCardless(e.target.checked)}
                  className="mt-0.5 w-4 h-4 rounded text-amber-600 focus:ring-amber-500 border-slate-300 dark:border-slate-700"
                />
                <div className="text-xs">
                  <span className="font-bold text-amber-900 dark:text-amber-200 block">
                    Siswa tidak membawa kartu RFID? Catat pulang langsung tanpa tap
                  </span>
                  <span className="text-[11px] text-amber-800 dark:text-amber-300/80 block mt-0.5">
                    Gunakan opsi darurat ini jika kartu siswa hilang atau tertinggal. Presensi kepulangan langsung tercatat seketika tanpa perlu menempelkan kartu di gerbang.
                  </span>
                </div>
              </label>
            </div>

            {/* Submit Action Buttons */}
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                disabled={isSubmitting}
                className="h-11 px-4 rounded-xl text-xs font-semibold border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                Batal
              </button>

              <button
                type="submit"
                disabled={isSubmitting || !selectedStudent}
                className={`flex-1 h-11 px-4 rounded-xl text-xs font-bold text-white shadow-sm transition-all cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed ${
                  isEmergencyCardless
                    ? 'bg-amber-600 hover:bg-amber-700'
                    : 'bg-emerald-600 hover:bg-emerald-700'
                }`}
              >
                {isSubmitting ? (
                  <span>Memproses...</span>
                ) : isEmergencyCardless ? (
                  <>
                    <ShieldCheck className="w-4 h-4" />
                    <span>Catat Pulang Cepat Langsung (Manual)</span>
                  </>
                ) : (
                  <>
                    <SendHorizontal className="w-4 h-4" />
                    <span>Terbitkan Tiket Izin ke Gerbang</span>
                  </>
                )}
              </button>
            </div>
          </form>
        )}

        {/* TAB 2: DAFTAR TIKET HARI INI */}
        {activeTab === 'list' && (
          <div className="space-y-4">
            {/* Active Tickets Section */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
                  <Ticket className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>Tiket Aktif (Menunggu Tap di Gerbang)</span>
                </h4>
                <span className="font-mono text-xs font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-800/40">
                  {activeTickets.length} Tiket
                </span>
              </div>

              {activeTickets.length === 0 ? (
                <div className="p-8 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-xl bg-slate-50/50 dark:bg-[#0B1120]/50">
                  <Ticket className="w-8 h-8 text-slate-400 mx-auto mb-2 opacity-40" />
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Tidak ada tiket aktif yang sedang menunggu tap.
                  </p>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Tiket yang diterbitkan oleh Guru Piket atau Admin akan muncul di sini secara real-time.
                  </p>
                </div>
              ) : (
                <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                  {activeTickets.map((ticket) => {
                    const remainingMs = ticket.expiresAt ? ticket.expiresAt - currentTime : 0;
                    const remainingMins = Math.max(0, Math.ceil(remainingMs / (60 * 1000)));

                    return (
                      <div
                        key={ticket.id}
                        className="p-3.5 bg-white dark:bg-[#151F32] border border-amber-300 dark:border-amber-600/60 rounded-xl shadow-xs flex items-start justify-between gap-3"
                      >
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-sm font-bold text-slate-900 dark:text-white truncate">
                              {ticket.studentName}
                            </span>
                            <StatusBadge variant="kelas" label={ticket.studentClass} size="xs" />
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/60 animate-pulse">
                              MENUNGGU TAP
                            </span>
                            <span className="text-[10px] font-mono text-amber-600 dark:text-amber-400 font-semibold">
                              Sisa {remainingMins} mnt
                            </span>
                          </div>

                          <div className="text-xs text-slate-700 dark:text-slate-300">
                            <span className="font-semibold text-slate-900 dark:text-slate-200">Alasan: {ticket.reason}</span>
                            {ticket.notes && <span className="text-slate-500 dark:text-slate-400"> • {ticket.notes}</span>}
                          </div>

                          <div className="text-[10px] text-slate-400 flex items-center gap-2 flex-wrap">
                            <span>Diterbitkan oleh: <strong className="text-slate-600 dark:text-slate-300">{ticket.issuedBy}</strong> ({ticket.issuedByRole})</span>
                            <span>•</span>
                            <span>{new Date(ticket.createdAt).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} WIB</span>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleCancelTicket(ticket.id, ticket.studentName)}
                          disabled={isTicketCancelling(ticket.id)}
                          className="h-8 px-2.5 rounded-lg border border-rose-200 dark:border-rose-900/50 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 disabled:opacity-50 disabled:cursor-not-allowed text-xs font-semibold flex items-center gap-1 cursor-pointer shrink-0 transition-colors"
                          title="Batalkan Tiket Izin"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>{isTicketCancelling(ticket.id) ? 'Membatalkan...' : 'Batalkan'}</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Past / Processed Tickets Section */}
            {pastTickets.length > 0 && (
              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Riwayat Tiket Terpakai / Kedaluwarsa Hari Ini ({pastTickets.length})
                </h4>

                <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
                  {pastTickets.map((ticket) => {
                    const isUsed = ticket.status === 'used';
                    const isCancelled = ticket.status === 'cancelled';
                    const isExpired = !isUsed && !isCancelled && ticket.expiresAt && currentTime >= ticket.expiresAt;

                    return (
                      <div
                        key={ticket.id}
                        className="p-2.5 bg-slate-50 dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800/80 rounded-lg flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 truncate">
                            <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                              {ticket.studentName}
                            </span>
                            <span className="text-[10px] text-slate-400">({ticket.studentClass})</span>
                            <span className="text-[10px] text-slate-500">• {ticket.reason}</span>
                          </div>
                          <div className="text-[10px] text-slate-400">
                            {isUsed && (
                              <span>
                                Sudah tap pulang pukul {ticket.usedAt ? new Date(ticket.usedAt).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) : '-'} WIB ({ticket.usedGate === 'pintu_depan' ? 'Pintu Depan' : (ticket.usedGate || 'Gerbang')})
                              </span>
                            )}
                            {isCancelled && <span>Dibatalkan oleh petugas</span>}
                            {isExpired && <span>Kedaluwarsa (tidak di-tap dalam batas waktu)</span>}
                          </div>
                        </div>

                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                          isUsed
                            ? 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300'
                            : isCancelled
                            ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                            : 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-400'
                        }`}>
                          {isUsed ? 'SUDAH PULANG' : isCancelled ? 'DIBATALKAN' : 'KEDALUWARSA'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </BaseModal>
  );
};
