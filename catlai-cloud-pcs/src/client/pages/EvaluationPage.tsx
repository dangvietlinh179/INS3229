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
  TrendingUp,
  DollarSign,
  Scale,
  Compass,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  Building2,
  Layers,
  FileSpreadsheet,
  Info,
} from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import FormulaCard from '../components/FormulaCard';
import {
  FINAL_CBA_DEFAULTS,
  FINAL_SENSITIVITY_TABLES,
  evaluateFinalCba,
  type FinalCbaInputs,
} from '../../shared/baselineData';
import { computeChannelCounts } from '../../shared/queueModel';

type CurrencyDisplay = 'vnd' | 'usd';

export default function EvaluationPage(): React.ReactElement {
  const { t } = useLanguage();

  const [currency, setCurrency] = useState<CurrencyDisplay>('vnd');
  const [showWorkPackages, setShowWorkPackages] = useState<boolean>(false);
  const [orgCountN, setOrgCountN] = useState<number>(20);

  // Blue-cell editable inputs from `Inputs` sheet of Group12_Final_Model.xlsx
  const [overrides, setOverrides] = useState<Partial<FinalCbaInputs>>({});

  const cba = useMemo(() => evaluateFinalCba(overrides), [overrides]);
  const channelStats = useMemo(() => computeChannelCounts(orgCountN), [orgCountN]);

  const fmtBn = (bnVnd: number, decimals = 1): string => {
    if (currency === 'usd') {
      const mUsd = (bnVnd * 1000) / cba.inputs.usdSellingRateVnd;
      return `$${mUsd.toFixed(decimals)}M`;
    }
    return `${bnVnd.toFixed(decimals)} ${t('bn VND', 'tỷ ₫')}`;
  };

  // Exact Figure 12 Data: Cumulative Discounted Net Benefit Over 10 Years (Y0..Y10)
  const fig12Data = useMemo(() => {
    const scale = currency === 'usd' ? 1000 / cba.inputs.usdSellingRateVnd : 1;
    return cba.years.map((y) => ({
      year: `Y${y.year}`,
      Optimistic: Number((y.cumOptimisticBn * scale).toFixed(1)),
      Base: Number((y.cumBaseBn * scale).toFixed(1)),
      Pessimistic: Number((y.cumPessimisticBn * scale).toFixed(1)),
    }));
  }, [cba.years, currency, cba.inputs.usdSellingRateVnd]);

  // Table 27 Benefit Split Chart Data
  const benefitSplitData = useMemo(() => {
    const scale = currency === 'usd' ? 1000 / cba.inputs.usdSellingRateVnd : 1;
    return [
      {
        name: t('Driver Time (ΔTTT=24.2m)', 'Giờ tài xế (ΔTTT=24,2p)'),
        value: Number((cba.cases.base.driverBenefitAnnualBn * scale).toFixed(1)),
      },
      {
        name: t('Idling Diesel (ΔTidle=23.2m)', 'Dầu chạy chờ (ΔTidle=23,2p)'),
        value: Number((cba.cases.base.dieselBenefitAnnualBn * scale).toFixed(1)),
      },
      {
        name: t('Clerical & Paper', 'Nhân công chứng từ & giấy'),
        value: Number((cba.cases.base.clericalBenefitAnnualBn * scale).toFixed(1)),
      },
    ];
  }, [cba.cases.base, currency, cba.inputs.usdSellingRateVnd, t]);

  // Exact Final Report Table 29 (10 Criteria: PCS wins 7, Bilateral EDI/Email wins 3)
  const table29Rows = [
    {
      critEn: '1. Connections for n parties (Eq. 1)',
      critVi: '1. Số kênh kết nối cho n bên (PT 1)',
      ediEn: `n(n − 1)/2: 15 for 6 groups, 190 for 20 (live n=${orgCountN}: ${channelStats.bilateral.toLocaleString()})`,
      ediVi: `n(n − 1)/2: 15 kênh cho 6 nhóm, 190 kênh cho 20 đơn vị (n=${orgCountN}: ${channelStats.bilateral.toLocaleString()})`,
      pcsEn: `n: one connection per party (live n=${orgCountN}: ${channelStats.platform.toLocaleString()})`,
      pcsVi: `n: mỗi đơn vị kết nối 1 lần duy nhất (n=${orgCountN}: ${channelStats.platform.toLocaleString()})`,
      better: 'PCS',
    },
    {
      critEn: '2. Adding a new partner',
      critVi: '2. Khi thêm một đối tác mới',
      ediEn: 'New mapping and test per pair; email is free to send but re-keyed by hand',
      ediVi: 'Phải ánh xạ và kiểm thử riêng từng cặp; gửi email miễn phí nhưng bên nhận phải gõ lại',
      pcsEn: 'One onboarding to the canonical gateway; web access free for small firms',
      pcsVi: 'Tích hợp 1 lần vào cổng chuẩn; truy cập Web miễn phí cho doanh nghiệp nhỏ',
      better: 'PCS',
    },
    {
      critEn: '3. Data quality (KPI 3)',
      critVi: '3. Chất lượng dữ liệu tại cổng (KPI 3)',
      ediEn: 'Four manual entries; FTR = 92.0%',
      ediVi: 'Nhập liệu lặp lại 4 lần; tỷ lệ đạt ngay FTR = 92,0%',
      pcsEn: 'Single source entry + ISO 6346 & lock; FTR = 98.3% (φ = 90%)',
      pcsVi: 'Nhập 1 lần tại nguồn + khóa tiền kiểm; FTR = 98,3% (φ = 90%)',
      better: 'PCS',
    },
    {
      critEn: '4. Speed of status updates',
      critVi: '4. Tốc độ cập nhật trạng thái',
      ediEn: 'Batch EDIFACT shift files or whenever an email is read',
      ediVi: 'Truyền theo lô (ca/giờ) hoặc phụ thuộc lúc nhân viên mở đọc email',
      pcsEn: 'Event pushed to subscribers by webhook within seconds',
      pcsVi: 'Đẩy sự kiện tự động qua Webhook tới các bên chỉ trong vài giây',
      better: 'PCS',
    },
    {
      critEn: '5. Reach to small firms and truckers',
      critVi: '5. Khả năng tiếp cận doanh nghiệp & nhà xe nhỏ',
      ediEn: 'Telephone and Zalo messages only; excluded from EDI',
      ediVi: 'Chỉ nhận tin qua điện thoại và Zalo; không đủ nguồn lực nối EDI',
      pcsEn: 'Vietnamese web portal and mobile app for all; zero booking fee',
      pcsVi: 'Cổng Web và ứng dụng di động Tiếng Việt cho mọi nhà xe; miễn phí đặt slot',
      better: 'PCS',
    },
    {
      critEn: '6. Physical gate queue (KPI 1 & KPI 2)',
      critVi: '6. Hàng đợi xe tại cổng cảng (KPI 1 & KPI 2)',
      ediEn: 'No arrival control; W̄ = 23.5 min; Qmax = 121 trucks',
      ediVi: 'Không kiểm soát giờ xe đến; chờ TB W̄ = 23,5 phút; Qmax = 121 xe',
      pcsEn: 'Slot quotas (153/h) + QR pass; W̄ = 0.3 min; Qmax = 4.5 (≈5) trucks',
      pcsVi: 'Hạn ngạch slot (153/h) + mã QR; chờ TB W̄ = 0,3 phút; Qmax ≈ 5 xe',
      better: 'PCS',
    },
    {
      critEn: '7. Annual terminal-wide document cost',
      critVi: '7. Tổng chi phí chứng từ toàn cảng mỗi năm',
      ediEn: `${cba.annualDocCostEdiBnVnd.toFixed(1)} bn VND / year (clerical labour + paper)`,
      ediVi: `${cba.annualDocCostEdiBnVnd.toFixed(1)} tỷ VNĐ / năm (nhân công nhập liệu + giấy tờ)`,
      pcsEn: `${cba.annualDocCostToBeInclPlatformBnVnd.toFixed(1)} bn VND / year INCLUDING annualised platform cost`,
      pcsVi: `${cba.annualDocCostToBeInclPlatformBnVnd.toFixed(1)} tỷ VNĐ / năm ĐÃ BAO GỒM toàn bộ chi phí nền tảng`,
      better: 'PCS',
    },
    {
      critEn: '8. Up-front investment required',
      critVi: '8. Vốn đầu tư ban đầu (CAPEX)',
      ediEn: 'ADVANTAGE: Near zero new up-front investment',
      ediVi: 'ƯU THẾ EDI/EMAIL: Gần như bằng 0 (tận dụng kênh hiện hữu)',
      pcsEn: `${cba.costs.base.capexBn.toFixed(1)} bn VND base CAPEX (14.6–102.2 bn range)`,
      pcsVi: `Cần ${cba.costs.base.capexBn.toFixed(1)} tỷ VNĐ vốn ban đầu ở mức Cơ sở (14,6–102,2 tỷ)`,
      better: 'EDI/email',
    },
    {
      critEn: '9. Single point of failure',
      critVi: '9. Rủi ro điểm lỗi duy nhất (Single Point of Failure)',
      ediEn: 'ADVANTAGE: None — each bilateral link fails independently',
      ediVi: 'ƯU THẾ EDI/EMAIL: Không có — kênh cặp nào lỗi chỉ ảnh hưởng riêng cặp đó',
      pcsEn: 'Central platform; mitigated via 2 active zones, 2nd DR location & 4h gate edge cache',
      pcsVi: 'Nền tảng tập trung; phải giảm thiểu bằng 2 vùng Active, trạm DR thứ hai & bộ đệm cổng 4h',
      better: 'EDI/email',
    },
    {
      critEn: '10. Partner control and vendor lock-in',
      critVi: '10. Quyền tự chủ song phương & Khóa nhà cung cấp',
      ediEn: 'ADVANTAGE: Each pair keeps full bilateral control; open EDIFACT',
      ediVi: 'ƯU THẾ EDI/EMAIL: Hai bên toàn quyền kiểm soát trực tiếp; chuẩn EDIFACT mở',
      pcsEn: 'Requires neutral community governance, data-export & exit clauses',
      pcsVi: 'Đòi hỏi cơ chế quản trị cộng đồng trung lập và điều khoản rút dữ liệu chống khóa chặt',
      better: 'EDI/email',
    },
  ];

  // Exact Final Report Table 30: 8 Technology Trends for 2027–2031 (Lưu Bảo Châu)
  const table30Trends = [
    {
      titleEn: '1. Electronic Bills of Lading (eBL)',
      titleVi: '1. Vận đơn Điện tử Chuẩn hóa (eBL 100% vào 2030)',
      evEn: 'Nine DCSA ocean carriers committed in 2023 to 50% eBL within 5 years and 100% by 2030 (up from 1.2% of ~45M B/Ls in 2021) [7].',
      evVi: '9 hãng tàu thành viên DCSA cam kết đạt 50% eBL sau 5 năm và 100% vào năm 2030 (tăng từ mức 1,2% trên 45 triệu B/L năm 2021) [7].',
      impEn: 'Accept standard DCSA eBL payloads; fewer manual checks at e-D/O release.',
      impVi: 'Tích hợp thẳng cấu trúc dữ liệu eBL chuẩn DCSA, giảm kiểm tra chứng từ khi cấp e-D/O.',
    },
    {
      titleEn: '2. Mandatory Maritime Single Windows (MSW)',
      titleVi: '2. Bắt buộc Cơ chế Một cửa Hàng hải Quốc gia (IMO FAL)',
      evEn: 'IMO Maritime Single Window mandatory globally since January 2024; linking commercial PCS and national single windows is the next step [36].',
      evVi: 'Cơ chế Một cửa Hàng hải bắt buộc từ tháng 1/2024 theo IMO; bước tiếp theo là liên thông giữa PCS cảng và Cổng Một cửa Quốc gia [36].',
      impEn: 'Dedicated National Single Window API interface built in Phase 3 (M27–M36).',
      impVi: 'Xây dựng giao diện liên thông Một cửa Quốc gia ở Giai đoạn 3 (M27–M36).',
    },
    {
      titleEn: '3. In-Country Cloud & Personal Data Law',
      titleVi: '3. Hạ tầng Đám mây Nội địa & Luật Dữ liệu Cá nhân',
      evEn: 'AWS Hanoi Local Zone live since June 2026 with local storage/backups [3]; Personal Data Protection Law 91/2025/QH15 in force since Jan 2026 [29].',
      evVi: 'AWS Hanoi Local Zone vận hành từ tháng 6/2026 [3]; Luật Bảo vệ dữ liệu cá nhân số 91/2025/QH15 có hiệu lực từ 01/01/2026 [29].',
      impEn: 'Primary database hosted inside Viet Nam with strict data-residency clauses.',
      impVi: 'Lưu trữ dữ liệu chính ngay tại Việt Nam kèm điều khoản chủ quyền dữ liệu.',
    },
    {
      titleEn: '4. Rapid SaaS Adoption Across Global Ports',
      titleVi: '4. Xu hướng Chuyển dịch sang Cảng SaaS (67%)',
      evEn: 'Port SaaS use projected to reach 67% within 5 years; port cloud interest surged from 54% (2019) to 93% (2020) [18].',
      evVi: 'Tỷ lệ cảng biển dùng SaaS dự báo đạt 67% trong 5 năm tới; mức độ quan tâm Cloud tăng từ 54% (2019) lên 93% (2020) [18].',
      impEn: 'Renting SaaS becomes industry norm; contractual data-export & exit clauses matter.',
      impVi: 'Thuê bao SaaS trở thành chuẩn mực; cần chú trọng điều khoản thoát nhà cung cấp.',
    },
    {
      titleEn: '5. Data-Driven Stochastic & Dynamic Slot Quotas',
      titleVi: '5. Hạn ngạch Đặt lịch Động Dựa trên Dữ liệu Thực',
      evEn: 'Academic & port scheduling models are moving from static shares to stochastic, dynamic quotas driven by real-time PCS/TOS telemetry [13].',
      evVi: 'Các mô hình điều độ TAS chuyển từ hạn ngạch tĩnh sang hạn ngạch ngẫu nhiên/động cập nhật theo dữ liệu thực tế [13].',
      impEn: 'Set hourly slot quotas dynamically from live PCS & crane status rather than fixed ρ*.',
      impVi: 'Cập nhật hạn ngạch slot linh hoạt từ dữ liệu PCS và năng lực cẩu thực tế.',
    },
    {
      titleEn: '6. Official Vietnam Carbon Market (2029)',
      titleVi: '6. Thị trường Các-bon Chính thức tại Việt Nam (2029)',
      evEn: 'Decision 232/QD-TTg sets pilot carbon market June 2025–2028 and official operation from 2029 [35]; US$50–100/tCO₂ benchmark by 2030 [15].',
      evVi: 'Quyết định 232/QĐ-TTg triển khai thí điểm sàn các-bon 2025–2028 và vận hành chính thức từ 2029 [35]; giá tham chiếu 50–100 USD/tấn [15].',
      impEn: 'KPI 5 idling CO₂ savings (19,201 t/yr) become auditable & monetisable from 2029.',
      impVi: 'Dữ liệu giảm phát thải KPI 5 (19.201 tấn/năm) trở thành tài sản báo cáo và định giá được.',
    },
    {
      titleEn: '7. Cybersecurity Law 2025 & Port Ransomware Threats',
      titleVi: '7. Luật An ninh mạng 2025 & Mối đe dọa Tấn công Cảng',
      evEn: 'Cybersecurity Law 116/2025/QH15 in force 1 July 2026 [28]; Nov 2023 cyber-attack halted DP World Australia landside gates for 3 days [8].',
      evVi: 'Luật An ninh mạng 116/2025/QH15 có hiệu lực từ 01/07/2026 [28]; vụ tấn công DP World Úc tháng 11/2023 làm đóng cổng 3 ngày [8].',
      impEn: 'Security by design (15% CAPEX share), 4h offline gate cache & quarterly recovery drills.',
      impVi: 'Thiết kế an ninh ngay từ đầu (15% vốn đầu tư), bộ đệm cổng ngoại tuyến & diễn tập định kỳ.',
    },
    {
      titleEn: '8. HCMC Port Restructuring & Inter-Port Freight Road',
      titleVi: '8. Quy hoạch Di dời Cảng TP.HCM & Đường Liên cảng 2028',
      evEn: 'HCMC port relocation study [39] and 60m-wide Cat Lai–Phu Huu inter-port freight corridor scheduled for completion end-2028 [33].',
      evVi: 'Đề án tái cấu trúc hệ thống cảng TP.HCM [39] và tuyến đường liên cảng Cát Lái – Phú Hữu rộng 60m hoàn thành cuối năm 2028 [33].',
      impEn: 'Multi-terminal SaaS tenancy allows seamless expansion to Phu Huu / Can Gio & revised slot rules.',
      impVi: 'Kiến trúc đa thuê bao sẵn sàng mở rộng sang cảng Phú Hữu / Cần Giờ khi luồng đường thay đổi.',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Page Masthead */}
      <section className="rounded-2xl bg-gradient-to-r from-slate-900 via-slate-900 to-emerald-950 text-white p-5 sm:p-6 border border-slate-800 shadow-md">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 font-semibold">
                {t(
                  'Final Report Sections 4.7–4.9 · CLO3 Economic & Strategic Evaluation',
                  'Chương 4 (Mục 4.7–4.9) · Đánh giá Kinh tế & Chiến lược CLO3'
                )}
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-sky-500/20 text-sky-300 border border-sky-400/30 font-mono">
                {t('10-Year Horizon · V = 5.986M Visits/Yr · Eqs. (14)–(16)', 'Chu kỳ 10 Năm · 5,986 Triệu Lượt/Năm · PT (14)–(16)')}
              </span>
            </div>
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight">
              {t(
                '10-Year Cost–Benefit Model, Bilateral EDI Comparison & 2027–2031 Trend Outlook',
                'Mô hình Chi phí – Lợi ích 10 Năm, So sánh Phương án EDI & Triển vọng 2027–2031'
              )}
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 max-w-3xl">
              {t(
                'Bottom-up 300 person-month engineering estimate (Tables 26–28 & Appendix A), 3-case NPV/BCR sensitivity, balanced 10-criterion comparison (Table 29), and 8 evidence-backed trends (Table 30).',
                'Dự toán chi phí từ dưới lên 300 người-tháng (Bảng 26–28 & Phụ lục A), phân tích 3 kịch bản Bi quan/Cơ sở/Lạc quan, đối sánh cân bằng 10 tiêu chí (Bảng 29) và 8 xu hướng công nghệ 2027–2031 (Bảng 30).'
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <a
              href="/Group12_Final_Model.xlsx"
              download="Group12_Final_Model.xlsx"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold shadow-sm transition"
            >
              <FileSpreadsheet className="w-4 h-4" />
              {t('CBA Workbook (.xlsx)', 'Bảng tính CBA (.xlsx)')}
            </a>

            <div className="inline-flex rounded-xl bg-slate-950/90 p-1 border border-slate-700 text-xs font-bold">
              <button
                type="button"
                onClick={() => setCurrency('vnd')}
                className={`px-2.5 py-1.5 rounded-lg transition cursor-pointer ${
                  currency === 'vnd' ? 'bg-sky-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                bn VND
              </button>
              <button
                type="button"
                onClick={() => setCurrency('usd')}
                className={`px-2.5 py-1.5 rounded-lg transition cursor-pointer ${
                  currency === 'usd' ? 'bg-sky-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                $M USD
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Executive 3-Case NPV / BCR / Break-Even Summary Cards (Table 28 & Eq. 16) */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl bg-white border border-amber-200 p-4 shadow-sm">
          <div className="text-xs font-bold text-amber-800 uppercase">
            {t('Pessimistic Case (High Cost, 50% Realised)', 'Kịch bản Bi quan (Chi phí cao, đạt 50%)')}
          </div>
          <div className="text-2xl font-bold font-mono text-amber-700 mt-1">
            NPV {fmtBn(cba.cases.pessimistic.npvBn, 0)}
          </div>
          <div className="text-xs font-mono text-slate-600 mt-1">
            BCR <strong>{cba.cases.pessimistic.bcr.toFixed(1)}×</strong> ·{' '}
            {t('Payback Year', 'Hoàn vốn Năm')} {cba.cases.pessimistic.paybackYear ?? '>10'}
          </div>
        </div>

        <div className="rounded-xl bg-emerald-50/60 border-2 border-emerald-400 p-4 shadow-sm">
          <div className="text-xs font-bold text-emerald-900 uppercase">
            {t('Base Case (Tables 19–27)', 'Kịch bản Cơ sở (Bảng 19–27)')}
          </div>
          <div className="text-2xl font-bold font-mono text-emerald-700 mt-1">
            NPV {fmtBn(cba.cases.base.npvBn, 0)}
          </div>
          <div className="text-xs font-mono text-emerald-900 mt-1">
            BCR <strong>{cba.cases.base.bcr.toFixed(1)}×</strong> ·{' '}
            {t('Payback Year', 'Hoàn vốn Năm')} {cba.cases.base.paybackYear ?? 1}
          </div>
        </div>

        <div className="rounded-xl bg-white border border-sky-200 p-4 shadow-sm">
          <div className="text-xs font-bold text-sky-800 uppercase">
            {t('Optimistic Case (Low Cost, φ=95%)', 'Kịch bản Lạc quan (Chi phí thấp, φ=95%)')}
          </div>
          <div className="text-2xl font-bold font-mono text-sky-700 mt-1">
            NPV {fmtBn(cba.cases.optimistic.npvBn, 0)}
          </div>
          <div className="text-xs font-mono text-slate-600 mt-1">
            BCR <strong>{cba.cases.optimistic.bcr.toFixed(1)}×</strong> ·{' '}
            {t('Payback Year', 'Hoàn vốn Năm')} {cba.cases.optimistic.paybackYear ?? 1}
          </div>
        </div>

        <div className="rounded-xl bg-slate-900 text-white border border-slate-800 p-4 shadow-sm">
          <div className="text-xs font-bold text-sky-300 uppercase">
            {t('Eq. (16) Fee fp & Break-Even Δt*', 'PT (16) Phí Hoàn vốn fp & Ngưỡng Hòa vốn')}
          </div>
          <div className="text-xl font-bold font-mono text-emerald-400 mt-1">
            fp = {Math.round(cba.costs.base.feePerPcsTxVnd).toLocaleString()} ₫/tx
          </div>
          <div className="text-[11px] font-mono text-slate-300 mt-1">
            Δt* = <strong>{cba.breakEvenIdleMinPerVisit.toFixed(2)}m</strong> idle or{' '}
            <strong>{Math.round(cba.breakEvenClericalVndPerContainer).toLocaleString()} ₫</strong> (
            {cba.breakEvenClericalMinPerContainer.toFixed(1)}m)
          </div>
        </div>
      </section>

      {/* Main CBA Section: Editable Blue-Cell Inputs + Figure 12 Chart + Table 27 Split */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Blue-Cell Inputs (Inputs Sheet) */}
        <div className="xl:col-span-5 rounded-2xl bg-white border border-slate-200 shadow-sm p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <DollarSign className="w-5 h-5 text-emerald-600" />
              <div>
                <h3 className="font-bold text-slate-900 text-sm sm:text-base">
                  {t('Editable Blue-Cell Inputs (Inputs Sheet)', 'Tham số Đầu vào Chỉnh sửa Trực tiếp (Sheet Inputs)')}
                </h3>
                <p className="text-[11px] text-slate-500">
                  {t('Responsible: Trần Hà Anh (23070526) · Section 4.7', 'Phụ trách: Trần Hà Anh (23070526) · Mục 4.7')}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOverrides({})}
              className="inline-flex items-center gap-1 text-xs text-sky-700 hover:underline font-medium cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              {t('Reset Base', 'Mặc định')}
            </button>
          </div>

          <div className="space-y-3 text-xs">
            <label className="block">
              <div className="flex justify-between font-medium text-slate-700 mb-1">
                <span>{t('Daily Truck Visits at Cat Lai [24]', 'Lưu lượng xe toàn cảng Cát Lái/ngày [24]')}</span>
                <span className="font-mono font-bold text-sky-700">
                  {cba.inputs.dailyVisitsTerminal.toLocaleString()}/d (V={(cba.visitsPerYearV / 1e6).toFixed(2)}M/yr)
                </span>
              </div>
              <input
                type="range"
                min={10000}
                max={22000}
                step={200}
                value={cba.inputs.dailyVisitsTerminal}
                onChange={(e) =>
                  setOverrides((p) => ({ ...p, dailyVisitsTerminal: Number(e.target.value) }))
                }
                className="w-full accent-sky-600"
              />
            </label>

            <label className="block">
              <div className="flex justify-between font-medium text-slate-700 mb-1">
                <span>{t('Base Driver Monthly Wage (208 h/mo) [21]', 'Lương tài xế cơ sở / tháng (208 giờ) [21]')}</span>
                <span className="font-mono font-bold text-sky-700">
                  {(cba.inputs.driverWageBaseVndPerMonth / 1e6).toFixed(1)}M ₫ (
                  {Math.round(cba.cases.base.driverCostPerHourVnd).toLocaleString()} ₫/h)
                </span>
              </div>
              <input
                type="range"
                min={16000000}
                max={35000000}
                step={1000000}
                value={cba.inputs.driverWageBaseVndPerMonth}
                onChange={(e) =>
                  setOverrides((p) => ({
                    ...p,
                    driverWageBaseVndPerMonth: Number(e.target.value),
                  }))
                }
                className="w-full accent-sky-600"
              />
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <div className="flex justify-between font-medium text-slate-700 mb-1">
                  <span>{t('Diesel 0.05S [40]', 'Giá dầu Diesel [40]')}</span>
                  <span className="font-mono font-bold text-emerald-700">
                    {cba.inputs.dieselPriceVndPerL.toLocaleString()} ₫/L
                  </span>
                </div>
                <input
                  type="range"
                  min={18000}
                  max={34000}
                  step={500}
                  value={cba.inputs.dieselPriceVndPerL}
                  onChange={(e) =>
                    setOverrides((p) => ({ ...p, dieselPriceVndPerL: Number(e.target.value) }))
                  }
                  className="w-full accent-emerald-600"
                />
              </label>

              <label className="block">
                <div className="flex justify-between font-medium text-slate-700 mb-1">
                  <span>{t('Discount Rate r', 'Lãi suất chiết khấu r')}</span>
                  <span className="font-mono font-bold text-indigo-700">
                    {(cba.inputs.discountRate * 100).toFixed(0)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.05}
                  max={0.18}
                  step={0.01}
                  value={cba.inputs.discountRate}
                  onChange={(e) =>
                    setOverrides((p) => ({ ...p, discountRate: Number(e.target.value) }))
                  }
                  className="w-full accent-indigo-600"
                />
              </label>

              <label className="block">
                <div className="flex justify-between font-medium text-slate-700 mb-1">
                  <span>{t('Ramp Year 1', 'Tỷ lệ Năm 1 (Thí điểm)')}</span>
                  <span className="font-mono font-bold text-slate-700">
                    {Math.round(cba.inputs.rampYear1 * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.1}
                  max={1.0}
                  step={0.05}
                  value={cba.inputs.rampYear1}
                  onChange={(e) =>
                    setOverrides((p) => ({ ...p, rampYear1: Number(e.target.value) }))
                  }
                  className="w-full accent-slate-600"
                />
              </label>

              <label className="block">
                <div className="flex justify-between font-medium text-slate-700 mb-1">
                  <span>{t('Ramp Year 2', 'Tỷ lệ Năm 2 (Mở rộng)')}</span>
                  <span className="font-mono font-bold text-slate-700">
                    {Math.round(cba.inputs.rampYear2 * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.3}
                  max={1.0}
                  step={0.05}
                  value={cba.inputs.rampYear2}
                  onChange={(e) =>
                    setOverrides((p) => ({ ...p, rampYear2: Number(e.target.value) }))
                  }
                  className="w-full accent-slate-600"
                />
              </label>
            </div>
          </div>

          {/* Table 27 Summary Box + 84% Trucker Incentive Insight */}
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-2 text-xs">
            <div className="font-bold text-slate-900 flex items-center justify-between">
              <span>{t('Table 27 — Base Case Benefits & Who Gains', 'Bảng 27 — Lợi ích Kịch bản Cơ sở & Phân bổ Thụ hưởng')}</span>
              <span className="font-mono text-emerald-700 font-bold">
                {Math.round(cba.cases.base.totalBenefitPerVisitVnd).toLocaleString()} ₫/visit
              </span>
            </div>
            <div className="space-y-1 font-mono text-[11px] text-slate-700">
              <div className="flex justify-between">
                <span>1. Driver time (ΔTTT=24.2m → Truckers):</span>
                <span>
                  {Math.round(cba.cases.base.driverBenefitPerVisitVnd).toLocaleString()} ₫ ·{' '}
                  {fmtBn(cba.cases.base.driverBenefitAnnualBn)}/yr
                </span>
              </div>
              <div className="flex justify-between">
                <span>2. Idling diesel (ΔTidle=23.2m → Truckers):</span>
                <span>
                  {Math.round(cba.cases.base.dieselBenefitPerVisitVnd).toLocaleString()} ₫ ·{' '}
                  {fmtBn(cba.cases.base.dieselBenefitAnnualBn)}/yr
                </span>
              </div>
              <div className="flex justify-between">
                <span>3. Clerical & paper (Fwd, lines, SNP):</span>
                <span>
                  {Math.round(cba.cases.base.clericalBenefitPerVisitVnd).toLocaleString()} ₫ ·{' '}
                  {fmtBn(cba.cases.base.clericalBenefitAnnualBn)}/yr
                </span>
              </div>
              <div className="flex justify-between pt-1 border-t border-slate-200 font-bold text-emerald-800">
                <span>Total Cash Benefit ({Math.round(cba.truckerBenefitShare * 100)}% to truckers!):</span>
                <span>{fmtBn(cba.cases.base.annualBenefitFullBn)}/yr</span>
              </div>
              <div className="flex justify-between text-slate-500">
                <span>CO₂ ({Math.round(cba.co2SavedTonnesPerYear).toLocaleString()} t/yr, US$40–100/t):</span>
                <span>
                  {cba.co2ShadowLowBnVnd.toFixed(1)}–{cba.co2ShadowHighBnVnd.toFixed(1)} bn (not added [35])
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Right: Figure 12 Cumulative NPV Chart + Benefit Bar */}
        <div className="xl:col-span-7 space-y-6">
          <div className="rounded-2xl bg-white border border-slate-200 shadow-sm p-5">
            <h3 className="font-bold text-slate-900 text-sm sm:text-base mb-1">
              {t(
                'Figure 12 — Cumulative Discounted Net Benefit Over 10 Years (Three Cases)',
                'Hình 12 — Lợi ích Ròng Chiết khấu Tích lũy qua 10 Năm (3 Kịch bản)'
              )}
            </h3>
            <p className="text-xs text-slate-500 mb-3">
              {t(
                'Ramp-up: 30% in Year 1 (pilot), 70% in Year 2 (scale-up), 100% in Years 3–10',
                'Lộ trình hấp thụ lợi ích: Năm 1 đạt 30% (thí điểm), Năm 2 đạt 70% (mở rộng), Năm 3–10 đạt 100%'
              )}
            </p>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={fig12Data} margin={{ top: 8, right: 16, left: 0, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="year" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip contentStyle={{ borderRadius: '10px', fontSize: '12px' }} />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <ReferenceLine y={0} stroke="#64748b" strokeWidth={1.2} />
                  <Line
                    type="monotone"
                    dataKey="Optimistic"
                    name={t('Optimistic', 'Lạc quan')}
                    stroke="#0284c7"
                    strokeWidth={2.5}
                    dot={{ r: 3 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="Base"
                    name={t('Base Case', 'Cơ sở')}
                    stroke="#059669"
                    strokeWidth={3}
                    dot={{ r: 3.5 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="Pessimistic"
                    name={t('Pessimistic', 'Bi quan')}
                    stroke="#d97706"
                    strokeWidth={2.5}
                    dot={{ r: 3 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-2xl bg-white border border-slate-200 shadow-sm p-5">
            <h3 className="font-bold text-slate-900 text-sm sm:text-base mb-1">
              {t(
                'Governance Insight: Why 84% of Benefits Accrue to Trucking Firms',
                'Hàm ý Quản trị: Vì sao 84% Lợi ích Thuộc về Doanh nghiệp Vận tải Đường bộ'
              )}
            </h3>
            <p className="text-xs text-slate-500 mb-3">
              {t(
                'Explains why SNP & public partners should co-fund CAPEX and keep the PCS fee low (~2,937 VND vs Portbase 11,668 VND) [36]',
                'Lý giải vì sao Cảng & đối tác công nên đầu tư hạ tầng ban đầu và giữ phí nền tảng thấp (~2.937 ₫ so với 11.668 ₫ của Portbase) [36]'
              )}
            </p>
            <div className="h-44 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={benefitSplitData}
                  layout="vertical"
                  margin={{ top: 5, right: 20, left: 20, bottom: 5 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis type="number" tick={{ fontSize: 11 }} />
                  <YAxis dataKey="name" type="category" width={190} tick={{ fontSize: 11 }} />
                  <Tooltip contentStyle={{ borderRadius: '10px', fontSize: '12px' }} />
                  <Bar dataKey="value" fill="#10b981" radius={[0, 6, 6, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>

      {/* Table 26 Bottom-Up Cost Estimate + Collapsible Appendix A Table 37 (300 PM) */}
      <section className="rounded-2xl bg-white border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-bold text-slate-900 text-sm sm:text-base flex items-center gap-2">
              <Layers className="w-4 h-4 text-sky-600" />
              {t(
                'Table 26 — Bottom-Up Cost Estimate & Cost-Recovery Fee (Low / Base / High)',
                'Bảng 26 — Dự toán Chi phí Từ Dưới Lên & Mức Phí Hoàn vốn (Thấp / Cơ sở / Cao)'
              )}
            </h3>
            <p className="text-xs text-slate-500">
              {t(
                'Includes 15% Cybersecurity Law 2025 investment share [6, 28] and 300 person-months of integration effort (Appendix A)',
                'Đã bao gồm 15% tỷ trọng an ninh mạng bắt buộc theo Luật An ninh mạng 2025 [6, 28] và 300 người-tháng tích hợp (Phụ lục A)'
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowWorkPackages((s) => !s)}
            className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition cursor-pointer"
          >
            {showWorkPackages
              ? t('Hide Appendix A (300 PM)', 'Ẩn Phụ lục A (300 PM)')
              : t('Inspect Appendix A: 11 Work Packages (300 PM)', 'Xem Phụ lục A: 11 Gói Công việc (300 PM)')}
          </button>
        </div>

        {showWorkPackages && (
          <div className="p-4 bg-slate-900 text-slate-200 border-b border-slate-800">
            <div className="text-xs font-bold text-sky-300 mb-2">
              {t(
                'Appendix A (Table 37) — Integration & Configuration Work Packages (Base = 300 Person-Months; Low 180 / High 500)',
                'Phụ lục A (Bảng 37) — Chi tiết 11 Gói Công việc Tích hợp (Cơ sở = 300 Người-tháng; Thấp 180 / Cao 500)'
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs">
              {FINAL_SENSITIVITY_TABLES.workPackages.map((wp) => (
                <div
                  key={wp.id}
                  className="rounded-lg bg-slate-800/90 border border-slate-700 px-3 py-2 flex items-center justify-between gap-2"
                >
                  <span className="text-slate-200">{t(wp.nameEn, wp.nameVi)}</span>
                  <span className="font-mono font-bold text-emerald-300 shrink-0">
                    {wp.personMonths} PM
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-right font-mono border-collapse">
            <thead>
              <tr className="bg-slate-100 text-slate-700 border-b border-slate-200">
                <th className="py-2.5 px-4 text-left font-sans">{t('Cost Item', 'Khoản mục Chi phí')}</th>
                <th className="py-2.5 px-3 text-left font-sans">{t('Basis', 'Cơ sở tính')}</th>
                <th className="py-2.5 px-3">Low (Optimistic)</th>
                <th className="py-2.5 px-3 bg-emerald-50/50 text-emerald-950 font-bold">Base</th>
                <th className="py-2.5 px-4">High (Pessimistic)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              <tr>
                <td className="py-2 px-4 text-left font-sans font-medium">Build & integration</td>
                <td className="py-2 px-3 text-left font-sans text-slate-500">180 / 300 / 500 PM × 45 / 57 / 110M ₫ [20]</td>
                <td className="py-2 px-3">{cba.costs.low.buildLabourBn.toFixed(1)}</td>
                <td className="py-2 px-3 bg-emerald-50/25 font-semibold">{cba.costs.base.buildLabourBn.toFixed(1)}</td>
                <td className="py-2 px-4">{cba.costs.high.buildLabourBn.toFixed(1)}</td>
              </tr>
              <tr>
                <td className="py-2 px-4 text-left font-sans font-medium">Onboarding & training</td>
                <td className="py-2 px-3 text-left font-sans text-slate-500">Users, trainers, help desk (Table 34)</td>
                <td className="py-2 px-3">{cba.costs.low.onboardingBn.toFixed(1)}</td>
                <td className="py-2 px-3 bg-emerald-50/25 font-semibold">{cba.costs.base.onboardingBn.toFixed(1)}</td>
                <td className="py-2 px-4">{cba.costs.high.onboardingBn.toFixed(1)}</td>
              </tr>
              <tr>
                <td className="py-2 px-4 text-left font-sans font-medium">Gate QR readers & edge cache</td>
                <td className="py-2 px-3 text-left font-sans text-slate-500">30 / 60 / 120 lanes × 40M ₫</td>
                <td className="py-2 px-3">{cba.costs.low.gateEquipmentBn.toFixed(1)}</td>
                <td className="py-2 px-3 bg-emerald-50/25 font-semibold">{cba.costs.base.gateEquipmentBn.toFixed(1)}</td>
                <td className="py-2 px-4">{cba.costs.high.gateEquipmentBn.toFixed(1)}</td>
              </tr>
              <tr>
                <td className="py-2 px-4 text-left font-sans font-medium">Cybersecurity share</td>
                <td className="py-2 px-3 text-left font-sans text-slate-500">15% of investment (Law 116/2025 [6, 28])</td>
                <td className="py-2 px-3">{cba.costs.low.cybersecurityBn.toFixed(1)}</td>
                <td className="py-2 px-3 bg-emerald-50/25 font-semibold">{cba.costs.base.cybersecurityBn.toFixed(1)}</td>
                <td className="py-2 px-4">{cba.costs.high.cybersecurityBn.toFixed(1)}</td>
              </tr>
              <tr>
                <td className="py-2 px-4 text-left font-sans font-medium">Contingency</td>
                <td className="py-2 px-3 text-left font-sans text-slate-500">10% / 20% / 30%</td>
                <td className="py-2 px-3">{cba.costs.low.contingencyBn.toFixed(1)}</td>
                <td className="py-2 px-3 bg-emerald-50/25 font-semibold">{cba.costs.base.contingencyBn.toFixed(1)}</td>
                <td className="py-2 px-4">{cba.costs.high.contingencyBn.toFixed(1)}</td>
              </tr>
              <tr className="bg-slate-100/80 font-bold text-slate-900">
                <td className="py-2.5 px-4 text-left font-sans">CAPEX I0 (bn VND)</td>
                <td className="py-2.5 px-3 text-left font-sans text-slate-500">Total up-front capital</td>
                <td className="py-2.5 px-3">{cba.costs.low.capexBn.toFixed(1)}</td>
                <td className="py-2.5 px-3 bg-emerald-100/60 text-emerald-950">{cba.costs.base.capexBn.toFixed(1)}</td>
                <td className="py-2.5 px-4">{cba.costs.high.capexBn.toFixed(1)}</td>
              </tr>
              <tr>
                <td className="py-2 px-4 text-left font-sans font-medium">OPEX O per year (bn VND)</td>
                <td className="py-2 px-3 text-left font-sans text-slate-500">2 zones + 2nd site, maint., 5/8/12 staff, sec.</td>
                <td className="py-2 px-3">{cba.costs.low.opexBn.toFixed(1)}</td>
                <td className="py-2 px-3 bg-emerald-50/25 font-bold">{cba.costs.base.opexBn.toFixed(1)}</td>
                <td className="py-2 px-4">{cba.costs.high.opexBn.toFixed(1)}</td>
              </tr>
              <tr>
                <td className="py-2 px-4 text-left font-sans font-medium">Annualised cost (bn VND/yr)</td>
                <td className="py-2 px-3 text-left font-sans text-slate-500">I0 × CRF + O (CRF = {cba.crf.toFixed(3)})</td>
                <td className="py-2 px-3">{cba.costs.low.annualisedCostBn.toFixed(1)}</td>
                <td className="py-2 px-3 bg-emerald-50/25 font-semibold">{cba.costs.base.annualisedCostBn.toFixed(1)}</td>
                <td className="py-2 px-4">{cba.costs.high.annualisedCostBn.toFixed(1)}</td>
              </tr>
              <tr className="bg-slate-900 text-white font-bold">
                <td className="py-2.5 px-4 text-left font-sans">Fee per PCS tx fp (VND)</td>
                <td className="py-2.5 px-3 text-left font-sans text-slate-300">
                  Eq. (16) vs Portbase €0.40 = {Math.round(cba.portbaseFeeVnd).toLocaleString()} ₫
                </td>
                <td className="py-2.5 px-3 text-sky-300">
                  {Math.round(cba.costs.low.feePerPcsTxVnd).toLocaleString()} ₫
                </td>
                <td className="py-2.5 px-3 text-emerald-300">
                  {Math.round(cba.costs.base.feePerPcsTxVnd).toLocaleString()} ₫
                </td>
                <td className="py-2.5 px-4 text-amber-300">
                  {Math.round(cba.costs.high.feePerPcsTxVnd).toLocaleString()} ₫
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* Equations (14)–(16) FormulaCards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <FormulaCard
          eqNumber="Eq. (14)–(15)"
          titleEn="10-Year NPV & Benefit–Cost Ratio (Base Case)"
          titleVi="Giá trị Hiện tại Ròng 10 Năm (NPV) & Tỷ số BCR"
          ownerName="Trần Hà Anh (23070526)"
          symbolicFormula="B = V·[(ΔTTT/60)vd + (ΔTidle/60)f·pd + ΔC'admin] ; NPV = −I0 + Σ(ρt·B − O)(1+r)^−t"
          asIsStep="V = 5.986M/yr ; I0 = 32.5 bn ; O = 10.5 bn/yr ; ramp = [30%, 70%, 100%...]"
          currentStep={`B = ${fmtBn(cba.cases.base.annualBenefitFullBn)}/yr ; PV(B) = ${fmtBn(
            cba.cases.base.pvBenefitsBn,
            0
          )} ; PV(Cost) = ${fmtBn(cba.cases.base.pvCostsBn, 1)} => NPV = ${fmtBn(
            cba.cases.base.npvBn,
            0
          )}`}
          asIsValue="r = 10%, 10 yrs"
          currentValue={`NPV ${fmtBn(cba.cases.base.npvBn, 0)} · BCR ${cba.cases.base.bcr.toFixed(1)}×`}
          improved={cba.cases.base.npvBn > 0}
          accent="emerald"
        />

        <FormulaCard
          eqNumber="Eq. (16)"
          titleEn="Cost-Recovery Fee fp & Break-Even Threshold Δt*"
          titleVi="Phí Thu hồi Vốn fp & Ngưỡng Tiết kiệm Hòa vốn Δt*"
          ownerName="Trần Hà Anh (23070526)"
          symbolicFormula="fp = (I0·CRF + O) / (φ·V)  ;   Δt* = (I0·CRF + O) / [V·(vd + f·pd)/60]"
          asIsStep="Portbase benchmark fee: €0.40 = 11,668 VND per container [34, 43]"
          currentStep={`fp = ${cba.costs.base.annualisedCostBn.toFixed(
            2
          )} bn / (${cba.inputs.passSharePhiBase} × 5.986M) = ${Math.round(
            cba.costs.base.feePerPcsTxVnd
          ).toLocaleString()} ₫ ; Δt* = ${cba.breakEvenIdleMinPerVisit.toFixed(2)} min idle`}
          asIsValue="11,668 ₫ (Portbase)"
          currentValue={`${Math.round(cba.costs.base.feePerPcsTxVnd).toLocaleString()} ₫ · ${cba.breakEvenIdleMinPerVisit.toFixed(
            2
          )}m`}
          improved={true}
          accent="sky"
        />
      </div>

      {/* Section 4.8: Exact Table 29 Balanced 10-Criterion Comparison */}
      <section className="rounded-2xl bg-white border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div>
            <h3 className="font-bold text-slate-900 text-sm sm:text-base flex items-center gap-2">
              <Scale className="w-5 h-5 text-indigo-600" />
              {t(
                'Section 4.8 (Table 29) — Balanced Comparison with Named Alternative: Bilateral EDI or Email',
                'Mục 4.8 (Bảng 29) — Đối sánh Cân bằng với Phương án Đối chứng: EDI Song phương hoặc Email'
              )}
            </h3>
            <p className="text-xs text-slate-500">
              {t(
                'Responsible: Lưu Bảo Châu (23070252) · Bilateral EDI/Email wins honestly on 3 criteria; Cloud PCS + TAS wins on all 7 operational criteria.',
                'Phụ trách: Lưu Bảo Châu (23070252) · EDI/Email thắng ở 3 tiêu chí vốn & quyền tự chủ; Cloud PCS + TAS thắng tuyệt đối ở cả 7 tiêu chí vận hành.'
              )}
            </p>
          </div>

          <div className="flex items-center gap-2.5 bg-white px-3 py-1.5 rounded-xl border border-slate-200 text-xs shrink-0">
            <Building2 className="w-4 h-4 text-indigo-600" />
            <span>n = {orgCountN}</span>
            <input
              type="range"
              min={6}
              max={500}
              step={2}
              value={orgCountN}
              onChange={(e) => setOrgCountN(Number(e.target.value))}
              className="w-24 accent-indigo-600"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs sm:text-sm text-left border-collapse">
            <thead>
              <tr className="bg-slate-100 text-slate-700 border-b border-slate-200">
                <th className="py-2.5 px-4 font-semibold w-1/4">{t('Criterion (Table 29)', 'Tiêu chí (Bảng 29)')}</th>
                <th className="py-2.5 px-4 font-semibold w-[34%] bg-amber-50/40 text-amber-950">
                  Bilateral EDI or email
                </th>
                <th className="py-2.5 px-4 font-semibold w-[34%] bg-sky-50/40 text-sky-950">
                  Cloud PCS with TAS
                </th>
                <th className="py-2.5 px-3 text-center font-semibold">{t('Better', 'Tốt hơn')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {table29Rows.map((r, i) => (
                <tr key={i} className="hover:bg-slate-50/70">
                  <td className="py-2.5 px-4 font-semibold text-slate-900">{t(r.critEn, r.critVi)}</td>
                  <td className="py-2.5 px-4 text-slate-700 bg-amber-50/15">{t(r.ediEn, r.ediVi)}</td>
                  <td className="py-2.5 px-4 text-slate-800 bg-sky-50/15">{t(r.pcsEn, r.pcsVi)}</td>
                  <td className="py-2.5 px-3 text-center">
                    {r.better === 'PCS' ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                        <CheckCircle2 className="w-3 h-3" />
                        PCS
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                        <AlertTriangle className="w-3 h-3" />
                        EDI/email
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Section 4.9: Exact Table 30 Technology Trend Outlook (2027–2031, 8 Trends) */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
              <Compass className="w-5 h-5 text-sky-600" />
              {t(
                'Section 4.9 (Table 30) — Technology Trend Outlook, 2027–2031 (8 Trends — Lưu Bảo Châu)',
                'Mục 4.9 (Bảng 30) — Triển vọng 8 Xu hướng Công nghệ Giai đoạn 2027–2031 (Lưu Bảo Châu)'
              )}
            </h3>
            <p className="text-xs text-slate-500">
              {t(
                'Six trends strengthen the case for a shared cloud platform; two (Cyber Law 2025 & HCMC port restructuring) raise design requirements.',
                '6 xu hướng củng cố lợi thế của Cloud PCS; 2 xu hướng (Luật An ninh mạng 2025 & Quy hoạch lại cảng TP.HCM) đặt ra yêu cầu thiết kế cao hơn.'
              )}
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1 rounded-full bg-sky-50 text-sky-800 border border-sky-200">
            <TrendingUp className="w-3.5 h-3.5" />
            2027–2031 · Citations [3, 7, 8, 13, 15, 18, 28, 29, 33, 35, 36, 39]
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {table30Trends.map((tr, i) => (
            <div
              key={i}
              className="rounded-2xl bg-white border border-slate-200 shadow-sm p-4 flex flex-col justify-between space-y-3 hover:border-sky-300 transition"
            >
              <div className="space-y-1.5">
                <h4 className="font-bold text-slate-900 text-xs sm:text-sm">
                  {t(tr.titleEn, tr.titleVi)}
                </h4>
                <p className="text-xs text-slate-600 leading-relaxed">{t(tr.evEn, tr.evVi)}</p>
              </div>
              <div className="pt-2 border-t border-slate-100 flex items-start gap-1.5 text-[11px] font-medium text-emerald-800">
                <Info className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                <span>{t(tr.impEn, tr.impVi)}</span>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
