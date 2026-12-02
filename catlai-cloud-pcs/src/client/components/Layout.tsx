import React, { useState } from 'react';
import {
  Anchor,
  Layers,
  Building2,
  QrCode,
  BarChart3,
  TrendingUp,
  RotateCcw,
  CheckCircle2,
  AlertTriangle,
  GraduationCap,
  FileSpreadsheet,
} from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';

export type PageId =
  | 'overview'
  | 'pcs'
  | 'tas'
  | 'queue-lab'
  | 'evaluation'
  | 'roadmap-qa';

export interface NavTabItem {
  id: PageId;
  stepNum: string;
  labelEn: string;
  labelVi: string;
  subEn: string;
  subVi: string;
  group: 'ops' | 'lab';
  icon: React.ComponentType<{ className?: string }>;
}

export const NAV_TABS: NavTabItem[] = [
  {
    id: 'overview',
    stepNum: '01',
    labelEn: 'Overview',
    labelVi: 'Tổng quan',
    subEn: 'Context & Architecture',
    subVi: 'Bối cảnh & Kiến trúc',
    group: 'ops',
    icon: Layers,
  },
  {
    id: 'pcs',
    stepNum: '02',
    labelEn: 'PCS Portal',
    labelVi: 'Cổng PCS',
    subEn: 'Multi-Tenant Workspace',
    subVi: 'Vận hành Đa vai trò',
    group: 'ops',
    icon: Building2,
  },
  {
    id: 'tas',
    stepNum: '03',
    labelEn: 'TAS & Gate',
    labelVi: 'Đặt lịch & Cổng',
    subEn: '16 Slots & QR Scanner',
    subVi: '16 Slot & Quét QR',
    group: 'ops',
    icon: QrCode,
  },
  {
    id: 'queue-lab',
    stepNum: '04',
    labelEn: 'Simulation',
    labelVi: 'Mô phỏng KPI',
    subEn: '200-Day Queue Lab',
    subVi: 'Hàng đợi & 5 KPI',
    group: 'lab',
    icon: BarChart3,
  },
  {
    id: 'evaluation',
    stepNum: '05',
    labelEn: 'Cost–Benefit',
    labelVi: 'Chi phí – Lợi ích',
    subEn: '10-Yr CBA & Trends',
    subVi: 'CBA 10 năm & Xu hướng',
    group: 'lab',
    icon: TrendingUp,
  },
  {
    id: 'roadmap-qa',
    stepNum: '06',
    labelEn: 'Roadmap & Q&A',
    labelVi: 'Lộ trình & Hỏi đáp',
    subEn: '36-Mo Plan & Viva',
    subVi: 'Kế hoạch & Vấn đáp',
    group: 'lab',
    icon: GraduationCap,
  },
];

interface LayoutProps {
  activeTab: PageId;
  onSelectTab: (tab: PageId) => void;
  onDemoReset?: () => void;
  children: React.ReactNode;
}

export const Layout: React.FC<LayoutProps> = ({
  activeTab,
  onSelectTab,
  onDemoReset,
  children,
}) => {
  const { lang, setLang, t } = useLanguage();
  const [resetting, setResetting] = useState(false);
  const [resetFeedback, setResetFeedback] = useState<{
    ok: boolean;
    msgEn: string;
    msgVi: string;
  } | null>(null);

  const handleResetDemo = async () => {
    setResetting(true);
    setResetFeedback(null);
    try {
      const res = await fetch('/api/reset-demo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      setResetFeedback({
        ok: true,
        msgEn: 'Demo data restored to baseline.',
        msgVi: 'Đã khôi phục dữ liệu mẫu ban đầu.',
      });
      onDemoReset?.();
      window.dispatchEvent(new CustomEvent('catlai:demo-reset'));
    } catch {
      setResetFeedback({
        ok: false,
        msgEn: 'Reset API unavailable (using local state).',
        msgVi: 'API đặt lại chưa sẵn sàng (dùng trạng thái cục bộ).',
      });
      onDemoReset?.();
    } finally {
      setResetting(false);
      window.setTimeout(() => {
        setResetFeedback(null);
      }, 3500);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Clean Sticky Navigation Header */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200/90">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="h-16 flex items-center justify-between gap-4">
            {/* Brand */}
            <button
              type="button"
              onClick={() => onSelectTab('overview')}
              className="flex items-center gap-2.5 text-left cursor-pointer shrink-0 group"
            >
              <div className="w-8 h-8 rounded-lg bg-sky-600 group-hover:bg-sky-700 transition flex items-center justify-center text-white shadow-xs">
                <Anchor className="w-4 h-4" />
              </div>
              <div className="leading-tight">
                <div className="text-sm font-bold text-slate-900 tracking-tight">
                  Cat Lai PCS
                </div>
                <div className="text-[11px] text-slate-500 hidden sm:block">
                  {t('Cloud PCS & TAS', 'Cảng Đám mây & TAS')}
                </div>
              </div>
            </button>

            {/* Desktop Primary Navigation */}
            <nav
              aria-label="Main Navigation"
              className="hidden xl:flex items-center gap-1"
            >
              {NAV_TABS.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectTab(item.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium whitespace-nowrap transition cursor-pointer ${
                      isActive
                        ? 'bg-sky-50 text-sky-700 font-semibold'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80'
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        isActive ? 'text-sky-600' : 'text-slate-400'
                      }`}
                    />
                    <span>{t(item.labelEn, item.labelVi)}</span>
                  </button>
                );
              })}
            </nav>

            {/* Right Controls: Reset + EN/VI */}
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleResetDemo}
                disabled={resetting}
                title={t(
                  'Reset demo containers & slots to initial state',
                  'Khôi phục dữ liệu mẫu ban đầu'
                )}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 border border-slate-200 transition cursor-pointer disabled:opacity-50"
              >
                <RotateCcw
                  className={`w-3.5 h-3.5 text-slate-500 ${
                    resetting ? 'animate-spin' : ''
                  }`}
                />
                <span className="hidden sm:inline">
                  {t('Reset', 'Đặt lại')}
                </span>
              </button>

              <div
                role="group"
                aria-label="Language Switcher"
                className="inline-flex items-center rounded-lg bg-slate-100 p-0.5 border border-slate-200"
              >
                <button
                  type="button"
                  onClick={() => setLang('en')}
                  className={`px-2 py-1 rounded-md text-xs font-semibold transition cursor-pointer ${
                    lang === 'en'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  EN
                </button>
                <button
                  type="button"
                  onClick={() => setLang('vi')}
                  className={`px-2 py-1 rounded-md text-xs font-semibold transition cursor-pointer ${
                    lang === 'vi'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  VI
                </button>
              </div>
            </div>
          </div>

          {/* Mobile / Tablet Scrollable Navigation Strip */}
          <nav
            aria-label="Mobile Navigation"
            className="flex xl:hidden items-center gap-1 overflow-x-auto no-scrollbar pb-2.5 -mx-1 px-1"
          >
            {NAV_TABS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition cursor-pointer shrink-0 ${
                    isActive
                      ? 'bg-sky-50 text-sky-700 font-semibold border border-sky-200'
                      : 'text-slate-600 hover:bg-slate-100 border border-transparent'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{t(item.labelEn, item.labelVi)}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Toast Notification */}
        {resetFeedback && (
          <div className="border-t border-slate-100 bg-white">
            <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-2">
              <div
                className={`flex items-center gap-2 text-xs font-medium ${
                  resetFeedback.ok ? 'text-emerald-700' : 'text-amber-700'
                }`}
              >
                {resetFeedback.ok ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                )}
                <span>{t(resetFeedback.msgEn, resetFeedback.msgVi)}</span>
              </div>
            </div>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-7">
        {children}
      </main>

      {/* Minimal Footer */}
      <footer className="bg-white border-t border-slate-200/80 mt-12">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-slate-500">
          <div className="space-y-0.5">
            <div className="font-medium text-slate-700">
              {t(
                'INS3229 · Group 12 — Tan Cang – Cat Lai Cloud PCS & TAS',
                'INS3229 · Nhóm 12 — Hệ thống Cloud PCS & TAS Tân Cảng – Cát Lái'
              )}
            </div>
            <div>
              Trần Hà Anh (23070526) · Lưu Bảo Châu (23070252) · Tống Thị Thanh Tuyền (23070002) ·{' '}
              {t('Lecturer: Dr. Giap Van Tien', 'GVHD: TS. Giáp Văn Tiến')}
            </div>
          </div>

          <a
            href="/Group12_Final_Model.xlsx"
            download="Group12_Final_Model.xlsx"
            className="inline-flex items-center gap-1.5 text-sky-700 hover:text-sky-800 font-medium shrink-0"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>{t('Download Excel Model', 'Tải Bảng tính Excel')}</span>
          </a>
        </div>
      </footer>
    </div>
  );
};

export default Layout;
