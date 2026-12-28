import { doc, getDoc, onSnapshot, setDoc, Unsubscribe } from 'firebase/firestore';
import { db, isFirebaseConfigured } from '../lib/firebase';
import { AttendanceStorage } from '../lib/storage';
import { SchoolPrintAssets, SchoolSchedule } from '../types';

const PRINT_ASSETS_STORAGE_KEY = 'rfid_ekonomika_school_print_assets_v1';
let memoryPrintAssetsCache: SchoolPrintAssets | null = null;

export const DEFAULT_SCHOOL_PRINT_ASSETS: SchoolPrintAssets = {
  letterheadHeaderImage: '',
  letterheadFooterImage: '',
  principalSignatureImage: '',
  schoolStampImage: '',
  showDigitalSignature: true,
  showDigitalStamp: true
};

export interface ResolvedSchoolIdentity {
  schoolName: string;
  foundationName: string;
  schoolLevel: string;
  schoolSubtitle: string;
  npsn: string;
  nss: string;
  accreditation: string;
  schoolAddress: string;
  schoolCity: string;
  schoolProvince: string;
  schoolPostalCode: string;
  schoolPhone: string;
  schoolEmail: string;
  schoolWebsite: string;
  schoolLogo: string;
  academicYear: string;
  academicSemester: 'Ganjil' | 'Genap';
  principalName: string;
  principalNip: string;
  vicePrincipalStudentAffairsName: string;
  vicePrincipalStudentAffairsNip: string;
}

const escapeHtml = (val?: string | null): string => {
  if (!val) return '';
  return String(val)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
};

/**
 * Single Source of Truth resolver for School Identity across UI, Kiosk, Excel & PDF Prints.
 */
export function getResolvedSchoolIdentity(scheduleInput?: Partial<SchoolSchedule> | null): ResolvedSchoolIdentity {
  const s = scheduleInput || AttendanceStorage.getSchedule();
  return {
    schoolName: (s.schoolName || 'SMK EKONOMIKA DEPOK').trim(),
    foundationName: (s.foundationName || 'YAYASAN PENDIDIKAN EKONOMIKA DEPOK').trim(),
    schoolLevel: (s.schoolLevel || 'SMK').trim(),
    schoolSubtitle: (s.schoolSubtitle || 'SMART SYSTEM RFID ATTENDANCE').trim(),
    npsn: (s.npsn || '20268492').trim(),
    nss: (s.nss || '').trim(),
    accreditation: (s.accreditation || 'TERAKREDITASI "A" (UNGGUL)').trim(),
    schoolAddress: (s.schoolAddress || 'Jl. Raya Sawangan No. 45, Pancoran Mas, Kota Depok, Jawa Barat').trim(),
    schoolCity: (s.schoolCity || 'Kota Depok').trim(),
    schoolProvince: (s.schoolProvince || 'Jawa Barat').trim(),
    schoolPostalCode: (s.schoolPostalCode || '16436').trim(),
    schoolPhone: (s.schoolPhone || '(021) 7788-9900').trim(),
    schoolEmail: (s.schoolEmail || 'info@smkekonomika.sch.id').trim(),
    schoolWebsite: (s.schoolWebsite || 'www.smkekonomika.sch.id').trim(),
    schoolLogo: (s.schoolLogo || '').trim(),
    academicYear: (s.academicYear || '2026/2027').trim(),
    academicSemester: s.academicSemester === 'Genap' ? 'Genap' : 'Ganjil',
    principalName: (s.principalName || '').trim(),
    principalNip: (s.principalNip || '').trim(),
    vicePrincipalStudentAffairsName: (s.vicePrincipalStudentAffairsName || '').trim(),
    vicePrincipalStudentAffairsNip: (s.vicePrincipalStudentAffairsNip || '').trim()
  };
}

export function getSchoolPrintAssetsLocal(): SchoolPrintAssets {
  if (memoryPrintAssetsCache) {
    return { ...memoryPrintAssetsCache };
  }
  try {
    const raw = localStorage.getItem(PRINT_ASSETS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SCHOOL_PRINT_ASSETS };
    const parsed = JSON.parse(raw) as Partial<SchoolPrintAssets>;
    const normalized: SchoolPrintAssets = {
      ...DEFAULT_SCHOOL_PRINT_ASSETS,
      ...parsed,
      showDigitalSignature: parsed.showDigitalSignature !== false,
      showDigitalStamp: parsed.showDigitalStamp !== false
    };
    memoryPrintAssetsCache = normalized;
    return normalized;
  } catch {
    return { ...DEFAULT_SCHOOL_PRINT_ASSETS };
  }
}

export function saveSchoolPrintAssetsLocal(assets: SchoolPrintAssets): void {
  memoryPrintAssetsCache = { ...assets };
  try {
    localStorage.setItem(PRINT_ASSETS_STORAGE_KEY, JSON.stringify(assets));
    window.dispatchEvent(new CustomEvent('school_print_assets_updated', { detail: assets }));
  } catch (err) {
    // Ignore localStorage quota errors; Firestore Cloud + memoryPrintAssetsCache remain authoritative
    console.warn('[schoolProfileService] Cache localStorage penuh, tetap menggunakan data Firebase Cloud di memori:', err);
  }
}

export async function fetchSchoolPrintAssets(): Promise<SchoolPrintAssets> {
  if (!isFirebaseConfigured) return getSchoolPrintAssetsLocal();
  try {
    const snap = await getDoc(doc(db, 'settings', 'school_print_assets'));
    if (snap.exists()) {
      const data = snap.data() as Partial<SchoolPrintAssets>;
      const merged: SchoolPrintAssets = {
        ...DEFAULT_SCHOOL_PRINT_ASSETS,
        ...data,
        showDigitalSignature: data.showDigitalSignature !== false,
        showDigitalStamp: data.showDigitalStamp !== false
      };
      saveSchoolPrintAssetsLocal(merged);
      return merged;
    }
    return { ...DEFAULT_SCHOOL_PRINT_ASSETS };
  } catch (err) {
    console.warn('[schoolProfileService] Gagal memuat settings/school_print_assets dari Firestore:', err);
    return getSchoolPrintAssetsLocal();
  }
}

export async function saveSchoolPrintAssets(
  assets: SchoolPrintAssets,
  updatedBy?: string
): Promise<SchoolPrintAssets> {
  const payload: SchoolPrintAssets = {
    letterheadHeaderImage: (assets.letterheadHeaderImage || '').trim(),
    letterheadFooterImage: (assets.letterheadFooterImage || '').trim(),
    principalSignatureImage: (assets.principalSignatureImage || '').trim(),
    schoolStampImage: (assets.schoolStampImage || '').trim(),
    showDigitalSignature: Boolean(assets.showDigitalSignature),
    showDigitalStamp: Boolean(assets.showDigitalStamp),
    updatedAt: new Date().toISOString(),
    updatedBy: updatedBy || 'admin'
  };

  if (isFirebaseConfigured) {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      throw new Error('Koneksi internet offline. Aset TTD, Stempel, dan Kop Surat harus tersimpan ke Firebase Cloud.');
    }
    // Cloud-First: wajib sukses tersimpan di Firestore terlebih dahulu
    await setDoc(doc(db, 'settings', 'school_print_assets'), payload, { merge: true });
  }

  // Perbarui cache memori/lokal hanya setelah Firestore mengonfirmasi penyimpanan
  saveSchoolPrintAssetsLocal(payload);
  return payload;
}

export function subscribeSchoolPrintAssets(onChange: (assets: SchoolPrintAssets) => void): Unsubscribe {
  const handleLocal = (evt: Event) => {
    const custom = evt as CustomEvent<SchoolPrintAssets>;
    if (custom.detail) onChange(custom.detail);
  };
  window.addEventListener('school_print_assets_updated', handleLocal);

  let unsubFs: Unsubscribe | null = null;
  if (isFirebaseConfigured) {
    try {
      unsubFs = onSnapshot(
        doc(db, 'settings', 'school_print_assets'),
        (snap) => {
          if (!snap.exists()) return;
          const data = snap.data() as Partial<SchoolPrintAssets>;
          const merged: SchoolPrintAssets = {
            ...DEFAULT_SCHOOL_PRINT_ASSETS,
            ...data,
            showDigitalSignature: data.showDigitalSignature !== false,
            showDigitalStamp: data.showDigitalStamp !== false
          };
          saveSchoolPrintAssetsLocal(merged);
          onChange(merged);
        },
        () => {
          // Ignore permission errors on unauthenticated / kiosk contexts
        }
      );
    } catch {
      // Ignore subscription error
    }
  }

  return () => {
    window.removeEventListener('school_print_assets_updated', handleLocal);
    if (unsubFs) unsubFs();
  };
}

/**
 * Shared responsive A4 print CSS for Full-Bleed Letterhead (Header/Footer) and Signature + Stamp overlap.
 * - Uploaded Kop Header & Footer span 100% full-bleed (0 left/right margin, width: 100%, height: auto)
 *   across A4 Portrait, A4 Landscape, F4, and Letter without distortion.
 * - Document body content (titles, tables, signatures) stays cleanly padded inside safe margins.
 */
export function buildOfficialPrintBaseCss(orientation: 'portrait' | 'landscape' = 'portrait'): string {
  const sideMargin = orientation === 'landscape' ? '12mm' : '14mm';
  const sideMarginDouble = orientation === 'landscape' ? '24mm' : '28mm';

  return `
    @page { size: A4 ${orientation}; margin: 0; }
    html, body { margin: 0 !important; padding: 0 !important; width: 100%; }
    body { padding: 0 ${sideMargin} 12mm ${sideMargin} !important; box-sizing: border-box; }
    .official-kop-wrap { width: 100%; border-bottom: 3px double #0f172a; padding-top: 12mm; padding-bottom: 10px; margin-bottom: 14px; }
    .official-kop-img-wrap { width: calc(100% + ${sideMarginDouble}); margin: 0 -${sideMargin} 14px -${sideMargin}; padding: 0; line-height: 0; border-bottom: none; }
    .official-kop-img { display: block; width: 100%; height: auto; margin: 0; }
    .official-kop-grid { display: flex; align-items: center; justify-content: center; gap: 14px; text-align: center; }
    .official-kop-logo { width: 64px; height: 64px; object-fit: contain; flex-shrink: 0; }
    .official-kop-text { flex: 1; min-width: 0; }
    .official-kop-yayasan { font-size: 11px; font-weight: 700; letter-spacing: 1.2px; color: #334155; text-transform: uppercase; line-height: 1.3; }
    .official-kop-school { font-size: ${orientation === 'landscape' ? '18px' : '19px'}; font-weight: 900; letter-spacing: 0.4px; color: #0f172a; text-transform: uppercase; line-height: 1.2; margin: 2px 0; }
    .official-kop-meta { font-size: 10px; font-weight: 700; color: #334155; letter-spacing: 0.3px; }
    .official-kop-addr { font-size: 9.5px; color: #475569; margin-top: 2px; line-height: 1.35; }
    .official-sign-grid { display: flex; justify-content: space-between; align-items: flex-start; gap: 24px; margin-top: 24px; page-break-inside: avoid; break-inside: avoid; }
    .official-sign-col { min-width: 210px; max-width: 280px; text-align: center; font-size: 11px; color: #0f172a; line-height: 1.45; }
    .official-sign-col.align-right-only { margin-left: auto; }
    .official-sign-visual { position: relative; height: 74px; margin: 4px auto; display: flex; align-items: center; justify-content: center; }
    .official-sign-stamp { position: absolute; left: 16%; top: 50%; transform: translateY(-50%) rotate(-6deg); max-height: 70px; max-width: 78px; width: auto; height: auto; object-fit: contain; opacity: 0.84; mix-blend-mode: multiply; pointer-events: none; z-index: 2; }
    .official-sign-ttd { position: relative; max-height: 66px; max-width: 175px; width: auto; height: auto; object-fit: contain; mix-blend-mode: multiply; z-index: 1; }
    .official-sign-name { font-weight: 800; text-decoration: underline; text-underline-offset: 2px; margin-top: 2px; }
    .official-sign-nip { font-size: 10px; color: #334155; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
    .official-footer-wrap { width: 100%; margin-top: 18px; padding-top: 8px; border-top: 1px solid #cbd5e1; page-break-inside: avoid; break-inside: avoid; }
    .official-footer-img-wrap { width: calc(100% + ${sideMarginDouble}); margin: 18px -${sideMargin} -12mm -${sideMargin}; padding: 0; line-height: 0; border-top: none; page-break-inside: avoid; break-inside: avoid; }
    .official-footer-img { display: block; width: 100%; height: auto; margin: 0; }
    .official-footer-text { display: flex; justify-content: space-between; align-items: center; gap: 12px; font-size: 9px; color: #64748b; }
  `;
}

/**
 * Generates responsive Kop Surat Header HTML.
 * Uses uploaded `letterheadHeaderUrl` if present; otherwise renders structured text + logo letterhead.
 */
export function buildOfficialLetterheadHtml(
  identityInput?: Partial<SchoolSchedule> | ResolvedSchoolIdentity | null,
  assetsInput?: SchoolPrintAssets | null
): string {
  const identity =
    identityInput && 'foundationName' in identityInput && 'schoolCity' in identityInput && typeof identityInput.schoolName === 'string' && 'principalNip' in identityInput
      ? (identityInput as ResolvedSchoolIdentity)
      : getResolvedSchoolIdentity(identityInput as Partial<SchoolSchedule> | null);
  const assets = assetsInput || getSchoolPrintAssetsLocal();

  if (assets.letterheadHeaderImage) {
    return `
      <div class="official-kop-img-wrap">
        <img src="${escapeHtml(assets.letterheadHeaderImage)}" alt="Kop Surat ${escapeHtml(identity.schoolName)}" class="official-kop-img" />
      </div>
    `;
  }

  const metaParts: string[] = [];
  if (identity.accreditation) metaParts.push(identity.accreditation);
  if (identity.npsn) metaParts.push(`NPSN: ${identity.npsn}`);
  if (identity.nss) metaParts.push(`NSS: ${identity.nss}`);

  const addrParts: string[] = [];
  const fullAddr = [identity.schoolAddress, identity.schoolPostalCode].filter(Boolean).join(' ');
  if (fullAddr) addrParts.push(fullAddr);
  if (identity.schoolPhone) addrParts.push(`Telp: ${identity.schoolPhone}`);
  if (identity.schoolEmail) addrParts.push(`Email: ${identity.schoolEmail}`);
  if (identity.schoolWebsite) addrParts.push(`Web: ${identity.schoolWebsite}`);

  const logoHtml = identity.schoolLogo
    ? `<img src="${escapeHtml(identity.schoolLogo)}" alt="Logo ${escapeHtml(identity.schoolName)}" class="official-kop-logo" />`
    : '';

  return `
    <div class="official-kop-wrap">
      <div class="official-kop-grid">
        ${logoHtml}
        <div class="official-kop-text">
          ${identity.foundationName ? `<div class="official-kop-yayasan">${escapeHtml(identity.foundationName)}</div>` : ''}
          <div class="official-kop-school">${escapeHtml(identity.schoolName)}</div>
          ${metaParts.length > 0 ? `<div class="official-kop-meta">${metaParts.map(escapeHtml).join(' &middot; ')}</div>` : ''}
          ${addrParts.length > 0 ? `<div class="official-kop-addr">${addrParts.map(escapeHtml).join(' &middot; ')}</div>` : ''}
        </div>
      </div>
    </div>
  `;
}

export interface OfficialSignatureBlockOptions {
  leftRoleTitle?: string;
  leftName?: string;
  leftNip?: string;
  leftPrefix?: string;
  dateStr?: string;
  rightRoleTitle?: string;
}

/**
 * Generates responsive official Signature + Stamp block HTML.
 * Automatically places dynamic City + Date, Principal Name + NIP, and optional overlapping Digital Signature + Stamp.
 */
export function buildOfficialSignatureBlockHtml(
  identityInput?: Partial<SchoolSchedule> | ResolvedSchoolIdentity | null,
  assetsInput?: SchoolPrintAssets | null,
  options: OfficialSignatureBlockOptions = {}
): string {
  const identity =
    identityInput && 'principalName' in identityInput && 'schoolCity' in identityInput && typeof identityInput.schoolName === 'string'
      ? (identityInput as ResolvedSchoolIdentity)
      : getResolvedSchoolIdentity(identityInput as Partial<SchoolSchedule> | null);
  const assets = assetsInput || getSchoolPrintAssetsLocal();

  const dateStr =
    options.dateStr ||
    new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });

  const showTtd = Boolean(assets.showDigitalSignature && assets.principalSignatureImage);
  const showStamp = Boolean(assets.showDigitalStamp && assets.schoolStampImage);

  const principalDisplayName = identity.principalName || '( ............................................ )';
  const principalNipLine = identity.principalNip
    ? `NIP. ${escapeHtml(identity.principalNip)}`
    : 'NIP. ....................................';

  const leftColHtml = options.leftRoleTitle
    ? `
      <div class="official-sign-col">
        <div>${escapeHtml(options.leftPrefix || 'Mengetahui,')}</div>
        <div><strong>${escapeHtml(options.leftRoleTitle)}</strong></div>
        <div class="official-sign-visual"></div>
        <div class="official-sign-name">${escapeHtml(options.leftName || '( ............................................ )')}</div>
        <div class="official-sign-nip">${options.leftNip ? `NIP. ${escapeHtml(options.leftNip)}` : 'NIP. ....................................'}</div>
      </div>
    `
    : '';

  const rightRole = options.rightRoleTitle || 'Kepala Sekolah';

  return `
    <div class="official-sign-grid">
      ${leftColHtml}
      <div class="official-sign-col ${!options.leftRoleTitle ? 'align-right-only' : ''}">
        <div>${escapeHtml(identity.schoolCity)}, ${escapeHtml(dateStr)}</div>
        <div><strong>${escapeHtml(rightRole)}</strong></div>
        <div class="official-sign-visual">
          ${showStamp ? `<img src="${escapeHtml(assets.schoolStampImage)}" alt="Stempel Sekolah" class="official-sign-stamp" />` : ''}
          ${showTtd ? `<img src="${escapeHtml(assets.principalSignatureImage)}" alt="TTD Kepala Sekolah" class="official-sign-ttd" />` : ''}
        </div>
        <div class="official-sign-name">${escapeHtml(principalDisplayName)}</div>
        <div class="official-sign-nip">${principalNipLine}</div>
      </div>
    </div>
  `;
}

/**
 * Generates responsive Kop Footer HTML (uploaded image or clean auto footer).
 */
export function buildOfficialFooterHtml(
  identityInput?: Partial<SchoolSchedule> | ResolvedSchoolIdentity | null,
  assetsInput?: SchoolPrintAssets | null
): string {
  const identity =
    identityInput && 'schoolName' in identityInput && 'academicYear' in identityInput && typeof identityInput.schoolName === 'string'
      ? (identityInput as ResolvedSchoolIdentity)
      : getResolvedSchoolIdentity(identityInput as Partial<SchoolSchedule> | null);
  const assets = assetsInput || getSchoolPrintAssetsLocal();

  if (assets.letterheadFooterImage) {
    return `
      <div class="official-footer-img-wrap">
        <img src="${escapeHtml(assets.letterheadFooterImage)}" alt="Footer ${escapeHtml(identity.schoolName)}" class="official-footer-img" />
      </div>
    `;
  }

  return `
    <div class="official-footer-wrap">
      <div class="official-footer-text">
        <span>Dokumen Resmi &mdash; ${escapeHtml(identity.schoolName)} (TA ${escapeHtml(identity.academicYear)} &middot; Semester ${escapeHtml(identity.academicSemester)})</span>
        <span>Dicetak: ${escapeHtml(new Date().toLocaleString('id-ID'))}</span>
      </div>
    </div>
  `;
}
