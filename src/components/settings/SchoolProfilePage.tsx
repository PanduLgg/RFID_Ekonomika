import React, { useEffect, useMemo, useState } from 'react';
import {
  Landmark,
  Users,
  UserCheck,
  GraduationCap,
  CalendarDays,
  Building2,
  MapPin,
  FileSignature,
  UploadCloud,
  Trash2,
  Eye,
  Save,
  CheckCircle2,
  Stamp,
  Image as ImageIcon,
  FileText,
  Sparkles,
  Filter
} from 'lucide-react';
import { PageHeader } from '../ui/PageHeader';
import { SchoolLogo } from '../ui/SchoolLogo';
import { SchoolPrintAssets, SchoolSchedule, Student, Teacher } from '../../types';
import { AttendanceStorage } from '../../lib/storage';
import { processPrintAssetImage } from '../../lib/imageUtils';
import {
  DEFAULT_SCHOOL_PRINT_ASSETS,
  buildOfficialFooterHtml,
  buildOfficialLetterheadHtml,
  buildOfficialPrintBaseCss,
  buildOfficialSignatureBlockHtml,
  fetchSchoolPrintAssets,
  getResolvedSchoolIdentity,
  getSchoolPrintAssetsLocal,
  saveSchoolPrintAssets
} from '../../services/schoolProfileService';
import { getLocalRemoteControlState, mergeRemoteControlIntoSchedule } from '../../services/kioskRemoteService';
import { useToast } from '../../context/ToastContext';
import { useActionLock } from '../../hooks/useActionLock';

export interface SchoolProfilePageProps {
  schedule: SchoolSchedule;
  students: Student[];
  teachers: Teacher[];
  classes: string[];
  currentUsername?: string;
  onScheduleUpdated: (updated: SchoolSchedule) => void;
}

/**
 * Ekstrak tingkat kelas (X, XI, XII, VII, VIII, IX, dll.) dari nama rombel.
 */
function extractGradeLevel(className: string): string {
  const trimmed = (className || '').trim().toUpperCase();
  const match = trimmed.match(/^(XII|XI|X|IX|VIII|VII|VI|V|IV|III|II|I|\d+)\b/);
  return match ? match[1] : 'LAINNYA';
}

export const SchoolProfilePage: React.FC<SchoolProfilePageProps> = ({
  schedule,
  students,
  teachers,
  classes,
  currentUsername,
  onScheduleUpdated
}) => {
  const { toast } = useToast();
  const { isLocked: isSaving, runLocked: runSaveLocked } = useActionLock(500);

  // Form state — Identity & Signatories (saved to settings/school_schedule)
  const [form, setForm] = useState<SchoolSchedule>(() => ({
    ...schedule,
    ...getResolvedSchoolIdentity(schedule)
  }));

  // Form state — Private Print Assets (saved to settings/school_print_assets)
  const [printAssets, setPrintAssets] = useState<SchoolPrintAssets>(() => getSchoolPrintAssetsLocal());
  const [isLoadingAssets, setIsLoadingAssets] = useState(false);

  // Live Statistics Filter state
  const [gradeFilter, setGradeFilter] = useState<string>('ALL');
  const [classFilter, setClassFilter] = useState<string>('ALL');

  // Live A4 Preview Orientation
  const [previewOrientation, setPreviewOrientation] = useState<'portrait' | 'landscape'>('portrait');

  useEffect(() => {
    setForm((prev) => ({
      ...prev,
      ...schedule,
      ...getResolvedSchoolIdentity(schedule)
    }));
  }, [schedule]);

  useEffect(() => {
    let mounted = true;
    setIsLoadingAssets(true);
    fetchSchoolPrintAssets()
      .then((loaded) => {
        if (mounted) setPrintAssets(loaded);
      })
      .finally(() => {
        if (mounted) setIsLoadingAssets(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  // Derive unique grade levels & filtered classes
  const allClassNames = useMemo(() => {
    const set = new Set<string>(classes.filter(Boolean));
    students.forEach((s) => {
      if (s.class) set.add(s.class);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'id'));
  }, [classes, students]);

  const gradeLevels = useMemo(() => {
    const order = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
    const set = new Set<string>();
    allClassNames.forEach((c) => set.add(extractGradeLevel(c)));
    return Array.from(set).sort((a, b) => {
      const ia = order.indexOf(a);
      const ib = order.indexOf(b);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return a.localeCompare(b);
    });
  }, [allClassNames]);

  const classesInSelectedGrade = useMemo(() => {
    if (gradeFilter === 'ALL') return allClassNames;
    return allClassNames.filter((c) => extractGradeLevel(c) === gradeFilter);
  }, [allClassNames, gradeFilter]);

  useEffect(() => {
    if (classFilter !== 'ALL' && !classesInSelectedGrade.includes(classFilter)) {
      setClassFilter('ALL');
    }
  }, [classFilter, classesInSelectedGrade]);

  // Auto-computed live statistics (never drifts out of sync with master data)
  const filteredStudents = useMemo(() => {
    return students.filter((s) => {
      if (gradeFilter !== 'ALL' && extractGradeLevel(s.class) !== gradeFilter) return false;
      if (classFilter !== 'ALL' && s.class !== classFilter) return false;
      return true;
    });
  }, [students, gradeFilter, classFilter]);

  const stats = useMemo(() => {
    const maleStudents = filteredStudents.filter((s) => s.gender === 'L').length;
    const femaleStudents = filteredStudents.filter((s) => s.gender === 'P').length;
    const rfidStudents = filteredStudents.filter((s) => Boolean(s.rfidUid && s.rfidUid.trim())).length;

    const maleTeachers = teachers.filter((t) => t.gender === 'L').length;
    const femaleTeachers = teachers.filter((t) => t.gender === 'P').length;
    const rfidTeachers = teachers.filter((t) => Boolean(t.rfidUid && t.rfidUid.trim())).length;

    const activeClassCount =
      classFilter !== 'ALL' ? 1 : classesInSelectedGrade.length;

    const perClass = classesInSelectedGrade.map((cls) => {
      const list = students.filter((s) => s.class === cls);
      return {
        className: cls,
        grade: extractGradeLevel(cls),
        total: list.length,
        male: list.filter((s) => s.gender === 'L').length,
        female: list.filter((s) => s.gender === 'P').length,
        rfid: list.filter((s) => Boolean(s.rfidUid && s.rfidUid.trim())).length
      };
    });

    return {
      totalStudents: filteredStudents.length,
      maleStudents,
      femaleStudents,
      rfidStudents,
      totalTeachers: teachers.length,
      maleTeachers,
      femaleTeachers,
      rfidTeachers,
      activeClassCount,
      perClass: classFilter !== 'ALL' ? perClass.filter((x) => x.className === classFilter) : perClass
    };
  }, [filteredStudents, teachers, classesInSelectedGrade, classFilter, students]);

  // Image upload handlers
  const handleUploadLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await processPrintAssetImage(file, {
        maxWidth: 256,
        maxHeight: 256,
        preserveTransparency: true,
        quality: 0.9,
        maxBytes: 90000
      });
      setForm((prev) => ({ ...prev, schoolLogo: dataUrl }));
      toast.success('Logo Siap Disimpan', 'Logo sekolah berhasil diproses. Klik Simpan Profil Sekolah untuk menerapkan.');
    } catch (err: any) {
      toast.error('Gagal Memproses Logo', err?.message || 'Format gambar tidak didukung.');
    }
  };

  const handleUploadPrintAsset = async (
    e: React.ChangeEvent<HTMLInputElement>,
    field: 'principalSignatureImage' | 'schoolStampImage' | 'letterheadHeaderImage' | 'letterheadFooterImage',
    opts: { maxWidth: number; maxHeight: number; preserveTransparency: boolean; maxBytes: number; label: string }
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await processPrintAssetImage(file, {
        maxWidth: opts.maxWidth,
        maxHeight: opts.maxHeight,
        preserveTransparency: opts.preserveTransparency,
        quality: 0.88,
        maxBytes: opts.maxBytes
      });
      setPrintAssets((prev) => ({ ...prev, [field]: dataUrl }));
      toast.success(`${opts.label} Siap Disimpan`, 'Klik Simpan Profil Sekolah untuk menerapkan ke seluruh cetakan.');
    } catch (err: any) {
      toast.error(`Gagal Memproses ${opts.label}`, err?.message || 'Format gambar tidak didukung.');
    }
  };

  const handleSaveAll = async (e: React.FormEvent) => {
    e.preventDefault();
    await runSaveLocked(async () => {
      try {
        const latestStored = AttendanceStorage.getSchedule();
        const mergedSchedule = mergeRemoteControlIntoSchedule(
          {
            ...latestStored,
            ...form,
            schoolName: (form.schoolName || '').trim() || 'SMK EKONOMIKA DEPOK',
            foundationName: (form.foundationName || '').trim(),
            schoolLevel: (form.schoolLevel || 'SMK').trim(),
            schoolSubtitle: (form.schoolSubtitle || '').trim(),
            npsn: (form.npsn || '').trim(),
            nss: (form.nss || '').trim(),
            accreditation: (form.accreditation || '').trim(),
            schoolAddress: (form.schoolAddress || '').trim(),
            schoolCity: (form.schoolCity || '').trim(),
            schoolProvince: (form.schoolProvince || '').trim(),
            schoolPostalCode: (form.schoolPostalCode || '').trim(),
            schoolPhone: (form.schoolPhone || '').trim(),
            schoolEmail: (form.schoolEmail || '').trim(),
            schoolWebsite: (form.schoolWebsite || '').trim(),
            academicYear: (form.academicYear || '2026/2027').trim(),
            academicSemester: form.academicSemester === 'Genap' ? 'Genap' : 'Ganjil',
            principalName: (form.principalName || '').trim(),
            principalNip: (form.principalNip || '').trim(),
            vicePrincipalStudentAffairsName: (form.vicePrincipalStudentAffairsName || '').trim(),
            vicePrincipalStudentAffairsNip: (form.vicePrincipalStudentAffairsNip || '').trim(),
            manualScannerLock: latestStored.manualScannerLock,
            manualGateOverride: latestStored.manualGateOverride,
            isKioskLocked: latestStored.isKioskLocked,
            kioskRemoteNote: latestStored.kioskRemoteNote,
            kioskRemoteUpdatedAt: latestStored.kioskRemoteUpdatedAt,
            kioskRemoteUpdatedBy: latestStored.kioskRemoteUpdatedBy
          },
          getLocalRemoteControlState()
        );

        const savedSchedule = await AttendanceStorage.saveScheduleAndAwaitCloud(mergedSchedule);
        onScheduleUpdated(savedSchedule);

        const savedAssets = await saveSchoolPrintAssets(printAssets, currentUsername || 'admin');
        setPrintAssets(savedAssets);

        toast.success(
          'Tersimpan di Firebase Cloud',
          'Identitas sekolah, logo, kop surat, TTD, dan stempel telah terkonfirmasi tersimpan di Firestore Cloud.'
        );
      } catch (err: any) {
        const msg = err?.code === 'permission-denied'
          ? 'Akses ditolak Firestore (permission-denied). Pastikan akun Anda berstatus Admin dan firestore.rules terbaru sudah di-deploy ke Firebase Console.'
          : (err?.message || 'Periksa koneksi internet atau izin akun Admin.');
        toast.error('Gagal Menyimpan ke Firebase Cloud', msg);
      }
    });
  };

  // Live A4 Preview Document (isolated iframe srcDoc so print CSS renders 1:1)
  const previewSrcDoc = useMemo(() => {
    const resolved = getResolvedSchoolIdentity(form);
    const baseCss = buildOfficialPrintBaseCss(previewOrientation);
    const kopHtml = buildOfficialLetterheadHtml(resolved, printAssets);
    const signHtml = buildOfficialSignatureBlockHtml(resolved, printAssets, {
      leftRoleTitle: resolved.vicePrincipalStudentAffairsName ? 'Waka Bid. Kesiswaan' : undefined,
      leftName: resolved.vicePrincipalStudentAffairsName || undefined,
      leftNip: resolved.vicePrincipalStudentAffairsNip || undefined
    });
    const footerHtml = buildOfficialFooterHtml(resolved, printAssets);

    return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; padding: 0; font-family: system-ui, -apple-system, sans-serif; color: #0f172a; background: #ffffff; }
    ${baseCss}
    .doc-title { text-align: center; margin: 8px 0 12px 0; }
    .doc-title h2 { font-size: 13px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.4px; margin: 0; }
    .doc-title p { font-size: 10px; color: #475569; margin: 3px 0 0 0; }
    table { width: 100%; border-collapse: collapse; font-size: 10px; margin-top: 8px; }
    th, td { border: 1px solid #cbd5e1; padding: 5px 7px; text-align: left; }
    th { background: #f1f5f9; font-weight: 700; text-transform: uppercase; font-size: 9px; }
  </style>
</head>
<body>
  ${kopHtml}
  <div class="doc-title">
    <h2>REKAPITULASI PRESENSI PESERTA DIDIK (${previewOrientation === 'landscape' ? 'A4 LANDSCAPE' : 'A4 PORTRAIT'})</h2>
    <p>Tahun Ajaran ${resolved.academicYear} &middot; Semester ${resolved.academicSemester}</p>
  </div>
  <table>
    <thead>
      <tr>
        <th style="width:28px;text-align:center;">No</th>
        <th>Nama Peserta Didik</th>
        <th>NISN</th>
        <th>Kelas</th>
        <th>Masuk</th>
        <th>Status</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td style="text-align:center;">1</td>
        <td><strong>Asya Kamila</strong></td>
        <td>0081230977</td>
        <td>XII MPLB 2</td>
        <td>06:48 WIB</td>
        <td>Tepat Waktu</td>
      </tr>
      <tr>
        <td style="text-align:center;">2</td>
        <td><strong>Dimas Saputra</strong></td>
        <td>0084515520</td>
        <td>XII TJKT 1</td>
        <td>07:22 WIB</td>
        <td>Terlambat (+7m)</td>
      </tr>
    </tbody>
  </table>
  ${signHtml}
  ${footerHtml}
</body>
</html>`;
  }, [form, printAssets, previewOrientation]);

  return (
    <div className="space-y-5 w-full">
      <PageHeader
        icon={<Landmark />}
        accent="blue"
        title="Profil & Pangkalan Data Sekolah"
        description="Sumber tunggal identitas sekolah, statistik guru & siswa real-time, logo, kop surat, serta tanda tangan & stempel Kepala Sekolah untuk seluruh aplikasi dan hasil export."
      />

      {/* 1. LIVE PANGKALAN DATA STATISTICS (AUTO-COMPUTED + FILTER TINGKAT & KELAS) */}
      <div className="ui-card p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <span>Statistik Pangkalan Data Sekolah (Otomatis Real-Time)</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Dihitung otomatis dari Master Data Siswa, Guru, dan Kelas agar selalu sinkron. Gunakan filter di samping untuk melihat sebaran per tingkat atau kelas.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
              <Filter className="w-3.5 h-3.5" />
              <span>Filter:</span>
            </div>
            <select
              value={gradeFilter}
              onChange={(e) => setGradeFilter(e.target.value)}
              aria-label="Filter Tingkat"
              className="ui-input h-9 text-xs font-semibold cursor-pointer min-w-[130px]"
            >
              <option value="ALL">Semua Tingkat</option>
              {gradeLevels.map((g) => (
                <option key={g} value={g}>
                  Tingkat {g}
                </option>
              ))}
            </select>
            <select
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              aria-label="Filter Kelas"
              className="ui-input h-9 text-xs font-semibold cursor-pointer min-w-[150px]"
            >
              <option value="ALL">Semua Kelas ({classesInSelectedGrade.length})</option>
              {classesInSelectedGrade.map((cls) => (
                <option key={cls} value={cls}>
                  {cls}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* 4 KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-slate-800/50 p-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Jumlah Siswa
              </span>
              <Users className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            </div>
            <div className="text-2xl font-black font-mono tabular-nums text-slate-900 dark:text-white mt-1.5">
              {stats.totalStudents}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 flex items-center gap-2">
              <span>L: <strong className="text-slate-700 dark:text-slate-200">{stats.maleStudents}</strong></span>
              <span>•</span>
              <span>P: <strong className="text-slate-700 dark:text-slate-200">{stats.femaleStudents}</strong></span>
              <span>•</span>
              <span>RFID: <strong className="text-emerald-600 dark:text-emerald-400">{stats.rfidStudents}</strong></span>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-slate-800/50 p-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Jumlah Rombel / Kelas
              </span>
              <GraduationCap className="w-4 h-4 text-violet-600 dark:text-violet-400" />
            </div>
            <div className="text-2xl font-black font-mono tabular-nums text-slate-900 dark:text-white mt-1.5">
              {stats.activeClassCount}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
              {gradeFilter === 'ALL' ? `${gradeLevels.length} tingkatan aktif` : `Khusus Tingkat ${gradeFilter}`}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-slate-800/50 p-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Jumlah Guru & PTK
              </span>
              <UserCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            </div>
            <div className="text-2xl font-black font-mono tabular-nums text-slate-900 dark:text-white mt-1.5">
              {stats.totalTeachers}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 flex items-center gap-2">
              <span>L: <strong className="text-slate-700 dark:text-slate-200">{stats.maleTeachers}</strong></span>
              <span>•</span>
              <span>P: <strong className="text-slate-700 dark:text-slate-200">{stats.femaleTeachers}</strong></span>
              <span>•</span>
              <span>RFID: <strong className="text-emerald-600 dark:text-emerald-400">{stats.rfidTeachers}</strong></span>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-slate-800/50 p-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Tahun Ajaran Aktif
              </span>
              <CalendarDays className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            </div>
            <div className="text-2xl font-black font-mono tabular-nums text-slate-900 dark:text-white mt-1.5">
              {form.academicYear || '2026/2027'}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
              Semester <strong className="text-slate-700 dark:text-slate-200">{form.academicSemester || 'Ganjil'}</strong> • NPSN{' '}
              <strong className="font-mono text-slate-700 dark:text-slate-200">{form.npsn || '-'}</strong>
            </div>
          </div>
        </div>

        {/* Compact Class Distribution Table */}
        {stats.perClass.length > 0 && (
          <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="max-h-52 overflow-y-auto slim-scrollbar">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-50 dark:bg-slate-800/90 text-slate-600 dark:text-slate-300 uppercase text-[11px] font-semibold border-b border-slate-200 dark:border-slate-800 sticky top-0">
                  <tr>
                    <th className="py-2.5 px-3.5">Kelas / Rombel</th>
                    <th className="py-2.5 px-3 text-center">Tingkat</th>
                    <th className="py-2.5 px-3 text-center">Total Siswa</th>
                    <th className="py-2.5 px-3 text-center">Laki-laki</th>
                    <th className="py-2.5 px-3 text-center">Perempuan</th>
                    <th className="py-2.5 px-3 text-center">Kartu RFID Aktif</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 bg-white dark:bg-[#151F32]">
                  {stats.perClass.map((row) => (
                    <tr key={row.className} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-2 px-3.5 font-bold text-slate-900 dark:text-white">{row.className}</td>
                      <td className="py-2 px-3 text-center font-mono text-slate-600 dark:text-slate-300">{row.grade}</td>
                      <td className="py-2 px-3 text-center font-mono font-bold text-slate-900 dark:text-white">{row.total}</td>
                      <td className="py-2 px-3 text-center font-mono text-slate-600 dark:text-slate-300">{row.male}</td>
                      <td className="py-2 px-3 text-center font-mono text-slate-600 dark:text-slate-300">{row.female}</td>
                      <td className="py-2 px-3 text-center font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                        {row.rfid}/{row.total}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* 2. MASTER FORM: IDENTITAS, ALAMAT, PEJABAT & ASET CETAK */}
      <form onSubmit={handleSaveAll} className="space-y-5">
        {/* SECTION A: IDENTITAS & LOGO */}
        <div className="ui-card p-5 space-y-5">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Building2 className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <span>1. Identitas Resmi & Logo Sekolah</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Nama, yayasan, dan logo di sini otomatis tampil di Navbar, Layar Kiosk, Portal Orang Tua, Kop Surat PDF, dan file Excel.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="lg:col-span-2">
              <label className="ui-label">Nama Sekolah / Instansi *</label>
              <input
                type="text"
                required
                value={form.schoolName || ''}
                onChange={(e) => setForm({ ...form, schoolName: e.target.value })}
                placeholder="Contoh: SMK EKONOMIKA DEPOK"
                className="ui-input w-full font-bold uppercase text-xs"
              />
            </div>

            <div>
              <label className="ui-label">Jenjang Pendidikan</label>
              <select
                value={form.schoolLevel || 'SMK'}
                onChange={(e) => setForm({ ...form, schoolLevel: e.target.value })}
                className="ui-input w-full text-xs font-semibold cursor-pointer"
              >
                <option value="SMK">SMK (Sekolah Menengah Kejuruan)</option>
                <option value="SMA">SMA (Sekolah Menengah Atas)</option>
                <option value="MA">MA (Madrasah Aliyah)</option>
                <option value="SMP">SMP (Sekolah Menengah Pertama)</option>
                <option value="MTs">MTs (Madrasah Tsanawiyah)</option>
                <option value="SD">SD / MI</option>
              </select>
            </div>

            <div className="lg:col-span-2">
              <label className="ui-label">Nama Yayasan / Penyelenggara Pendidikan</label>
              <input
                type="text"
                value={form.foundationName || ''}
                onChange={(e) => setForm({ ...form, foundationName: e.target.value })}
                placeholder="Contoh: YAYASAN PENDIDIKAN EKONOMIKA DEPOK"
                className="ui-input w-full uppercase text-xs"
              />
            </div>

            <div>
              <label className="ui-label">Sub-Judul / Slogan Kiosk</label>
              <input
                type="text"
                value={form.schoolSubtitle || ''}
                onChange={(e) => setForm({ ...form, schoolSubtitle: e.target.value })}
                placeholder="SMART SYSTEM RFID ATTENDANCE"
                className="ui-input w-full text-xs"
              />
            </div>

            <div>
              <label className="ui-label">NPSN</label>
              <input
                type="text"
                value={form.npsn || ''}
                onChange={(e) => setForm({ ...form, npsn: e.target.value })}
                placeholder="Contoh: 20268492"
                className="ui-input w-full font-mono text-xs"
              />
            </div>

            <div>
              <label className="ui-label">NSS / Kode Sekolah (Opsional)</label>
              <input
                type="text"
                value={form.nss || ''}
                onChange={(e) => setForm({ ...form, nss: e.target.value })}
                placeholder="Contoh: 342026602014"
                className="ui-input w-full font-mono text-xs"
              />
            </div>

            <div>
              <label className="ui-label">Status Akreditasi</label>
              <input
                type="text"
                value={form.accreditation || ''}
                onChange={(e) => setForm({ ...form, accreditation: e.target.value })}
                placeholder='Contoh: TERAKREDITASI "A" (UNGGUL)'
                className="ui-input w-full text-xs"
              />
            </div>

            <div>
              <label className="ui-label">Tahun Ajaran Aktif</label>
              <input
                type="text"
                value={form.academicYear || ''}
                onChange={(e) => setForm({ ...form, academicYear: e.target.value })}
                placeholder="2026/2027"
                className="ui-input w-full font-mono text-xs"
              />
            </div>

            <div>
              <label className="ui-label">Semester Aktif</label>
              <select
                value={form.academicSemester || 'Ganjil'}
                onChange={(e) => setForm({ ...form, academicSemester: e.target.value as 'Ganjil' | 'Genap' })}
                className="ui-input w-full text-xs font-semibold cursor-pointer"
              >
                <option value="Ganjil">Semester Ganjil</option>
                <option value="Genap">Semester Genap</option>
              </select>
            </div>
          </div>

          {/* Logo Sekolah Uploader (Moved from Tampilan Kiosk) */}
          <div className="bg-slate-50 dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700/80 rounded-xl p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-16 h-16 rounded-xl bg-white p-1.5 border border-slate-300 dark:border-slate-600 shadow-xs flex items-center justify-center shrink-0 overflow-hidden">
                  <SchoolLogo size="xs" customUrl={form.schoolLogo} className="w-full h-full max-w-full max-h-full" />
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <ImageIcon className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                    <span>Logo Resmi Sekolah (PNG Transparan / JPG)</span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    {form.schoolLogo?.trim()
                      ? 'Logo kustom aktif — tampil otomatis di Kiosk, Sidebar, Login, dan Kop Surat.'
                      : 'Menggunakan logo bawaan aplikasi.'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <label className="h-9 px-3.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold cursor-pointer transition-colors inline-flex items-center gap-1.5 shadow-xs">
                  <UploadCloud className="w-4 h-4" />
                  <span>Unggah Logo</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={handleUploadLogo}
                  />
                </label>
                {form.schoolLogo && (
                  <button
                    type="button"
                    onClick={() => setForm((prev) => ({ ...prev, schoolLogo: '' }))}
                    className="h-9 px-3 rounded-lg text-xs font-semibold border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:text-rose-600 hover:border-rose-300 transition-colors cursor-pointer"
                  >
                    Reset
                  </button>
                )}
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                Atau URL Logo Eksternal (Opsional):
              </label>
              <input
                type="url"
                value={form.schoolLogo || ''}
                onChange={(e) => setForm({ ...form, schoolLogo: e.target.value })}
                placeholder="https://contoh-sekolah.sch.id/logo.png"
                className="ui-input w-full font-mono text-[11px]"
              />
            </div>
          </div>
        </div>

        {/* SECTION B: ALAMAT & KONTAK */}
        <div className="ui-card p-5 space-y-4">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <MapPin className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>2. Alamat & Kontak Resmi Sekolah</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Kota/Kabupaten digunakan otomatis pada baris tanggal tanda tangan (contoh: <em>Kota Depok, 28 Desember 2026</em>).
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="md:col-span-2 lg:col-span-3">
              <label className="ui-label">Alamat Lengkap Sekolah *</label>
              <input
                type="text"
                required
                value={form.schoolAddress || ''}
                onChange={(e) => setForm({ ...form, schoolAddress: e.target.value })}
                placeholder="Jl. Raya Sawangan No. 45, Pancoran Mas, Kota Depok, Jawa Barat"
                className="ui-input w-full text-xs"
              />
            </div>

            <div>
              <label className="ui-label">Kota / Kabupaten (Baris Tanggal TTD) *</label>
              <input
                type="text"
                required
                value={form.schoolCity || ''}
                onChange={(e) => setForm({ ...form, schoolCity: e.target.value })}
                placeholder="Contoh: Kota Depok"
                className="ui-input w-full text-xs font-semibold"
              />
            </div>

            <div>
              <label className="ui-label">Provinsi</label>
              <input
                type="text"
                value={form.schoolProvince || ''}
                onChange={(e) => setForm({ ...form, schoolProvince: e.target.value })}
                placeholder="Contoh: Jawa Barat"
                className="ui-input w-full text-xs"
              />
            </div>

            <div>
              <label className="ui-label">Kode Pos</label>
              <input
                type="text"
                value={form.schoolPostalCode || ''}
                onChange={(e) => setForm({ ...form, schoolPostalCode: e.target.value })}
                placeholder="Contoh: 16436"
                className="ui-input w-full font-mono text-xs"
              />
            </div>

            <div>
              <label className="ui-label">Nomor Telepon</label>
              <input
                type="text"
                value={form.schoolPhone || ''}
                onChange={(e) => setForm({ ...form, schoolPhone: e.target.value })}
                placeholder="Contoh: (021) 7788-9900"
                className="ui-input w-full font-mono text-xs"
              />
            </div>

            <div>
              <label className="ui-label">Email Resmi</label>
              <input
                type="email"
                value={form.schoolEmail || ''}
                onChange={(e) => setForm({ ...form, schoolEmail: e.target.value })}
                placeholder="info@sekolah.sch.id"
                className="ui-input w-full text-xs"
              />
            </div>

            <div>
              <label className="ui-label">Website</label>
              <input
                type="text"
                value={form.schoolWebsite || ''}
                onChange={(e) => setForm({ ...form, schoolWebsite: e.target.value })}
                placeholder="www.sekolah.sch.id"
                className="ui-input w-full text-xs"
              />
            </div>
          </div>
        </div>

        {/* SECTION C: PEJABAT PENANDATANGAN, TTD, STEMPEL & KOP SURAT */}
        <div className="ui-card p-5 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <FileSignature className="w-4 h-4 text-violet-600 dark:text-violet-400" />
                <span>3. Pejabat Penandatangan, TTD Digital, Stempel & Kop Surat</span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Aset gambar TTD, Stempel, dan Kop Surat disimpan terpisah (khusus staf terautentikasi — tidak dapat diakses publik) dan otomatis menyesuaikan kertas A4 Portrait maupun Landscape.
              </p>
            </div>
            {isLoadingAssets && (
              <span className="text-[11px] font-semibold text-blue-600 dark:text-blue-400">Memuat aset cetak...</span>
            )}
          </div>

          {/* Signatory Text Fields */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-slate-800/40 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-900 dark:text-white">Kepala Sekolah (Penandatangan Utama)</span>
                {teachers.length > 0 && (
                  <select
                    defaultValue=""
                    onChange={(e) => {
                      const found = teachers.find((t) => t.id === e.target.value);
                      if (found) {
                        setForm((prev) => ({
                          ...prev,
                          principalName: found.name,
                          principalNip: found.nip || ''
                        }));
                      }
                      e.target.value = '';
                    }}
                    className="ui-input h-8 text-[11px] font-semibold cursor-pointer max-w-[180px]"
                  >
                    <option value="">Ambil dari Data Guru...</option>
                    {teachers.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>
              <div>
                <label className="ui-label">Nama Lengkap & Gelar Kepala Sekolah</label>
                <input
                  type="text"
                  value={form.principalName || ''}
                  onChange={(e) => setForm({ ...form, principalName: e.target.value })}
                  placeholder="Contoh: Drs. H. Bambang Sujarwo, M.Pd."
                  className="ui-input w-full text-xs font-semibold"
                />
              </div>
              <div>
                <label className="ui-label">NIP / NUPTK Kepala Sekolah</label>
                <input
                  type="text"
                  value={form.principalNip || ''}
                  onChange={(e) => setForm({ ...form, principalNip: e.target.value })}
                  placeholder="Contoh: 196805121994031005"
                  className="ui-input w-full font-mono text-xs"
                />
              </div>
            </div>

            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-slate-800/40 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-900 dark:text-white">Waka Bid. Kesiswaan / Koordinator Piket (Opsional)</span>
                {teachers.length > 0 && (
                  <select
                    defaultValue=""
                    onChange={(e) => {
                      const found = teachers.find((t) => t.id === e.target.value);
                      if (found) {
                        setForm((prev) => ({
                          ...prev,
                          vicePrincipalStudentAffairsName: found.name,
                          vicePrincipalStudentAffairsNip: found.nip || ''
                        }));
                      }
                      e.target.value = '';
                    }}
                    className="ui-input h-8 text-[11px] font-semibold cursor-pointer max-w-[180px]"
                  >
                    <option value="">Ambil dari Data Guru...</option>
                    {teachers.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>
              <div>
                <label className="ui-label">Nama Lengkap & Gelar</label>
                <input
                  type="text"
                  value={form.vicePrincipalStudentAffairsName || ''}
                  onChange={(e) => setForm({ ...form, vicePrincipalStudentAffairsName: e.target.value })}
                  placeholder="Contoh: Siti Rahmawati, S.Pd."
                  className="ui-input w-full text-xs font-semibold"
                />
              </div>
              <div>
                <label className="ui-label">NIP / NUPTK</label>
                <input
                  type="text"
                  value={form.vicePrincipalStudentAffairsNip || ''}
                  onChange={(e) => setForm({ ...form, vicePrincipalStudentAffairsNip: e.target.value })}
                  placeholder="Contoh: 198207192008012015"
                  className="ui-input w-full font-mono text-xs"
                />
              </div>
            </div>
          </div>

          {/* 2 Separate Slots: TTD & Stempel with Global ON/OFF Toggles */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Slot 1: TTD Digital */}
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0B1120] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                  <FileSignature className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  <span>Tanda Tangan Digital Kepala Sekolah (PNG)</span>
                </div>
                <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={printAssets.showDigitalSignature}
                    onChange={(e) => setPrintAssets((p) => ({ ...p, showDigitalSignature: e.target.checked }))}
                    className="ui-checkbox cursor-pointer"
                  />
                  <span>Tampilkan</span>
                </label>
              </div>

              <div className="h-24 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 flex items-center justify-center p-2 overflow-hidden">
                {printAssets.principalSignatureImage ? (
                  <img
                    src={printAssets.principalSignatureImage}
                    alt="Pratinjau TTD Kepala Sekolah"
                    className="max-h-20 max-w-full object-contain"
                  />
                ) : (
                  <span className="text-[11px] text-slate-400">Belum ada gambar TTD (PNG transparan disarankan)</span>
                )}
              </div>

              <div className="flex items-center gap-2">
                <label className="h-8 px-3 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5">
                  <UploadCloud className="w-3.5 h-3.5" />
                  <span>Unggah TTD</span>
                  <input
                    type="file"
                    accept="image/png,image/webp,image/jpeg"
                    className="hidden"
                    onChange={(e) =>
                      handleUploadPrintAsset(e, 'principalSignatureImage', {
                        maxWidth: 420,
                        maxHeight: 180,
                        preserveTransparency: true,
                        maxBytes: 120000,
                        label: 'TTD Kepala Sekolah'
                      })
                    }
                  />
                </label>
                {printAssets.principalSignatureImage && (
                  <button
                    type="button"
                    onClick={() => setPrintAssets((p) => ({ ...p, principalSignatureImage: '' }))}
                    className="h-8 px-2.5 rounded-lg text-xs font-semibold border border-slate-300 dark:border-slate-700 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Hapus</span>
                  </button>
                )}
              </div>
            </div>

            {/* Slot 2: Stempel Sekolah */}
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0B1120] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                  <Stamp className="w-4 h-4 text-violet-600 dark:text-violet-400" />
                  <span>Stempel Resmi Sekolah (PNG)</span>
                </div>
                <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={printAssets.showDigitalStamp}
                    onChange={(e) => setPrintAssets((p) => ({ ...p, showDigitalStamp: e.target.checked }))}
                    className="ui-checkbox cursor-pointer"
                  />
                  <span>Tampilkan</span>
                </label>
              </div>

              <div className="h-24 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 flex items-center justify-center p-2 overflow-hidden">
                {printAssets.schoolStampImage ? (
                  <img
                    src={printAssets.schoolStampImage}
                    alt="Pratinjau Stempel Sekolah"
                    className="max-h-20 max-w-full object-contain"
                  />
                ) : (
                  <span className="text-[11px] text-slate-400">Belum ada stempel (otomatis overlap proporsional di sisi kiri TTD)</span>
                )}
              </div>

              <div className="flex items-center gap-2">
                <label className="h-8 px-3 bg-violet-600 hover:bg-violet-700 text-white rounded-lg text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5">
                  <UploadCloud className="w-3.5 h-3.5" />
                  <span>Unggah Stempel</span>
                  <input
                    type="file"
                    accept="image/png,image/webp,image/jpeg"
                    className="hidden"
                    onChange={(e) =>
                      handleUploadPrintAsset(e, 'schoolStampImage', {
                        maxWidth: 260,
                        maxHeight: 260,
                        preserveTransparency: true,
                        maxBytes: 120000,
                        label: 'Stempel Sekolah'
                      })
                    }
                  />
                </label>
                {printAssets.schoolStampImage && (
                  <button
                    type="button"
                    onClick={() => setPrintAssets((p) => ({ ...p, schoolStampImage: '' }))}
                    className="h-8 px-2.5 rounded-lg text-xs font-semibold border border-slate-300 dark:border-slate-700 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Hapus</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* 2 Separate Slots: Kop Surat Header & Kop Surat Footer */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Kop Header */}
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0B1120] space-y-3">
              <div>
                <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                  <FileText className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span>Gambar Kop Surat Header (Opsional)</span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Jika kosong, cetakan otomatis membentuk kop resmi dari Logo & Teks Profil Sekolah.
                </p>
              </div>

              <div className="h-24 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 flex items-center justify-center p-2 overflow-hidden">
                {printAssets.letterheadHeaderImage ? (
                  <img
                    src={printAssets.letterheadHeaderImage}
                    alt="Pratinjau Kop Header"
                    className="max-h-20 max-w-full object-contain"
                  />
                ) : (
                  <span className="text-[11px] text-slate-400">Fallback otomatis: Kop Teks + Logo Profil Sekolah</span>
                )}
              </div>

              <div className="flex items-center gap-2">
                <label className="h-8 px-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5">
                  <UploadCloud className="w-3.5 h-3.5" />
                  <span>Unggah Kop Header</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) =>
                      handleUploadPrintAsset(e, 'letterheadHeaderImage', {
                        maxWidth: 1200,
                        maxHeight: 280,
                        preserveTransparency: true,
                        maxBytes: 240000,
                        label: 'Kop Surat Header'
                      })
                    }
                  />
                </label>
                {printAssets.letterheadHeaderImage && (
                  <button
                    type="button"
                    onClick={() => setPrintAssets((p) => ({ ...p, letterheadHeaderImage: '' }))}
                    className="h-8 px-2.5 rounded-lg text-xs font-semibold border border-slate-300 dark:border-slate-700 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Hapus</span>
                  </button>
                )}
              </div>
            </div>

            {/* Kop Footer */}
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0B1120] space-y-3">
              <div>
                <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                  <FileText className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                  <span>Gambar Kop Surat Footer (Opsional)</span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Jika kosong, cetakan menampilkan teks catatan kaki resmi sekolah & waktu cetak.
                </p>
              </div>

              <div className="h-24 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 flex items-center justify-center p-2 overflow-hidden">
                {printAssets.letterheadFooterImage ? (
                  <img
                    src={printAssets.letterheadFooterImage}
                    alt="Pratinjau Kop Footer"
                    className="max-h-20 max-w-full object-contain"
                  />
                ) : (
                  <span className="text-[11px] text-slate-400">Fallback otomatis: Teks catatan kaki resmi & tanggal cetak</span>
                )}
              </div>

              <div className="flex items-center gap-2">
                <label className="h-8 px-3 bg-sky-600 hover:bg-sky-700 text-white rounded-lg text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5">
                  <UploadCloud className="w-3.5 h-3.5" />
                  <span>Unggah Kop Footer</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) =>
                      handleUploadPrintAsset(e, 'letterheadFooterImage', {
                        maxWidth: 1200,
                        maxHeight: 160,
                        preserveTransparency: true,
                        maxBytes: 180000,
                        label: 'Kop Surat Footer'
                      })
                    }
                  />
                </label>
                {printAssets.letterheadFooterImage && (
                  <button
                    type="button"
                    onClick={() => setPrintAssets((p) => ({ ...p, letterheadFooterImage: '' }))}
                    className="h-8 px-2.5 rounded-lg text-xs font-semibold border border-slate-300 dark:border-slate-700 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Hapus</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Save Action Bar */}
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
              <span>
                Disimpan langsung ke <strong>Firebase Cloud Firestore</strong> (<code>settings/school_schedule</code> &amp; <code>settings/school_print_assets</code>)
                {printAssets.updatedAt ? ` • Terakhir sinkron: ${new Date(printAssets.updatedAt).toLocaleString('id-ID')}` : ''}.
              </span>
            </div>
            <button
              type="submit"
              disabled={isSaving}
              className="h-10 px-5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 shadow-sm cursor-pointer transition-colors"
            >
              <Save className="w-4 h-4" />
              <span>{isSaving ? 'Menyimpan...' : 'Simpan Profil Sekolah'}</span>
            </button>
          </div>
        </div>
      </form>

      {/* 3. LIVE RESPONSIVE A4 PREVIEW (PORTRAIT / LANDSCAPE) */}
      <div className="ui-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Eye className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <span>Pratinjau Langsung Cetakan Kertas A4 (Responsif Portrait & Landscape)</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Uji proporsi Kop Surat, Blok TTD + Stempel, dan Footer pada kedua orientasi kertas sebelum mencetak.
            </p>
          </div>

          <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold">
            <button
              type="button"
              onClick={() => setPreviewOrientation('portrait')}
              className={`px-3 py-1.5 rounded-lg cursor-pointer transition-colors ${
                previewOrientation === 'portrait'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              A4 Portrait
            </button>
            <button
              type="button"
              onClick={() => setPreviewOrientation('landscape')}
              className={`px-3 py-1.5 rounded-lg cursor-pointer transition-colors ${
                previewOrientation === 'landscape'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              A4 Landscape
            </button>
          </div>
        </div>

        <div className="bg-slate-200/80 dark:bg-slate-950/70 p-4 rounded-xl border border-slate-300 dark:border-slate-800 flex justify-center overflow-x-auto">
          <div
            className="bg-white shadow-xl border border-slate-300 rounded-sm overflow-hidden transition-all"
            style={{
              width: previewOrientation === 'landscape' ? '920px' : '660px',
              maxWidth: '100%'
            }}
          >
            <iframe
              title="Pratinjau Cetakan A4 Profil Sekolah"
              srcDoc={previewSrcDoc}
              className="w-full border-0"
              style={{ height: previewOrientation === 'landscape' ? '470px' : '560px' }}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
