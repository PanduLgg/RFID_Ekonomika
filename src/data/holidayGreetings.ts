import { MarqueeDisplayMode, MarqueeTheme, MarqueeSpeed, MarqueeFontSize, KioskClockAccent } from '../types';

export interface HolidayPreset {
  id: string;
  title: string;
  category: 'islam' | 'nasional' | 'sekolah' | 'tahun_baru_agama' | 'motivasi';
  categoryLabel: string;
  icon: string;
  theme: MarqueeTheme;
  displayMode: MarqueeDisplayMode;
  speed: MarqueeSpeed;
  fontSize: MarqueeFontSize;
  badgeText: string;
  badgeIcon: string;
  mainText: string;
  subText?: string;
  description: string;
}

export const HOLIDAY_CATEGORIES = [
  { id: 'all', label: 'Semua Kategori', icon: 'Layers' },
  { id: 'islam', label: 'Hari Raya Islam', icon: 'Moon' },
  { id: 'nasional', label: 'Hari Besar Nasional', icon: 'Flag' },
  { id: 'sekolah', label: 'Agenda Sekolah & Ujian', icon: 'GraduationCap' },
  { id: 'tahun_baru_agama', label: 'Tahun Baru & Hari Raya', icon: 'Calendar' },
  { id: 'motivasi', label: 'Motivasi & Disiplin', icon: 'Award' },
] as const;

export const HOLIDAY_GREETINGS_PRESETS: HolidayPreset[] = [
  {
    id: 'idul_fitri',
    title: 'Hari Raya Idul Fitri',
    category: 'islam',
    categoryLabel: 'Hari Raya Islam',
    icon: '',
    theme: 'emerald',
    displayMode: 'marquee_scroll',
    speed: 'normal',
    fontSize: 'base',
    badgeText: 'IDUL FITRI',
    badgeIcon: '',
    mainText: ' SELAMAT HARI RAYA IDUL FITRI • TAQOBBALALLAHU MINNA WA MINKUM • MINAL AIDIN WAL FAIDZIN, MOHON MAAF LAHIR DAN BATIN • KELUARGA BESAR SEKOLAH ',
    subText: 'Semoga amal ibadah kita diterima oleh Allah SWT & kembali suci.',
    description: 'Ucapan Idul Fitri bernuansa Islami dengan tema Hijau Emerald resmi.'
  },
  {
    id: 'ramadhan_mubarak',
    title: 'Bulan Suci Ramadhan',
    category: 'islam',
    categoryLabel: 'Hari Raya Islam',
    icon: '',
    theme: 'emerald',
    displayMode: 'marquee_scroll',
    speed: 'normal',
    fontSize: 'base',
    badgeText: 'RAMADHAN',
    badgeIcon: '',
    mainText: ' MARHABAN YA RAMADHAN • SELAMAT MENJALANKAN IBADAH PUASA DENGAN PENUH KEBERKAHAN DAN KEDISIPLINAN • TETAP SEMANGAT MENUNTUT ILMU ',
    subText: 'Tingkatkan amal ibadah, kedisiplinan, dan ketertiban belajar.',
    description: 'Pesan Ramadhan menyejukkan untuk seluruh siswa dan dewan guru.'
  },
  {
    id: 'hut_ri_17_agustus',
    title: 'HUT Kemerdekaan RI 17 Agustus',
    category: 'nasional',
    categoryLabel: 'Hari Besar Nasional',
    icon: '',
    theme: 'classic_dark',
    displayMode: 'marquee_scroll',
    speed: 'fast',
    fontSize: 'lg',
    badgeText: 'DIRGAHAYU REPUBLIK INDONESIA',
    badgeIcon: '',
    mainText: ' DIRGAHAYU REPUBLIK INDONESIA! • KOBARKAN SEMANGAT BELAJAR DAN BERKARYA DEMI KEMAJUAN BANGSA! MERDEKA! ',
    subText: '17 Agustus 1945',
    description: 'Semangat kemerdekaan dan kebangsaan di lingkungan sekolah.'
  },
  {
    id: 'hari_guru_nasional',
    title: 'Hari Guru Nasional (25 November)',
    category: 'nasional',
    categoryLabel: 'Hari Besar Nasional',
    icon: '',
    theme: 'cyber_blue',
    displayMode: 'marquee_scroll',
    speed: 'normal',
    fontSize: 'base',
    badgeText: 'HARI GURU NASIONAL',
    badgeIcon: '',
    mainText: ' SELAMAT HARI GURU NASIONAL (25 NOVEMBER) • TERIMA KASIH ATAS DEDIKASI TULUS BAPAK/IBU GURU DALAM MENCERDASKAN GENERASI BANGSA ',
    subText: 'Guru Hebat, Indonesia Kuat. Hormat dan baktiku untuk guruku.',
    description: 'Apresiasi untuk seluruh dewan guru dan tenaga kependidikan.'
  },
  {
    id: 'hari_pendidikan_nasional',
    title: 'Hari Pendidikan Nasional (2 Mei)',
    category: 'nasional',
    categoryLabel: 'Hari Besar Nasional',
    icon: '',
    theme: 'cyber_blue',
    displayMode: 'marquee_scroll',
    speed: 'normal',
    fontSize: 'base',
    badgeText: 'HARDIKNAS 2 MEI',
    badgeIcon: '',
    mainText: ' SELAMAT HARI PENDIDIKAN NASIONAL • ING NGARSO SUNG TULODO, ING MADYO MANGUN KARSO, TUT WURI HANDAYANI • BELAJAR BERKELANJUTAN DAN BERKARYA TANPA BATAS! ',
    subText: 'Memperingati Hari Lahir Ki Hadjar Dewantara.',
    description: 'Tema biru pendidikan modern untuk mengobarkan semangat merdeka belajar.'
  },
  {
    id: 'tahun_baru_masehi',
    title: 'Tahun Baru Masehi (1 Januari)',
    category: 'tahun_baru_agama',
    categoryLabel: 'Tahun Baru & Hari Raya',
    icon: '',
    theme: 'classic_dark',
    displayMode: 'marquee_scroll',
    speed: 'normal',
    fontSize: 'base',
    badgeText: 'SELAMAT TAHUN BARU',
    badgeIcon: '',
    mainText: ' SELAMAT TAHUN BARU! • SEMANGAT BARU, PRESTASI LEBIH GEMILANG • TINGKATKAN KEDISIPLINAN DAN KUALITAS BELAJAR SEPANJANG TAHUN! ',
    subText: 'Awali lembaran baru dengan target dan disiplin yang lebih baik.',
    description: 'Ucapan menyambut tahun baru kalender umum.'
  }
];

export const CORE_MARQUEE_THEMES: MarqueeTheme[] = [
  'auto',
  'emerald',
  'cyber_blue',
  'classic_dark'
];

export const MARQUEE_THEMES_CONFIG: Record<
  MarqueeTheme,
  {
    name: string;
    shortName: string;
    description: string;
    bgClass: string;
    borderClass: string;
    textClass: string;
    badgeBgClass: string;
    badgeTextClass: string;
    accentGlowClass: string;
    previewGradient: string;
  }
> = {
  // --- 4 TEMA INTI PROFESIONAL ---
  auto: {
    name: 'Otomatis Ikuti Sesi (Masuk: Hijau, Pulang: Biru)',
    shortName: 'Otomatis Sesi',
    description: 'Warna dinamis berganti otomatis: Hijau saat Sesi Masuk dan Biru saat Sesi Pulang.',
    bgClass: 'bg-emerald-950',
    borderClass: 'border-emerald-500',
    textClass: 'text-emerald-300 font-extrabold',
    badgeBgClass: 'bg-emerald-900/90 border border-emerald-400 text-emerald-100',
    badgeTextClass: 'text-emerald-100 font-bold',
    accentGlowClass: 'shadow-sm',
    previewGradient: 'bg-gradient-to-r from-emerald-900 via-sky-900 to-amber-900 border border-emerald-500/50'
  },
  emerald: {
    name: 'Hijau Emerald (Resmi Sekolah)',
    shortName: 'Hijau Emerald',
    description: 'Warna hijau zamrud menyejukkan dan berwibawa, standar harian sekolah.',
    bgClass: 'bg-emerald-950',
    borderClass: 'border-emerald-500',
    textClass: 'text-emerald-300 font-extrabold',
    badgeBgClass: 'bg-emerald-900/90 border border-emerald-400/80 text-emerald-100',
    badgeTextClass: 'text-emerald-100 font-bold',
    accentGlowClass: 'shadow-sm',
    previewGradient: 'bg-emerald-950 border border-emerald-500'
  },
  cyber_blue: {
    name: 'Biru Navy (Modern Akademik)',
    shortName: 'Biru Navy',
    description: 'Warna biru akademis modern berteknologi tinggi dengan keterbacaan tajam.',
    bgClass: 'bg-sky-950',
    borderClass: 'border-sky-500',
    textClass: 'text-sky-300 font-extrabold',
    badgeBgClass: 'bg-sky-900/90 border border-sky-400/80 text-sky-100',
    badgeTextClass: 'text-sky-100 font-bold',
    accentGlowClass: 'shadow-sm',
    previewGradient: 'bg-sky-950 border border-sky-500'
  },
  classic_dark: {
    name: 'Gelap Netral (Monokrom Elegan)',
    shortName: 'Gelap Netral',
    description: 'Gaya monokrom bersih dengan kontras tinggi dan mudah dibaca di segala sudut.',
    bgClass: 'bg-zinc-950',
    borderClass: 'border-zinc-700',
    textClass: 'text-zinc-100 font-extrabold',
    badgeBgClass: 'bg-zinc-800/90 border border-zinc-600/80 text-zinc-100',
    badgeTextClass: 'text-zinc-100 font-bold',
    accentGlowClass: 'shadow-sm',
    previewGradient: 'bg-zinc-950 border border-zinc-700'
  },

  // --- ALIAS / FALLBACK TEMA LAMA UNTUK KOMPATIBILITAS DATA ---
  gold: {
    name: 'Emas Mewah (Gold)',
    shortName: 'Emas Luxury',
    description: 'Latar gelap pekat dengan teks emas bercahaya.',
    bgClass: 'bg-amber-950',
    borderClass: 'border-amber-500',
    textClass: 'text-amber-300 font-extrabold',
    badgeBgClass: 'bg-amber-900/90 border border-amber-400/80 text-amber-100',
    badgeTextClass: 'text-amber-100 font-bold',
    accentGlowClass: 'shadow-sm',
    previewGradient: 'bg-amber-950 border border-amber-500'
  },
  teal_vokasi: {
    name: 'Teal Vokasi',
    shortName: 'Teal Vokasi',
    description: 'Warna teal sejuk mencerminkan keterampilan vokasi.',
    bgClass: 'bg-teal-950',
    borderClass: 'border-teal-500',
    textClass: 'text-teal-300 font-extrabold',
    badgeBgClass: 'bg-teal-900/90 border border-teal-400/80 text-teal-100',
    badgeTextClass: 'text-teal-100 font-bold',
    accentGlowClass: 'shadow-sm',
    previewGradient: 'bg-teal-950 border border-teal-500'
  },
  indigo_cendekia: {
    name: 'Indigo Cendekia',
    shortName: 'Indigo Cendekia',
    description: 'Nuansa biru indigo mendalam.',
    bgClass: 'bg-indigo-950',
    borderClass: 'border-indigo-500',
    textClass: 'text-indigo-300 font-extrabold',
    badgeBgClass: 'bg-indigo-900/90 border border-indigo-400/80 text-indigo-100',
    badgeTextClass: 'text-indigo-100 font-bold',
    accentGlowClass: 'shadow-sm',
    previewGradient: 'bg-indigo-950 border border-indigo-500'
  },
  amber_disiplin: {
    name: 'Amber Disiplin',
    shortName: 'Amber Disiplin',
    description: 'Warna amber terarah untuk kedisiplinan.',
    bgClass: 'bg-amber-950',
    borderClass: 'border-amber-600',
    textClass: 'text-amber-400 font-extrabold',
    badgeBgClass: 'bg-amber-900/90 border border-amber-500/80 text-amber-100',
    badgeTextClass: 'text-amber-100 font-bold',
    accentGlowClass: 'shadow-sm',
    previewGradient: 'bg-amber-950 border border-amber-600'
  },
  rose_prestasi: {
    name: 'Rose Prestasi',
    shortName: 'Rose Prestasi',
    description: 'Aksen rose hangat.',
    bgClass: 'bg-rose-950',
    borderClass: 'border-rose-500',
    textClass: 'text-rose-300 font-extrabold',
    badgeBgClass: 'bg-rose-900/90 border border-rose-400/80 text-rose-100',
    badgeTextClass: 'text-rose-100 font-bold',
    accentGlowClass: 'shadow-sm',
    previewGradient: 'bg-rose-950 border border-rose-500'
  },
  cyan_presisi: {
    name: 'Cyan Presisi',
    shortName: 'Cyan Presisi',
    description: 'Nuansa cyan tajam berteknologi tinggi.',
    bgClass: 'bg-cyan-950',
    borderClass: 'border-cyan-500',
    textClass: 'text-cyan-300 font-extrabold',
    badgeBgClass: 'bg-cyan-900/90 border border-cyan-400/80 text-cyan-100',
    badgeTextClass: 'text-cyan-100 font-bold',
    accentGlowClass: 'shadow-sm',
    previewGradient: 'bg-cyan-950 border border-cyan-500'
  },
  royal_purple: {
    name: 'Ungu Prestasi (Royal Purple)',
    shortName: 'Royal Purple',
    description: 'Perpaduan ungu mewah untuk perayaan prestasi.',
    bgClass: 'bg-purple-950',
    borderClass: 'border-purple-500',
    textClass: 'text-purple-300 font-extrabold',
    badgeBgClass: 'bg-purple-900/90 border border-purple-400/80 text-purple-100',
    badgeTextClass: 'text-purple-100 font-bold',
    accentGlowClass: 'shadow-sm',
    previewGradient: 'bg-purple-950 border border-purple-500'
  },
  merah_putih: {
    name: 'Merah Putih Kemerdekaan',
    shortName: 'Merah Putih RI',
    description: 'Nuansa merah membara dan putih patriotik.',
    bgClass: 'bg-rose-950',
    borderClass: 'border-rose-500',
    textClass: 'text-white font-black',
    badgeBgClass: 'bg-rose-800 border border-rose-300 text-white',
    badgeTextClass: 'text-white font-bold',
    accentGlowClass: 'shadow-sm',
    previewGradient: 'bg-rose-950 border border-rose-500'
  },
  slate_minimal: {
    name: 'Slate Minimalis',
    shortName: 'Slate Minimal',
    description: 'Aksen abu-abu slate seimbang untuk operasional sekolah.',
    bgClass: 'bg-slate-900',
    borderClass: 'border-slate-600',
    textClass: 'text-slate-200 font-extrabold',
    badgeBgClass: 'bg-slate-800/90 border border-slate-500/80 text-slate-100',
    badgeTextClass: 'text-slate-100 font-bold',
    accentGlowClass: 'shadow-sm',
    previewGradient: 'bg-slate-900 border border-slate-600'
  }
};

export interface KioskClockAccentConfig {
  id: KioskClockAccent;
  name: string;
  dotColor: string;
  textColor: string;
  secTextColor: string;
  colonColor: string;
  chamberClass: string;
  secChamberClass: string;
  previewBg: string;
  borderClass: string;
  description: string;
}

export const KIOSK_CLOCK_ACCENTS_CONFIG: Record<KioskClockAccent, KioskClockAccentConfig> = {
  emerald: {
    id: 'emerald',
    name: 'Hijau Zamrud (Emerald)',
    dotColor: 'bg-emerald-600',
    textColor: 'text-emerald-700',
    secTextColor: 'text-emerald-800',
    colonColor: 'text-emerald-600/80',
    chamberClass: 'bg-white border-2 border-emerald-600/35 rounded-xl px-2 sm:px-3 py-1 sm:py-2 shadow-xs',
    secChamberClass: 'bg-emerald-50 border-2 border-emerald-600/40 rounded-xl px-2 sm:px-3 py-1 sm:py-2 shadow-xs',
    previewBg: 'bg-emerald-50',
    borderClass: 'border-emerald-500',
    description: 'Standar daylight hijau zamrud, sejuk dan tajam di bawah sinar terang.'
  },
  sapphire: {
    id: 'sapphire',
    name: 'Biru Samudra (Sapphire)',
    dotColor: 'bg-sky-600',
    textColor: 'text-sky-800',
    secTextColor: 'text-sky-900',
    colonColor: 'text-sky-600/80',
    chamberClass: 'bg-white border-2 border-sky-600/35 rounded-xl px-2 sm:px-3 py-1 sm:py-2 shadow-xs',
    secChamberClass: 'bg-sky-50 border-2 border-sky-600/40 rounded-xl px-2 sm:px-3 py-1 sm:py-2 shadow-xs',
    previewBg: 'bg-sky-50',
    borderClass: 'border-sky-500',
    description: 'Nuansa biru cerah profesional dengan kontras teks pekat.'
  },
  amber: {
    id: 'amber',
    name: 'Kuning Amber (Sunset Gold)',
    dotColor: 'bg-amber-600',
    textColor: 'text-amber-800',
    secTextColor: 'text-amber-900',
    colonColor: 'text-amber-600/80',
    chamberClass: 'bg-white border-2 border-amber-600/35 rounded-xl px-2 sm:px-3 py-1 sm:py-2 shadow-xs',
    secChamberClass: 'bg-amber-50 border-2 border-amber-600/40 rounded-xl px-2 sm:px-3 py-1 sm:py-2 shadow-xs',
    previewBg: 'bg-amber-50',
    borderClass: 'border-amber-500',
    description: 'Kuning keemasan hangat dan tegas, mencolok tanpa menyilaukan.'
  },
  ruby: {
    id: 'ruby',
    name: 'Merah Delima (Crimson Ruby)',
    dotColor: 'bg-rose-600',
    textColor: 'text-rose-800',
    secTextColor: 'text-rose-900',
    colonColor: 'text-rose-600/80',
    chamberClass: 'bg-white border-2 border-rose-600/35 rounded-xl px-2 sm:px-3 py-1 sm:py-2 shadow-xs',
    secChamberClass: 'bg-rose-50 border-2 border-rose-600/40 rounded-xl px-2 sm:px-3 py-1 sm:py-2 shadow-xs',
    previewBg: 'bg-rose-50',
    borderClass: 'border-rose-500',
    description: 'Merah ruby kuat dan berani untuk penegasan kedisiplinan tinggi.'
  },
  cyan: {
    id: 'cyan',
    name: 'Sian Teknologi (Cyber Cyan)',
    dotColor: 'bg-cyan-600',
    textColor: 'text-cyan-800',
    secTextColor: 'text-cyan-900',
    colonColor: 'text-cyan-600/80',
    chamberClass: 'bg-white border-2 border-cyan-600/35 rounded-xl px-2 sm:px-3 py-1 sm:py-2 shadow-xs',
    secChamberClass: 'bg-cyan-50 border-2 border-cyan-600/40 rounded-xl px-2 sm:px-3 py-1 sm:py-2 shadow-xs',
    previewBg: 'bg-cyan-50',
    borderClass: 'border-cyan-500',
    description: 'Sian digital presisi berteknologi tinggi dengan ketajaman tinggi.'
  },
  violet: {
    id: 'violet',
    name: 'Ungu Prestasi (Royal Violet)',
    dotColor: 'bg-purple-600',
    textColor: 'text-purple-800',
    secTextColor: 'text-purple-900',
    colonColor: 'text-purple-600/80',
    chamberClass: 'bg-white border-2 border-purple-600/35 rounded-xl px-2 sm:px-3 py-1 sm:py-2 shadow-xs',
    secChamberClass: 'bg-purple-50 border-2 border-purple-600/40 rounded-xl px-2 sm:px-3 py-1 sm:py-2 shadow-xs',
    previewBg: 'bg-purple-50',
    borderClass: 'border-purple-500',
    description: 'Ungu elegan dan resmi untuk perayaan prestasi dan agenda akademik.'
  },
  slate: {
    id: 'slate',
    name: 'Monokrom Netral (Charcoal Slate)',
    dotColor: 'bg-slate-700',
    textColor: 'text-slate-900',
    secTextColor: 'text-slate-900',
    colonColor: 'text-slate-500',
    chamberClass: 'bg-white border-2 border-slate-300 rounded-xl px-2 sm:px-3 py-1 sm:py-2 shadow-xs',
    secChamberClass: 'bg-slate-100 border-2 border-slate-400 rounded-xl px-2 sm:px-3 py-1 sm:py-2 shadow-xs',
    previewBg: 'bg-slate-100',
    borderClass: 'border-slate-400',
    description: 'Monokrom arang klasik dengan kontras hitam-putih mutlak.'
  }
};
