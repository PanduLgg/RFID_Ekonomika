import React, { useState, useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  Bookmark,
  BookmarkCheck,
  UserCheck,
  X
} from 'lucide-react';
import { ParentAttendanceStatusDoc, SavedParentChild } from '../../types';
import {
  getSavedParentChildren,
  removeParentChild,
  saveParentChild
} from '../../services/parentStatusService';
import { pushOverlay, popOverlay, isTopOverlay } from '../../lib/overlayStack';

export interface ParentAttendanceCheckerProps {
  isOpen: boolean;
  onClose: () => void;
  onCheckAnother?: () => void;
  statusDoc: ParentAttendanceStatusDoc | null;
  lookupHash: string;
  onSavedChildrenChanged?: (children: SavedParentChild[]) => void;
}

const formatIndoDateFull = (ymd?: string): string => {
  if (!ymd || !/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return ymd || '-';
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  const days = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  return `${days[dt.getDay()]}, ${d} ${months[(m || 1) - 1] || m} ${y}`;
};

const formatIndoDateShort = (ymd?: string): string => {
  if (!ymd || !/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return ymd || '-';
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  const days = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  return `${days[dt.getDay()]}, ${d} ${months[(m || 1) - 1] || m}`;
};

const getEntryStatusBadge = (status: string, lateMinutes: number) => {
  switch (status) {
    case 'TEPAT_WAKTU':
    case 'HADIR':
      return { label: 'Tepat Waktu', cls: 'bg-emerald-100 text-emerald-800' };
    case 'TERLAMBAT':
      return {
        label: lateMinutes > 0 ? `Terlambat ${lateMinutes} mnt` : 'Terlambat',
        cls: 'bg-amber-100 text-amber-800'
      };
    case 'SAKIT':
      return { label: 'Izin Sakit', cls: 'bg-sky-100 text-sky-800' };
    case 'IZIN':
      return { label: 'Izin', cls: 'bg-indigo-100 text-indigo-800' };
    case 'ALPHA':
      return { label: 'Alpha', cls: 'bg-rose-100 text-rose-800' };
    default:
      return { label: 'Belum Masuk', cls: 'bg-slate-200 text-slate-700' };
  }
};

/**
 * Dedicated Mobile Bottom Sheet untuk hasil cek kehadiran siswa secara real-time.
 * Tidak memakai BaseModal desktop agar proporsional, simetris, dan konsisten di layar mobile.
 */
export const ParentAttendanceChecker: React.FC<ParentAttendanceCheckerProps> = ({
  isOpen,
  onClose,
  onCheckAnother,
  statusDoc,
  lookupHash,
  onSavedChildrenChanged
}) => {
  const overlayId = `parent-sheet-${useId()}`;
  const [savedChildren, setSavedChildren] = useState<SavedParentChild[]>(() => getSavedParentChildren());

  useEffect(() => {
    if (!isOpen) return;
    setSavedChildren(getSavedParentChildren());
    pushOverlay(overlayId);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isTopOverlay(overlayId)) {
        e.preventDefault();
        e.stopImmediatePropagation();
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      popOverlay(overlayId);
    };
  }, [isOpen, onClose, overlayId]);

  const sheetBodyRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (isOpen && sheetBodyRef.current) {
      sheetBodyRef.current.scrollTop = 0;
    }
  }, [isOpen]);

  if (!isOpen || !statusDoc) return null;

  const isCurrentSaved = Boolean(lookupHash && savedChildren.some((c) => c.lookupHash === lookupHash));

  const handleToggleSaveChild = () => {
    if (!lookupHash) return;
    const next = isCurrentSaved
      ? removeParentChild(lookupHash)
      : saveParentChild({
          lookupHash,
          studentName: statusDoc.studentName,
          studentClass: statusDoc.studentClass,
          nisnMasked: statusDoc.nisnMasked
        });
    setSavedChildren(next);
    onSavedChildrenChanged?.(next);
  };

  const entryBadge = getEntryStatusBadge(statusDoc.entryStatus, statusDoc.entryLateMinutes);
  const hasEntry = Boolean(statusDoc.entryTime);
  const hasExit = Boolean(statusDoc.exitTime);

  const exitBadge = statusDoc.isEarlyCheckout
    ? { label: 'Pulang Awal', cls: 'bg-amber-100 text-amber-800' }
    : hasExit
    ? { label: 'Sudah Pulang', cls: 'bg-blue-100 text-blue-800' }
    : hasEntry
    ? { label: 'Masih di Sekolah', cls: 'bg-slate-200 text-slate-700' }
    : { label: 'Belum Pulang', cls: 'bg-slate-200 text-slate-700' };

  const sheetContent = (
    <div
      className="fixed inset-0 z-[110] flex items-end sm:items-center justify-center bg-slate-900/60 backdrop-blur-[2px] animate-in fade-in duration-150"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Status Kehadiran Siswa"
    >
      <div className="w-full max-w-md bg-white text-slate-900 rounded-t-[28px] sm:rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] animate-in slide-in-from-bottom-4 duration-200">
        {/* Drag Handle */}
        <div className="pt-3 pb-1 flex justify-center shrink-0">
          <div className="w-10 h-1.5 rounded-full bg-slate-200" />
        </div>

        {/* Sheet Header */}
        <div className="px-5 pt-2 pb-4 border-b border-slate-100 flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0 space-y-1">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-bold">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              Live Real-Time
            </div>
            <h3 className="text-base font-extrabold text-slate-900 leading-snug truncate">
              {statusDoc.studentName}
            </h3>
            <p className="text-xs text-slate-500 font-medium">
              Kelas {statusDoc.studentClass} • NISN {statusDoc.nisnMasked}
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleToggleSaveChild}
              className={`h-8 px-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-1 border transition-colors cursor-pointer ${
                isCurrentSaved
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                  : 'bg-slate-100 hover:bg-slate-200/80 border-slate-200 text-slate-700'
              }`}
              title="Simpan anak di HP ini"
            >
              {isCurrentSaved ? <BookmarkCheck className="w-3.5 h-3.5" /> : <Bookmark className="w-3.5 h-3.5" />}
              <span>{isCurrentSaved ? 'Tersimpan' : 'Simpan'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-500 flex items-center justify-center transition-colors cursor-pointer"
              aria-label="Tutup"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Sheet Body */}
        <div ref={sheetBodyRef} className="p-5 space-y-4 overflow-y-auto custom-scrollbar">
          {/* Tanggal Aktif */}
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-500 font-medium">Status Hari Ini</span>
            <span className="font-bold text-slate-800">{formatIndoDateFull(statusDoc.todayDate)}</span>
          </div>

          {/* Grid 2 Kolom Simetris: MASUK | PULANG */}
          <div className="grid grid-cols-2 gap-3">
            {/* Kolom Masuk */}
            <div className="p-3.5 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-2 flex flex-col justify-between">
              <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Masuk</div>
              <div
                className={`text-xl font-mono font-black tabular-nums ${
                  hasEntry ? 'text-slate-900' : 'text-slate-400'
                }`}
              >
                {hasEntry ? statusDoc.entryTime.slice(0, 5) : '--:--'}
              </div>
              <div className="space-y-1">
                <span className={`inline-block px-2 py-0.5 rounded-md text-[11px] font-bold ${entryBadge.cls}`}>
                  {entryBadge.label}
                </span>
                <div className="text-[11px] text-slate-500 truncate">
                  {statusDoc.entryGate || (hasEntry ? 'Gerbang Sekolah' : 'Belum ada tap')}
                </div>
              </div>
            </div>

            {/* Kolom Pulang */}
            <div className="p-3.5 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-2 flex flex-col justify-between">
              <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Pulang</div>
              <div
                className={`text-xl font-mono font-black tabular-nums ${
                  hasExit ? 'text-slate-900' : 'text-slate-400'
                }`}
              >
                {hasExit ? statusDoc.exitTime.slice(0, 5) : '--:--'}
              </div>
              <div className="space-y-1">
                <span className={`inline-block px-2 py-0.5 rounded-md text-[11px] font-bold ${exitBadge.cls}`}>
                  {exitBadge.label}
                </span>
                <div className="text-[11px] text-slate-500 truncate">
                  {statusDoc.exitGate || (hasEntry ? 'Belum tap pulang' : 'Menunggu kedatangan')}
                </div>
              </div>
            </div>
          </div>

          {/* Detail Izin Pulang Lebih Awal */}
          {statusDoc.isEarlyCheckout && (statusDoc.earlyCheckoutReason || statusDoc.earlyCheckoutApprovedBy) && (
            <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1">
              <div className="font-bold text-amber-800">Izin Pulang Lebih Awal</div>
              {statusDoc.earlyCheckoutReason && (
                <div>
                  Alasan: <strong>{statusDoc.earlyCheckoutReason}</strong>
                </div>
              )}
              {statusDoc.earlyCheckoutApprovedBy && (
                <div className="inline-flex items-center gap-1.5 text-amber-800">
                  <UserCheck className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    Disetujui oleh: <strong>{statusDoc.earlyCheckoutApprovedBy}</strong>
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Riwayat Terbaru (Maks 7 Hari) */}
          {Array.isArray(statusDoc.recentHistory) && statusDoc.recentHistory.length > 0 && (
            <div className="space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Riwayat Terbaru
              </div>
              <div className="rounded-2xl border border-slate-200 divide-y divide-slate-100 bg-white overflow-hidden text-xs">
                {statusDoc.recentHistory.slice(0, 7).map((item) => {
                  const isLate = item.entryStatus === 'TERLAMBAT';
                  return (
                    <div key={item.date} className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-700">{formatIndoDateShort(item.date)}</span>
                      <div className="flex items-center gap-2 font-mono text-[11px]">
                        <span
                          className={`px-2 py-0.5 rounded font-bold ${
                            isLate
                              ? 'bg-amber-50 text-amber-800'
                              : item.entryTime
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-slate-100 text-slate-500'
                          }`}
                        >
                          M {item.entryTime ? item.entryTime.slice(0, 5) : '--:--'}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 font-bold">
                          P {item.exitTime ? item.exitTime.slice(0, 5) : '--:--'}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Bottom Actions (2 Kolom Simetris) */}
          <div className="grid grid-cols-2 gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onCheckAnother?.();
              }}
              className="h-11 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold cursor-pointer transition-colors"
            >
              Cek Anak Lain
            </button>
            <button
              type="button"
              onClick={onClose}
              className="h-11 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer transition-colors"
            >
              Tutup
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  if (typeof document !== 'undefined') {
    return createPortal(sheetContent, document.body);
  }
  return sheetContent;
};
