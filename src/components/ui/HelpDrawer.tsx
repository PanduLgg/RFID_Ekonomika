import React, { useEffect, useId, useMemo, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  HelpCircle,
  Lightbulb,
  Search,
  Smartphone,
  UserCheck,
  X
} from 'lucide-react';
import {
  getFilteredFaqItems,
  getHelpForTab,
  getRoleHelpGuide
} from '../../data/inAppHelp';
import { isTopOverlay, popOverlay, pushOverlay } from '../../lib/overlayStack';

export interface HelpDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  activeTab: string;
  userRole?: string;
}

type HelpDrawerTab = 'page' | 'role' | 'faq';

export const HelpDrawer: React.FC<HelpDrawerProps> = ({
  isOpen,
  onClose,
  activeTab,
  userRole
}) => {
  const overlayId = useId();
  const [drawerTab, setDrawerTab] = useState<HelpDrawerTab>('page');
  const [faqQuery, setFaqQuery] = useState<string>('');

  const tabGuide = useMemo(() => getHelpForTab(activeTab), [activeTab]);
  const roleGuide = useMemo(() => getRoleHelpGuide(userRole), [userRole]);
  const faqItems = useMemo(
    () => getFilteredFaqItems(userRole, faqQuery),
    [userRole, faqQuery]
  );

  // Reset back to current page guide whenever user opens the drawer
  useEffect(() => {
    if (isOpen) {
      setDrawerTab('page');
      setFaqQuery('');
    }
  }, [isOpen, activeTab]);

  // Register overlay in global LIFO stack so Escape & Kiosk RFID listener behave safely
  useEffect(() => {
    if (!isOpen) return;
    pushOverlay(overlayId);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isTopOverlay(overlayId)) {
        e.preventDefault();
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      popOverlay(overlayId);
    };
  }, [isOpen, overlayId, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/50 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Pusat Bantuan Aplikasi"
    >
      <aside
        className="w-full max-w-md h-full bg-white dark:bg-[#151F32] border-l border-slate-200 dark:border-slate-700/80 shadow-2xl flex flex-col animate-view-fade"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-blue-50 dark:bg-blue-500/15 border border-blue-200/80 dark:border-blue-500/25 flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0">
              <HelpCircle className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                Panduan &amp; Bantuan
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                Role: {roleGuide.roleLabel}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="h-8 w-8 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer shrink-0"
            aria-label="Tutup Bantuan"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tab Switcher */}
        <div className="px-5 pt-3 pb-2 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-900/80 border border-slate-200/70 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setDrawerTab('page')}
              className={`h-8 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                drawerTab === 'page'
                  ? 'bg-white dark:bg-slate-800 text-blue-600 dark:text-blue-400 shadow-2xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5 shrink-0" />
              <span>Halaman Ini</span>
            </button>
            <button
              type="button"
              onClick={() => setDrawerTab('role')}
              className={`h-8 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                drawerTab === 'role'
                  ? 'bg-white dark:bg-slate-800 text-blue-600 dark:text-blue-400 shadow-2xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <UserCheck className="w-3.5 h-3.5 shrink-0" />
              <span>Role Saya</span>
            </button>
            <button
              type="button"
              onClick={() => setDrawerTab('faq')}
              className={`h-8 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                drawerTab === 'faq'
                  ? 'bg-white dark:bg-slate-800 text-blue-600 dark:text-blue-400 shadow-2xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Search className="w-3.5 h-3.5 shrink-0" />
              <span>FAQ Cepat</span>
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4 slim-scrollbar">
          {drawerTab === 'page' && (
            <>
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 space-y-1.5">
                <span className="inline-block px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 text-[11px] font-semibold">
                  {tabGuide.category}
                </span>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  {tabGuide.title}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {tabGuide.summary}
                </p>
              </div>

              {tabGuide.subMenus && tabGuide.subMenus.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Sub-Menu / Bagian di Halaman Ini
                  </h4>
                  <div className="flex flex-wrap gap-1.5">
                    {tabGuide.subMenus.map((sub) => (
                      <span
                        key={sub}
                        className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200"
                      >
                        {sub}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-2.5">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Langkah Penggunaan
                </h4>
                <ol className="space-y-2">
                  {tabGuide.steps.map((step, idx) => (
                    <li
                      key={idx}
                      className="p-3 rounded-xl bg-white dark:bg-slate-900/40 border border-slate-200/80 dark:border-slate-800 flex items-start gap-2.5"
                    >
                      <span className="w-5 h-5 rounded-full bg-blue-600 text-white text-[11px] font-mono font-bold flex items-center justify-center shrink-0 mt-0.5">
                        {idx + 1}
                      </span>
                      <span className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                        {step}
                      </span>
                    </li>
                  ))}
                </ol>
              </div>

              {tabGuide.tips && tabGuide.tips.length > 0 && (
                <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200/80 dark:border-amber-500/25 space-y-1.5">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-amber-800 dark:text-amber-300">
                    <Lightbulb className="w-3.5 h-3.5 shrink-0" />
                    <span>Catatan Penting</span>
                  </div>
                  {tabGuide.tips.map((tip, idx) => (
                    <p key={idx} className="text-xs text-amber-900/90 dark:text-amber-200/90 leading-relaxed">
                      {tip}
                    </p>
                  ))}
                </div>
              )}
            </>
          )}

          {drawerTab === 'role' && (
            <>
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 space-y-1.5">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Panduan Role {roleGuide.roleLabel}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {roleGuide.summary}
                </p>
              </div>

              <div className="space-y-2.5">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Alur Kerja Rutin
                </h4>
                <div className="space-y-2">
                  {roleGuide.dailyFlow.map((item) => (
                    <div
                      key={item.phase}
                      className="p-3 rounded-xl bg-white dark:bg-slate-900/40 border border-slate-200/80 dark:border-slate-800 space-y-1"
                    >
                      <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        <span>{item.phase}</span>
                      </div>
                      <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                        {item.detail}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-blue-50 dark:bg-blue-500/10 border border-blue-200/80 dark:border-blue-500/25 space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs font-bold text-blue-800 dark:text-blue-300">
                  <Smartphone className="w-3.5 h-3.5 shrink-0" />
                  <span>Akses via HP (Mode Mobile)</span>
                </div>
                <p className="text-xs text-blue-900/90 dark:text-blue-200/90 leading-relaxed">
                  {roleGuide.mobileNote}
                </p>
              </div>
            </>
          )}

          {drawerTab === 'faq' && (
            <>
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={faqQuery}
                  onChange={(e) => setFaqQuery(e.target.value)}
                  placeholder="Cari kendala (contoh: offline, RFID, sesi)..."
                  className="ui-input w-full pl-9 pr-3 text-xs"
                />
              </div>

              {faqItems.length === 0 ? (
                <div className="p-6 text-center rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-xs text-slate-500 dark:text-slate-400">
                  Tidak ada FAQ yang cocok dengan kata kunci &quot;{faqQuery}&quot;.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {faqItems.map((item) => (
                    <div
                      key={item.id}
                      className="p-3.5 rounded-xl bg-white dark:bg-slate-900/40 border border-slate-200/80 dark:border-slate-800 space-y-1.5"
                    >
                      <h4 className="text-xs font-bold text-slate-900 dark:text-white leading-snug">
                        {item.question}
                      </h4>
                      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                        {item.answer}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/60 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
          <span>Tekan Esc untuk menutup</span>
          <span className="font-semibold text-slate-600 dark:text-slate-300">
            In-App Help
          </span>
        </div>
      </aside>
    </div>
  );
};
