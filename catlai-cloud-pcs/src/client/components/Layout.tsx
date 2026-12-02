import React, { useState } from 'react';
import {
  Anchor,
  Layers,
  Building2,
  QrCode,
  BarChart3,
  TrendingUp,
  MapPin,
  RotateCcw,
  Cloud,
  CheckCircle2,
  AlertTriangle,
  Globe,
  ShieldCheck,
  GraduationCap,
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
    labelVi: 'Tổng quan & Kiến trúc',
    subEn: 'Table 3, Flows & 5-Layer PCS',
    subVi: 'Bảng 3, Kênh & 5 Tầng Cloud',
    group: 'ops',
    icon: Layers,
  },
  {
    id: 'pcs',
    stepNum: '02',
    labelEn: 'PCS Workspace',
    labelVi: 'Cổng Cloud PCS',
    subEn: 'Multi-Tenant & ISO 6346',
    subVi: 'Đa vai trò & Chuẩn ISO 6346',
    group: 'ops',
    icon: Building2,
  },
  {
    id: 'tas',
    stepNum: '03',
    labelEn: 'TAS & Smart Gate',
    labelVi: 'Đặt lịch TAS & Cổng QR',
    subEn: '16 Slots (q=153) & Gate C',
    subVi: '16 Slot (q=153) & Cổng C',
    group: 'ops',
    icon: QrCode,
  },
  {
    id: 'queue-lab',
    stepNum: '04',
    labelEn: 'Queue & KPI Lab',
    labelVi: 'Mô phỏng Hàng đợi & KPI',
    subEn: '200-Day DES (S0–S3) & 5 KPIs',
    subVi: 'DES 200 ngày (S0–S3) & 5 KPI',
    group: 'lab',
    icon: BarChart3,
  },
  {
    id: 'evaluation',
    stepNum: '05',
    labelEn: 'Cost-Benefit & Trends',
    labelVi: 'Chi phí - Lợi ích & Xu hướng',
    subEn: '10-Yr CBA, Table 29 & 2027–31',
    subVi: 'CBA 10 năm, Bảng 29 & Xu hướng',
    group: 'lab',
    icon: TrendingUp,
  },
  {
    id: 'roadmap-qa',
    stepNum: '06',
    labelEn: 'Roadmap & Q&A Drill',
    labelVi: 'Lộ trình & Luyện Vấn đáp',
    subEn: 'M0–M36, R1–R10 & Viva Prep',
    subVi: 'M0–M36, 10 Rủi ro & Vấn đáp',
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
        msgEn: 'Cat Lai D1 & Durable Object state reset to baseline.',
        msgVi: 'Đã khôi phục dữ liệu mẫu Cát Lái (D1 & Durable Object).',
      });
      onDemoReset?.();
      window.dispatchEvent(new CustomEvent('catlai:demo-reset'));
    } catch {
      setResetFeedback({
        ok: false,
        msgEn: 'Reset API unavailable (using local state).',
        msgVi: 'API đặt lại chưa sẵn sàng (đang dùng trạng thái cục bộ).',
      });
      onDemoReset?.();
    } finally {
      setResetting(false);
      window.setTimeout(() => {
        setResetFeedback(null);
      }, 4000);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-100 text-slate-900">
      {/* Top Control Tower Masthead */}
      <header className="bg-tower-grid text-white border-b border-slate-800 shadow-lg">
        {/* Upper Utility Strip: Course, Authorship, Reset & Bilingual Switch */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2.5 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-sky-500/15 text-sky-300 border border-sky-400/30 font-semibold tracking-wide">
              <Cloud className="w-3.5 h-3.5 text-sky-400" />
              {t('INS3229 · Cloud Computing (L08–L09)', 'INS3229 · Điện toán Đám mây (L08–L09)')}
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-400/30 font-medium">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse-soft" />
              {t(
                'Tan Cang – Cat Lai (SNP) · Gate C Cluster',
                'Tân Cảng – Cát Lái (SNP) · Cụm Cổng C'
              )}
            </span>
            <span className="hidden xl:inline-flex items-center gap-1 text-slate-400 pl-1">
              <ShieldCheck className="w-3.5 h-3.5 text-cyan-400" />
              {t(
                'Scope: Cloud PCS + TAS vs. Bilateral EDI/Email',
                'Phạm vi: Cloud PCS + TAS đối chứng EDI song phương/Email'
              )}
            </span>
          </div>

          {/* Group 12 Authorship + Actions */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="hidden md:flex items-center gap-1.5 bg-slate-900/80 border border-slate-700/80 rounded-lg px-2.5 py-1 text-[11px] text-slate-300">
              <span className="font-semibold text-amber-300">
                {t('Group 12:', 'Nhóm 12:')}
              </span>
              <span>Trần Hà Anh <code className="text-sky-300">23070526</code></span>
              <span className="text-slate-600">·</span>
              <span>Lưu Bảo Châu <code className="text-sky-300">23070252</code></span>
              <span className="text-slate-600">·</span>
              <span>Tống Thị Thanh Tuyền <code className="text-sky-300">23070002</code></span>
            </div>

            <button
              type="button"
              onClick={handleResetDemo}
              disabled={resetting}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 active:bg-slate-800 text-slate-200 border border-slate-700 transition cursor-pointer disabled:opacity-50 font-medium"
              title={t(
                'Reset D1 & Durable Object state to initial Cat Lai dataset',
                'Khôi phục dữ liệu mẫu Cát Lái ban đầu trên D1 & Durable Object'
              )}
            >
              <RotateCcw className={`w-3.5 h-3.5 text-amber-400 ${resetting ? 'animate-spin' : ''}`} />
              <span>{t('Reset Demo Data', 'Đặt lại Dữ liệu Mẫu')}</span>
            </button>

            {/* Prominent Bilingual EN | VI Toggle */}
            <div
              role="group"
              aria-label="Language Switcher"
              className="inline-flex items-center rounded-lg bg-slate-950 p-0.5 border border-sky-500/40 shadow-inner"
            >
              <Globe className="w-3.5 h-3.5 text-sky-400 ml-2 mr-1" />
              <button
                type="button"
                onClick={() => setLang('en')}
                className={`px-2.5 py-1 rounded-md text-xs font-bold tracking-wide transition cursor-pointer ${
                  lang === 'en'
                    ? 'bg-sky-500 text-white shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => setLang('vi')}
                className={`px-2.5 py-1 rounded-md text-xs font-bold tracking-wide transition cursor-pointer ${
                  lang === 'vi'
                    ? 'bg-sky-500 text-white shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                VI
              </button>
            </div>
          </div>
        </div>

        {/* Main Brand Banner */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-sky-500 to-cyan-600 flex items-center justify-center shadow-lg shadow-sky-950/50 border border-sky-300/30 shrink-0">
              <Anchor className="w-6 h-6 text-white" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg sm:text-xl font-bold tracking-tight text-white">
                  {t(
                    'Cat Lai Cloud PCS & Truck Appointment Control Tower',
                    'Hệ thống Cộng đồng Cảng Đám mây (Cloud PCS) & Điều phối Xe Cát Lái'
                  )}
                </h1>
                <span className="px-2 py-0.5 text-[11px] font-mono font-semibold uppercase rounded bg-cyan-500/20 text-cyan-300 border border-cyan-400/30">
                  Multi-Tenant SaaS
                </span>
              </div>
              <p className="text-xs sm:text-sm text-slate-300 mt-0.5">
                {t(
                  'A Cloud Port Community System for Container Shipping Information at Tan Cang – Cat Lai (Ho Chi Minh City) · Lecturer: Dr. Giap Van Tien',
                  'Giải pháp Chia sẻ Thông tin Vận tải Container trên Đám mây tại Tân Cảng – Cát Lái (TP.HCM) · Giảng viên: TS. Giáp Văn Tiến'
                )}
              </p>
              {/* Compact authorship bar for mobile */}
              <div className="flex md:hidden flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-400 mt-1.5">
                <span className="text-amber-300 font-semibold">{t('Group 12:', 'Nhóm 12:')}</span>
                <span>Trần Hà Anh (23070526)</span>
                <span>·</span>
                <span>Lưu Bảo Châu (23070252)</span>
                <span>·</span>
                <span>Tống Thị Thanh Tuyền (23070002)</span>
              </div>
            </div>
          </div>

          {/* Key Baseline vs Cloud Target Telemetry Strip */}
          <div className="grid grid-cols-3 gap-2 sm:gap-3 shrink-0">
            <div className="bg-slate-900/90 border border-slate-700/80 rounded-lg px-3 py-1.5">
              <div className="text-[10px] uppercase tracking-wider text-slate-400">
                {t('Modelled Cluster', 'Cụm Cổng Mô hình')}
              </div>
              <div className="text-sm font-bold font-mono text-white">
                1,570 <span className="text-xs font-normal text-slate-400">{t('trucks/d', 'xe/ngày')}</span>
              </div>
            </div>
            <div className="bg-slate-900/90 border border-slate-700/80 rounded-lg px-3 py-1.5">
              <div className="text-[10px] uppercase tracking-wider text-slate-400">
                {t('Gate Capacity (L=6)', 'Năng lực Cổng (L=6)')}
              </div>
              <div className="text-sm font-bold font-mono text-emerald-400">
                120→180 <span className="text-xs font-normal text-slate-400">{t('/hr', 'xe/giờ')}</span>
              </div>
            </div>
            <div className="bg-slate-900/90 border border-slate-700/80 rounded-lg px-3 py-1.5">
              <div className="text-[10px] uppercase tracking-wider text-slate-400">
                {t('Hybrid Cloud Architecture', 'Kiến trúc Hybrid Cloud')}
              </div>
              <div className="text-xs font-semibold text-sky-300 leading-tight mt-0.5">
                VN 2-Zone + DR + Edge Cache
              </div>
            </div>
          </div>
        </div>

        {/* Reset Notification Toast Banner */}
        {resetFeedback && (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-2">
            <div
              className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium border ${
                resetFeedback.ok
                  ? 'bg-emerald-950/80 border-emerald-500/40 text-emerald-200'
                  : 'bg-amber-950/80 border-amber-500/40 text-amber-200'
              }`}
            >
              {resetFeedback.ok ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
              )}
              <span>{t(resetFeedback.msgEn, resetFeedback.msgVi)}</span>
            </div>
          </div>
        )}

        {/* 6-Page Navigation Tabs */}
        <nav
          aria-label="Main Navigation"
          className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-1"
        >
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-1.5 pb-2.5">
            {NAV_TABS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  className={`group text-left rounded-lg px-3 py-2 transition border cursor-pointer flex items-start gap-2.5 ${
                    isActive
                      ? 'bg-sky-600/25 border-sky-400 text-white shadow-md shadow-sky-950/40'
                      : 'bg-slate-900/60 border-slate-800 text-slate-300 hover:bg-slate-800/80 hover:border-slate-700 hover:text-white'
                  }`}
                >
                  <div
                    className={`mt-0.5 p-1.5 rounded-md shrink-0 ${
                      isActive
                        ? 'bg-sky-500 text-white'
                        : item.group === 'ops'
                        ? 'bg-slate-800 text-cyan-400 group-hover:bg-slate-700'
                        : 'bg-slate-800 text-amber-400 group-hover:bg-slate-700'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] font-mono font-bold text-slate-400">
                        {item.stepNum}
                      </span>
                      <span className="text-xs font-bold truncate">
                        {t(item.labelEn, item.labelVi)}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400 truncate mt-0.5">
                      {t(item.subEn, item.subVi)}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </nav>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {children}
      </main>

      {/* Maritime Control Tower Footer */}
      <footer className="bg-slate-900 text-slate-400 border-t border-slate-800 mt-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 text-xs">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-slate-200 font-semibold">
              <MapPin className="w-3.5 h-3.5 text-sky-400" />
              <span>
                {t(
                  'International School – Vietnam National University, Hanoi (VNU-IS) · INS3229 Final Project',
                  'Trường Quốc tế – Đại học Quốc gia Hà Nội (VNU-IS) · Đồ án Cuối kỳ INS3229'
                )}
              </span>
            </div>
            <p className="text-slate-400">
              {t(
                'Group 12: Trần Hà Anh (23070526) · Lưu Bảo Châu (23070252) · Tống Thị Thanh Tuyền (23070002) — Reference Port: Tan Cang – Cat Lai (SNP).',
                'Nhóm 12: Trần Hà Anh (23070526) · Lưu Bảo Châu (23070252) · Tống Thị Thanh Tuyền (23070002) — Cảng tham chiếu: Tân Cảng – Cát Lái (SNP).'
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-1 rounded bg-slate-800 border border-slate-700 text-slate-300 font-mono text-[11px]">
              Cloudflare Workers · D1 · Durable Objects · Queues
            </span>
            <span className="px-2.5 py-1 rounded bg-slate-800 border border-slate-700 text-slate-300 font-mono text-[11px]">
              SimPy · draw.io · ISO 6346
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default Layout;
