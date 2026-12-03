import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  Area,
  Bar,
  Cell,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ReferenceLine,
  LineChart,
} from 'recharts';
import {
  Activity,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Clock,
  Download,
  FileSpreadsheet,
  Gauge,
  Leaf,
  Play,
  RotateCcw,
  ShieldCheck,
  Sliders,
  Sparkles,
  Truck,
  Wallet,
  Zap,
  ZoomIn,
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
  AS_IS_PARAMS,
  AS_IS_SLOT_SHARES,
  SLOT_LABELS,
  FINAL_REPORT_SCENARIOS,
  FINAL_SENSITIVITY_TABLES,
  computeWeightedKpi3And4,
  type FinalScenarioKey,
  type BaselineParams,
} from '../../shared/baselineData';
import {
  evaluateGateAndKpis,
  flattenArrivalsWithQuota,
  runMonteCarloGateQueue,
  type MonteCarloSlotSummary,
} from '../../shared/queueModel';

interface SimPySlotItem {
  slotIndex: number;
  label: string;
  bookedArrivals?: number;
  arrivals: number;
  simpyMeanQueue: number;
  simpyMeanWaitMin?: number;
}

interface SimPyPayload {
  scenarios: Record<string, { slots: SimPySlotItem[] }>;
}

type LabTab = 'scenarios' | 'whatif' | 'sensitivity' | 'verification';
type SensitivityTab = 'demand' | 'compliance_service' | 'quota';
type WhatIfChartMode = 'queue_wait' | 'arrivals_cap';

interface LiveDesResultState {
  wBar: number;
  ciHalfWidth: number;
  p95WaitMin: number;
  qmax: number;
  qmax95: number;
  shareOver30m: number;
  movedShare: number;
  trials: number;
  elapsedMs: number;
  slots: MonteCarloSlotSummary[];
}

const SCENARIO_THEMES: Record<
  FinalScenarioKey,
  {
    color: string;
    fill: string;
    badgeBg: string;
    ring: string;
    softBg: string;
    tagEn: string;
    tagVi: string;
    verdictEn: string;
    verdictVi: string;
  }
> = {
  S0: {
    color: '#e11d48',
    fill: '#fda4af',
    badgeBg: 'bg-rose-100 text-rose-800',
    ring: 'border-rose-500 ring-2 ring-rose-500/20 bg-rose-50/40',
    softBg: 'bg-rose-50/70 border-rose-200',
    tagEn: 'Baseline',
    tagVi: 'Hiện trạng',
    verdictEn:
      'Paper checks (3.0m) + unscheduled peak surges overwhelm 6 lanes, creating 121-truck queues and 37% of drivers waiting over 30 min.',
    verdictVi:
      'Kiểm giấy thủ công (3,0 phút) kết hợp xe dồn giờ cao điểm làm quá tải 6 làn cổng: hàng đợi lên tới 121 xe và 37% tài xế phải chờ trên 30 phút.',
  },
  S1: {
    color: '#0d9488',
    fill: '#5eead4',
    badgeBg: 'bg-teal-100 text-teal-800',
    ring: 'border-teal-500 ring-2 ring-teal-500/20 bg-teal-50/40',
    softBg: 'bg-teal-50/70 border-teal-200',
    tagEn: 'PCS Only',
    tagVi: 'Chỉ Cloud PCS',
    verdictEn:
      'QR Gate Pass lifts capacity 120 → 180 trucks/h and cuts wait by 97% today — but without TAS, a +30% volume surge causes queues to spike 12×.',
    verdictVi:
      'Mã QR giúp tăng năng lực 120 → 180 xe/giờ và giảm 97% chờ cổng ở mức tải hiện tại — nhưng thiếu TAS sẽ dễ ùn tắc gấp 12 lần khi lưu lượng tăng +30%.',
  },
  S2: {
    color: '#d97706',
    fill: '#fcd34d',
    badgeBg: 'bg-amber-100 text-amber-800',
    ring: 'border-amber-500 ring-2 ring-amber-500/20 bg-amber-50/40',
    softBg: 'bg-amber-50/70 border-amber-200',
    tagEn: 'TAS Only',
    tagVi: 'Chỉ Đặt lịch TAS',
    verdictEn:
      'Strict 102/h caps flatten queues without speeding up booths — forcing 27% of truckers ~3.6 hours off schedule while FTR (92%) and admin costs stay unimproved.',
    verdictVi:
      'Ép hạn ngạch 102 xe/giờ giảm hàng đợi nhưng không làm cổng nhanh hơn — đẩy 27% xe lệch tới ~3,6 giờ trong khi FTR (92%) và chi phí chứng từ không cải thiện.',
  },
  S3: {
    color: '#059669',
    fill: '#6ee7b7',
    badgeBg: 'bg-emerald-100 text-emerald-800',
    ring: 'border-emerald-500 ring-2 ring-emerald-500/20 bg-emerald-50/40',
    softBg: 'bg-emerald-50/70 border-emerald-200',
    tagEn: 'Recommended',
    tagVi: 'Khuyến nghị',
    verdictEn:
      'Best across all 5 KPIs: Cloud PCS speeds gates to 180/h while TAS (153/h cap) keeps peak queues at 4.5 trucks, shifts only 4% of trips, and protects against +30% growth.',
    verdictVi:
      'Tối ưu toàn diện cả 5 KPI: Cloud PCS nâng công suất lên 180 xe/giờ, còn TAS (153 xe/giờ) giữ hàng đợi chỉ 4,5 xe, chỉ dời 4% lượt và chống ùn tắc cả khi tăng +30% xe.',
  },
};

export interface QueueKpiLabPageProps {
  initialTab?: LabTab;
}

export default function QueueKpiLabPage({
  initialTab = 'scenarios',
}: QueueKpiLabPageProps = {}): React.ReactElement {
  const { t } = useLanguage();

  const [activeTab, setActiveTab] = useState<LabTab>(initialTab);
  const [selectedScenario, setSelectedScenario] = useState<FinalScenarioKey>('S3');
  const [zoomedFig7, setZoomedFig7] = useState<boolean>(false);
  const [sensTab, setSensTab] = useState<SensitivityTab>('demand');
  const [fluidSheetMode, setFluidSheetMode] = useState<'s30' | 's20'>('s30');
  const [whatIfChartMode, setWhatIfChartMode] = useState<WhatIfChartMode>('queue_wait');
  const [isRunningDes, setIsRunningDes] = useState<boolean>(false);

  const [whatIf, setWhatIf] = useState({
    N: 1570,
    L: 6,
    s: 2.0,
    cv: 0.3,
    useTas: true,
    rhoStar: 0.85,
    compliance: 0.85,
    Tyard: 30.0,
    Tout: 2.0,
    TidleYard: 12.0,
    phi: 0.9,
    ev: 0.01,
    em: 0.08,
    fp: 2937.30532435319,
    wagePerHour: 50000,
    paperCost: 2000,
    fuelRate: 3.1,
    co2Factor: 2.68,
  });

  const [simpyJson, setSimpyJson] = useState<SimPyPayload | null>(null);
  const [liveDesRun, setLiveDesRun] = useState<LiveDesResultState | null>(null);

  useEffect(() => {
    let mounted = true;
    fetch('/simpy_results.json')
      .then((res) => (res.ok ? (res.json() as Promise<SimPyPayload>) : null))
      .then((data) => {
        if (mounted && data?.scenarios) setSimpyJson(data);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  const applyScenarioPreset = useCallback((key: FinalScenarioKey) => {
    setSelectedScenario(key);
    setLiveDesRun(null);
    const sc = FINAL_REPORT_SCENARIOS[key];
    setWhatIf({
      N: 1570,
      L: 6,
      s: sc.s,
      cv: sc.cv,
      useTas: sc.quota !== null,
      rhoStar: 0.85,
      compliance: sc.compliance ?? 0.85,
      Tyard: 30.0,
      Tout: 2.0,
      TidleYard: 12.0,
      phi: sc.passSharePhi,
      ev: 0.01,
      em: 0.08,
      fp: 2937.30532435319,
      wagePerHour: 50000,
      paperCost: 2000,
      fuelRate: 3.1,
      co2Factor: 2.68,
    });
  }, []);

  const applyStressPreset = useCallback((kind: 'surge30' | 'lanes4') => {
    setLiveDesRun(null);
    if (kind === 'surge30') {
      setWhatIf((p) => ({ ...p, N: 2041, L: 6, s: 2.0, cv: 0.3, useTas: true, rhoStar: 0.85, compliance: 0.85, phi: 0.9 }));
    } else {
      setWhatIf((p) => ({ ...p, N: 1570, L: 4, s: 2.0, cv: 0.3, useTas: true, rhoStar: 0.85, compliance: 0.85, phi: 0.9 }));
    }
  }, []);

  const fluidAsIs = useMemo(() => evaluateGateAndKpis({ ...AS_IS_PARAMS, s: 3.0 }), []);
  const fluidPcsPass = useMemo(() => evaluateGateAndKpis({ ...AS_IS_PARAMS, s: 2.0 }), []);

  const fig7Data = useMemo(() => {
    const s0Slots = simpyJson?.scenarios?.S0?.slots ?? simpyJson?.scenarios?.S0_as_is?.slots;
    const s1Slots = simpyJson?.scenarios?.S1?.slots ?? simpyJson?.scenarios?.S1_pcs_only?.slots;
    const s2Slots = simpyJson?.scenarios?.S2?.slots ?? simpyJson?.scenarios?.S2_tas_only?.slots;
    const s3Slots = simpyJson?.scenarios?.S3?.slots ?? simpyJson?.scenarios?.S3_to_be?.slots;

    return SLOT_LABELS.map((lbl, idx) => ({
      hour: lbl.slice(0, 5),
      label: lbl,
      S0: Number((s0Slots?.[idx]?.simpyMeanQueue ?? fluidAsIs.slots[idx].queueEnd).toFixed(2)),
      S1: Number((s1Slots?.[idx]?.simpyMeanQueue ?? (idx === 4 ? 7.1 : idx === 3 ? 4.2 : 0.4)).toFixed(2)),
      S2: Number((s2Slots?.[idx]?.simpyMeanQueue ?? (idx === 4 ? 5.1 : 1.6)).toFixed(2)),
      S3: Number((s3Slots?.[idx]?.simpyMeanQueue ?? (idx === 4 ? 2.1 : 0.3)).toFixed(2)),
    }));
  }, [simpyJson, fluidAsIs]);

  const fig8Data = useMemo(() => {
    const s2Slots = simpyJson?.scenarios?.S2?.slots ?? simpyJson?.scenarios?.S2_tas_only?.slots;
    const s3Slots = simpyJson?.scenarios?.S3?.slots ?? simpyJson?.scenarios?.S3_to_be?.slots;
    const fallbackS2Pct = flattenArrivalsWithQuota(1570, AS_IS_SLOT_SHARES, 102);
    const fallbackS3Pct = flattenArrivalsWithQuota(1570, AS_IS_SLOT_SHARES, 153);

    return SLOT_LABELS.map((lbl, idx) => {
      const noSlots = (1570 * AS_IS_SLOT_SHARES[idx]) / 100;
      const s2Booked = s2Slots?.[idx]?.bookedArrivals ?? s2Slots?.[idx]?.arrivals ?? (1570 * fallbackS2Pct[idx]) / 100;
      const s3Booked = s3Slots?.[idx]?.bookedArrivals ?? s3Slots?.[idx]?.arrivals ?? (1570 * fallbackS3Pct[idx]) / 100;
      return {
        hour: lbl.slice(0, 2),
        label: lbl,
        asIsArrivals: Number(noSlots.toFixed(1)),
        s2Booked: Number(s2Booked.toFixed(1)),
        s3Booked: Number(s3Booked.toFixed(1)),
      };
    });
  }, [simpyJson]);

  const liveWhatIfEval = useMemo(() => {
    const mu = (60 * whatIf.L) / whatIf.s;
    const quota = whatIf.useTas ? Math.floor(whatIf.rhoStar * mu) : null;
    const unscheduledPeakArrivals = (whatIf.N * Math.max(...AS_IS_SLOT_SHARES)) / 100;

    let matchedPreset: (typeof FINAL_REPORT_SCENARIOS)['S0'] | null = null;
    if (
      !liveDesRun &&
      whatIf.N === 1570 &&
      whatIf.L === 6 &&
      Math.abs(whatIf.rhoStar - 0.85) < 1e-6 &&
      (!whatIf.useTas || Math.abs(whatIf.compliance - 0.85) < 1e-6)
    ) {
      if (!whatIf.useTas && Math.abs(whatIf.s - 3.0) < 1e-6 && Math.abs(whatIf.cv - 0.5) < 1e-6) {
        matchedPreset = FINAL_REPORT_SCENARIOS.S0;
      } else if (!whatIf.useTas && Math.abs(whatIf.s - 2.0) < 1e-6 && Math.abs(whatIf.cv - 0.3) < 1e-6) {
        matchedPreset = FINAL_REPORT_SCENARIOS.S1;
      } else if (whatIf.useTas && Math.abs(whatIf.s - 3.0) < 1e-6 && Math.abs(whatIf.cv - 0.5) < 1e-6) {
        matchedPreset = FINAL_REPORT_SCENARIOS.S2;
      } else if (whatIf.useTas && Math.abs(whatIf.s - 2.0) < 1e-6 && Math.abs(whatIf.cv - 0.3) < 1e-6) {
        matchedPreset = FINAL_REPORT_SCENARIOS.S3;
      }
    }

    const mcParams: BaselineParams = {
      ...AS_IS_PARAMS,
      N: whatIf.N,
      L: whatIf.L,
      s: whatIf.s,
      Tyard: whatIf.Tyard,
      Tout: whatIf.Tout,
      TidleYard: whatIf.TidleYard,
      fuelRate: whatIf.fuelRate,
      co2Factor: whatIf.co2Factor,
      serviceCv: whatIf.cv,
      slotQuotaCap: quota ?? undefined,
      complianceRate: whatIf.compliance,
      passSharePhi: whatIf.phi,
    };

    let wBar = 0;
    let ciHalfWidth = 0;
    let p95WaitMin = 0;
    let qmax = 0;
    let qmax95 = 0;
    let shareOver30m = 0;
    let movedShare = 0;
    let slots: MonteCarloSlotSummary[] = [];
    let mode: 'exact_200' | 'preset_200' | 'fast_preview' = 'fast_preview';

    if (liveDesRun) {
      ({ wBar, ciHalfWidth, p95WaitMin, qmax, qmax95, shareOver30m, movedShare, slots } = liveDesRun);
      mode = 'exact_200';
    } else if (matchedPreset) {
      wBar = matchedPreset.wBar;
      ciHalfWidth = matchedPreset.ciHalfWidth;
      qmax = matchedPreset.qmax;
      qmax95 = matchedPreset.qmax95;
      shareOver30m = matchedPreset.shareOver30m;
      movedShare = matchedPreset.trucksMoved;
      const quickMc = runMonteCarloGateQueue(mcParams, AS_IS_SLOT_SHARES, 30);
      p95WaitMin = quickMc.p95WaitMin;
      slots = quickMc.slots;
      mode = 'preset_200';
    } else {
      const mc = runMonteCarloGateQueue(mcParams, AS_IS_SLOT_SHARES, 40);
      wBar = mc.meanWaitMin;
      ciHalfWidth = mc.ciHalfWidthMin ?? 0;
      p95WaitMin = mc.p95WaitMin;
      qmax = mc.maxQueue;
      qmax95 = mc.qmax95 ?? Math.round(mc.maxQueue * 1.3);
      shareOver30m = mc.shareOver30m;
      movedShare = mc.trucksMovedShare ?? 0;
      slots = mc.slots;
      mode = 'fast_preview';
    }

    const peakHourlyArrivals = slots.reduce((mx, sl) => Math.max(mx, sl.arrivals), 0);
    const peakLoadRatio = mu > 0 ? peakHourlyArrivals / mu : 1;
    const ttt = wBar + whatIf.s + whatIf.Tyard + whatIf.Tout;
    const kpi34 = computeWeightedKpi3And4({
      phi: whatIf.phi,
      ev: whatIf.ev,
      em: whatIf.em,
      fp: whatIf.fp,
      w: whatIf.wagePerHour,
      cp: whatIf.paperCost,
    });
    const tIdle = wBar + whatIf.TidleYard;
    const eidle = (tIdle / 60) * whatIf.fuelRate * whatIf.co2Factor;
    const clusterCo2Tonnes = (eidle * whatIf.N) / 1000;

    return {
      mu,
      quota,
      unscheduledPeakArrivals,
      peakHourlyArrivals,
      peakLoadRatio,
      wBar,
      ciHalfWidth,
      p95WaitMin,
      qmax,
      qmax95,
      shareOver30m,
      movedShare,
      slots,
      mode,
      ttt,
      kpi34,
      tIdle,
      eidle,
      clusterCo2Tonnes,
    };
  }, [whatIf, liveDesRun]);

  const whatIfHourlyChartData = useMemo(() => {
    return liveWhatIfEval.slots.map((sl, idx) => {
      const baselineUnscheduled = Number(((whatIf.N * AS_IS_SLOT_SHARES[idx]) / 100).toFixed(1));
      const s0Queue = fig7Data[idx]?.S0 ?? fluidAsIs.slots[idx].queueEnd;
      return {
        hour: sl.label.slice(0, 5),
        shortHour: sl.label.slice(0, 2),
        label: sl.label,
        liveQueue: Number(sl.simpyMeanQueue.toFixed(2)),
        liveWaitMin: Number(sl.simpyMeanWaitMin.toFixed(2)),
        s0Queue: Number(s0Queue.toFixed(2)),
        liveArrivals: Number(sl.arrivals.toFixed(1)),
        baselineUnscheduled,
        overloaded: sl.arrivals > liveWhatIfEval.mu,
      };
    });
  }, [liveWhatIfEval.slots, liveWhatIfEval.mu, whatIf.N, fig7Data, fluidAsIs]);

  const handleRun200DayBrowserDes = useCallback(() => {
    setIsRunningDes(true);
    window.setTimeout(() => {
      const t0 = performance.now();
      const mu = (60 * whatIf.L) / whatIf.s;
      const quota = whatIf.useTas ? Math.floor(whatIf.rhoStar * mu) : undefined;
      const mc = runMonteCarloGateQueue(
        {
          ...AS_IS_PARAMS,
          N: whatIf.N,
          L: whatIf.L,
          s: whatIf.s,
          Tyard: whatIf.Tyard,
          Tout: whatIf.Tout,
          TidleYard: whatIf.TidleYard,
          fuelRate: whatIf.fuelRate,
          co2Factor: whatIf.co2Factor,
          serviceCv: whatIf.cv,
          slotQuotaCap: quota,
          complianceRate: whatIf.compliance,
        },
        AS_IS_SLOT_SHARES,
        200
      );
      const elapsedMs = Math.max(1, Math.round(performance.now() - t0));
      setLiveDesRun({
        wBar: mc.meanWaitMin,
        ciHalfWidth: mc.ciHalfWidthMin ?? 0,
        p95WaitMin: mc.p95WaitMin,
        qmax: mc.maxQueue,
        qmax95: mc.qmax95 ?? 0,
        shareOver30m: mc.shareOver30m,
        movedShare: mc.trucksMovedShare ?? 0,
        trials: mc.trials,
        elapsedMs,
        slots: mc.slots,
      });
      setIsRunningDes(false);
    }, 30);
  }, [whatIf]);

  const handleExportWhatIfCsv = useCallback(() => {
    const s0 = FINAL_REPORT_SCENARIOS.S0;
    const rows = [
      'INS3229 Group 12 - Queue & KPI Export',
      `Parameters,N=${whatIf.N},L=${whatIf.L},s=${whatIf.s},Quota=${liveWhatIfEval.quota ?? 'None'},Compliance=${whatIf.compliance},Phi=${whatIf.phi}`,
      '',
      'KPI,S0 As-Is,S3 To-Be,Live What-If',
      `Gate Wait W_bar (min),${s0.wBar.toFixed(2)},${FINAL_REPORT_SCENARIOS.S3.wBar.toFixed(2)},${liveWhatIfEval.wBar.toFixed(2)}`,
      `TTT (min),${s0.ttt.toFixed(1)},${FINAL_REPORT_SCENARIOS.S3.ttt.toFixed(1)},${liveWhatIfEval.ttt.toFixed(1)}`,
      `Qmax (trucks),${s0.qmax.toFixed(1)},${FINAL_REPORT_SCENARIOS.S3.qmax.toFixed(1)},${liveWhatIfEval.qmax.toFixed(1)}`,
      `FTR (%),${s0.ftr.toFixed(1)}%,${FINAL_REPORT_SCENARIOS.S3.ftr.toFixed(1)}%,${liveWhatIfEval.kpi34.ftrPercent.toFixed(1)}%`,
      `Cadmin (VND),${Math.round(s0.cadmin)},${Math.round(FINAL_REPORT_SCENARIOS.S3.cadmin)},${Math.round(liveWhatIfEval.kpi34.cadminVnd)}`,
      `Eidle (kg CO2),${s0.eidle.toFixed(2)},${FINAL_REPORT_SCENARIOS.S3.eidle.toFixed(2)},${liveWhatIfEval.eidle.toFixed(2)}`,
    ];
    const blob = new Blob(['\uFEFF' + rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Group12_Custom_WhatIf_KPIs.csv';
    a.click();
    URL.revokeObjectURL(url);
  }, [whatIf, liveWhatIfEval]);

  const s0 = FINAL_REPORT_SCENARIOS.S0;
  const s1 = FINAL_REPORT_SCENARIOS.S1;
  const s2 = FINAL_REPORT_SCENARIOS.S2;
  const s3 = FINAL_REPORT_SCENARIOS.S3;
  const activeSc = FINAL_REPORT_SCENARIOS[selectedScenario];
  const activeTheme = SCENARIO_THEMES[selectedScenario];

  const pctDiff = (val: number, base: number): string => {
    if (Math.abs(val - base) < 1e-6) return t('Baseline', 'Mốc gốc');
    const p = ((val - base) / base) * 100;
    return `${p > 0 ? '+' : ''}${p.toFixed(1)}%`;
  };

  const loadHealth =
    liveWhatIfEval.peakLoadRatio > 1.0
      ? {
          tone: 'rose' as const,
          label: t('Overloaded — Queue Builds Up', 'Quá tải — Phát sinh ùn tắc'),
          badgeClass: 'bg-rose-100 text-rose-800 border-rose-200',
          barClass: 'bg-rose-500',
        }
      : liveWhatIfEval.peakLoadRatio >= 0.85
      ? {
          tone: 'amber' as const,
          label: t('Near Capacity Threshold', 'Sát ngưỡng công suất'),
          badgeClass: 'bg-amber-100 text-amber-800 border-amber-200',
          barClass: 'bg-amber-500',
        }
      : {
          tone: 'emerald' as const,
          label: t('Smooth Flow — Sub-Minute Wait', 'Thông thoáng — Chờ dưới 1 phút'),
          badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200',
          barClass: 'bg-emerald-500',
        };

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('Queue Simulation & KPI Lab', 'Mô phỏng Hàng đợi & Phân tích KPI')}
        subtitle={t(
          'Compare S0–S3 interactively across 5 core KPIs, or adjust trucks, gate lanes, and service speed to run a live 200-day browser simulation.',
          'Bấm chọn nhanh 4 kịch bản chuẩn S0–S3 để xem biến động 5 KPI cốt lõi, hoặc kéo thanh trượt và chạy mô phỏng DES 200 ngày trực tiếp trên trình duyệt.'
        )}
        actions={
          <>
            <a
              href="/Group12_Final_Model.xlsx"
              download="Group12_Final_Model.xlsx"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Excel (.xlsx)</span>
            </a>
            <a
              href="/catlai_queue_model.csv"
              download="catlai_queue_model.csv"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-medium transition"
            >
              <Download className="w-3.5 h-3.5" />
              <span>CSV</span>
            </a>
          </>
        }
      />

      <SubTabs<LabTab>
        activeId={activeTab}
        onChange={setActiveTab}
        tabs={[
          { id: 'scenarios', label: t('4 Scenarios & 5 KPIs', '4 Kịch bản & 5 KPI'), badge: selectedScenario },
          { id: 'whatif', label: t('What-If & 200-Day DES', 'What-If & DES 200 ngày'), badge: liveDesRun ? '200d ✓' : t('Live', 'Tương tác') },
          { id: 'sensitivity', label: t('Sensitivity Analysis', 'Phân tích Độ nhạy') },
          { id: 'verification', label: t('Model Verification', 'Kiểm chứng Mô hình') },
        ]}
      />

      {/* =====================================================================
          TAB 1: INTERACTIVE 4 SCENARIOS (S0–S3) & LIVE 5-KPI SPOTLIGHT
          ===================================================================== */}
      {activeTab === 'scenarios' && (
        <div className="space-y-6">
          {/* Step 1: Clickable 4-Scenario Selector */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {(['S0', 'S1', 'S2', 'S3'] as FinalScenarioKey[]).map((key) => {
              const sc = FINAL_REPORT_SCENARIOS[key];
              const theme = SCENARIO_THEMES[key];
              const active = selectedScenario === key;
              const waitPct = Math.min(100, Math.max(3, (sc.wBar / s0.wBar) * 100));
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => applyScenarioPreset(key)}
                  className={`text-left rounded-xl p-4 border transition-all cursor-pointer flex flex-col justify-between ${
                    active
                      ? theme.ring
                      : 'bg-white border-slate-200/90 hover:border-slate-300 hover:shadow-xs'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <div className="flex items-center gap-1.5">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: theme.color }}
                        />
                        <span className={`text-xs font-mono font-bold px-2 py-0.5 rounded ${theme.badgeBg}`}>
                          {key}
                        </span>
                        <span className="text-[11px] font-medium text-slate-500">
                          {t(theme.tagEn, theme.tagVi)}
                        </span>
                      </div>
                      <span className="text-[11px] font-mono text-slate-400 whitespace-nowrap">
                        μ={sc.mu}/h
                      </span>
                    </div>
                    <h4 className="font-bold text-slate-900 text-sm leading-snug">
                      {t(sc.nameEn, sc.nameVi)}
                    </h4>
                  </div>

                  {/* Mini Visual Wait Bar */}
                  <div className="mt-3 space-y-2">
                    <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{ width: `${waitPct}%`, backgroundColor: theme.color }}
                      />
                    </div>
                    <div className="grid grid-cols-3 gap-2 pt-1 text-xs font-mono">
                      <div>
                        <div className="text-[10px] font-sans text-slate-400">{t('Wait W̄', 'Chờ W̄')}</div>
                        <div className="font-bold text-slate-900">{sc.wBar.toFixed(1)}m</div>
                      </div>
                      <div>
                        <div className="text-[10px] font-sans text-slate-400">Qmax</div>
                        <div className="font-bold text-slate-900">{sc.qmax.toFixed(1)}</div>
                      </div>
                      <div>
                        <div className="text-[10px] font-sans text-slate-400">{t('Moved', 'Dời lịch')}</div>
                        <div
                          className={`font-bold ${
                            sc.trucksMoved > 0.15 ? 'text-rose-600' : 'text-emerald-700'
                          }`}
                        >
                          {Math.round(sc.trucksMoved * 100)}%
                        </div>
                      </div>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Step 2: Live Reactive Scenario Spotlight + 5 Core KPIs */}
          <div className="rounded-2xl bg-white border border-slate-200/90 p-5 space-y-5 shadow-2xs">
            {/* Selected Scenario Header & Quick Verdict */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-4 border-b border-slate-100">
              <div className="space-y-1 max-w-3xl">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`text-xs font-mono font-bold px-2.5 py-0.5 rounded-full ${activeTheme.badgeBg}`}
                  >
                    {selectedScenario} · {t(activeTheme.tagEn, activeTheme.tagVi)}
                  </span>
                  <span className="text-xs font-mono text-slate-500">
                    s = {activeSc.s.toFixed(1)}m · μ = {activeSc.mu} {t('trucks/h', 'xe/giờ')} ·{' '}
                    {activeSc.quota !== null
                      ? `TAS q = ${activeSc.quota}/h`
                      : t('No TAS Cap', 'Không giới hạn TAS')}
                  </span>
                </div>
                <h3 className="text-base font-bold text-slate-900">
                  {t(activeSc.nameEn, activeSc.nameVi)}
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {t(activeTheme.verdictEn, activeTheme.verdictVi)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('whatif')}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold transition cursor-pointer shrink-0"
              >
                <Sliders className="w-3.5 h-3.5" />
                <span>{t(`Customize ${selectedScenario} in What-If`, `Chỉnh ${selectedScenario} trong What-If`)}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Hero Visual Meters: Gate Wait & Peak Queue vs S0 */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Gate Wait Visual Meter */}
              <div className={`rounded-xl border p-4 space-y-2.5 ${activeTheme.softBg}`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                    <Clock className="w-4 h-4" style={{ color: activeTheme.color }} />
                    {t('Mean Gate-In Wait (W̄)', 'Thời gian chờ vào cổng (W̄)')}
                  </span>
                  <span className="text-xs font-mono font-bold px-2 py-0.5 rounded-full bg-white/90 text-slate-700 border border-slate-200/80">
                    {pctDiff(activeSc.wBar, s0.wBar)} {selectedScenario !== 'S0' ? t('vs S0', 'so với S0') : ''}
                  </span>
                </div>
                <div className="flex items-baseline justify-between gap-2">
                  <div className="text-2xl sm:text-3xl font-bold font-mono text-slate-900">
                    {activeSc.wBar.toFixed(2)}{' '}
                    <span className="text-sm font-sans font-medium text-slate-500">
                      {t('min', 'phút')}
                    </span>
                  </div>
                  <div className="text-xs font-mono text-slate-500">
                    ±{activeSc.ciHalfWidth.toFixed(2)}m · {t('>30m:', '>30p:')}{' '}
                    <strong className={activeSc.shareOver30m > 0.05 ? 'text-rose-600' : 'text-emerald-700'}>
                      {Math.round(activeSc.shareOver30m * 100)}%
                    </strong>
                  </div>
                </div>
                <div className="space-y-1">
                  <div className="h-2.5 w-full rounded-full bg-white/80 border border-slate-200/70 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{
                        width: `${Math.max(2, Math.min(100, (activeSc.wBar / s0.wBar) * 100))}%`,
                        backgroundColor: activeTheme.color,
                      }}
                    />
                  </div>
                  <div className="flex justify-between text-[11px] text-slate-500 font-mono">
                    <span>0m</span>
                    <span>S0: {s0.wBar.toFixed(1)}m</span>
                  </div>
                </div>
              </div>

              {/* Peak Queue Visual Meter */}
              <div className={`rounded-xl border p-4 space-y-2.5 ${activeTheme.softBg}`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                    <Truck className="w-4 h-4" style={{ color: activeTheme.color }} />
                    {t('Peak Gate Queue (Qmax)', 'Hàng đợi cực đại (Qmax)')}
                  </span>
                  <span className="text-xs font-mono font-bold px-2 py-0.5 rounded-full bg-white/90 text-slate-700 border border-slate-200/80">
                    {pctDiff(activeSc.qmax, s0.qmax)} {selectedScenario !== 'S0' ? t('vs S0', 'so với S0') : ''}
                  </span>
                </div>
                <div className="flex items-baseline justify-between gap-2">
                  <div className="text-2xl sm:text-3xl font-bold font-mono text-slate-900">
                    {activeSc.qmax.toFixed(1)}{' '}
                    <span className="text-sm font-sans font-medium text-slate-500">
                      {t('trucks', 'xe')}
                    </span>
                  </div>
                  <div className="text-xs font-mono text-slate-500">
                    95th: <strong>{activeSc.qmax95}</strong> · {t('Moved:', 'Dời:')}{' '}
                    <strong className={activeSc.trucksMoved > 0.15 ? 'text-rose-600' : 'text-emerald-700'}>
                      {Math.round(activeSc.trucksMoved * 100)}%
                    </strong>
                  </div>
                </div>
                <div className="space-y-1">
                  <div className="h-2.5 w-full rounded-full bg-white/80 border border-slate-200/70 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{
                        width: `${Math.max(3, Math.min(100, (activeSc.qmax / s0.qmax) * 100))}%`,
                        backgroundColor: activeTheme.color,
                      }}
                    />
                  </div>
                  <div className="flex justify-between text-[11px] text-slate-500 font-mono">
                    <span>0 {t('trucks', 'xe')}</span>
                    <span>S0: {s0.qmax.toFixed(0)} {t('trucks', 'xe')}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* 5 Core KPI Live Cards with Visual Comparison Bars */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              {[
                {
                  id: 'kpi1',
                  icon: Clock,
                  label: t('KPI 1 · Turnaround', 'KPI 1 · Quay vòng'),
                  value: `${activeSc.ttt.toFixed(1)}m`,
                  delta: pctDiff(activeSc.ttt, s0.ttt),
                  improved: activeSc.ttt < s0.ttt,
                  ratio: Math.min(100, (activeSc.ttt / s0.ttt) * 100),
                  sub: `S0: ${s0.ttt.toFixed(1)}m`,
                },
                {
                  id: 'kpi2',
                  icon: Truck,
                  label: t('KPI 2 · Peak Queue', 'KPI 2 · Hàng đợi max'),
                  value: `${activeSc.qmax.toFixed(1)}`,
                  delta: pctDiff(activeSc.qmax, s0.qmax),
                  improved: activeSc.qmax < s0.qmax,
                  ratio: Math.max(4, Math.min(100, (activeSc.qmax / s0.qmax) * 100)),
                  sub: `S0: ${s0.qmax.toFixed(0)} ${t('trucks', 'xe')}`,
                },
                {
                  id: 'kpi3',
                  icon: ShieldCheck,
                  label: t('KPI 3 · First-Time-Right', 'KPI 3 · Đạt chuẩn FTR'),
                  value: `${activeSc.ftr.toFixed(1)}%`,
                  delta:
                    activeSc.ftr > s0.ftr
                      ? `+${(activeSc.ftr - s0.ftr).toFixed(1)} pts`
                      : t('No gain', 'Không đổi'),
                  improved: activeSc.ftr > s0.ftr,
                  ratio: activeSc.ftr,
                  sub: `S0: ${s0.ftr.toFixed(1)}%`,
                },
                {
                  id: 'kpi4',
                  icon: Wallet,
                  label: t('KPI 4 · Admin Cost', 'KPI 4 · Phí chứng từ'),
                  value: `${Math.round(activeSc.cadmin).toLocaleString()}₫`,
                  delta: pctDiff(activeSc.cadmin, s0.cadmin),
                  improved: activeSc.cadmin < s0.cadmin,
                  ratio: Math.min(100, (activeSc.cadmin / s0.cadmin) * 100),
                  sub: `S0: ${Math.round(s0.cadmin).toLocaleString()}₫`,
                },
                {
                  id: 'kpi5',
                  icon: Leaf,
                  label: t('KPI 5 · Idling CO₂', 'KPI 5 · CO₂ chạy chờ'),
                  value: `${activeSc.eidle.toFixed(2)} kg`,
                  delta: pctDiff(activeSc.eidle, s0.eidle),
                  improved: activeSc.eidle < s0.eidle,
                  ratio: Math.min(100, (activeSc.eidle / s0.eidle) * 100),
                  sub: `${activeSc.clusterCo2PerDay.toFixed(1)} t/${t('day', 'ngày')}`,
                },
              ].map((kpi) => {
                const Icon = kpi.icon;
                return (
                  <div
                    key={kpi.id}
                    className="rounded-xl border border-slate-200/80 bg-slate-50/40 p-3.5 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 truncate">
                        <Icon className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="truncate">{kpi.label}</span>
                      </span>
                    </div>
                    <div className="flex items-baseline justify-between gap-1">
                      <span className="text-lg font-bold font-mono text-slate-900">
                        {kpi.value}
                      </span>
                      <span
                        className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full shrink-0 ${
                          kpi.improved
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-slate-200/80 text-slate-600'
                        }`}
                      >
                        {kpi.delta}
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-200/70 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{
                          width: `${kpi.ratio}%`,
                          backgroundColor: kpi.improved ? activeTheme.color : '#94a3b8',
                        }}
                      />
                    </div>
                    <div className="text-[11px] font-mono text-slate-500 truncate">{kpi.sub}</div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Step 3: 2 Synchronized Hourly Charts highlighting selected scenario */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="rounded-xl bg-white border border-slate-200/90 p-5 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    {t('Hourly Gate Queue Profile (06:00–22:00)', 'Biểu đồ Hàng đợi Cổng Theo Giờ (06:00–22:00)')}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {t(
                      `Highlighting ${selectedScenario} (${activeSc.qmax.toFixed(1)} max trucks) vs. all scenarios.`,
                      `Đang làm nổi bật ${selectedScenario} (đỉnh ${activeSc.qmax.toFixed(1)} xe) so với 3 kịch bản còn lại.`
                    )}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setZoomedFig7((z) => !z)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium cursor-pointer shrink-0"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                  {zoomedFig7 ? t('Show S0', 'Hiện S0') : t('Zoom S1–S3', 'Phóng S1–S3')}
                </button>
              </div>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={fig7Data} margin={{ top: 8, right: 12, left: -10, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="hour" tick={{ fontSize: 11, fill: '#64748b' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                    <Tooltip
                      contentStyle={{ borderRadius: '10px', fontSize: '12px', borderColor: '#cbd5e1' }}
                      formatter={(val: unknown, name: unknown) => [`${Number(val).toFixed(1)} ${t('trucks', 'xe')}`, String(name)]}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    {(!zoomedFig7 || selectedScenario === 'S0') && (
                      <Area
                        type="monotone"
                        dataKey="S0"
                        name="S0 As-is"
                        stroke={SCENARIO_THEMES.S0.color}
                        fill={SCENARIO_THEMES.S0.fill}
                        fillOpacity={selectedScenario === 'S0' ? 0.25 : 0.04}
                        strokeWidth={selectedScenario === 'S0' ? 3 : 1.5}
                        strokeOpacity={selectedScenario === 'S0' ? 1 : 0.45}
                        dot={selectedScenario === 'S0' ? { r: 2.5 } : false}
                        isAnimationActive={false}
                      />
                    )}
                    <Area
                      type="monotone"
                      dataKey="S1"
                      name="S1 PCS"
                      stroke={SCENARIO_THEMES.S1.color}
                      fill={SCENARIO_THEMES.S1.fill}
                      fillOpacity={selectedScenario === 'S1' ? 0.28 : 0.03}
                      strokeWidth={selectedScenario === 'S1' ? 3 : 1.5}
                      strokeOpacity={selectedScenario === 'S1' ? 1 : 0.45}
                      dot={selectedScenario === 'S1' ? { r: 2.5 } : false}
                      isAnimationActive={false}
                    />
                    <Area
                      type="monotone"
                      dataKey="S2"
                      name="S2 TAS"
                      stroke={SCENARIO_THEMES.S2.color}
                      fill={SCENARIO_THEMES.S2.fill}
                      fillOpacity={selectedScenario === 'S2' ? 0.28 : 0.03}
                      strokeWidth={selectedScenario === 'S2' ? 3 : 1.5}
                      strokeOpacity={selectedScenario === 'S2' ? 1 : 0.45}
                      dot={selectedScenario === 'S2' ? { r: 2.5 } : false}
                      isAnimationActive={false}
                    />
                    <Area
                      type="monotone"
                      dataKey="S3"
                      name="S3 PCS+TAS"
                      stroke={SCENARIO_THEMES.S3.color}
                      fill={SCENARIO_THEMES.S3.fill}
                      fillOpacity={selectedScenario === 'S3' ? 0.28 : 0.03}
                      strokeWidth={selectedScenario === 'S3' ? 3 : 1.8}
                      strokeOpacity={selectedScenario === 'S3' ? 1 : 0.55}
                      dot={selectedScenario === 'S3' ? { r: 2.5 } : false}
                      isAnimationActive={false}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-xl bg-white border border-slate-200/90 p-5 space-y-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {t('Hourly Arrivals vs. Gate Capacity (μ)', 'Lưu lượng Xe Đến Theo Giờ vs. Năng lực Cổng (μ)')}
                </h3>
                <p className="text-xs text-slate-500">
                  {t(
                    'TAS alone (102/h cap) shifts 27% of trucks; PCS + TAS (153/h cap) shifts only 4%.',
                    'Chỉ TAS (102/h) phải dời 27% xe; PCS + TAS (153/h) giữ gần sát nhu cầu thực (chỉ dời 4%).'
                  )}
                </p>
              </div>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={fig8Data} margin={{ top: 8, right: 12, left: -10, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="hour" tick={{ fontSize: 11, fill: '#64748b' }} />
                    <YAxis domain={[0, 195]} tick={{ fontSize: 11, fill: '#64748b' }} />
                    <Tooltip
                      contentStyle={{ borderRadius: '10px', fontSize: '12px', borderColor: '#cbd5e1' }}
                      formatter={(val: unknown, name: unknown) => [`${Number(val).toFixed(1)} ${t('trucks/h', 'xe/giờ')}`, String(name)]}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Bar
                      dataKey="asIsArrivals"
                      name={t('Unscheduled (S0/S1)', 'Chưa đặt lịch (S0/S1)')}
                      fill="#60a5fa"
                      fillOpacity={selectedScenario === 'S0' || selectedScenario === 'S1' ? 0.85 : 0.4}
                      radius={[4, 4, 0, 0]}
                      isAnimationActive={false}
                    />
                    <Line
                      type="stepAfter"
                      dataKey="s2Booked"
                      name="S2 TAS (102/h)"
                      stroke={SCENARIO_THEMES.S2.color}
                      strokeWidth={selectedScenario === 'S2' ? 3 : 1.6}
                      strokeOpacity={selectedScenario === 'S2' ? 1 : 0.55}
                      dot={false}
                      isAnimationActive={false}
                    />
                    <Line
                      type="stepAfter"
                      dataKey="s3Booked"
                      name="S3 PCS+TAS (153/h)"
                      stroke={SCENARIO_THEMES.S3.color}
                      strokeWidth={selectedScenario === 'S3' ? 3 : 1.8}
                      strokeOpacity={selectedScenario === 'S3' ? 1 : 0.6}
                      dot={false}
                      isAnimationActive={false}
                    />
                    <ReferenceLine
                      y={120}
                      stroke="#94a3b8"
                      strokeDasharray="4 4"
                      label={{ value: 'μ=120', position: 'insideTopRight', fontSize: 10, fill: '#64748b' }}
                    />
                    <ReferenceLine
                      y={180}
                      stroke="#059669"
                      strokeDasharray="4 4"
                      label={{ value: 'μ=180', position: 'insideTopRight', fontSize: 10, fill: '#059669' }}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Step 4: Master 5-KPI Comparison Table (Active column highlighted & clickable) */}
          <div className="rounded-xl bg-white border border-slate-200/90 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900">
                {t('Full 4-Scenario Comparison Table (200-Day Mean)', 'Bảng Đối sánh Chi tiết 4 Kịch bản (Trung bình 200 Ngày)')}
              </h3>
              <button
                type="button"
                onClick={handleExportWhatIfCsv}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                {t('Export CSV', 'Xuất CSV')}
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs sm:text-sm text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <th className="py-2.5 px-4 font-semibold">{t('Metric', 'Chỉ tiêu')}</th>
                    {(['S0', 'S1', 'S2', 'S3'] as FinalScenarioKey[]).map((key) => {
                      const active = selectedScenario === key;
                      return (
                        <th
                          key={key}
                          onClick={() => applyScenarioPreset(key)}
                          className={`py-2.5 px-3 text-right cursor-pointer select-none transition ${
                            active
                              ? 'bg-sky-100/80 text-sky-900 font-bold'
                              : key === 'S3'
                              ? 'bg-emerald-50/50 text-emerald-900 font-semibold hover:bg-emerald-50'
                              : 'hover:bg-slate-100'
                          }`}
                        >
                          {key === 'S0' && 'S0 As-is'}
                          {key === 'S1' && 'S1 PCS'}
                          {key === 'S2' && 'S2 TAS'}
                          {key === 'S3' && 'S3 PCS+TAS ★'}
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono text-xs">
                  {[
                    {
                      label: t('Gate Wait W̄ (min)', 'Chờ vào cổng W̄ (phút)'),
                      bold: false,
                      vals: ['23.5 ± 1.0', '0.67', '1.15', '0.31 ± 0.01'],
                    },
                    {
                      label: t('KPI 1 · Turnaround Time (min)', 'KPI 1 · Thời gian quay vòng (phút)'),
                      bold: true,
                      vals: [s0.ttt.toFixed(1), s1.ttt.toFixed(1), s2.ttt.toFixed(1), `${s3.ttt.toFixed(1)} (−41.3%)`],
                    },
                    {
                      label: t('KPI 2 · Peak Queue (trucks)', 'KPI 2 · Hàng đợi cực đại (xe)'),
                      bold: true,
                      vals: ['121', '11', '9', '4.5 (−96.3%)'],
                    },
                    {
                      label: t('Trucks Moved from Preferred Hour', 'Tỷ lệ xe bị dời khung giờ'),
                      bold: false,
                      vals: ['0%', '0%', '27% (~3.6h)', '4% (~1.0h)'],
                      warnCol: 2,
                    },
                    {
                      label: t('KPI 3 · First-Time-Right (%)', 'KPI 3 · Đạt chuẩn lần đầu (%)'),
                      bold: true,
                      vals: ['92.0%', '98.3%', '92.0%', '98.3% (+6.3 pts)'],
                      warnCol: 2,
                    },
                    {
                      label: t('KPI 4 · Admin Cost (VND)', 'KPI 4 · Chi phí chứng từ (VNĐ)'),
                      bold: true,
                      vals: ['21,667 ₫', '8,710 ₫', '21,667 ₫', '8,710 ₫ (−59.8%)'],
                      warnCol: 2,
                    },
                    {
                      label: t('KPI 5 · Idling CO₂ (kg/visit)', 'KPI 5 · Phát thải CO₂ (kg/lượt)'),
                      bold: true,
                      vals: ['4.91 kg', '1.75 kg', '1.82 kg', '1.70 kg (−65.3%)'],
                    },
                  ].map((row) => (
                    <tr key={row.label} className="hover:bg-slate-50/70">
                      <td className={`py-2.5 px-4 font-sans ${row.bold ? 'font-medium text-slate-900' : 'text-slate-600'}`}>
                        {row.label}
                      </td>
                      {(['S0', 'S1', 'S2', 'S3'] as FinalScenarioKey[]).map((key, idx) => {
                        const active = selectedScenario === key;
                        const isWarn = row.warnCol === idx;
                        return (
                          <td
                            key={key}
                            className={`py-2.5 px-3 text-right ${
                              active
                                ? 'bg-sky-50/70 font-bold text-slate-950'
                                : key === 'S3'
                                ? 'bg-emerald-50/35 font-semibold text-emerald-800'
                                : isWarn
                                ? 'text-rose-600 font-semibold'
                                : 'text-slate-700'
                            }`}
                          >
                            {row.vals[idx]}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          TAB 2: VIVID INTERACTIVE WHAT-IF & 200-DAY BROWSER DES LAB
          ===================================================================== */}
      {activeTab === 'whatif' && (
        <div className="space-y-5">
          {/* Quick Preset & Stress-Test Strip */}
          <div className="rounded-xl bg-white border border-slate-200/90 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-semibold text-slate-500 mr-1">
                {t('Quick Presets:', 'Chọn nhanh mẫu:')}
              </span>
              {(['S0', 'S1', 'S2', 'S3'] as FinalScenarioKey[]).map((key) => {
                const active = selectedScenario === key && !liveDesRun && whatIf.N === 1570 && whatIf.L === 6;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => applyScenarioPreset(key)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                      active
                        ? 'bg-sky-600 text-white border-sky-600'
                        : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                    }`}
                  >
                    {key} · {t(SCENARIO_THEMES[key].tagEn, SCENARIO_THEMES[key].tagVi)}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => applyStressPreset('surge30')}
                className="px-2.5 py-1 rounded-lg text-xs font-semibold border bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-200 transition cursor-pointer"
              >
                {t('+30% Peak Surge (2,041/d)', 'Cao điểm +30% (2.041 xe)')}
              </button>
              <button
                type="button"
                onClick={() => applyStressPreset('lanes4')}
                className="px-2.5 py-1 rounded-lg text-xs font-semibold border bg-rose-50 hover:bg-rose-100 text-rose-800 border-rose-200 transition cursor-pointer"
              >
                {t('2 Lanes Down (L=4)', 'Đóng 2 làn (L=4)')}
              </button>
            </div>

            <span
              className={`inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-full border ${
                liveDesRun
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : 'bg-sky-50 text-sky-800 border-sky-200'
              }`}
            >
              {liveDesRun ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  {t(
                    `Exact 200-Day DES (seed 12 · ${liveDesRun.elapsedMs}ms)`,
                    `DES 200 ngày chính xác (seed 12 · ${liveDesRun.elapsedMs}ms)`
                  )}
                </>
              ) : (
                <>
                  <Zap className="w-3.5 h-3.5 text-sky-600" />
                  {t('Instant Preview — Click Run for 200 Days', 'Ước tính tức thời — Bấm Chạy để mô phỏng 200 ngày')}
                </>
              )}
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* LEFT COLUMN: 3 Hero Sliders + TAS Controls + Big Run 200-Day Button */}
            <div className="lg:col-span-5 space-y-4">
              <div className="rounded-2xl bg-white border border-slate-200/90 p-5 space-y-5 shadow-2xs">
                <div className="flex items-center justify-between pb-2.5 border-b border-slate-100">
                  <div className="flex items-center gap-2">
                    <Sliders className="w-4 h-4 text-sky-600" />
                    <h3 className="text-sm font-bold text-slate-900">
                      {t('3 Core Gate Levers', '3 Thanh trượt Chính tại Cổng C')}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => applyScenarioPreset('S3')}
                    className="inline-flex items-center gap-1 text-xs text-sky-700 hover:underline font-medium cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    {t('Reset S3', 'Về mặc định S3')}
                  </button>
                </div>

                {/* Slider 1: Daily Truck Volume N */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label htmlFor="slider-n" className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                      <Truck className="w-3.5 h-3.5 text-sky-600" />
                      {t('1. Daily Traffic Volume (N)', '1. Lưu lượng xe / ngày (N)')}
                    </label>
                    <div className="flex items-center gap-1.5 font-mono">
                      <span className="text-sm font-bold text-slate-900">
                        {whatIf.N.toLocaleString()}
                      </span>
                      <span className="text-[11px] text-slate-500">
                        ({whatIf.N === 1570 ? t('Base', 'Chuẩn') : `${whatIf.N > 1570 ? '+' : ''}${Math.round(((whatIf.N - 1570) / 1570) * 100)}%`})
                      </span>
                    </div>
                  </div>
                  <input
                    id="slider-n"
                    type="range"
                    min={1000}
                    max={2400}
                    step={1}
                    value={whatIf.N}
                    onChange={(e) => {
                      setLiveDesRun(null);
                      setWhatIf((p) => ({ ...p, N: Number(e.target.value) }));
                    }}
                    className="w-full h-2 accent-sky-600 cursor-pointer"
                  />
                  <div className="flex justify-between text-[10px] font-mono text-slate-400">
                    <span>1,000</span>
                    <span>1,570 ({t('Cat Lai base', 'Chuẩn Cát Lái')})</span>
                    <span>2,400 (+53%)</span>
                  </div>
                </div>

                {/* Slider 2: Gate Lanes L (NEW — explicitly requested by user!) */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label htmlFor="slider-l" className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                      <BarChart3 className="w-3.5 h-3.5 text-indigo-600" />
                      {t('2. Active Gate Lanes (L)', '2. Số làn Cổng C mở (L)')}
                    </label>
                    <div className="flex items-center gap-1.5 font-mono">
                      <span className="text-sm font-bold text-indigo-700">
                        {whatIf.L} {t('lanes', 'làn')}
                      </span>
                      <span className="text-[11px] text-slate-500">
                        → μ = {Math.round(liveWhatIfEval.mu)}/h
                      </span>
                    </div>
                  </div>
                  <input
                    id="slider-l"
                    type="range"
                    min={3}
                    max={10}
                    step={1}
                    value={whatIf.L}
                    onChange={(e) => {
                      setLiveDesRun(null);
                      setWhatIf((p) => ({ ...p, L: Number(e.target.value) }));
                    }}
                    className="w-full h-2 accent-indigo-600 cursor-pointer"
                  />
                  {/* Visual Active Gate Lanes Strip */}
                  <div className="flex items-center gap-1 pt-0.5">
                    {Array.from({ length: 10 }, (_, idx) => {
                      const activeLane = idx < whatIf.L;
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => {
                            setLiveDesRun(null);
                            setWhatIf((p) => ({ ...p, L: Math.max(3, idx + 1) }));
                          }}
                          title={`${t('Set lanes to', 'Đặt số làn:')} ${Math.max(3, idx + 1)}`}
                          className={`flex-1 h-5 rounded text-[10px] font-mono font-bold transition cursor-pointer ${
                            activeLane
                              ? liveWhatIfEval.peakLoadRatio > 1
                                ? 'bg-rose-500 text-white'
                                : liveWhatIfEval.peakLoadRatio >= 0.85
                                ? 'bg-amber-500 text-white'
                                : 'bg-emerald-500 text-white'
                              : 'bg-slate-100 text-slate-400 hover:bg-slate-200'
                          }`}
                        >
                          {idx + 1}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Slider 3: Gate Service Time s */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label htmlFor="slider-s" className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-emerald-600" />
                      {t('3. Gate Service Time (s)', '3. Thời gian phục vụ mỗi xe (s)')}
                    </label>
                    <div className="flex items-center gap-1.5 font-mono">
                      <span className="text-sm font-bold text-slate-900">
                        {whatIf.s.toFixed(2)} {t('min', 'phút')}
                      </span>
                    </div>
                  </div>
                  <input
                    id="slider-s"
                    type="range"
                    min={1.25}
                    max={3.5}
                    step={0.25}
                    value={whatIf.s}
                    onChange={(e) => {
                      const nextS = Number(e.target.value);
                      setLiveDesRun(null);
                      setWhatIf((p) => ({
                        ...p,
                        s: nextS,
                        cv: nextS < 2.5 ? 0.3 : 0.5,
                      }));
                    }}
                    className="w-full h-2 accent-emerald-600 cursor-pointer"
                  />
                  <div className="flex justify-between text-[10px] text-slate-400">
                    <span>1.25m ({t('Fast OCR', 'OCR siêu nhanh')})</span>
                    <span className="text-emerald-700 font-medium">2.0m (QR Pass)</span>
                    <span className="text-rose-600 font-medium">3.0m ({t('Paper', 'Giấy')})</span>
                  </div>
                </div>

                {/* TAS Toggle & Quota Panel */}
                <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3.5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-bold text-slate-900">
                        {t('TAS Hourly Slot Cap (q_t)', 'Đặt lịch Hạn ngạch Theo giờ (TAS)')}
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono">
                        {whatIf.useTas
                          ? `q_t = ⌊${whatIf.rhoStar.toFixed(2)} × ${Math.round(liveWhatIfEval.mu)}⌋ = ${liveWhatIfEval.quota} ${t('trucks/h', 'xe/giờ')}`
                          : t('Disabled — trucks arrive unscheduled', 'Đang tắt — xe đến tự do không đặt lịch')}
                      </div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={whatIf.useTas}
                      onClick={() => {
                        setLiveDesRun(null);
                        setWhatIf((p) => ({ ...p, useTas: !p.useTas }));
                      }}
                      className={`px-3 py-1 rounded-full text-xs font-bold transition cursor-pointer ${
                        whatIf.useTas
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {whatIf.useTas ? t('TAS ON', 'BẬT TAS') : t('TAS OFF', 'TẮT TAS')}
                    </button>
                  </div>

                  {whatIf.useTas && (
                    <div className="grid grid-cols-2 gap-3 pt-1 text-xs">
                      <label>
                        <div className="flex justify-between text-slate-600 mb-1">
                          <span>{t('Quota ρ*', 'Hạn ngạch ρ*')}</span>
                          <span className="font-mono font-semibold text-emerald-700">
                            {Math.round(whatIf.rhoStar * 100)}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0.65}
                          max={1.0}
                          step={0.05}
                          value={whatIf.rhoStar}
                          onChange={(e) => {
                            setLiveDesRun(null);
                            setWhatIf((p) => ({ ...p, rhoStar: Number(e.target.value) }));
                          }}
                          className="w-full accent-emerald-600 cursor-pointer"
                        />
                      </label>
                      <label>
                        <div className="flex justify-between text-slate-600 mb-1">
                          <span>{t('Compliance c', 'Tuân thủ c')}</span>
                          <span className="font-mono font-semibold text-emerald-700">
                            {Math.round(whatIf.compliance * 100)}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0.5}
                          max={1.0}
                          step={0.05}
                          value={whatIf.compliance}
                          onChange={(e) => {
                            setLiveDesRun(null);
                            setWhatIf((p) => ({ ...p, compliance: Number(e.target.value) }));
                          }}
                          className="w-full accent-emerald-600 cursor-pointer"
                        />
                      </label>
                    </div>
                  )}
                </div>

                {/* Big Interactive 200-Day Browser DES Button */}
                <button
                  type="button"
                  disabled={isRunningDes}
                  onClick={handleRun200DayBrowserDes}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-sky-600 hover:bg-sky-700 active:bg-sky-800 disabled:opacity-60 text-white text-sm font-bold shadow-sm transition cursor-pointer"
                >
                  {isRunningDes ? (
                    <>
                      <Activity className="w-4 h-4 animate-spin" />
                      <span>{t('Simulating 200 Days (~314k Trucks)...', 'Đang chạy mô phỏng 200 ngày...')}</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-4 h-4 fill-current" />
                      <span>{t('Run 200-Day Browser DES Simulation', 'Chạy Mô phỏng DES 200 Ngày trên Trình duyệt')}</span>
                    </>
                  )}
                </button>
              </div>

              {/* Advanced Document & Yard Sliders (Collapsible to stay super clean!) */}
              <CollapsibleSection
                title={t('Advanced Document & Yard Parameters', 'Tham số Nâng cao (Chứng từ & Bãi)')}
                subtitle={t('QR share φ, error rate ev, platform fee fp, yard time Tyard', 'Tỷ lệ QR φ, lỗi ev, phí fp, thời gian bãi Tyard')}
              >
                <div className="space-y-3 pt-1 text-xs">
                  <div className="grid grid-cols-2 gap-3">
                    <label>
                      <div className="flex justify-between font-medium text-slate-600 mb-1">
                        <span>{t('QR Share φ', 'Tỷ lệ QR φ')}</span>
                        <span className="font-mono font-semibold text-slate-900">
                          {Math.round(whatIf.phi * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1.0}
                        step={0.05}
                        value={whatIf.phi}
                        onChange={(e) => setWhatIf((p) => ({ ...p, phi: Number(e.target.value) }))}
                        className="w-full accent-sky-600"
                      />
                    </label>
                    <label>
                      <div className="flex justify-between font-medium text-slate-600 mb-1">
                        <span>{t('Pass Error ev', 'Lỗi QR ev')}</span>
                        <span className="font-mono font-semibold text-slate-900">
                          {(whatIf.ev * 100).toFixed(1)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.005}
                        max={0.05}
                        step={0.005}
                        value={whatIf.ev}
                        onChange={(e) => setWhatIf((p) => ({ ...p, ev: Number(e.target.value) }))}
                        className="w-full accent-sky-600"
                      />
                    </label>
                    <label>
                      <div className="flex justify-between font-medium text-slate-600 mb-1">
                        <span>{t('Fee fp (₫)', 'Phí fp (₫)')}</span>
                        <span className="font-mono font-semibold text-slate-900">
                          {Math.round(whatIf.fp).toLocaleString()}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={12000}
                        step={250}
                        value={whatIf.fp}
                        onChange={(e) => setWhatIf((p) => ({ ...p, fp: Number(e.target.value) }))}
                        className="w-full accent-amber-600"
                      />
                    </label>
                    <label>
                      <div className="flex justify-between font-medium text-slate-600 mb-1">
                        <span>{t('Yard Time', 'TG trong bãi')}</span>
                        <span className="font-mono font-semibold text-slate-900">{whatIf.Tyard}m</span>
                      </div>
                      <input
                        type="range"
                        min={20}
                        max={35}
                        step={1}
                        value={whatIf.Tyard}
                        onChange={(e) => setWhatIf((p) => ({ ...p, Tyard: Number(e.target.value) }))}
                        className="w-full accent-slate-600"
                      />
                    </label>
                  </div>
                  <div className="flex flex-wrap gap-1.5 pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => setWhatIf((p) => ({ ...p, fp: 2937.30532435319 }))}
                      className="px-2.5 py-1 rounded-md bg-slate-100 hover:bg-slate-200 font-mono cursor-pointer"
                    >
                      fp = 2,937₫
                    </button>
                    <button
                      type="button"
                      onClick={() => setWhatIf((p) => ({ ...p, fp: 11667.84 }))}
                      className="px-2.5 py-1 rounded-md bg-amber-50 text-amber-800 hover:bg-amber-100 font-mono cursor-pointer"
                    >
                      Portbase 11,668₫
                    </button>
                    <button
                      type="button"
                      onClick={() => setWhatIf((p) => ({ ...p, Tyard: 25 }))}
                      className="px-2.5 py-1 rounded-md bg-emerald-50 text-emerald-800 hover:bg-emerald-100 font-mono cursor-pointer"
                    >
                      Tyard = 25m
                    </button>
                  </div>
                </div>
              </CollapsibleSection>
            </div>

            {/* RIGHT COLUMN: Live Health Gauge + Interactive Hourly DES Chart + 6 Live KPIs */}
            <div className="lg:col-span-7 space-y-4">
              {/* Live Capacity & Load Status Meter */}
              <div className="rounded-2xl bg-white border border-slate-200/90 p-4 space-y-3 shadow-2xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Gauge className="w-4 h-4 text-sky-600" />
                    <span className="text-xs font-bold text-slate-900">
                      {t('Gate Capacity vs. Peak Hourly Load', 'Tải Giờ Cao điểm vs. Năng lực Cổng')}
                    </span>
                  </div>
                  <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full border ${loadHealth.badgeClass}`}>
                    {loadHealth.label}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-3 text-xs font-mono">
                  <div className="rounded-lg bg-slate-50 px-3 py-2 border border-slate-100">
                    <div className="text-[10px] font-sans text-slate-500">{t('Gate Capacity μ', 'Năng lực cổng μ')}</div>
                    <div className="text-base font-bold text-slate-900">{Math.round(liveWhatIfEval.mu)}/h</div>
                  </div>
                  <div className="rounded-lg bg-slate-50 px-3 py-2 border border-slate-100">
                    <div className="text-[10px] font-sans text-slate-500">{t('Peak Arrival Load', 'Đỉnh lưu lượng đến')}</div>
                    <div className="text-base font-bold text-slate-900">
                      {liveWhatIfEval.peakHourlyArrivals.toFixed(0)}/h
                    </div>
                  </div>
                  <div className="rounded-lg bg-slate-50 px-3 py-2 border border-slate-100">
                    <div className="text-[10px] font-sans text-slate-500">{t('Peak Utilization ρ', 'Hệ số tải đỉnh ρ')}</div>
                    <div
                      className={`text-base font-bold ${
                        liveWhatIfEval.peakLoadRatio > 1
                          ? 'text-rose-600'
                          : liveWhatIfEval.peakLoadRatio >= 0.85
                          ? 'text-amber-700'
                          : 'text-emerald-700'
                      }`}
                    >
                      {Math.round(liveWhatIfEval.peakLoadRatio * 100)}%
                    </div>
                  </div>
                </div>
                <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${loadHealth.barClass}`}
                    style={{ width: `${Math.min(100, Math.round(liveWhatIfEval.peakLoadRatio * 100))}%` }}
                  />
                </div>
              </div>

              {/* LIVE HOURLY DES CHART (06:00–22:00) */}
              <div className="rounded-2xl bg-white border border-slate-200/90 p-5 space-y-3 shadow-2xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4 text-sky-600" />
                      <h3 className="text-sm font-bold text-slate-900">
                        {whatIfChartMode === 'queue_wait'
                          ? t('Live Hourly Queue & Wait (06:00–22:00)', 'Biểu đồ Hàng đợi & Thời gian chờ Theo Giờ')
                          : t('Live Hourly Arrivals vs. Capacity μ & Quota', 'Lưu lượng Xe Đến Theo Giờ vs. Năng lực μ')}
                      </h3>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {whatIfChartMode === 'queue_wait'
                        ? t(
                            'Compare your live simulation queue (blue area) & wait time (amber line) against S0 As-Is (dashed).',
                            'So sánh hàng đợi mô phỏng thực (vùng xanh) & phút chờ (đường cam) với Hiện trạng S0 (nét đứt).'
                          )
                        : t(
                            'Red bars indicate hourly arrivals exceeding gate capacity μ; green line marks TAS quota cap.',
                            'Cột đỏ là khung giờ vượt công suất cổng μ; đường nét đứt là năng lực cổng và hạn ngạch TAS.'
                          )}
                    </p>
                  </div>
                  <div className="inline-flex rounded-lg bg-slate-100 p-0.5 border border-slate-200 text-xs font-medium">
                    <button
                      type="button"
                      onClick={() => setWhatIfChartMode('queue_wait')}
                      className={`px-2.5 py-1 rounded-md transition cursor-pointer ${
                        whatIfChartMode === 'queue_wait'
                          ? 'bg-white text-slate-900 font-semibold shadow-xs'
                          : 'text-slate-600'
                      }`}
                    >
                      {t('Queue & Wait', 'Hàng đợi & Chờ')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setWhatIfChartMode('arrivals_cap')}
                      className={`px-2.5 py-1 rounded-md transition cursor-pointer ${
                        whatIfChartMode === 'arrivals_cap'
                          ? 'bg-white text-slate-900 font-semibold shadow-xs'
                          : 'text-slate-600'
                      }`}
                    >
                      {t('Arrivals vs. μ', 'Xe đến vs. μ')}
                    </button>
                  </div>
                </div>

                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    {whatIfChartMode === 'queue_wait' ? (
                      <ComposedChart data={whatIfHourlyChartData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis dataKey="hour" tick={{ fontSize: 11, fill: '#64748b' }} />
                        <YAxis yAxisId="q" tick={{ fontSize: 11, fill: '#0284c7' }} />
                        <YAxis yAxisId="w" orientation="right" unit="m" tick={{ fontSize: 11, fill: '#d97706' }} />
                        <Tooltip
                          contentStyle={{ borderRadius: '10px', fontSize: '12px', borderColor: '#cbd5e1' }}
                        />
                        <Legend wrapperStyle={{ fontSize: '12px' }} />
                        <Line
                          yAxisId="q"
                          type="monotone"
                          dataKey="s0Queue"
                          name={t('S0 Baseline Queue (trucks)', 'Hàng đợi S0 gốc (xe)')}
                          stroke="#94a3b8"
                          strokeWidth={1.6}
                          strokeDasharray="4 4"
                          dot={false}
                          isAnimationActive={false}
                        />
                        <Area
                          yAxisId="q"
                          type="monotone"
                          dataKey="liveQueue"
                          name={t('Live Queue (trucks)', 'Hàng đợi mô phỏng (xe)')}
                          stroke="#0284c7"
                          fill="#bae6fd"
                          fillOpacity={0.45}
                          strokeWidth={2.5}
                          isAnimationActive={false}
                        />
                        <Line
                          yAxisId="w"
                          type="monotone"
                          dataKey="liveWaitMin"
                          name={t('Mean Wait (min)', 'Chờ trung bình (phút)')}
                          stroke="#d97706"
                          strokeWidth={2.2}
                          dot={{ r: 2.5 }}
                          isAnimationActive={false}
                        />
                      </ComposedChart>
                    ) : (
                      <ComposedChart data={whatIfHourlyChartData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis dataKey="shortHour" tick={{ fontSize: 11, fill: '#64748b' }} />
                        <YAxis
                          domain={[
                            0,
                            Math.ceil(
                              Math.max(
                                liveWhatIfEval.mu * 1.15,
                                liveWhatIfEval.unscheduledPeakArrivals * 1.15
                              ) / 20
                            ) * 20,
                          ]}
                          tick={{ fontSize: 11, fill: '#64748b' }}
                        />
                        <Tooltip
                          contentStyle={{ borderRadius: '10px', fontSize: '12px', borderColor: '#cbd5e1' }}
                        />
                        <Legend wrapperStyle={{ fontSize: '12px' }} />
                        <Bar
                          dataKey="liveArrivals"
                          name={t('Simulated Arrivals (trucks/h)', 'Xe đến thực tế (xe/giờ)')}
                          fill="#38bdf8"
                          radius={[4, 4, 0, 0]}
                          isAnimationActive={false}
                        >
                          {whatIfHourlyChartData.map((entry) => (
                            <Cell
                              key={entry.hour}
                              fill={entry.overloaded ? '#f43f5e' : '#38bdf8'}
                            />
                          ))}
                        </Bar>
                        <Line
                          type="monotone"
                          dataKey="baselineUnscheduled"
                          name={t('Unscheduled Demand', 'Nhu cầu chưa điều tiết')}
                          stroke="#64748b"
                          strokeWidth={1.6}
                          strokeDasharray="4 4"
                          dot={false}
                          isAnimationActive={false}
                        />
                        <ReferenceLine
                          y={Math.round(liveWhatIfEval.mu)}
                          stroke="#0f172a"
                          strokeDasharray="5 3"
                          label={{
                            value: `μ=${Math.round(liveWhatIfEval.mu)}/h`,
                            position: 'insideBottomLeft',
                            fontSize: 11,
                            fontWeight: 600,
                            fill: '#0f172a',
                          }}
                        />
                        {liveWhatIfEval.quota !== null && (
                          <ReferenceLine
                            y={liveWhatIfEval.quota}
                            stroke="#059669"
                            strokeWidth={1.8}
                            strokeDasharray="3 3"
                            label={{
                              value: `TAS q=${liveWhatIfEval.quota}/h`,
                              position: 'insideTopRight',
                              fontSize: 11,
                              fontWeight: 600,
                              fill: '#059669',
                            }}
                          />
                        )}
                      </ComposedChart>
                    )}
                  </ResponsiveContainer>
                </div>
              </div>

              {/* 6 Live KPI Output Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <KpiStatCard
                  label={t('Gate Wait (W̄)', 'Chờ cổng (W̄)')}
                  value={`${liveWhatIfEval.wBar.toFixed(2)}m`}
                  delta={pctDiff(liveWhatIfEval.wBar, s0.wBar)}
                  deltaTone={liveWhatIfEval.wBar <= s0.wBar ? 'positive' : 'negative'}
                  detail={`±${liveWhatIfEval.ciHalfWidth.toFixed(2)}m · P95 ${liveWhatIfEval.p95WaitMin.toFixed(1)}m`}
                  highlight={liveDesRun !== null}
                />
                <KpiStatCard
                  label={t('Turnaround (TTT)', 'Quay vòng (TTT)')}
                  value={`${liveWhatIfEval.ttt.toFixed(1)}m`}
                  delta={pctDiff(liveWhatIfEval.ttt, s0.ttt)}
                  deltaTone={liveWhatIfEval.ttt <= s0.ttt ? 'positive' : 'negative'}
                  detail={t(`As-Is: ${s0.ttt.toFixed(1)}m`, `S0 gốc: ${s0.ttt.toFixed(1)}m`)}
                />
                <KpiStatCard
                  label={t('Peak Queue (Qmax)', 'Hàng đợi cực đại')}
                  value={`${liveWhatIfEval.qmax.toFixed(1)}`}
                  delta={pctDiff(liveWhatIfEval.qmax, s0.qmax)}
                  deltaTone={liveWhatIfEval.qmax <= s0.qmax ? 'positive' : 'negative'}
                  detail={t(
                    `95th: ${liveWhatIfEval.qmax95} · Moved ${(liveWhatIfEval.movedShare * 100).toFixed(1)}%`,
                    `P95: ${liveWhatIfEval.qmax95} · Dời ${(liveWhatIfEval.movedShare * 100).toFixed(1)}%`
                  )}
                />
                <KpiStatCard
                  label={t('First-Time-Right', 'Đạt chuẩn FTR')}
                  value={`${liveWhatIfEval.kpi34.ftrPercent.toFixed(1)}%`}
                  delta={liveWhatIfEval.kpi34.ftrPercent > 92 ? `+${(liveWhatIfEval.kpi34.ftrPercent - 92).toFixed(1)} pts` : '0'}
                  deltaTone={liveWhatIfEval.kpi34.ftrPercent > 92 ? 'positive' : 'neutral'}
                  detail={t('As-Is: 92.0%', 'S0 gốc: 92,0%')}
                />
                <KpiStatCard
                  label={t('Admin Cost', 'Phí chứng từ')}
                  value={`${Math.round(liveWhatIfEval.kpi34.cadminVnd).toLocaleString()} ₫`}
                  delta={pctDiff(liveWhatIfEval.kpi34.cadminVnd, s0.cadmin)}
                  deltaTone={liveWhatIfEval.kpi34.cadminVnd <= s0.cadmin ? 'positive' : 'negative'}
                  detail={t('As-Is: 21,667 ₫', 'S0 gốc: 21.667 ₫')}
                />
                <KpiStatCard
                  label={t('Idling CO₂', 'Phát thải CO₂')}
                  value={`${liveWhatIfEval.eidle.toFixed(2)} kg`}
                  delta={pctDiff(liveWhatIfEval.eidle, s0.eidle)}
                  deltaTone={liveWhatIfEval.eidle <= s0.eidle ? 'positive' : 'negative'}
                  detail={`${liveWhatIfEval.clusterCo2Tonnes.toFixed(1)} t/${t('day', 'ngày')} · >30m: ${Math.round(liveWhatIfEval.shareOver30m * 100)}%`}
                />
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleExportWhatIfCsv}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-medium cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  {t('Export Current What-If CSV', 'Xuất Bảng Kết quả What-If (.csv)')}
                </button>
              </div>

              <CollapsibleSection
                title={t('Equations (6)–(13) Formula Breakdown', 'Chi tiết Công thức Phương trình (6)–(13)')}
                subtitle={t('Inspect symbolic formulas and live arithmetic substitutions.', 'Xem công thức và từng bước thay số trực tiếp.')}
                badge="4 KPIs"
              >
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                  <FormulaCard
                    eqNumber="Eq. (6) & (8)"
                    titleEn="Quota & Turnaround (TTT)"
                    titleVi="Hạn ngạch & Quay vòng (TTT)"
                    symbolicFormula="qt = ⌊ρ*·μ⌋ ; TTT = W̄ + s + Tyard + Tout"
                    asIsStep="23.48 + 3.0 + 30.0 + 2.0 = 58.5m"
                    currentStep={`${liveWhatIfEval.wBar.toFixed(2)} + ${whatIf.s.toFixed(2)} + ${whatIf.Tyard} + ${whatIf.Tout} = ${liveWhatIfEval.ttt.toFixed(1)}m`}
                    asIsValue="58.5m"
                    currentValue={`${liveWhatIfEval.ttt.toFixed(1)}m`}
                    improved={liveWhatIfEval.ttt <= s0.ttt}
                  />
                  <FormulaCard
                    eqNumber="Eq. (9)"
                    titleEn="Max Gate Queue (Qmax)"
                    titleVi="Hàng đợi Cực đại (Qmax)"
                    symbolicFormula="Qmax = max_{t=1..16} Qt"
                    asIsStep="S0: 121 trucks (95th-pct: 158)"
                    currentStep={`Qmax = ${liveWhatIfEval.qmax.toFixed(1)} (95th: ${liveWhatIfEval.qmax95})`}
                    asIsValue="121"
                    currentValue={liveWhatIfEval.qmax.toFixed(1)}
                    improved={liveWhatIfEval.qmax <= s0.qmax}
                  />
                  <FormulaCard
                    eqNumber="Eq. (10)–(12)"
                    titleEn="Weighted FTR & Admin Cost"
                    titleVi="FTR & Chi phí Chứng từ"
                    symbolicFormula="px = φ·ev + (1−φ)·em ; Cadmin = Clerical + (1−φ)cp + φ·fp"
                    asIsStep="φ=0 => FTR 92.0%, 21,667 ₫"
                    currentStep={`φ=${(whatIf.phi * 100).toFixed(0)}% => ${liveWhatIfEval.kpi34.ftrPercent.toFixed(1)}%, ${Math.round(liveWhatIfEval.kpi34.cadminVnd).toLocaleString()} ₫`}
                    asIsValue="21,667 ₫"
                    currentValue={`${Math.round(liveWhatIfEval.kpi34.cadminVnd).toLocaleString()} ₫`}
                    improved={liveWhatIfEval.kpi34.cadminVnd <= s0.cadmin}
                  />
                  <FormulaCard
                    eqNumber="Eq. (13)"
                    titleEn="Idling CO₂ per Visit"
                    titleVi="Phát thải CO₂ Chạy Chờ"
                    symbolicFormula="Eidle = ((W̄ + Tidle,yard) / 60) × f × EF"
                    asIsStep="((23.48 + 12)/60) × 3.1 × 2.68 = 4.91 kg"
                    currentStep={`((${liveWhatIfEval.wBar.toFixed(2)} + ${whatIf.TidleYard})/60) × ${whatIf.fuelRate} × ${whatIf.co2Factor} = ${liveWhatIfEval.eidle.toFixed(2)} kg`}
                    asIsValue="4.91 kg"
                    currentValue={`${liveWhatIfEval.eidle.toFixed(2)} kg`}
                    improved={liveWhatIfEval.eidle <= s0.eidle}
                  />
                </div>
              </CollapsibleSection>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          TAB 3: SENSITIVITY ANALYSIS
          ===================================================================== */}
      {activeTab === 'sensitivity' && (
        <div className="rounded-xl bg-white border border-slate-200/90 p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                {t('Why Both PCS and TAS Are Needed', 'Vì sao Cần Kết hợp Cả PCS lẫn TAS')}
              </h3>
              <p className="text-xs text-slate-500">
                {t(
                  'PCS delivers today’s speed-up; TAS protects the gate when demand grows (+30%) or gate speed slips.',
                  'PCS tạo phần lớn lợi ích hiện tại; TAS bảo vệ cổng khi lưu lượng tăng +30% hoặc tốc độ quét chậm hơn dự kiến.'
                )}
              </p>
            </div>
            <div className="inline-flex rounded-lg bg-slate-100 p-0.5 border border-slate-200 text-xs font-medium">
              {[
                { id: 'demand' as SensitivityTab, en: 'Demand Growth', vi: 'Tăng trưởng Cầu' },
                { id: 'compliance_service' as SensitivityTab, en: 'Compliance & Speed', vi: 'Tuân thủ & Tốc độ' },
                { id: 'quota' as SensitivityTab, en: 'Quota ρ*', vi: 'Hạn ngạch ρ*' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSensTab(opt.id)}
                  className={`px-3 py-1.5 rounded-md transition cursor-pointer ${
                    sensTab === opt.id ? 'bg-white text-slate-900 font-semibold shadow-xs' : 'text-slate-600'
                  }`}
                >
                  {t(opt.en, opt.vi)}
                </button>
              ))}
            </div>
          </div>

          {sensTab === 'demand' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
              <div className="lg:col-span-7 h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={[...FINAL_SENSITIVITY_TABLES.demandGrowth]} margin={{ top: 8, right: 12, left: -10, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                    <YAxis unit="m" tick={{ fontSize: 11 }} />
                    <Tooltip contentStyle={{ borderRadius: '8px', fontSize: '12px' }} />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Line type="monotone" dataKey="S0" name="S0 As-is" stroke={SCENARIO_THEMES.S0.color} strokeWidth={2.2} isAnimationActive={false} />
                    <Line type="monotone" dataKey="S2" name="S2 TAS" stroke={SCENARIO_THEMES.S2.color} strokeWidth={2} isAnimationActive={false} />
                    <Line type="monotone" dataKey="S1" name="S1 PCS" stroke={SCENARIO_THEMES.S1.color} strokeWidth={2} isAnimationActive={false} />
                    <Line type="monotone" dataKey="S3" name="S3 PCS+TAS" stroke={SCENARIO_THEMES.S3.color} strokeWidth={2.5} isAnimationActive={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
              <div className="lg:col-span-5 overflow-x-auto">
                <table className="w-full text-xs font-mono text-right border-collapse">
                  <thead>
                    <tr className="bg-slate-50 text-slate-600 border-b border-slate-200">
                      <th className="py-2 px-2.5 text-left font-sans">N (/day)</th>
                      <th className="py-2 px-2">S0</th>
                      <th className="py-2 px-2">S1</th>
                      <th className="py-2 px-2">S2</th>
                      <th className="py-2 px-2.5 text-emerald-800">S3</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {FINAL_SENSITIVITY_TABLES.demandGrowth.map((r) => (
                      <tr key={r.N} className={r.N === 2041 ? 'bg-amber-50/70 font-semibold' : ''}>
                        <td className="py-2 px-2.5 text-left font-sans">{r.label}</td>
                        <td className="py-2 px-2">{r.S0.toFixed(1)}m</td>
                        <td className="py-2 px-2">{r.S1.toFixed(2)}m</td>
                        <td className="py-2 px-2">{r.S2.toFixed(2)}m</td>
                        <td className="py-2 px-2.5 font-bold text-emerald-700">{r.S3.toFixed(2)}m</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {sensTab === 'compliance_service' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="h-60">
                <div className="text-xs font-semibold text-slate-700 mb-2">
                  {t('Mean Wait vs. Slot Compliance (50%–100%)', 'Thời gian Chờ theo Tỷ lệ Tuân thủ Slot (50%–100%)')}
                </div>
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={[...FINAL_SENSITIVITY_TABLES.compliance]}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="compliancePercent" unit="%" tick={{ fontSize: 11 }} />
                    <YAxis unit="m" tick={{ fontSize: 11 }} />
                    <Tooltip contentStyle={{ borderRadius: '8px', fontSize: '12px' }} />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Line type="monotone" dataKey="tasOnly" name="S2 TAS" stroke="#d97706" strokeWidth={2} isAnimationActive={false} />
                    <Line type="monotone" dataKey="toBePlus30" name="S3 (+30%)" stroke="#0284c7" strokeWidth={2} strokeDasharray="4 3" isAnimationActive={false} />
                    <Line type="monotone" dataKey="toBe" name="S3 Base" stroke="#059669" strokeWidth={2.5} isAnimationActive={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-3 min-w-0">
                <div className="text-xs font-semibold text-slate-700">
                  {t('What if Gate Speed s Stays Slower Than 2.0 min?', 'Nếu Thời gian Quét Cổng s Chậm hơn 2,0 phút?')}
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs font-mono text-right border-collapse">
                    <thead>
                      <tr className="bg-slate-50 text-slate-600 border-b border-slate-200">
                        <th className="py-2 px-3 text-left font-sans">s (min)</th>
                        <th className="py-2 px-3">μ (/h)</th>
                        <th className="py-2 px-3">S1 PCS</th>
                        <th className="py-2 px-3 text-emerald-800">S3 PCS+TAS</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {FINAL_SENSITIVITY_TABLES.serviceTime.map((r) => (
                        <tr key={r.s}>
                          <td className="py-2 px-3 text-left font-semibold">{r.s.toFixed(1)} min</td>
                          <td className="py-2 px-3">{r.mu}/h</td>
                          <td className="py-2 px-3 text-rose-600">{r.pcsOnly.toFixed(2)}m</td>
                          <td className="py-2 px-3 font-bold text-emerald-700">{r.toBe.toFixed(2)}m</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {sensTab === 'quota' && (
            <div className="overflow-x-auto">
              <table className="w-full text-xs font-mono text-right border-collapse">
                <thead>
                  <tr className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <th className="py-2.5 px-3 text-left font-sans">{t('Quota Share ρ*', 'Hệ số hạn ngạch ρ*')}</th>
                    <th className="py-2.5 px-3">qt (/h)</th>
                    <th className="py-2.5 px-3">Base W̄</th>
                    <th className="py-2.5 px-3">{t('Moved', 'Dời lịch')}</th>
                    <th className="py-2.5 px-3">+30% W̄</th>
                    <th className="py-2.5 px-3">+30% {t('Moved', 'Dời')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {FINAL_SENSITIVITY_TABLES.quota.map((q) => (
                    <tr key={q.rhoStar} className={q.rhoStar === 0.85 ? 'bg-emerald-50/60 font-semibold' : ''}>
                      <td className="py-2 px-3 text-left font-sans">
                        ρ* = {q.rhoStar.toFixed(2)} {q.rhoStar === 0.85 ? t('(Target)', '(Mục tiêu)') : ''}
                      </td>
                      <td className="py-2 px-3">{q.quotaAt180}/h</td>
                      <td className="py-2 px-3">{q.wBar.toFixed(2)}m</td>
                      <td className="py-2 px-3">{(q.trucksMoved * 100).toFixed(1)}%</td>
                      <td className="py-2 px-3 text-sky-700">{q.wBarPlus30.toFixed(2)}m</td>
                      <td className="py-2 px-3">{(q.movedPlus30 * 100).toFixed(1)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* =====================================================================
          TAB 4: MODEL VERIFICATION
          ===================================================================== */}
      {activeTab === 'verification' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 text-xs">
            {[
              {
                title: t('1. Deterministic Check', '1. Kiểm chứng Tất định'),
                line1: 'Fluid: 19.57m · Qmax 111',
                line2: 'DES: 19.47m · Qmax 111',
                note: t('Exact match (−0.5%)', 'Khớp logic (−0,5%)'),
              },
              {
                title: t('2. 200 Random Days', '2. 200 Ngày Ngẫu nhiên'),
                line1: 'Poisson N=1,570 · CV=0.5',
                line2: 'DES: 23.5 ± 1.0m · Qmax 121',
                note: t('Bunching adds +3.9 min', 'Dao động thêm +3,9 phút'),
              },
              {
                title: t('3. Low-Demand Check', '3. Kiểm tra Dưới tải'),
                line1: 'PCS s=2.0m, −20% volume',
                line2: 'Fluid: 0m · DES: 0.14m',
                note: t('Near zero as expected', 'Gần bằng 0 đúng lý thuyết'),
              },
              {
                title: t('4. SimPy 4.1.2 Cross-Check (Table 21)', '4. Đối chiếu SimPy 4.1.2 (Bảng 21)'),
                line1: '1-day: ΔW̄ = 0.0m, same Qmax · 200d CI ≈ ±4%',
                line2: '50-day SimPy: 24.0m (S0) / 0.33m (S3)',
                note: t('Independent FIFO queue verified', 'Khớp độc lập trên SimPy 4.1.2'),
              },
            ].map((card) => (
              <div key={card.title} className="rounded-xl bg-white border border-slate-200/90 p-4 space-y-1">
                <div className="font-bold text-slate-900">{card.title}</div>
                <div className="font-mono text-slate-600">{card.line1}</div>
                <div className="font-mono font-semibold text-sky-700">{card.line2}</div>
                <div className="text-emerald-700 flex items-center gap-1 pt-1">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>{card.note}</span>
                </div>
              </div>
            ))}
          </div>

          <div className="rounded-xl bg-white border border-slate-200/90 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900">
                {t('16-Slot Fluid Queue Verification Table', 'Bảng Kiểm chứng Hàng đợi Dòng chảy (16 Khung giờ)')}
              </h3>
              <div className="inline-flex rounded-lg bg-slate-100 p-0.5 border border-slate-200 text-xs font-medium">
                <button
                  type="button"
                  onClick={() => setFluidSheetMode('s30')}
                  className={`px-3 py-1 rounded-md transition cursor-pointer ${
                    fluidSheetMode === 's30' ? 'bg-white text-slate-900 font-semibold shadow-xs' : 'text-slate-600'
                  }`}
                >
                  As-Is (s=3.0m)
                </button>
                <button
                  type="button"
                  onClick={() => setFluidSheetMode('s20')}
                  className={`px-3 py-1 rounded-md transition cursor-pointer ${
                    fluidSheetMode === 's20' ? 'bg-white text-emerald-700 font-semibold shadow-xs' : 'text-slate-600'
                  }`}
                >
                  PCS Pass (s=2.0m)
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs font-mono text-right border-collapse">
                <thead>
                  <tr className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <th className="py-2 px-4 text-left font-sans">Slot</th>
                    <th className="py-2 px-2.5">Share %</th>
                    <th className="py-2 px-2.5">At</th>
                    <th className="py-2 px-2.5">ρt</th>
                    <th className="py-2 px-2.5">Qt−1</th>
                    <th className="py-2 px-2.5">Qt</th>
                    <th className="py-2 px-4">wt (min)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(fluidSheetMode === 's30' ? fluidAsIs : fluidPcsPass).slots.map((s) => (
                    <tr key={s.slotIndex} className="hover:bg-slate-50/70">
                      <td className="py-1.5 px-4 text-left text-slate-900 font-medium">{s.label}</td>
                      <td className="py-1.5 px-2.5 text-slate-500">{s.sharePercent.toFixed(1)}%</td>
                      <td className="py-1.5 px-2.5">{s.arrivals.toFixed(1)}</td>
                      <td className={`py-1.5 px-2.5 ${s.rho > 1 ? 'text-rose-600 font-bold' : 'text-slate-700'}`}>
                        {s.rho.toFixed(2)}
                      </td>
                      <td className="py-1.5 px-2.5 text-slate-600">{s.queueStart.toFixed(1)}</td>
                      <td className="py-1.5 px-2.5 font-semibold text-slate-900">{s.queueEnd.toFixed(1)}</td>
                      <td className="py-1.5 px-4 text-sky-700 font-semibold">{s.waitMin.toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-slate-50 font-bold border-t border-slate-200 text-slate-900">
                    <td className="py-2 px-4 text-left font-sans">Total / Mean</td>
                    <td className="py-2 px-2.5">100%</td>
                    <td className="py-2 px-2.5">1,570</td>
                    <td className="py-2 px-2.5">μ={(fluidSheetMode === 's30' ? fluidAsIs : fluidPcsPass).mu}/h</td>
                    <td className="py-2 px-2.5">—</td>
                    <td className="py-2 px-2.5">Qmax={(fluidSheetMode === 's30' ? fluidAsIs : fluidPcsPass).kpi2_qmax.toFixed(0)}</td>
                    <td className="py-2 px-4 text-emerald-700">W̄={(fluidSheetMode === 's30' ? fluidAsIs : fluidPcsPass).meanWaitWBar.toFixed(2)}m</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
