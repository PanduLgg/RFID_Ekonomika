import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  KioskHeartbeat,
  KioskRemoteCommandState,
  KioskRemoteMode,
  SchoolSchedule
} from '../../../../types';
import {
  cleanupStaleKioskHeartbeats,
  consolidateKioskHeartbeats,
  formatLastSeenRelative,
  isKioskCommandAcknowledged,
  isKioskHeartbeatOnline,
  sendKioskRemoteCommand,
  subscribeKioskHeartbeats
} from '../../../../services/kioskRemoteService';
import { useToast } from '../../../../context/ToastContext';
import { CheckCircle2, Clock, Lock, Monitor, Radio, Unlock } from 'lucide-react';

export interface RemoteTerminalCardProps {
  currentSchedule: SchoolSchedule;
  remoteControlState: KioskRemoteCommandState | null;
  updatedByName: string;
}

/**
 * Modul Monitoring Heartbeat PC Kiosk & Kontrol Remote 1-Tap (khusus Admin Mobile Kiosk).
 * Hanya menulis ke dokumen terisolasi `kiosk_remote_control/active`.
 */
export const RemoteTerminalCard: React.FC<RemoteTerminalCardProps> = ({
  currentSchedule,
  remoteControlState,
  updatedByName
}) => {
  const { toast } = useToast();
  const [rawHeartbeats, setRawHeartbeats] = useState<KioskHeartbeat[]>([]);
  const [nowTick, setNowTick] = useState<number>(() => Date.now());
  const [isSending, setIsSending] = useState<boolean>(false);
  const [remoteNoteDraft, setRemoteNoteDraft] = useState<string>(
    () => remoteControlState?.remoteNote || currentSchedule.kioskRemoteNote || ''
  );
  const hasCleanedStaleRef = useRef<boolean>(false);

  useEffect(() => {
    const unsub = subscribeKioskHeartbeats((list) => {
      setRawHeartbeats(list);
      if (!hasCleanedStaleRef.current && list.length > 1) {
        hasCleanedStaleRef.current = true;
        void cleanupStaleKioskHeartbeats(list);
      }
    });
    const timer = setInterval(() => setNowTick(Date.now()), 5000);
    return () => {
      unsub();
      clearInterval(timer);
    };
  }, []);

  const heartbeats = useMemo(
    () => consolidateKioskHeartbeats(rawHeartbeats, nowTick),
    [rawHeartbeats, nowTick]
  );

  const activeMode: KioskRemoteMode =
    remoteControlState?.mode ||
    (currentSchedule.manualScannerLock
      ? 'close'
      : currentSchedule.manualGateOverride
      ? 'override'
      : 'auto');

  const onlineCount = heartbeats.filter((h) => isKioskHeartbeatOnline(h, nowTick)).length;

  const handleSetRemoteMode = async (mode: KioskRemoteMode) => {
    if (isSending) return;
    setIsSending(true);
    try {
      await sendKioskRemoteCommand({
        mode,
        remoteNote: mode === 'close' ? remoteNoteDraft.trim() : '',
        updatedBy: updatedByName
      });
      const label =
        mode === 'close'
          ? 'Scanner PC Kiosk ditutup secara remote.'
          : mode === 'override'
          ? 'Gerbang PC Kiosk dibuka paksa (Override).'
          : 'PC Kiosk kembali mengikuti jadwal otomatis.';
      toast.success('Perintah Remote Terkirim', label);
    } catch (err) {
      console.error('[AdminMobileKiosk] Gagal mengirim perintah remote:', err);
      toast.error('Gagal Mengirim Perintah', 'Periksa koneksi internet Anda lalu coba lagi.');
    } finally {
      setIsSending(false);
    }
  };

  const modeDescription =
    activeMode === 'close'
      ? `Scanner ditutup remote${remoteControlState?.updatedBy ? ` oleh ${remoteControlState.updatedBy}` : ''}`
      : activeMode === 'override'
      ? `Gerbang dibuka paksa (Override)${remoteControlState?.updatedBy ? ` oleh ${remoteControlState.updatedBy}` : ''}`
      : 'Mengikuti jadwal operasional otomatis sekolah';

  return (
    <div className="space-y-3">
      {/* 1. Status Terminal PC Kiosk (Heartbeats) */}
      <section className="space-y-2">
        <div className="flex items-center justify-between text-xs px-0.5">
          <span className="font-bold text-slate-700 flex items-center gap-1.5">
            <Monitor className="w-3.5 h-3.5 text-blue-600" />
            <span>Status Terminal PC Kiosk</span>
          </span>
          <span
            className={`text-[11px] font-bold ${
              onlineCount > 0 ? 'text-emerald-700' : 'text-slate-400'
            }`}
          >
            {heartbeats.length > 0 ? `${onlineCount}/${heartbeats.length} Online` : 'Belum terdeteksi'}
          </span>
        </div>

        {heartbeats.length === 0 ? (
          <div className="p-3.5 rounded-2xl bg-white border border-slate-200/90 text-xs text-slate-500 text-center">
            Belum ada sinyal heartbeat dari PC Kiosk gerbang. Pastikan layar{' '}
            <code className="px-1 py-0.5 rounded bg-slate-100 text-slate-700 font-mono">/kiosk</code>{' '}
            terbuka di komputer gerbang.
          </div>
        ) : (
          <div className={`grid gap-2 ${heartbeats.length === 1 ? 'grid-cols-1' : 'grid-cols-2'}`}>
            {heartbeats.map((hb) => {
              const online = isKioskHeartbeatOnline(hb, nowTick);
              const acked = isKioskCommandAcknowledged(hb, remoteControlState);
              return (
                <div
                  key={hb.deviceId}
                  className="p-3 rounded-xl bg-white border border-slate-200/90 shadow-2xs space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-xs font-bold text-slate-900 truncate">
                      {hb.gateLocation === 'pintu_belakang' ? 'Pintu Belakang' : 'Pintu Depan'}
                    </span>
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        online ? 'bg-emerald-500 animate-pulse' : 'bg-slate-300'
                      }`}
                    />
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">
                    {online ? `Aktif ${formatLastSeenRelative(hb.lastSeenAt, nowTick)}` : `Offline • ${formatLastSeenRelative(hb.lastSeenAt, nowTick)}`}
                  </div>
                  <div className="flex items-center gap-1 flex-wrap">
                    <span
                      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold ${
                        acked
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-amber-50 text-amber-700'
                      }`}
                    >
                      {acked ? (
                        <CheckCircle2 className="w-2.5 h-2.5" />
                      ) : (
                        <Clock className="w-2.5 h-2.5" />
                      )}
                      {acked ? 'ACK Sync' : 'Menunggu ACK'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 2. Kontrol Remote 1-Tap */}
      <section className="p-3.5 rounded-2xl bg-white border border-slate-200/90 shadow-2xs space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
            <Radio className="w-3.5 h-3.5 text-indigo-600" />
            <span>Kontrol Remote PC Kiosk</span>
          </span>
          <span className="text-[10px] font-mono font-bold uppercase text-slate-400">1-Tap</span>
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          <button
            type="button"
            disabled={isSending}
            onClick={() => void handleSetRemoteMode('auto')}
            className={`py-2 px-1.5 rounded-xl text-[11px] font-bold border transition-all cursor-pointer disabled:opacity-50 ${
              activeMode === 'auto'
                ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
            }`}
          >
            Otomatis
          </button>
          <button
            type="button"
            disabled={isSending}
            onClick={() => void handleSetRemoteMode('close')}
            className={`py-2 px-1.5 rounded-xl text-[11px] font-bold border transition-all cursor-pointer disabled:opacity-50 inline-flex items-center justify-center gap-1 ${
              activeMode === 'close'
                ? 'bg-rose-600 text-white border-rose-600 shadow-xs'
                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
            }`}
          >
            <Lock className="w-3 h-3" />
            <span>Tutup</span>
          </button>
          <button
            type="button"
            disabled={isSending}
            onClick={() => void handleSetRemoteMode('override')}
            className={`py-2 px-1.5 rounded-xl text-[11px] font-bold border transition-all cursor-pointer disabled:opacity-50 inline-flex items-center justify-center gap-1 ${
              activeMode === 'override'
                ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
            }`}
          >
            <Unlock className="w-3 h-3" />
            <span>Buka Paksa</span>
          </button>
        </div>

        {activeMode === 'close' && (
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              value={remoteNoteDraft}
              onChange={(e) => setRemoteNoteDraft(e.target.value)}
              placeholder="Catatan layar tutup (opsional)..."
              maxLength={120}
              className="flex-1 min-w-0 h-8 px-2.5 rounded-lg border border-slate-200 bg-slate-50 text-xs text-slate-800 focus:outline-none focus:border-rose-400 focus:bg-white"
            />
            <button
              type="button"
              disabled={isSending}
              onClick={() => void handleSetRemoteMode('close')}
              className="h-8 px-2.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold cursor-pointer shrink-0 disabled:opacity-50"
            >
              Simpan
            </button>
          </div>
        )}

        <div className="text-[11px] text-slate-500 bg-slate-50 rounded-lg px-2.5 py-1.5 border border-slate-200/70">
          Status aktif: <strong className="text-slate-800">{modeDescription}</strong>
        </div>
      </section>
    </div>
  );
};
