import React, { useState, useEffect } from 'react';
import { SchoolSchedule } from '../../types';
import { AttendanceStorage } from '../../lib/storage';
import { processAndCompressImage } from '../../lib/imageUtils';
import { SchoolLogo } from '../SchoolLogo';
import {
  MARQUEE_THEMES_CONFIG,
  CORE_MARQUEE_THEMES
} from '../../data/holidayGreetings';
import {
  Palette,
  Sliders,
  Building2,
  Image as ImageIcon,
  UploadCloud,
  AlignCenter,
  AlignLeft,
  Check,
  Gauge,
  Type,
  Save
} from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import { useActionLock } from '../../hooks/useActionLock';
import { getLocalRemoteControlState, mergeRemoteControlIntoSchedule } from '../../services/kioskRemoteService';

export interface KioskAppearanceSettingsProps {
  schedule: SchoolSchedule;
  onScheduleUpdated: (updated: SchoolSchedule) => void;
  showToast?: (msg: string) => void;
}

export const KioskAppearanceSettings: React.FC<KioskAppearanceSettingsProps> = ({
  schedule,
  onScheduleUpdated,
  showToast
}) => {
  const { toast } = useToast();
  const [scheduleForm, setScheduleForm] = useState<SchoolSchedule>(schedule);
  const [marqueeActiveEditTab, setMarqueeActiveEditTab] = useState<'entry' | 'exit' | 'all'>('entry');
  const { isLocked: isSaving, runLocked: runSaveLocked } = useActionLock(400);

  useEffect(() => {
    setScheduleForm(schedule);
  }, [schedule]);

  const handleSaveSchedule = (e: React.FormEvent) => {
    e.preventDefault();
    void runSaveLocked(() => {
      const effectiveCooldown = Number(scheduleForm.cooldownSeconds ?? scheduleForm.antiSpamCooldownSeconds ?? 60);
      // Pertahankan field kunci remote terbaru agar simpan tampilan tidak menimpa status remote gerbang
      const latestStored = AttendanceStorage.getSchedule();
      const baseWithLatestRemote = mergeRemoteControlIntoSchedule(
        {
          ...scheduleForm,
          manualScannerLock: latestStored.manualScannerLock,
          manualGateOverride: latestStored.manualGateOverride,
          isKioskLocked: latestStored.isKioskLocked,
          kioskRemoteNote: latestStored.kioskRemoteNote,
          kioskRemoteUpdatedAt: latestStored.kioskRemoteUpdatedAt,
          kioskRemoteUpdatedBy: latestStored.kioskRemoteUpdatedBy,
          cooldownSeconds: effectiveCooldown,
          antiSpamCooldownSeconds: effectiveCooldown
        },
        getLocalRemoteControlState()
      );
      AttendanceStorage.saveSchedule(baseWithLatestRemote);
      setScheduleForm(baseWithLatestRemote);
      onScheduleUpdated(baseWithLatestRemote);
      toast.success('Pengaturan Disiarkan', 'Tampilan Kiosk & running text berhasil diperbarui.');
    });
  };

  return (
    <div className="space-y-5 w-full">
      {/* Header Card / Page Header on canvas */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 w-full">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-500/10 border border-blue-200/60 dark:border-blue-500/20 flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0">
            <Palette className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Tampilan Kiosk & Running Text
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              Atur identitas sekolah, logo instansi, warna aksen jam digital standby, dan kalimat running text kiosk.
            </p>
          </div>
        </div>
      </div>

      {/* PENGATURAN KUSTOMISASI DETAIL (STYLE, POSISI, SPEED & FONT) */}
      <div className="ui-card bg-white dark:bg-[#151F32] border border-slate-200/90 dark:border-slate-700/70 rounded-xl p-5 space-y-6 shadow-sm dark:shadow-none">
        <div>
          <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Sliders className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <span>Pengaturan Kustomisasi Komponen Kiosk Terpadu</span>
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Sesuaikan identitas sekolah, logo, palet tema running text, posisi animasi, kecepatan gerak, dan badge info yang terhubung langsung ke monitor.
          </p>
        </div>

        <form onSubmit={handleSaveSchedule} className="space-y-6">
          {/* OPSI 1: IDENTITAS SEKOLAH & LOGO KIOSK */}
          <div className="space-y-3 pb-5 border-b border-slate-200 dark:border-slate-700/80">
            <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              <span>1. Identitas Sekolah & Logo Kiosk</span>
            </label>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Nama Sekolah */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Nama Instansi / Sekolah (Tampil di Navbar & Kiosk)
                </label>
                <input
                  type="text"
                  value={scheduleForm.schoolName}
                  onChange={(e) => setScheduleForm({ ...scheduleForm, schoolName: e.target.value })}
                  className="w-full bg-slate-50 dark:bg-[#0B1120] border border-slate-300 dark:border-slate-700 rounded-lg px-3.5 h-10 font-bold uppercase text-xs text-slate-900 dark:text-slate-100 outline-none focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500"
                  placeholder="Contoh: SMK EKONOMIKA DEPOK"
                  required
                />
                <span className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 block">
                  Nama utama yang terbaca oleh siswa/guru saat tap kartu di monitor.
                </span>
              </div>

              {/* Sub-judul / Slogan */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Sub-Judul / Jenjang Sekolah (Keterangan di Bawah Nama)
                </label>
                <input
                  type="text"
                  value={scheduleForm.schoolSubtitle || ''}
                  onChange={(e) => setScheduleForm({ ...scheduleForm, schoolSubtitle: e.target.value })}
                  className="w-full bg-slate-50 dark:bg-[#0B1120] border border-slate-300 dark:border-slate-700 rounded-lg px-3.5 h-10 font-medium text-xs text-slate-900 dark:text-slate-100 outline-none focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500"
                  placeholder="Contoh: SMART SYSTEM RFID ATTENDANCE / Sistem Presensi Terpadu"
                />
                <span className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 block">
                  Sub-teks penjelas di bawah nama sekolah pada header monitor Kiosk.
                </span>
              </div>
            </div>

            {/* Logo Sekolah */}
            <div className="space-y-3 mt-2 bg-slate-50 dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700/80 rounded-xl p-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-16 h-16 rounded-xl bg-white p-1.5 border border-slate-300 dark:border-slate-600 shadow-xs flex items-center justify-center shrink-0 overflow-hidden relative">
                    <SchoolLogo size="xs" customUrl={scheduleForm.schoolLogo} className="w-full h-full max-w-full max-h-full" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <ImageIcon className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                      <span>Logo Identitas Kiosk</span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      {scheduleForm.schoolLogo?.trim() ? 'Logo kustom aktif (tersimpan di cloud).' : 'Menggunakan logo default aplikasi.'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <label className="h-10 px-4 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-medium cursor-pointer transition-colors flex items-center gap-1.5 shadow-sm">
                    <UploadCloud className="w-4 h-4" />
                    <span>Unggah Logo (PNG/JPG)</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/svg+xml"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (file) {
                          try {
                            const compressedBase64 = await processAndCompressImage(file, 256, 256, 0.88);
                            setScheduleForm((prev) => ({ ...prev, schoolLogo: compressedBase64 }));
                            toast.success('Logo Sekolah Diunggah', 'Logo berhasil diunggah! Klik Simpan Pengaturan untuk menyiarkan ke Kiosk.');
                          } catch (err: any) {
                            toast.error('Gagal Memproses Gambar', err.message || 'Format gambar tidak didukung atau rusak.');
                          }
                        }
                      }}
                    />
                  </label>

                  {scheduleForm.schoolLogo && (
                    <button
                      type="button"
                      onClick={() => {
                        setScheduleForm((prev) => ({ ...prev, schoolLogo: '' }));
                        toast.info('Logo Kustom Direset', 'Kembali menggunakan logo default aplikasi.');
                      }}
                      className="h-10 px-3 bg-white dark:bg-slate-800 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-slate-700 dark:text-slate-300 hover:text-rose-600 dark:hover:text-rose-400 border border-slate-300 dark:border-slate-700 rounded-lg text-xs font-medium transition-colors cursor-pointer"
                      title="Hapus logo kustom & kembali ke logo default"
                    >
                      Reset Logo
                    </button>
                  )}
                </div>
              </div>

              {/* Optional Direct URL Input */}
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Atau Masukkan URL Logo Eksternal (Opsional):
                </label>
                <input
                  type="url"
                  value={scheduleForm.schoolLogo || ''}
                  onChange={(e) => setScheduleForm({ ...scheduleForm, schoolLogo: e.target.value })}
                  placeholder="https://contoh-sekolah.sch.id/logo.png"
                  className="w-full bg-slate-50 dark:bg-[#0B1120] border border-slate-300 dark:border-slate-700 rounded-lg px-3.5 h-10 font-mono text-[11px] text-slate-900 dark:text-slate-100 outline-none focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500"
                />
              </div>
            </div>
          </div>

          {/* OPSI 2: MODE TAMPILAN POSISI */}
          <div className="space-y-2">
            <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider">
              2. Mode Posisi & Animasi Teks
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <button
                type="button"
                onClick={() => setScheduleForm({ ...scheduleForm, marqueeDisplayMode: 'center_pulse' })}
                className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                  (scheduleForm.marqueeDisplayMode || 'marquee_scroll') === 'center_pulse'
                    ? 'bg-amber-50 dark:bg-amber-500/15 border-amber-300 dark:border-amber-500 text-slate-900 dark:text-white shadow-xs'
                    : 'bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700/60'
                }`}
              >
                <div className="flex items-center gap-2 font-bold text-xs text-amber-600 dark:text-amber-400">
                  <AlignCenter className="w-4 h-4" />
                  <span>Tengah Bercahaya (Pulse Glow)</span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                  Teks berada persis di <strong>tengah (Center)</strong> dengan efek nafas bercahaya lembut. Sangat pas untuk ucapan hari raya khidmat.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setScheduleForm({ ...scheduleForm, marqueeDisplayMode: 'center_static' })}
                className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                  scheduleForm.marqueeDisplayMode === 'center_static'
                    ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-300 dark:border-emerald-500 text-slate-900 dark:text-white shadow-xs'
                    : 'bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700/60'
                }`}
              >
                <div className="flex items-center gap-2 font-bold text-xs text-emerald-600 dark:text-emerald-400">
                  <AlignCenter className="w-4 h-4" />
                  <span>Tengah Statis (Center Clean)</span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                  Teks di posisi <strong>tengah</strong> tanpa animasi bergulir. Tampilan bersih, mantap, dan mudah dibaca dari kejauhan.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setScheduleForm({ ...scheduleForm, marqueeDisplayMode: 'marquee_scroll' })}
                className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                  (scheduleForm.marqueeDisplayMode || 'marquee_scroll') === 'marquee_scroll'
                    ? 'bg-blue-50 dark:bg-blue-500/15 border-blue-300 dark:border-blue-500 text-slate-900 dark:text-white shadow-xs'
                    : 'bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700/60'
                }`}
              >
                <div className="flex items-center gap-2 font-bold text-xs text-blue-600 dark:text-blue-400">
                  <AlignLeft className="w-4 h-4" />
                  <span>Marquee Meluncur (Scrolling)</span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                  Teks bergerak meluncur tanpa henti dari kanan ke kiri. Ideal untuk pengumuman panjang sekolah & tata tertib.
                </p>
              </button>
            </div>
          </div>

          {/* OPSI 3: PILIHAN TEMA WARNA (4 TEMA INTI PROFESIONAL) */}
          <div className="space-y-2">
            <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider flex items-center gap-1.5">
              <Palette className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              <span>3. Pilihan Tema Warna Banner (4 Warna Inti Profesional)</span>
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {CORE_MARQUEE_THEMES.map((themeKey) => {
                const theme = MARQUEE_THEMES_CONFIG[themeKey] || MARQUEE_THEMES_CONFIG.emerald;
                const isSelected = (scheduleForm.marqueeTheme || 'emerald') === themeKey;
                return (
                  <button
                    key={themeKey}
                    type="button"
                    onClick={() => setScheduleForm({ ...scheduleForm, marqueeTheme: themeKey })}
                    className={`p-3 rounded-xl border text-left transition-all cursor-pointer relative overflow-hidden flex flex-col justify-between h-24 shadow-xs ${
                      isSelected
                        ? 'ring-2 ring-blue-500 border-blue-500 bg-blue-50/40 dark:bg-slate-800'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 hover:bg-slate-50 dark:hover:bg-slate-700/60'
                    }`}
                    title={theme.description}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-bold text-slate-900 dark:text-white leading-tight truncate">
                        {theme.shortName || theme.name}
                      </span>
                      {isSelected && <Check className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />}
                    </div>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 line-clamp-1 mt-0.5">{theme.description}</p>

                    {/* Mini Solid Color Swatch */}
                    <div className={`h-3.5 w-full rounded ${theme.previewGradient} flex items-center px-1.5 shadow-2xs mt-2`}>
                      <span className={`w-2 h-2 rounded-full ${theme.badgeBgClass}`} />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* OPSI 4: KECEPATAN MARQUEE & UKURAN HURUF */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Kecepatan */}
            <div className="space-y-2 p-3.5 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/50 dark:bg-[#0B1120]">
              <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <Gauge className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                <span>Kecepatan Animasi Marquee</span>
              </label>
              <div className="grid grid-cols-4 gap-1.5">
                {[
                  { id: 'slow', label: 'Lambat (38s)' },
                  { id: 'normal', label: 'Standar (24s)' },
                  { id: 'fast', label: 'Cepat (16s)' },
                  { id: 'ultra_fast', label: 'Kilat (10s)' }
                ].map((spd) => (
                  <button
                    key={spd.id}
                    type="button"
                    onClick={() => setScheduleForm({ ...scheduleForm, marqueeSpeed: spd.id as any })}
                    className={`p-2 rounded-lg text-center border text-[11px] font-bold transition-all cursor-pointer shadow-xs ${
                      (scheduleForm.marqueeSpeed || 'normal') === spd.id
                        ? 'bg-blue-600 border-blue-600 text-white shadow-xs'
                        : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
                    }`}
                  >
                    <div className="text-[10px] font-bold">{spd.label}</div>
                  </button>
                ))}
              </div>
              <span className="text-[10px] text-slate-500 dark:text-slate-400 block">
                Hanya berlaku saat mode Marquee Meluncur aktif.
              </span>
            </div>

            {/* Ukuran Font */}
            <div className="space-y-2 p-3.5 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/50 dark:bg-[#0B1120]">
              <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <Type className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                <span>Ukuran Huruf Teks Utama</span>
              </label>
              <div className="grid grid-cols-4 gap-1.5">
                {[
                  { id: 'sm', label: 'Sedang (SM)' },
                  { id: 'base', label: 'Standar (MD)' },
                  { id: 'lg', label: 'Besar (LG)' },
                  { id: 'xl', label: 'Ekstra (XL)' }
                ].map((fnt) => (
                  <button
                    key={fnt.id}
                    type="button"
                    onClick={() => setScheduleForm({ ...scheduleForm, marqueeFontSize: fnt.id as any })}
                    className={`p-2 rounded-lg text-center border text-[11px] font-bold transition-all cursor-pointer ${
                      (scheduleForm.marqueeFontSize || 'lg') === fnt.id
                        ? 'bg-blue-600 border-blue-600 text-white shadow-xs'
                        : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
                    }`}
                  >
                    <div className="text-[10px] font-bold">{fnt.label}</div>
                  </button>
                ))}
              </div>
              <span className="text-[10px] text-slate-500 dark:text-slate-400 block">
                Pilih ukuran huruf agar proporsional dengan panjang kalimat Anda.
              </span>
            </div>
          </div>

          {/* OPSI 5: KATEGORI & LABEL BADGE */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Badge Category / Tag */}
            <div className="space-y-2 p-3.5 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/50 dark:bg-[#0B1120]">
              <label className="block text-xs font-bold text-slate-800 dark:text-slate-200">
                Kategori / Tag Badge
              </label>
              <input
                type="text"
                value={scheduleForm.marqueeBadgeIcon || ''}
                onChange={(e) => setScheduleForm({ ...scheduleForm, marqueeBadgeIcon: e.target.value })}
                className="w-full bg-slate-50 dark:bg-[#0B1120] border border-slate-300 dark:border-slate-700 rounded-lg px-3.5 h-10 font-bold text-xs text-slate-900 dark:text-slate-100 outline-none focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500"
                placeholder="Contoh: PENGUMUMAN, INFO, AGENDA, DISIPLIN..."
              />
              <span className="text-[10px] text-slate-500 dark:text-slate-400 block">
                Kategori singkat yang muncul di samping teks pengumuman.
              </span>
            </div>

            {/* Badge Text */}
            <div className="space-y-2 p-3.5 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/50 dark:bg-[#0B1120]">
              <label className="block text-xs font-bold text-slate-800 dark:text-slate-200">
                Teks Label Badge
              </label>
              <input
                type="text"
                value={scheduleForm.marqueeBadgeText || 'PENGUMUMAN'}
                onChange={(e) => setScheduleForm({ ...scheduleForm, marqueeBadgeText: e.target.value })}
                className="w-full bg-slate-50 dark:bg-[#0B1120] border border-slate-300 dark:border-slate-700 rounded-lg px-3.5 h-10 font-bold uppercase text-xs text-slate-900 dark:text-slate-100 outline-none focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500"
                placeholder="Contoh: PENGUMUMAN, HARI RAYA..."
              />
              <span className="text-[10px] text-slate-500 dark:text-slate-400 block">
                Teks lencana utama yang ditampilkan pada banner.
              </span>
            </div>
          </div>

          {/* OPSI 6: EDIT ISI TEKS BERJALAN SESI MASUK & SESI PULANG */}
          <div className="space-y-4 pt-2">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-700 pb-3">
              <div>
                <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider">
                  6. Isi Kalimat Running Text (Sesi Masuk & Sesi Pulang)
                </label>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Tentukan pesan yang tampil di layar saat jam kedatangan pagi vs saat jam kepulangan siang/sore.
                </p>
              </div>

              {/* Switcher Edit Tab */}
              <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-lg border border-slate-200 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => setMarqueeActiveEditTab('entry')}
                  className={`px-3 py-1 rounded-md text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                    marqueeActiveEditTab === 'entry'
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  <span>Sesi Masuk</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMarqueeActiveEditTab('exit')}
                  className={`px-3 py-1 rounded-md text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                    marqueeActiveEditTab === 'exit'
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  <span>Sesi Pulang</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMarqueeActiveEditTab('all')}
                  className={`px-3 py-1 rounded-md text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                    marqueeActiveEditTab === 'all'
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  <span>Umum / Cadangan</span>
                </button>
              </div>
            </div>

            {/* 1. Teks Sesi Masuk */}
            {(marqueeActiveEditTab === 'entry' || marqueeActiveEditTab === 'all') && (
              <div className="p-4 rounded-xl border border-emerald-500/30 bg-emerald-50/20 dark:bg-emerald-950/20 space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                    <span>Teks Berjalan Sesi Masuk (Pagi)</span>
                  </label>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setScheduleForm({
                          ...scheduleForm,
                          announcementTextEntry: (
                            scheduleForm.announcementTextEntry ||
                            scheduleForm.announcementText ||
                            ''
                          ).toUpperCase()
                        })
                      }
                      className="px-2 py-0.5 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 rounded text-[10px] text-emerald-700 dark:text-emerald-300 font-bold cursor-pointer"
                    >
                      HURUF BESAR
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setScheduleForm({
                          ...scheduleForm,
                          announcementTextEntry: `${
                            scheduleForm.announcementTextEntry || scheduleForm.announcementText || ''
                          } • `
                        })
                      }
                      className="px-2 py-0.5 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 rounded text-[10px] text-amber-700 dark:text-amber-300 font-bold cursor-pointer"
                    >
                      + Titik (•)
                    </button>
                  </div>
                </div>
                <textarea
                  rows={3}
                  value={scheduleForm.announcementTextEntry ?? scheduleForm.announcementText}
                  onChange={(e) => setScheduleForm({ ...scheduleForm, announcementTextEntry: e.target.value })}
                  className="w-full bg-slate-50 dark:bg-[#0B1120] border border-emerald-500/40 rounded-lg p-3 text-xs text-slate-900 dark:text-white outline-none focus:outline-none focus:ring-2 focus:ring-emerald-500/30 font-sans shadow-inner"
                  placeholder="Tuliskan ucapan selamat pagi dan instruksi tap kartu saat siswa/guru datang..."
                  required
                />
                <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                  <span>
                    Panjang Teks Masuk:{' '}
                    <strong className="font-mono tabular-nums">
                      {(scheduleForm.announcementTextEntry ?? scheduleForm.announcementText)?.length || 0}
                    </strong>{' '}
                    karakter
                  </span>
                  <span className="text-emerald-600 dark:text-emerald-400 font-semibold font-mono tabular-nums">
                    Tampil pada jam {scheduleForm.entryStartTime} - {scheduleForm.exitStartTime} WIB
                  </span>
                </div>
              </div>
            )}

            {/* 2. Teks Sesi Pulang */}
            {(marqueeActiveEditTab === 'exit' || marqueeActiveEditTab === 'all') && (
              <div className="p-4 rounded-xl border border-blue-500/30 bg-blue-50/20 dark:bg-blue-950/20 space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-blue-700 dark:text-blue-300 flex items-center gap-1.5">
                    <span>Teks Berjalan Sesi Pulang (Siang / Sore)</span>
                  </label>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setScheduleForm({
                          ...scheduleForm,
                          announcementTextExit: (
                            scheduleForm.announcementTextExit ||
                            scheduleForm.announcementText ||
                            ''
                          ).toUpperCase()
                        })
                      }
                      className="px-2 py-0.5 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 rounded text-[10px] text-slate-700 dark:text-slate-300 font-bold cursor-pointer"
                    >
                      HURUF BESAR
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setScheduleForm({
                          ...scheduleForm,
                          announcementTextExit: `${
                            scheduleForm.announcementTextExit || scheduleForm.announcementText || ''
                          } • `
                        })
                      }
                      className="px-2 py-0.5 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 rounded text-[10px] text-amber-700 dark:text-amber-300 font-bold cursor-pointer"
                    >
                      + Titik (•)
                    </button>
                  </div>
                </div>
                <textarea
                  rows={3}
                  value={scheduleForm.announcementTextExit ?? scheduleForm.announcementText}
                  onChange={(e) => setScheduleForm({ ...scheduleForm, announcementTextExit: e.target.value })}
                  className="w-full bg-slate-50 dark:bg-[#0B1120] border border-blue-500/40 rounded-lg p-3 text-xs text-slate-900 dark:text-white outline-none focus:outline-none focus:ring-2 focus:ring-blue-500/30 font-sans shadow-inner"
                  placeholder="Tuliskan ucapan selamat jalan / hati-hati di perjalanan saat kepulangan..."
                  required
                />
                <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                  <span>
                    Panjang Teks Pulang:{' '}
                    <strong className="font-mono tabular-nums">
                      {(scheduleForm.announcementTextExit ?? scheduleForm.announcementText)?.length || 0}
                    </strong>{' '}
                    karakter
                  </span>
                  <span className="text-blue-600 dark:text-blue-400 font-semibold font-mono tabular-nums">
                    Tampil pada jam {scheduleForm.exitStartTime} - {scheduleForm.exitEndTime || '17:00'} WIB
                  </span>
                </div>
              </div>
            )}

            {/* 3. Teks Cadangan / Fallback Umum */}
            {marqueeActiveEditTab === 'all' && (
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-[#0B1120] space-y-2">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <span>Teks Pengumuman Cadangan (Fallback General)</span>
                </label>
                <textarea
                  rows={2}
                  value={scheduleForm.announcementText}
                  onChange={(e) => setScheduleForm({ ...scheduleForm, announcementText: e.target.value })}
                  className="w-full bg-slate-50 dark:bg-[#0B1120] border border-slate-300 dark:border-slate-700 rounded-lg p-3 text-xs text-slate-900 dark:text-white outline-none focus:outline-none focus:ring-2 focus:ring-blue-500/40 font-sans placeholder-slate-400"
                  placeholder="Teks umum default jika teks sesi masuk atau pulang kosong..."
                />
              </div>
            )}
          </div>

          {/* SAVE BUTTON & ACTION BAR */}
          <div className="pt-3 flex items-center">
            <button
              type="submit"
              disabled={isSaving}
              className="h-10 px-6 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-lg text-sm font-medium flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>{isSaving ? 'Menyimpan...' : 'Simpan & Siarkan ke Monitor'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
