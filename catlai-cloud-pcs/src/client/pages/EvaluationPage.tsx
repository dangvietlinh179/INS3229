import React, { useState, useMemo } from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ReferenceLine,
  BarChart,
  Bar,
} from 'recharts';
import {
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  FileSpreadsheet,
  ArrowRight,
} from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import FormulaCard from '../components/FormulaCard';
import {
  PageHeader,
  SubTabs,
  KpiStatCard,
  CollapsibleSection,
} from '../components/UiPrimitives';
import {
  FINAL_SENSITIVITY_TABLES,
  evaluateFinalCba,
  type FinalCbaInputs,
} from '../../shared/baselineData';
import { computeChannelCounts } from '../../shared/queueModel';

type CurrencyDisplay = 'vnd' | 'usd';
type EvalTab = 'cba' | 'compare' | 'trends';

export default function EvaluationPage(): React.ReactElement {
  const { t } = useLanguage();

  const [activeTab, setActiveTab] = useState<EvalTab>('cba');
  const [currency, setCurrency] = useState<CurrencyDisplay>('vnd');
  const [showWorkPackages, setShowWorkPackages] = useState<boolean>(false);
  const [orgCountN, setOrgCountN] = useState<number>(20);
  const [overrides, setOverrides] = useState<Partial<FinalCbaInputs>>({});

  const cba = useMemo(() => evaluateFinalCba(overrides), [overrides]);
  const channelStats = useMemo(() => computeChannelCounts(orgCountN), [orgCountN]);

  const fmtBn = (bnVnd: number, decimals = 1): string => {
    if (currency === 'usd') {
      const mUsd = (bnVnd * 1000) / cba.inputs.usdSellingRateVnd;
      return `$${mUsd.toLocaleString('en-US', {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      })}M`;
    }
    return `${bnVnd.toLocaleString('en-US', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    })} ${t('bn ₫', 'tỷ ₫')}`;
  };

  const fig12Data = useMemo(() => {
    const scale = currency === 'usd' ? 1000 / cba.inputs.usdSellingRateVnd : 1;
    return cba.years.map((y) => ({
      year: `Y${y.year}`,
      Optimistic: Number((y.cumOptimisticBn * scale).toFixed(1)),
      Base: Number((y.cumBaseBn * scale).toFixed(1)),
      Pessimistic: Number((y.cumPessimisticBn * scale).toFixed(1)),
    }));
  }, [cba.years, currency, cba.inputs.usdSellingRateVnd]);

  const benefitSplitData = useMemo(() => {
    const scale = currency === 'usd' ? 1000 / cba.inputs.usdSellingRateVnd : 1;
    return [
      {
        name: t('Driver Time (ΔTTT 24.2m)', 'Giờ tài xế (ΔTTT 24,2p)'),
        value: Number((cba.cases.base.driverBenefitAnnualBn * scale).toFixed(1)),
      },
      {
        name: t('Idling Diesel (ΔTidle 23.2m)', 'Dầu chạy chờ (23,2p)'),
        value: Number((cba.cases.base.dieselBenefitAnnualBn * scale).toFixed(1)),
      },
      {
        name: t('Clerical & Paper', 'Chứng từ & giấy'),
        value: Number((cba.cases.base.clericalBenefitAnnualBn * scale).toFixed(1)),
      },
    ];
  }, [cba.cases.base, currency, cba.inputs.usdSellingRateVnd, t]);

  const table29Rows = [
    {
      critEn: 'Connections for n parties',
      critVi: 'Số kênh kết nối (n bên)',
      ediEn: `n(n−1)/2 (${channelStats.bilateral.toLocaleString()} at n=${orgCountN})`,
      ediVi: `n(n−1)/2 (${channelStats.bilateral.toLocaleString()} ở n=${orgCountN})`,
      pcsEn: `n (${channelStats.platform.toLocaleString()} at n=${orgCountN})`,
      pcsVi: `n (${channelStats.platform.toLocaleString()} ở n=${orgCountN})`,
      better: 'PCS',
    },
    {
      critEn: 'Adding a new partner',
      critVi: 'Thêm đối tác mới',
      ediEn: 'Custom mapping per pair; email re-keyed by hand',
      ediVi: 'Ánh xạ riêng từng cặp; email phải gõ lại',
      pcsEn: 'Single gateway onboarding; free web access for SMEs',
      pcsVi: 'Tích hợp 1 lần; Web miễn phí cho doanh nghiệp nhỏ',
      better: 'PCS',
    },
    {
      critEn: 'Data quality (FTR)',
      critVi: 'Chất lượng dữ liệu (FTR)',
      ediEn: '4 manual entries · 92.0% FTR',
      ediVi: 'Nhập tay 4 lần · FTR 92,0%',
      pcsEn: 'Single entry + ISO 6346 · 98.3% FTR',
      pcsVi: 'Nhập 1 lần + ISO 6346 · FTR 98,3%',
      better: 'PCS',
    },
    {
      critEn: 'Status update speed',
      critVi: 'Tốc độ cập nhật',
      ediEn: 'Hourly/shift batches or manual email reads',
      ediVi: 'Theo lô hàng giờ/ca hoặc chờ mở email',
      pcsEn: 'Real-time webhook push in seconds',
      pcsVi: 'Đẩy sự kiện Webhook chỉ trong vài giây',
      better: 'PCS',
    },
    {
      critEn: 'Small firms & truckers',
      critVi: 'Tiếp cận nhà xe nhỏ',
      ediEn: 'Phone & Zalo only; excluded from EDI',
      ediVi: 'Chỉ dùng ĐT & Zalo; không nối được EDI',
      pcsEn: 'Free Vietnamese web/app; 0 VND booking fee',
      pcsVi: 'Web/App Tiếng Việt miễn phí; 0đ đặt slot',
      better: 'PCS',
    },
    {
      critEn: 'Gate queue control',
      critVi: 'Kiểm soát hàng đợi cổng',
      ediEn: 'None · W̄ = 23.5m · Qmax = 121 trucks',
      ediVi: 'Không có · W̄ = 23,5p · Qmax = 121 xe',
      pcsEn: '153/h slots + QR · W̄ = 0.3m · Qmax = 4.5',
      pcsVi: 'Slot 153/h + QR · W̄ = 0,3p · Qmax = 4,5',
      better: 'PCS',
    },
    {
      critEn: 'Annual document cost',
      critVi: 'Chi phí chứng từ/năm',
      ediEn: `${cba.annualDocCostEdiBnVnd.toFixed(1)} bn VND / yr`,
      ediVi: `${cba.annualDocCostEdiBnVnd.toFixed(1)} tỷ VNĐ / năm`,
      pcsEn: `${cba.annualDocCostToBeInclPlatformBnVnd.toFixed(1)} bn VND / yr (incl. platform)`,
      pcsVi: `${cba.annualDocCostToBeInclPlatformBnVnd.toFixed(1)} tỷ VNĐ / năm (gồm phí nền tảng)`,
      better: 'PCS',
    },
    {
      critEn: 'Up-front CAPEX',
      critVi: 'Vốn đầu tư ban đầu',
      ediEn: 'Near zero new investment',
      ediVi: 'Gần như bằng 0 (dùng kênh có sẵn)',
      pcsEn: `${cba.costs.base.capexBn.toFixed(1)} bn VND base CAPEX`,
      pcsVi: `${cba.costs.base.capexBn.toFixed(1)} tỷ VNĐ (cơ sở)`,
      better: 'EDI',
    },
    {
      critEn: 'Single point of failure',
      critVi: 'Điểm lỗi tập trung',
      ediEn: 'None — links fail independently',
      ediVi: 'Không có — mỗi cặp độc lập',
      pcsEn: 'Central hub (mitigated via 2 zones + DR + 4h cache)',
      pcsVi: 'Tập trung (giảm thiểu bằng 2 vùng + DR + đệm 4h)',
      better: 'EDI',
    },
    {
      critEn: 'Control & vendor lock-in',
      critVi: 'Quyền tự chủ & lock-in',
      ediEn: 'Full bilateral control; open EDIFACT',
      ediVi: 'Tự chủ song phương; chuẩn EDIFACT mở',
      pcsEn: 'Needs neutral governance & exit clauses',
      pcsVi: 'Cần quản trị trung lập & điều khoản rút dữ liệu',
      better: 'EDI',
    },
  ];

  const trends = [
    {
      titleEn: 'Electronic Bills of Lading (eBL)',
      titleVi: 'Vận đơn Điện tử (eBL)',
      factEn: '9 DCSA carriers target 50% eBL in 5 years and 100% by 2030.',
      factVi: '9 hãng tàu DCSA cam kết 50% eBL sau 5 năm và 100% vào 2030.',
      impactEn: 'Accept DCSA eBL payloads directly at e-D/O release.',
      impactVi: 'Tiếp nhận thẳng eBL chuẩn DCSA khi phát hành e-D/O.',
    },
    {
      titleEn: 'Mandatory Maritime Single Windows',
      titleVi: 'Một cửa Hàng hải Quốc gia (MSW)',
      factEn: 'IMO MSW mandatory globally since Jan 2024; next phase connects commercial PCS.',
      factVi: 'IMO bắt buộc MSW từ 01/2024; bước tới là liên thông với PCS cảng.',
      impactEn: 'Dedicated National Single Window API added in Phase 3.',
      impactVi: 'Tích hợp cổng API Một cửa Quốc gia ở Giai đoạn 3.',
    },
    {
      titleEn: 'In-Country Cloud & Privacy Law',
      titleVi: 'Cloud Nội địa & Luật Dữ liệu Cá nhân',
      factEn: 'AWS Hanoi Local Zone live (Jun 2026); PDP Law 91/2025 active Jan 2026.',
      factVi: 'AWS Hanoi Local Zone (06/2026) & Luật BVDLCN 91/2025 (01/2026).',
      impactEn: 'Primary database hosted inside Viet Nam with edge-only biometrics.',
      impactVi: 'Lưu trữ dữ liệu chính tại Việt Nam; xử lý sinh trắc tại biên.',
    },
    {
      titleEn: 'Global Port SaaS Shift (67%)',
      titleVi: 'Chuyển dịch sang Cảng SaaS (67%)',
      factEn: 'Port SaaS adoption projected to reach 67% within 5 years.',
      factVi: 'Tỷ lệ cảng biển dùng SaaS dự kiến đạt 67% trong 5 năm tới.',
      impactEn: 'SaaS lowers entry cost; lock-in mitigated via open standards.',
      impactVi: 'Thuê bao SaaS giảm vốn đầu tư; dùng chuẩn mở chống phụ thuộc.',
    },
    {
      titleEn: 'Dynamic Data-Driven Slot Quotas',
      titleVi: 'Hạn ngạch Đặt lịch Động',
      factEn: 'Modern TAS research shifts from static quotas to real-time telemetry quotas.',
      factVi: 'Xu hướng TAS chuyển từ hạn ngạch tĩnh sang cập nhật động theo bãi/cẩu.',
      impactEn: 'Adjust hourly quotas dynamically from live TOS & crane status.',
      impactVi: 'Cập nhật hạn ngạch giờ tự động từ dữ liệu bãi và năng lực cẩu.',
    },
    {
      titleEn: 'Vietnam Carbon Market (2029)',
      titleVi: 'Thị trường Các-bon Việt Nam (2029)',
      factEn: 'Pilot 2025–2028 and official launch 2029 (Decision 232/QD-TTg).',
      factVi: 'Thí điểm 2025–2028 và vận hành chính thức từ 2029 (QĐ 232/QĐ-TTg).',
      impactEn: '19,201 t CO₂/yr savings become auditable & monetisable.',
      impactVi: '19.201 tấn CO₂/năm giảm được trở thành giá trị kiểm kê được.',
    },
    {
      titleEn: 'Cybersecurity Law 2025 & Threats',
      titleVi: 'Luật An ninh mạng 2025',
      factEn: 'Law 116/2025 Art. 38(1) requires ≥ 15% security share for SOEs (SNP); DP World outage halted gates 3 days.',
      factVi: 'Luật 116/2025 Điều 38(1) yêu cầu ≥ 15% vốn an ninh cho DNNN (SNP); sự cố DP World đóng cổng 3 ngày.',
      impactEn: '15% security budget (prudent benchmark even if private-led), immutable backups & 4h offline gate cache.',
      impactVi: '15% ngân sách bảo mật (giữ làm chuẩn thận trọng kể cả tư nhân vận hành), sao lưu bất biến & đệm cổng 4h.',
    },
    {
      titleEn: 'HCMC Port Restructuring (2028)',
      titleVi: 'Đường Liên cảng & Quy hoạch TP.HCM',
      factEn: '60m Cat Lai–Phu Huu inter-port freight road completes end-2028.',
      factVi: 'Đường liên cảng Cát Lái – Phú Hữu rộng 60m hoàn thành cuối 2028.',
      impactEn: 'Multi-terminal tenancy scales smoothly to Phu Huu / Can Gio.',
      impactVi: 'Kiến trúc đa thuê bao sẵn sàng mở rộng sang Phú Hữu / Cần Giờ.',
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('Cost–Benefit & Strategic Outlook', 'Chi phí – Lợi ích & Chiến lược')}
        subtitle={t(
          '10-year financial analysis across 5.99M annual visits, comparison vs. Bilateral EDI/Email, and 2027–2031 trends.',
          'Phân tích tài chính 10 năm trên 5,99 triệu lượt xe/năm, đối sánh với EDI/Email và 8 xu hướng công nghệ 2027–2031.'
        )}
        actions={
          <>
            <div className="inline-flex rounded-lg bg-slate-100 p-0.5 border border-slate-200 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setCurrency('vnd')}
                className={`px-2.5 py-1 rounded-md transition cursor-pointer ${
                  currency === 'vnd' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
                }`}
              >
                VND
              </button>
              <button
                type="button"
                onClick={() => setCurrency('usd')}
                className={`px-2.5 py-1 rounded-md transition cursor-pointer ${
                  currency === 'usd' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
                }`}
              >
                USD
              </button>
            </div>
            <a
              href="/Group12_Final_Model.xlsx"
              download="Group12_Final_Model.xlsx"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>{t('CBA Excel', 'Excel CBA')}</span>
            </a>
          </>
        }
      />

      {/* 4 Clean Executive Metric Cards */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <KpiStatCard
          label={t('Base Case NPV (10 Yr)', 'NPV Cơ sở (10 Năm)')}
          value={fmtBn(cba.cases.base.npvBn, 0)}
          delta={`BCR ${cba.cases.base.bcr.toFixed(1)}×`}
          detail={t(
            `Year ${cba.cases.base.paybackYear ?? 1} payback · Table 29: ≈ 2,930 bn, ~30×`,
            `Hoàn vốn Năm ${cba.cases.base.paybackYear ?? 1} · Bảng 29: ≈ 2.930 tỷ, ~30×`
          )}
          highlight
        />
        <KpiStatCard
          label={t('Pessimistic NPV', 'NPV Bi quan')}
          value={fmtBn(cba.cases.pessimistic.npvBn, 0)}
          delta={`BCR ${cba.cases.pessimistic.bcr.toFixed(1)}×`}
          detail={t(`Payback: Year ${cba.cases.pessimistic.paybackYear ?? '>10'}`, `Hoàn vốn: Năm ${cba.cases.pessimistic.paybackYear ?? '>10'}`)}
        />
        <KpiStatCard
          label={t('Annual Cash Benefit', 'Lợi ích Hàng năm')}
          value={`${fmtBn(cba.cases.base.annualBenefitFullBn)}/yr`}
          delta={`${Math.round(cba.truckerBenefitShare * 100)}% ${t('truckers', 'nhà xe')}`}
          detail={`${Math.round(cba.cases.base.totalBenefitPerVisitVnd).toLocaleString()} ₫/${t('visit', 'lượt')}`}
        />
        <KpiStatCard
          label={t('Cost-Recovery Fee fp', 'Phí Thu hồi Vốn fp')}
          value={`${Math.round(cba.costs.base.feePerPcsTxVnd).toLocaleString()} ₫`}
          delta={`Δt* ${cba.breakEvenIdleMinPerVisit.toFixed(2)}m`}
          detail={t('vs Portbase 11,668 ₫', 'so với Portbase 11.668 ₫')}
        />
      </section>

      <SubTabs<EvalTab>
        activeId={activeTab}
        onChange={setActiveTab}
        tabs={[
          { id: 'cba', label: t('10-Year CBA & Simulator', 'Phân tích CBA 10 Năm') },
          { id: 'compare', label: t('PCS vs. EDI / Email', 'So sánh EDI / Email'), badge: '7–3' },
          { id: 'trends', label: t('2027–2031 Trends', 'Xu hướng 2027–2031'), badge: 8 },
        ]}
      />

      {/* TAB 1: 10-YEAR CBA */}
      {activeTab === 'cba' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left: Clean Editable Inputs */}
            <div className="lg:col-span-5 rounded-xl bg-white border border-slate-200/90 p-5 space-y-4">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                <h3 className="text-sm font-bold text-slate-900">
                  {t('Adjust Financial Inputs', 'Điều chỉnh Giả định Tài chính')}
                </h3>
                <button
                  type="button"
                  onClick={() => setOverrides({})}
                  className="inline-flex items-center gap-1 text-xs text-sky-700 hover:underline font-medium cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  {t('Reset', 'Mặc định')}
                </button>
              </div>

              <div className="space-y-3.5 text-xs">
                <label className="block">
                  <div className="flex justify-between font-medium text-slate-600 mb-1">
                    <span>{t('Cat Lai Daily Visits', 'Lượt xe Cát Lái/ngày')}</span>
                    <span className="font-mono font-semibold text-slate-900">
                      {cba.inputs.dailyVisitsTerminal.toLocaleString()}/d
                    </span>
                  </div>
                  <input
                    type="range"
                    min={10000}
                    max={22000}
                    step={200}
                    value={cba.inputs.dailyVisitsTerminal}
                    onChange={(e) => setOverrides((p) => ({ ...p, dailyVisitsTerminal: Number(e.target.value) }))}
                    className="w-full accent-sky-600"
                  />
                </label>

                <label className="block">
                  <div className="flex justify-between font-medium text-slate-600 mb-1">
                    <span>{t('Driver Monthly Wage', 'Lương tài xế / tháng')}</span>
                    <span className="font-mono font-semibold text-slate-900">
                      {(cba.inputs.driverWageBaseVndPerMonth / 1e6).toFixed(1)}M ₫
                    </span>
                  </div>
                  <input
                    type="range"
                    min={16000000}
                    max={35000000}
                    step={1000000}
                    value={cba.inputs.driverWageBaseVndPerMonth}
                    onChange={(e) =>
                      setOverrides((p) => ({ ...p, driverWageBaseVndPerMonth: Number(e.target.value) }))
                    }
                    className="w-full accent-sky-600"
                  />
                </label>

                <div className="grid grid-cols-2 gap-3">
                  <label className="block">
                    <div className="flex justify-between font-medium text-slate-600 mb-1">
                      <span>{t('Diesel (₫/L)', 'Giá dầu')}</span>
                      <span className="font-mono font-semibold text-slate-900">
                        {cba.inputs.dieselPriceVndPerL.toLocaleString()}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={18000}
                      max={34000}
                      step={500}
                      value={cba.inputs.dieselPriceVndPerL}
                      onChange={(e) => setOverrides((p) => ({ ...p, dieselPriceVndPerL: Number(e.target.value) }))}
                      className="w-full accent-emerald-600"
                    />
                  </label>
                  <label className="block">
                    <div className="flex justify-between font-medium text-slate-600 mb-1">
                      <span>{t('Discount r', 'Chiết khấu r')}</span>
                      <span className="font-mono font-semibold text-slate-900">
                        {(cba.inputs.discountRate * 100).toFixed(0)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.05}
                      max={0.18}
                      step={0.01}
                      value={cba.inputs.discountRate}
                      onChange={(e) => setOverrides((p) => ({ ...p, discountRate: Number(e.target.value) }))}
                      className="w-full accent-sky-600"
                    />
                  </label>
                  <label className="block">
                    <div className="flex justify-between font-medium text-slate-600 mb-1">
                      <span>{t('Year 1 Ramp', 'Năm 1')}</span>
                      <span className="font-mono font-semibold text-slate-900">
                        {Math.round(cba.inputs.rampYear1 * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.1}
                      max={1.0}
                      step={0.05}
                      value={cba.inputs.rampYear1}
                      onChange={(e) => setOverrides((p) => ({ ...p, rampYear1: Number(e.target.value) }))}
                      className="w-full accent-slate-600"
                    />
                  </label>
                  <label className="block">
                    <div className="flex justify-between font-medium text-slate-600 mb-1">
                      <span>{t('Year 2 Ramp', 'Năm 2')}</span>
                      <span className="font-mono font-semibold text-slate-900">
                        {Math.round(cba.inputs.rampYear2 * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.3}
                      max={1.0}
                      step={0.05}
                      value={cba.inputs.rampYear2}
                      onChange={(e) => setOverrides((p) => ({ ...p, rampYear2: Number(e.target.value) }))}
                      className="w-full accent-slate-600"
                    />
                  </label>
                </div>
              </div>

              {/* Clean Annual Benefit Split Summary */}
              <div className="rounded-lg bg-slate-50 border border-slate-200/80 p-3.5 space-y-1.5 text-xs">
                <div className="font-semibold text-slate-900 mb-1">
                  {t('Annual Base Benefit Breakdown', 'Cơ cấu Lợi ích Hàng năm')}
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>{t('Driver time saved', 'Giờ tài xế tiết kiệm')}</span>
                  <span className="font-mono font-semibold text-slate-900">
                    {fmtBn(cba.cases.base.driverBenefitAnnualBn)}/yr
                  </span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>{t('Idling diesel saved', 'Dầu diesel tiết kiệm')}</span>
                  <span className="font-mono font-semibold text-slate-900">
                    {fmtBn(cba.cases.base.dieselBenefitAnnualBn)}/yr
                  </span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>{t('Clerical & paper', 'Nhân công chứng từ & giấy')}</span>
                  <span className="font-mono font-semibold text-slate-900">
                    {fmtBn(cba.cases.base.clericalBenefitAnnualBn)}/yr
                  </span>
                </div>
                <div className="flex justify-between pt-1.5 border-t border-slate-200 text-[11px] text-slate-500">
                  <span>{t('CO₂ shadow value (not in NPV)', 'Giá trị bóng CO₂ (tách riêng)')}</span>
                  <span className="font-mono">
                    {cba.co2ShadowLowBnVnd.toFixed(1)}–{cba.co2ShadowHighBnVnd.toFixed(1)} bn ₫
                  </span>
                </div>
              </div>
            </div>

            {/* Right: 2 Clean Charts */}
            <div className="lg:col-span-7 space-y-5">
              <div className="rounded-xl bg-white border border-slate-200/90 p-5">
                <h3 className="text-sm font-bold text-slate-900">
                  {t('Cumulative Discounted Net Benefit (10 Years)', 'Lợi ích Ròng Chiết khấu Tích lũy (10 Năm)')}
                </h3>
                <p className="text-xs text-slate-500 mb-3">
                  {t(
                    `${Math.round(cba.inputs.rampYear1 * 100)}% ramp in Year 1, ${Math.round(cba.inputs.rampYear2 * 100)}% in Year 2, 100% from Year 3.`,
                    `Hấp thụ ${Math.round(cba.inputs.rampYear1 * 100)}% Năm 1, ${Math.round(cba.inputs.rampYear2 * 100)}% Năm 2 và 100% từ Năm 3.`
                  )}
                </p>
                <div className="h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={fig12Data} margin={{ top: 8, right: 12, left: -6, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="year" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip contentStyle={{ borderRadius: '8px', fontSize: '12px' }} />
                      <Legend wrapperStyle={{ fontSize: '12px' }} />
                      <ReferenceLine y={0} stroke="#94a3b8" />
                      <Line type="monotone" dataKey="Optimistic" name={t('Optimistic', 'Lạc quan')} stroke="#0284c7" strokeWidth={2} dot={{ r: 2.5 }} isAnimationActive={false} />
                      <Line type="monotone" dataKey="Base" name={t('Base Case', 'Cơ sở')} stroke="#059669" strokeWidth={2.5} dot={{ r: 3 }} isAnimationActive={false} />
                      <Line type="monotone" dataKey="Pessimistic" name={t('Pessimistic', 'Bi quan')} stroke="#d97706" strokeWidth={2} dot={{ r: 2.5 }} isAnimationActive={false} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="rounded-xl bg-white border border-slate-200/90 p-5">
                <h3 className="text-sm font-bold text-slate-900">
                  {t('Who Gains? 84% Goes to Trucking Firms', 'Phân bổ Lợi ích: 84% Thuộc về Nhà xe')}
                </h3>
                <p className="text-xs text-slate-500 mb-3">
                  {t(
                    'Because terminal & cloud bear CAPEX while truckers capture 84% of gains, public/SNP co-funding and a low fee (~2,937 ₫) are vital.',
                    'Cảng và nền tảng chịu vốn đầu tư còn nhà xe hưởng 84% lợi ích — nên cần đồng tài trợ và giữ phí thấp (~2.937 ₫).'
                  )}
                </p>
                <div className="h-40">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={benefitSplitData} layout="vertical" margin={{ top: 4, right: 16, left: 10, bottom: 4 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis type="number" tick={{ fontSize: 11 }} />
                      <YAxis dataKey="name" type="category" width={165} tick={{ fontSize: 11 }} />
                      <Tooltip contentStyle={{ borderRadius: '8px', fontSize: '12px' }} />
                      <Bar dataKey="value" fill="#10b981" radius={[0, 5, 5, 0]} isAnimationActive={false} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          </div>

          {/* Collapsible Cost Breakdown & Work Packages */}
          <CollapsibleSection
            title={t('Bottom-Up Cost Estimate & 11 Work Packages (300 PM)', 'Dự toán Chi phí Từ Dưới Lên & 11 Gói Công việc (300 PM)')}
            subtitle={t('Base CAPEX 32.5 bn VND · OPEX 10.5 bn VND/yr · Includes 15% cybersecurity share (Art. 38(1) SOE / benchmark).', 'CAPEX cơ sở 32,5 tỷ ₫ · OPEX 10,5 tỷ ₫/năm · Đã gồm 15% vốn an ninh mạng (Điều 38(1) DNNN / chuẩn tham chiếu).')}
            badge="Table 27"
          >
            <div className="space-y-4 pt-1">
              <div className="overflow-x-auto">
                <table className="w-full text-xs font-mono text-right border-collapse">
                  <thead>
                    <tr className="bg-slate-50 text-slate-600 border-b border-slate-200">
                      <th className="py-2 px-3 text-left font-sans">{t('Cost Item (bn VND)', 'Khoản mục (tỷ VNĐ)')}</th>
                      <th className="py-2 px-3">{t('Low', 'Thấp')}</th>
                      <th className="py-2 px-3 bg-emerald-50/50 text-emerald-900 font-bold">{t('Base', 'Cơ sở')}</th>
                      <th className="py-2 px-3">{t('High', 'Cao')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    <tr>
                      <td className="py-2 px-3 text-left font-sans text-slate-700">{t('Build & integration (180/300/500 PM)', 'Phát triển & tích hợp (180/300/500 PM)')}</td>
                      <td className="py-2 px-3">{cba.costs.low.buildLabourBn.toFixed(1)}</td>
                      <td className="py-2 px-3 bg-emerald-50/30 font-semibold">{cba.costs.base.buildLabourBn.toFixed(1)}</td>
                      <td className="py-2 px-3">{cba.costs.high.buildLabourBn.toFixed(1)}</td>
                    </tr>
                    <tr>
                      <td className="py-2 px-3 text-left font-sans text-slate-700">{t('Onboarding & training', 'Chuyển đổi & đào tạo')}</td>
                      <td className="py-2 px-3">{cba.costs.low.onboardingBn.toFixed(1)}</td>
                      <td className="py-2 px-3 bg-emerald-50/30 font-semibold">{cba.costs.base.onboardingBn.toFixed(1)}</td>
                      <td className="py-2 px-3">{cba.costs.high.onboardingBn.toFixed(1)}</td>
                    </tr>
                    <tr>
                      <td className="py-2 px-3 text-left font-sans text-slate-700">{t('Gate QR readers & edge cache', 'Đầu đọc QR & bộ đệm biên cổng')}</td>
                      <td className="py-2 px-3">{cba.costs.low.gateEquipmentBn.toFixed(1)}</td>
                      <td className="py-2 px-3 bg-emerald-50/30 font-semibold">{cba.costs.base.gateEquipmentBn.toFixed(1)}</td>
                      <td className="py-2 px-3">{cba.costs.high.gateEquipmentBn.toFixed(1)}</td>
                    </tr>
                    <tr>
                      <td className="py-2 px-3 text-left font-sans text-slate-700">{t('Cybersecurity (15% Art. 38(1), Law 116/2025)', 'An ninh mạng (15% Điều 38(1), Luật 116/2025)')}</td>
                      <td className="py-2 px-3">{cba.costs.low.cybersecurityBn.toFixed(1)}</td>
                      <td className="py-2 px-3 bg-emerald-50/30 font-semibold">{cba.costs.base.cybersecurityBn.toFixed(1)}</td>
                      <td className="py-2 px-3">{cba.costs.high.cybersecurityBn.toFixed(1)}</td>
                    </tr>
                    <tr>
                      <td className="py-2 px-3 text-left font-sans text-slate-700">{t('Contingency (10/20/30%)', 'Dự phòng phí (10/20/30%)')}</td>
                      <td className="py-2 px-3">{cba.costs.low.contingencyBn.toFixed(1)}</td>
                      <td className="py-2 px-3 bg-emerald-50/30 font-semibold">{cba.costs.base.contingencyBn.toFixed(1)}</td>
                      <td className="py-2 px-3">{cba.costs.high.contingencyBn.toFixed(1)}</td>
                    </tr>
                    <tr className="bg-slate-50 font-bold text-slate-900">
                      <td className="py-2 px-3 text-left font-sans">{t('CAPEX I0', 'Tổng vốn đầu tư (CAPEX I0)')}</td>
                      <td className="py-2 px-3">{cba.costs.low.capexBn.toFixed(1)}</td>
                      <td className="py-2 px-3 bg-emerald-50 text-emerald-900">{cba.costs.base.capexBn.toFixed(1)}</td>
                      <td className="py-2 px-3">{cba.costs.high.capexBn.toFixed(1)}</td>
                    </tr>
                    <tr>
                      <td className="py-2 px-3 text-left font-sans text-slate-700">{t('Annual OPEX O', 'Chi phí vận hành hàng năm (OPEX)')}</td>
                      <td className="py-2 px-3">{cba.costs.low.opexBn.toFixed(1)}</td>
                      <td className="py-2 px-3 bg-emerald-50/30 font-semibold">{cba.costs.base.opexBn.toFixed(1)}</td>
                      <td className="py-2 px-3">{cba.costs.high.opexBn.toFixed(1)}</td>
                    </tr>
                    <tr className="font-bold text-slate-900 border-t border-slate-200">
                      <td className="py-2.5 px-3 text-left font-sans">{t('Cost-Recovery Fee fp (₫/tx)', 'Phí thu hồi vốn fp (₫/lượt)')}</td>
                      <td className="py-2.5 px-3 text-sky-700">{Math.round(cba.costs.low.feePerPcsTxVnd).toLocaleString()} ₫</td>
                      <td className="py-2.5 px-3 bg-emerald-50 text-emerald-800">{Math.round(cba.costs.base.feePerPcsTxVnd).toLocaleString()} ₫</td>
                      <td className="py-2.5 px-3 text-amber-700">{Math.round(cba.costs.high.feePerPcsTxVnd).toLocaleString()} ₫</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <button
                type="button"
                onClick={() => setShowWorkPackages((v) => !v)}
                className="text-xs font-semibold text-sky-700 hover:underline cursor-pointer"
              >
                {showWorkPackages
                  ? t('Hide Appendix A (11 work packages)', 'Ẩn Phụ lục A (11 gói công việc)')
                  : t('Show Appendix A: 11 Work Packages (300 PM)', 'Xem Phụ lục A: 11 Gói Công việc (300 PM)')}
              </button>

              {showWorkPackages && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs">
                  {FINAL_SENSITIVITY_TABLES.workPackages.map((wp) => (
                    <div
                      key={wp.id}
                      className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 flex items-center justify-between gap-2"
                    >
                      <span className="text-slate-700">{t(wp.nameEn, wp.nameVi)}</span>
                      <span className="font-mono font-bold text-slate-900 shrink-0">{wp.personMonths} PM</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </CollapsibleSection>

          <CollapsibleSection
            title={t('Financial Equations (Eqs. 14–16)', 'Công thức Tài chính (Phương trình 14–16)')}
            subtitle={t('NPV, BCR, Cost-Recovery Fee fp, and Break-Even Threshold Δt*.', 'NPV, BCR, Phí hoàn vốn fp và Ngưỡng tiết kiệm hòa vốn Δt*.')}
          >
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-1">
              <FormulaCard
                eqNumber="Eq. (14)–(15)"
                titleEn="10-Year NPV & BCR"
                titleVi="NPV & BCR 10 Năm"
                symbolicFormula="NPV = −I0 + Σ (ρt·B − O)(1+r)^−t"
                asIsStep="I0 = 32.5 bn · O = 10.5 bn/yr · r = 10%"
                currentStep={`PV(B) = ${fmtBn(cba.cases.base.pvBenefitsBn, 0)} · PV(C) = ${fmtBn(cba.cases.base.pvCostsBn, 1)} => NPV ${fmtBn(cba.cases.base.npvBn, 0)}`}
                asIsValue="r = 10%"
                currentValue={`${fmtBn(cba.cases.base.npvBn, 0)} · ${cba.cases.base.bcr.toFixed(1)}×`}
              />
              <FormulaCard
                eqNumber="Eq. (16)"
                titleEn="Fee fp & Break-Even Δt*"
                titleVi="Phí fp & Ngưỡng Hòa vốn Δt*"
                symbolicFormula="fp = (I0·CRF + O) / (φ·V) ; Δt* = Cost / [V·(vd + f·pd)/60]"
                asIsStep="Portbase benchmark: €0.40 = 11,668 VND"
                currentStep={`fp = ${Math.round(cba.costs.base.feePerPcsTxVnd).toLocaleString()} ₫ · Δt* = ${cba.breakEvenIdleMinPerVisit.toFixed(2)} min`}
                asIsValue="11,668 ₫"
                currentValue={`${Math.round(cba.costs.base.feePerPcsTxVnd).toLocaleString()} ₫`}
              />
            </div>
          </CollapsibleSection>
        </div>
      )}

      {/* TAB 2: CLOUD PCS VS EDI/EMAIL */}
      {activeTab === 'compare' && (
        <div className="rounded-xl bg-white border border-slate-200/90 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                {t('Cloud PCS + TAS vs. Bilateral EDI / Email (Table 30)', 'Cloud PCS + TAS so với EDI Song phương / Email (Bảng 30)')}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {t(
                  'Cloud PCS wins 7/10 operational criteria; EDI/Email genuinely wins 3/10 (CAPEX, no central SPOF, bilateral control).',
                  'Cloud PCS thắng 7/10 tiêu chí vận hành; EDI/Email thắng ở 3/10 tiêu chí (vốn ban đầu, không điểm lỗi tập trung, tự chủ).'
                )}
              </p>
            </div>
            <div className="flex items-center gap-2 text-xs bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-200">
              <span className="font-mono font-semibold">n = {orgCountN}</span>
              <input
                type="range"
                min={6}
                max={500}
                step={2}
                value={orgCountN}
                onChange={(e) => setOrgCountN(Number(e.target.value))}
                className="w-24 accent-sky-600"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs sm:text-sm text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <th className="py-2.5 px-4 font-semibold w-1/4">{t('Criterion', 'Tiêu chí')}</th>
                  <th className="py-2.5 px-4 font-semibold">{t('Bilateral EDI / Email', 'EDI / Email')}</th>
                  <th className="py-2.5 px-4 font-semibold">{t('Cloud PCS + TAS', 'Cloud PCS + TAS')}</th>
                  <th className="py-2.5 px-3 text-center font-semibold">{t('Better', 'Ưu thế')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {table29Rows.map((r, i) => (
                  <tr key={i} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4 font-medium text-slate-900">{t(r.critEn, r.critVi)}</td>
                    <td className="py-2.5 px-4 text-slate-600">{t(r.ediEn, r.ediVi)}</td>
                    <td className="py-2.5 px-4 text-slate-800">{t(r.pcsEn, r.pcsVi)}</td>
                    <td className="py-2.5 px-3 text-center">
                      {r.better === 'PCS' ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          <CheckCircle2 className="w-3 h-3" />
                          PCS
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                          <AlertTriangle className="w-3 h-3" />
                          EDI
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: 2027–2031 TRENDS */}
      {activeTab === 'trends' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {trends.map((tr, i) => (
            <div
              key={tr.titleEn}
              className="rounded-xl bg-white border border-slate-200/90 p-5 flex flex-col justify-between gap-3"
            >
              <div className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono font-bold text-sky-700 bg-sky-50 px-2 py-0.5 rounded">
                    0{i + 1}
                  </span>
                  <h4 className="font-bold text-slate-900 text-sm">
                    {t(tr.titleEn, tr.titleVi)}
                  </h4>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">{t(tr.factEn, tr.factVi)}</p>
              </div>
              <div className="pt-2.5 border-t border-slate-100 flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                <span>{t(tr.impactEn, tr.impactVi)}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
