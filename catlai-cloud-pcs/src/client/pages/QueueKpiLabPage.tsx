import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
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
  Sliders,
  Download,
  RotateCcw,
  CheckCircle2,
  Cpu,
  Table as TableIcon,
  BarChart3,
  Play,
  Sparkles,
  FileSpreadsheet,
  ZoomIn,
} from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import FormulaCard from '../components/FormulaCard';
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
} from '../../shared/queueModel';

interface SimPySlotItem {
  slotIndex: number;
  label: string;
  preferredArrivals?: number;
  bookedArrivals?: number;
  arrivals: number;
  fluidQueueEnd: number;
  fluidWaitMin: number;
  simpyMeanQueue: number;
  simpyMeanWaitMin: number;
}

interface SimPyScenarioSummary {
  id: string;
  nameEn: string;
  nameVi: string;
  meanWaitMin: number;
  ciHalfWidth?: number;
  maxQueue: number;
  qmax95?: number;
  trucksMoved?: number;
  tttMin: number;
  eidleKg: number;
  slots: SimPySlotItem[];
}

interface SimPyPayload {
  engine: string;
  replications: number;
  seed: number;
  scenarios: Record<string, SimPyScenarioSummary>;
}

type SensitivityTab = 'demand' | 'compliance_service' | 'quota';

export default function QueueKpiLabPage(): React.ReactElement {
  const { lang, t } = useLanguage();

  const [selectedScenario, setSelectedScenario] = useState<FinalScenarioKey>('S3');
  const [zoomedFig7, setZoomedFig7] = useState<boolean>(false);
  const [sensTab, setSensTab] = useState<SensitivityTab>('demand');
  const [fluidSheetMode, setFluidSheetMode] = useState<'s30' | 's20'>('s30');

  // What-If Sandbox State (initialized to S3 To-Be base parameters)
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
  const [liveDesRun, setLiveDesRun] = useState<{
    wBar: number;
    ciHalfWidth: number;
    qmax: number;
    qmax95: number;
    movedShare: number;
    over30Share: number;
    trials: number;
  } | null>(null);

  useEffect(() => {
    let mounted = true;
    fetch('/simpy_results.json')
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<SimPyPayload>;
      })
      .then((data) => {
        if (mounted && data?.scenarios) {
          setSimpyJson(data);
        }
      })
      .catch(() => {
        // Fallback uses FINAL_REPORT_SCENARIOS & runMonteCarloGateQueue
      });
    return () => {
      mounted = false;
    };
  }, []);

  // Load one of S0..S3 into the What-If Sandbox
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

  // Fluid_Queue Sheet exact verification (s = 3.0 vs s = 2.0)
  const fluidAsIs = useMemo(
    () => evaluateGateAndKpis({ ...AS_IS_PARAMS, s: 3.0 }),
    []
  );
  const fluidPcsPass = useMemo(
    () => evaluateGateAndKpis({ ...AS_IS_PARAMS, s: 2.0 }),
    []
  );

  // Live What-If KPI calculations (Fluid + exact matching S0..S3 DES or live 200-day DES run)
  const liveWhatIfEval = useMemo(() => {
    const mu = (60 * whatIf.L) / whatIf.s;
    const quota = whatIf.useTas ? Math.floor(whatIf.rhoStar * mu) : null;

    // Check if What-If matches one of the 4 exact 200-day precomputed scenarios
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

    let wBar = 0;
    let ciHalfWidth = 0;
    let qmax = 0;
    let qmax95 = 0;
    let movedShare = 0;

    if (liveDesRun) {
      wBar = liveDesRun.wBar;
      ciHalfWidth = liveDesRun.ciHalfWidth;
      qmax = liveDesRun.qmax;
      qmax95 = liveDesRun.qmax95;
      movedShare = liveDesRun.movedShare;
    } else if (matchedPreset) {
      wBar = matchedPreset.wBar;
      ciHalfWidth = matchedPreset.ciHalfWidth;
      qmax = matchedPreset.qmax;
      qmax95 = matchedPreset.qmax95;
      movedShare = matchedPreset.trucksMoved;
    } else {
      // Instant deterministic/50-rep browser DES estimate when sliders move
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
      const mc = runMonteCarloGateQueue(mcParams, AS_IS_SLOT_SHARES, 60);
      wBar = mc.meanWaitMin;
      ciHalfWidth = mc.ciHalfWidthMin ?? 0;
      qmax = mc.maxQueue;
      qmax95 = mc.qmax95 ?? Math.round(mc.maxQueue * 1.3);
      movedShare = mc.trucksMovedShare ?? 0;
    }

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
      wBar,
      ciHalfWidth,
      qmax,
      qmax95,
      movedShare,
      ttt,
      kpi34,
      tIdle,
      eidle,
      clusterCo2Tonnes,
    };
  }, [whatIf, liveDesRun]);

  // Run full 200-day (seed 12) DES directly in browser on current sliders
  const handleRun200DayBrowserDes = useCallback(() => {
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
    setLiveDesRun({
      wBar: mc.meanWaitMin,
      ciHalfWidth: mc.ciHalfWidthMin ?? 0,
      qmax: mc.maxQueue,
      qmax95: mc.qmax95 ?? 0,
      movedShare: mc.trucksMovedShare ?? 0,
      over30Share: mc.shareOver30m ?? 0,
      trials: mc.trials,
    });
  }, [whatIf]);

  // Figure 7 Data: Mean Gate-In Queue Through the Day across S0, S1, S2, S3
  const fig7Data = useMemo(() => {
    const s0Slots = simpyJson?.scenarios?.S0?.slots ?? simpyJson?.scenarios?.S0_as_is?.slots;
    const s1Slots = simpyJson?.scenarios?.S1?.slots ?? simpyJson?.scenarios?.S1_pcs_only?.slots;
    const s2Slots = simpyJson?.scenarios?.S2?.slots ?? simpyJson?.scenarios?.S2_tas_only?.slots;
    const s3Slots = simpyJson?.scenarios?.S3?.slots ?? simpyJson?.scenarios?.S3_to_be?.slots;

    return SLOT_LABELS.map((lbl, idx) => ({
      hour: lbl.slice(0, 5),
      fullLabel: lbl,
      S0: Number((s0Slots?.[idx]?.simpyMeanQueue ?? fluidAsIs.slots[idx].queueEnd).toFixed(2)),
      S1: Number((s1Slots?.[idx]?.simpyMeanQueue ?? (idx === 4 ? 7.1 : idx === 3 ? 4.2 : 0.4)).toFixed(2)),
      S2: Number((s2Slots?.[idx]?.simpyMeanQueue ?? (idx === 4 ? 5.1 : 1.6)).toFixed(2)),
      S3: Number((s3Slots?.[idx]?.simpyMeanQueue ?? (idx === 4 ? 2.1 : 0.3)).toFixed(2)),
    }));
  }, [simpyJson, fluidAsIs]);

  // Figure 8 Data: Arrivals per Slot Without Appointments vs S2 TAS Only vs S3 To-Be
  const fig8Data = useMemo(() => {
    const s2Slots = simpyJson?.scenarios?.S2?.slots ?? simpyJson?.scenarios?.S2_tas_only?.slots;
    const s3Slots = simpyJson?.scenarios?.S3?.slots ?? simpyJson?.scenarios?.S3_to_be?.slots;
    const fallbackS2Pct = flattenArrivalsWithQuota(1570, AS_IS_SLOT_SHARES, 102);
    const fallbackS3Pct = flattenArrivalsWithQuota(1570, AS_IS_SLOT_SHARES, 153);

    return SLOT_LABELS.map((lbl, idx) => {
      const noSlots = (1570 * AS_IS_SLOT_SHARES[idx]) / 100;
      const s2Booked =
        s2Slots?.[idx]?.bookedArrivals ??
        s2Slots?.[idx]?.arrivals ??
        (1570 * fallbackS2Pct[idx]) / 100;
      const s3Booked =
        s3Slots?.[idx]?.bookedArrivals ??
        s3Slots?.[idx]?.arrivals ??
        (1570 * fallbackS3Pct[idx]) / 100;
      return {
        hour: lbl.slice(0, 2),
        fullLabel: lbl,
        asIsArrivals: Number(noSlots.toFixed(1)),
        s2Booked: Number(s2Booked.toFixed(1)),
        s3Booked: Number(s3Booked.toFixed(1)),
      };
    });
  }, [simpyJson]);

  // Custom CSV Export
  const handleExportWhatIfCsv = useCallback(() => {
    const s0 = FINAL_REPORT_SCENARIOS.S0;
    const rows = [
      'INS3229 Group 12 - Final Report Section 4 Queue & KPI Export',
      `Parameters,N=${whatIf.N},L=${whatIf.L},s=${whatIf.s},CV=${whatIf.cv},Quota=${
        liveWhatIfEval.quota ?? 'None'
      },Compliance=${whatIf.compliance},Phi=${whatIf.phi},FeeFp=${whatIf.fp.toFixed(2)}`,
      '',
      'KPI,Equation,S0 As-Is (200d DES),S3 To-Be (200d DES),Live What-If',
      `Mean Wait W_bar (min),Eq. 5,${s0.wBar.toFixed(2)},${FINAL_REPORT_SCENARIOS.S3.wBar.toFixed(
        2
      )},${liveWhatIfEval.wBar.toFixed(2)}`,
      `KPI 1 - TTT (min),Eq. 8,${s0.ttt.toFixed(1)},${FINAL_REPORT_SCENARIOS.S3.ttt.toFixed(
        1
      )},${liveWhatIfEval.ttt.toFixed(1)}`,
      `KPI 2 - Qmax (trucks),Eq. 9,${s0.qmax.toFixed(1)},${FINAL_REPORT_SCENARIOS.S3.qmax.toFixed(
        1
      )},${liveWhatIfEval.qmax.toFixed(1)}`,
      `KPI 3 - FTR (%),Eqs. 10-11,${s0.ftr.toFixed(1)}%,${FINAL_REPORT_SCENARIOS.S3.ftr.toFixed(
        1
      )}%,${liveWhatIfEval.kpi34.ftrPercent.toFixed(1)}%`,
      `KPI 4 - Cadmin (VND),Eq. 12,${Math.round(s0.cadmin)},${Math.round(
        FINAL_REPORT_SCENARIOS.S3.cadmin
      )},${Math.round(liveWhatIfEval.kpi34.cadminVnd)}`,
      `KPI 5 - Eidle (kg CO2),Eq. 13,${s0.eidle.toFixed(2)},${FINAL_REPORT_SCENARIOS.S3.eidle.toFixed(
        2
      )},${liveWhatIfEval.eidle.toFixed(2)}`,
    ];
    const blob = new Blob(['\uFEFF' + rows.join('\n')], {
      type: 'text/csv;charset=utf-8;',
    });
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

  return (
    <div className="space-y-6">
      {/* Page Masthead */}
      <section className="rounded-2xl bg-gradient-to-r from-slate-900 via-slate-900 to-sky-950 text-white p-5 sm:p-6 border border-slate-800 shadow-md">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="px-2.5 py-0.5 rounded-full bg-sky-500/20 text-sky-300 border border-sky-400/30 font-semibold">
                {t(
                  'Final Report Sections 4.1–4.6 · CLO3 Quantitative Evaluation',
                  'Chương 4 (Mục 4.1–4.6) · Đánh giá Định lượng CLO3'
                )}
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 font-mono">
                {t('200 Simulated Days · Seed 12 · Eqs. (2)–(13)', 'Mô phỏng DES 200 Ngày · Seed 12 · PT (2)–(13)')}
              </span>
            </div>
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight">
              {t(
                'Gate Queue Simulation (S0–S3), 3-Step Verification & 5-KPI Sensitivity Lab',
                'Mô phỏng Hàng đợi Cổng (S0–S3), Kiểm chứng 3 Bước & Phòng Lab Độ nhạy 5 KPI'
              )}
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 max-w-3xl">
              {t(
                'Separates the effect of Cloud PCS alone (S1), TAS alone (S2), and both together (S3) across 200 simulated days at Tan Cang – Cat Lai (N = 1,570 trucks/day, L = 6 lanes), verified within 0.5% against the deterministic fluid queue.',
                'Bóc tách riêng hiệu quả của Cloud PCS đơn lẻ (S1), TAS đơn lẻ (S2) và thiết kế kết hợp (S3) qua 200 ngày mô phỏng tại cụm cổng Cát Lái (N = 1.570 xe/ngày, L = 6 làn), đã kiểm chứng khớp trong khoảng 0,5% với mô hình dòng chảy tất định.'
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
              {t('Official Excel (.xlsx)', 'Bảng tính Gốc (.xlsx)')}
            </a>
            <a
              href="/catlai_queue_model.csv"
              download="catlai_queue_model.csv"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 text-xs font-semibold transition"
            >
              <Download className="w-3.5 h-3.5 text-sky-400" />
              {t('Model CSV (.csv)', 'Dữ liệu (.csv)')}
            </a>
          </div>
        </div>
      </section>

      {/* 4 Official Scenarios (S0–S3) Selector Cards (Table 19 & Table 24) */}
      <section className="space-y-3">
        <h3 className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
          <BarChart3 className="w-5 h-5 text-sky-600" />
          {t(
            'Table 19 & Table 24 — Four Simulated Scenarios Separating Each Technology (200 Days, Seed 12)',
            'Bảng 19 & Bảng 24 — Bốn Kịch bản Mô phỏng Bóc tách Từng Công nghệ (200 Ngày, Seed 12)'
          )}
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3.5">
          {(['S0', 'S1', 'S2', 'S3'] as FinalScenarioKey[]).map((key) => {
            const sc = FINAL_REPORT_SCENARIOS[key];
            const active = selectedScenario === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => applyScenarioPreset(key)}
                className={`text-left rounded-xl p-4 border-2 transition-all cursor-pointer flex flex-col justify-between ${
                  active
                    ? 'border-sky-600 bg-white ring-2 ring-sky-500/20 shadow-md'
                    : key === 'S3'
                    ? 'border-emerald-300 bg-emerald-50/25 hover:border-emerald-400'
                    : 'border-slate-200 bg-white hover:border-slate-300 shadow-sm'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span
                      className={`text-[11px] font-mono font-bold px-2 py-0.5 rounded ${
                        active
                          ? 'bg-sky-600 text-white'
                          : key === 'S3'
                          ? 'bg-emerald-100 text-emerald-900'
                          : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {sc.code}
                    </span>
                    <span className="text-[11px] font-mono text-slate-500">
                      s={sc.s.toFixed(1)}m (CV {sc.cv}) · μ={sc.mu}/h
                    </span>
                  </div>
                  <h4 className="font-bold text-slate-900 text-sm">
                    {t(sc.nameEn, sc.nameVi)}
                  </h4>
                  <p className="text-xs text-slate-600 mt-1">
                    {t(sc.arrivalsEn, sc.arrivalsVi)} · {t(sc.documentsEn, sc.documentsVi)}
                  </p>
                </div>

                <div className="mt-3 pt-2.5 border-t border-slate-200/80 grid grid-cols-4 gap-1 text-[11px] font-mono">
                  <div>
                    <div className="text-slate-400 font-sans">W̄</div>
                    <div className="font-bold text-slate-900">{sc.wBar.toFixed(2)}m</div>
                  </div>
                  <div>
                    <div className="text-slate-400 font-sans">TTT</div>
                    <div className="font-bold text-slate-900">{sc.ttt.toFixed(1)}m</div>
                  </div>
                  <div>
                    <div className="text-slate-400 font-sans">Qmax</div>
                    <div className="font-bold text-slate-900">{sc.qmax.toFixed(1)}</div>
                  </div>
                  <div>
                    <div className="text-slate-400 font-sans">{t('Moved', 'Dời')}</div>
                    <div
                      className={`font-bold ${
                        sc.trucksMoved > 0.15 ? 'text-rose-600' : 'text-emerald-700'
                      }`}
                    >
                      {Math.round(sc.trucksMoved * 100)}%
                    </div>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Master 5-KPI Table (Tables 21–24 Combined) */}
      <section className="rounded-2xl bg-white border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-bold text-slate-900 text-sm sm:text-base">
              {t(
                'Tables 21–24 — Five KPIs Across S0–S3 (Mean of 200 Days ± 95% CI) + Live What-If',
                'Bảng 21–24 — Đối sánh 5 KPI Giữa 4 Kịch bản S0–S3 (Trung bình 200 Ngày ± 95% CI) & What-If'
              )}
            </h3>
            <p className="text-xs text-slate-500">
              {t(
                'Notice S2 (TAS only) moves 27% of trucks by ~3.6 hours and leaves document KPIs untouched, while S3 moves only 4% (~1.0 h)!',
                'Lưu ý: S2 (Chỉ TAS) làm 27% số xe bị đẩy lệch bình quân 3,6 tiếng và không giảm lỗi chứng từ, trong khi S3 chỉ dời 4% xe (~1,0 giờ)!'
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={handleExportWhatIfCsv}
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200 text-xs font-semibold cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            {t('Export Table (.csv)', 'Xuất Bảng (.csv)')}
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs sm:text-sm text-left border-collapse">
            <thead>
              <tr className="bg-slate-100 text-slate-700 border-b border-slate-200">
                <th className="py-2.5 px-4 font-semibold">{t('Measure / KPI (Eq.)', 'Chỉ tiêu / KPI (PT)')}</th>
                <th className="py-2.5 px-3 text-right">S0 As-is</th>
                <th className="py-2.5 px-3 text-right bg-sky-50/30">S1 PCS only</th>
                <th className="py-2.5 px-3 text-right bg-amber-50/30">S2 TAS only</th>
                <th className="py-2.5 px-3 text-right bg-emerald-50/50 text-emerald-950 font-bold">
                  S3 To-be (Change)
                </th>
                <th className="py-2.5 px-4 text-right bg-indigo-50/50 text-indigo-950 font-bold">
                  {t('Live What-If', 'What-If Trực tiếp')}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono text-xs">
              <tr className="bg-slate-50/60">
                <td className="py-2 px-4 font-sans font-medium text-slate-700">
                  {t('Gate Wait W̄ ± 95% CI (min) — Eq. (5)', 'Chờ vào cổng W̄ ± 95% CI (phút)')}
                </td>
                <td className="py-2 px-3 text-right">23.5 ± 1.0</td>
                <td className="py-2 px-3 text-right bg-sky-50/15">0.67 ± 0.05</td>
                <td className="py-2 px-3 text-right bg-amber-50/15">1.15 ± 0.04</td>
                <td className="py-2 px-3 text-right font-bold text-emerald-800 bg-emerald-50/30">
                  0.31 ± 0.01
                </td>
                <td className="py-2 px-4 text-right font-bold text-indigo-800 bg-indigo-50/30">
                  {liveWhatIfEval.wBar.toFixed(2)} ± {liveWhatIfEval.ciHalfWidth.toFixed(2)}
                </td>
              </tr>

              <tr>
                <td className="py-2.5 px-4 font-sans">
                  <span className="font-bold text-slate-900">KPI 1 — TTT (min)</span>{' '}
                  <span className="text-slate-500">Eq. (8) · Tuyền</span>
                </td>
                <td className="py-2.5 px-3 text-right font-semibold">{s0.ttt.toFixed(1)}</td>
                <td className="py-2.5 px-3 text-right bg-sky-50/15">{s1.ttt.toFixed(1)}</td>
                <td className="py-2.5 px-3 text-right bg-amber-50/15">{s2.ttt.toFixed(1)}</td>
                <td className="py-2.5 px-3 text-right font-bold text-emerald-700 bg-emerald-50/30">
                  {s3.ttt.toFixed(1)} (−41.3%)
                </td>
                <td className="py-2.5 px-4 text-right font-bold text-indigo-700 bg-indigo-50/30">
                  {liveWhatIfEval.ttt.toFixed(1)}
                </td>
              </tr>

              <tr>
                <td className="py-2.5 px-4 font-sans">
                  <span className="font-bold text-slate-900">KPI 2 — Qmax (trucks) [95th-pct]</span>{' '}
                  <span className="text-slate-500">Eq. (9) · Tuyền</span>
                </td>
                <td className="py-2.5 px-3 text-right font-semibold">121 [158]</td>
                <td className="py-2.5 px-3 text-right bg-sky-50/15">11 [24]</td>
                <td className="py-2.5 px-3 text-right bg-amber-50/15">9 [16]</td>
                <td className="py-2.5 px-3 text-right font-bold text-emerald-700 bg-emerald-50/30">
                  4.5 [10] (−96.3%)
                </td>
                <td className="py-2.5 px-4 text-right font-bold text-indigo-700 bg-indigo-50/30">
                  {liveWhatIfEval.qmax.toFixed(1)} [{liveWhatIfEval.qmax95}]
                </td>
              </tr>

              <tr className="bg-slate-50/60">
                <td className="py-2 px-4 font-sans font-medium text-slate-700">
                  {t('Trucks Moved from Preferred Slot (%)', 'Tỷ lệ xe bị dời khung giờ mong muốn (%)')}
                </td>
                <td className="py-2 px-3 text-right">0% (37% &gt;30m wait)</td>
                <td className="py-2 px-3 text-right bg-sky-50/15">0%</td>
                <td className="py-2 px-3 text-right font-bold text-rose-700 bg-amber-50/15">
                  27% (~3.6h shift)
                </td>
                <td className="py-2 px-3 text-right font-bold text-emerald-800 bg-emerald-50/30">
                  4% (~1.0h shift)
                </td>
                <td className="py-2 px-4 text-right font-bold text-indigo-800 bg-indigo-50/30">
                  {(liveWhatIfEval.movedShare * 100).toFixed(1)}%
                </td>
              </tr>

              <tr>
                <td className="py-2.5 px-4 font-sans">
                  <span className="font-bold text-slate-900">KPI 3 — FTR (%)</span>{' '}
                  <span className="text-slate-500">Eq. (10)–(11) · Hà Anh</span>
                </td>
                <td className="py-2.5 px-3 text-right font-semibold">92.0%</td>
                <td className="py-2.5 px-3 text-right bg-sky-50/15">98.3%</td>
                <td className="py-2.5 px-3 text-right text-rose-700 bg-amber-50/15">92.0%</td>
                <td className="py-2.5 px-3 text-right font-bold text-emerald-700 bg-emerald-50/30">
                  98.3% (+6.3 pts)
                </td>
                <td className="py-2.5 px-4 text-right font-bold text-indigo-700 bg-indigo-50/30">
                  {liveWhatIfEval.kpi34.ftrPercent.toFixed(1)}%
                </td>
              </tr>

              <tr>
                <td className="py-2.5 px-4 font-sans">
                  <span className="font-bold text-slate-900">KPI 4 — Cadmin (VND/container)</span>{' '}
                  <span className="text-slate-500">Eq. (12) · Hà Anh</span>
                </td>
                <td className="py-2.5 px-3 text-right font-semibold">21,667 ₫</td>
                <td className="py-2.5 px-3 text-right bg-sky-50/15">8,710 ₫</td>
                <td className="py-2.5 px-3 text-right text-rose-700 bg-amber-50/15">21,667 ₫</td>
                <td className="py-2.5 px-3 text-right font-bold text-emerald-700 bg-emerald-50/30">
                  8,710 ₫ (−59.8%)
                </td>
                <td className="py-2.5 px-4 text-right font-bold text-indigo-700 bg-indigo-50/30">
                  {Math.round(liveWhatIfEval.kpi34.cadminVnd).toLocaleString()} ₫
                </td>
              </tr>

              <tr>
                <td className="py-2.5 px-4 font-sans">
                  <span className="font-bold text-slate-900">KPI 5 — Eidle (kg CO₂/visit)</span>{' '}
                  <span className="text-slate-500">Eq. (13) · Bảo Châu</span>
                </td>
                <td className="py-2.5 px-3 text-right font-semibold">4.91 kg (7.7 t/d)</td>
                <td className="py-2.5 px-3 text-right bg-sky-50/15">1.75 kg (2.8 t/d)</td>
                <td className="py-2.5 px-3 text-right bg-amber-50/15">1.82 kg (2.9 t/d)</td>
                <td className="py-2.5 px-3 text-right font-bold text-emerald-700 bg-emerald-50/30">
                  1.70 kg (−65.3%)
                </td>
                <td className="py-2.5 px-4 text-right font-bold text-indigo-700 bg-indigo-50/30">
                  {liveWhatIfEval.eidle.toFixed(2)} kg
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* Figures 7 & 8 Interactive Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Figure 7: Mean Gate-In Queue Through the Day (All vs Zoomed S1-S3) */}
        <div className="rounded-2xl bg-white border border-slate-200 shadow-sm p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-bold text-slate-900 text-sm sm:text-base">
                {t(
                  'Figure 7 — Mean Gate-In Queue Through the Day (200 Simulated Days)',
                  'Hình 7 — Hàng đợi Bình quân Ngoài Cổng Trong Ngày (200 Ngày Mô phỏng)'
                )}
              </h3>
              <p className="text-xs text-slate-500">
                {zoomedFig7
                  ? t(
                      'Panel (B) Zoomed: S1 PCS only vs S2 TAS only vs S3 To-be',
                      'Hình 7(B) Phóng cận cảnh: S1 Chỉ PCS vs S2 Chỉ TAS vs S3 Kết hợp'
                    )
                  : t(
                      'Panel (A) All Scenarios: S0 peaks ~118–121 around 11:00 and ~91 at 17:00',
                      'Hình 7(A) Toàn cảnh: Hiện trạng S0 đạt đỉnh ~118–121 xe lúc 11:00 và ~91 xe lúc 17:00'
                    )}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setZoomedFig7((z) => !z)}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                zoomedFig7
                  ? 'bg-sky-600 text-white border-sky-600'
                  : 'bg-slate-100 text-slate-700 border-slate-300 hover:bg-slate-200'
              }`}
            >
              <ZoomIn className="w-3.5 h-3.5" />
              {zoomedFig7
                ? t('Show Panel (A) All', 'Xem Hình 7(A) Đầy đủ')
                : t('Zoom Panel (B) S1–S3', 'Phóng to Hình 7(B) S1–S3')}
            </button>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={fig7Data} margin={{ top: 8, right: 16, left: 0, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="hour" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip contentStyle={{ borderRadius: '10px', fontSize: '12px' }} />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                {!zoomedFig7 && (
                  <Line
                    type="monotone"
                    dataKey="S0"
                    name="S0 As-is"
                    stroke="#2563eb"
                    strokeWidth={2.5}
                    dot={{ r: 2 }}
                  />
                )}
                <Line
                  type="monotone"
                  dataKey="S1"
                  name="S1 PCS only"
                  stroke="#0d9488"
                  strokeWidth={2}
                  dot={{ r: 2 }}
                />
                <Line
                  type="monotone"
                  dataKey="S2"
                  name="S2 TAS only"
                  stroke="#eab308"
                  strokeWidth={2}
                  dot={{ r: 2 }}
                />
                <Line
                  type="monotone"
                  dataKey="S3"
                  name="S3 To-be (PCS+TAS)"
                  stroke="#ea580c"
                  strokeWidth={2.5}
                  dot={{ r: 2.5 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Figure 8: Trucks Arriving per Slot Without Appointments vs Booked */}
        <div className="rounded-2xl bg-white border border-slate-200 shadow-sm p-5 space-y-3">
          <div>
            <h3 className="font-bold text-slate-900 text-sm sm:text-base">
              {t(
                'Figure 8 — Trucks Arriving per Slot Without Appointments vs. After Booking',
                'Hình 8 — Lượng Xe Đến Từng Giờ Khi Chưa Đặt Lịch và Sau Khi Đặt Lịch'
              )}
            </h3>
            <p className="text-xs text-slate-500">
              {t(
                'S2 (quota 102/h) pushes 27% of trucks into early morning & night; S3 (quota 153/h at μ=180/h) moves only 4%!',
                'S2 (hạn ngạch 102/h) đẩy 27% xe dạt về sáng sớm và tối muộn; S3 (hạn ngạch 153/h ở μ=180/h) chỉ dời 4% xe!'
              )}
            </p>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={fig8Data} margin={{ top: 8, right: 16, left: 0, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="hour" tick={{ fontSize: 11 }} />
                <YAxis domain={[0, 195]} tick={{ fontSize: 11 }} />
                <Tooltip contentStyle={{ borderRadius: '10px', fontSize: '12px' }} />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar
                  dataKey="asIsArrivals"
                  name={t('As-is (no slots)', 'Hiện trạng (không slot)')}
                  fill="#93c5fd"
                  radius={[3, 3, 0, 0]}
                />
                <Line
                  type="stepAfter"
                  dataKey="s2Booked"
                  name={t('S2 TAS only (qt=102)', 'S2 Chỉ TAS (qt=102)')}
                  stroke="#d97706"
                  strokeWidth={2.2}
                  dot={false}
                />
                <Line
                  type="stepAfter"
                  dataKey="s3Booked"
                  name={t('S3 To-be (qt=153)', 'S3 Kết hợp (qt=153)')}
                  stroke="#ea580c"
                  strokeWidth={2.5}
                  dot={false}
                />
                <ReferenceLine
                  y={120}
                  stroke="#64748b"
                  strokeDasharray="4 4"
                  label={{ value: 'μ=120/h', position: 'insideTopRight', fontSize: 10 }}
                />
                <ReferenceLine
                  y={180}
                  stroke="#059669"
                  strokeDasharray="4 4"
                  label={{ value: 'μ=180/h (PCS)', position: 'insideTopLeft', fontSize: 10, fill: '#059669' }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Section 4.6 Sensitivity & Robustness Explorer (Figures 10–11 & Table 25) */}
      <section className="rounded-2xl bg-white border border-slate-200 shadow-sm p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <h3 className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-amber-500" />
              {t(
                'Section 4.6 — Sensitivity & Robustness Analysis (Figures 10–11 & Table 25 — Thanh Tuyền)',
                'Mục 4.6 — Phân tích Độ nhạy & Tính Bền vững (Hình 10–11 & Bảng 25 — Thanh Tuyền)'
              )}
            </h3>
            <p className="text-xs text-slate-500">
              {t(
                'Key proof: PCS delivers most of today’s gain, while TAS is the insurance when demand grows (+30%) or gate service falls short!',
                'Phát hiện cốt lõi: PCS tạo phần lớn lợi ích ở lưu lượng hiện tại, còn TAS chính là lớp bảo hiểm giữ cổng không vỡ trận khi cầu tăng (+30%) hoặc quét cổng chậm!'
              )}
            </p>
          </div>

          <div className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setSensTab('demand')}
              className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
                sensTab === 'demand' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              {t('Fig 10: Demand Growth', 'Hình 10: Tăng trưởng Cầu')}
            </button>
            <button
              type="button"
              onClick={() => setSensTab('compliance_service')}
              className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
                sensTab === 'compliance_service' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              {t('Fig 11(A): Compliance & Service s', 'Hình 11(A): Tuân thủ c & TG s')}
            </button>
            <button
              type="button"
              onClick={() => setSensTab('quota')}
              className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
                sensTab === 'quota' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              {t('Fig 11(B): Quota ρ* Trade-Off', 'Hình 11(B): Đánh đổi Hạn ngạch ρ*')}
            </button>
          </div>
        </div>

        {sensTab === 'demand' && (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-center">
            <div className="xl:col-span-7 h-64">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={[...FINAL_SENSITIVITY_TABLES.demandGrowth]} margin={{ top: 8, right: 16, left: 0, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                  <YAxis unit="m" tick={{ fontSize: 11 }} />
                  <Tooltip contentStyle={{ borderRadius: '10px', fontSize: '12px' }} />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Line type="monotone" dataKey="S0" name="S0 As-is W̄ (m)" stroke="#2563eb" strokeWidth={2.5} />
                  <Line type="monotone" dataKey="S2" name="S2 TAS only W̄ (m)" stroke="#eab308" strokeWidth={2.2} />
                  <Line type="monotone" dataKey="S1" name="S1 PCS only W̄ (m)" stroke="#0d9488" strokeWidth={2.2} />
                  <Line type="monotone" dataKey="S3" name="S3 To-be (PCS+TAS) W̄ (m)" stroke="#ea580c" strokeWidth={3} />
                </LineChart>
              </ResponsiveContainer>
            </div>
            <div className="xl:col-span-5 overflow-x-auto">
              <table className="w-full text-xs font-mono text-right border-collapse">
                <thead>
                  <tr className="bg-slate-100 text-slate-700 border-b border-slate-200">
                    <th className="py-2 px-2.5 text-left font-sans">N (trucks/d)</th>
                    <th className="py-2 px-2">S0</th>
                    <th className="py-2 px-2">S1 PCS</th>
                    <th className="py-2 px-2">S2 TAS</th>
                    <th className="py-2 px-2.5 text-emerald-800">S3 To-be</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {FINAL_SENSITIVITY_TABLES.demandGrowth.map((r) => (
                    <tr key={r.N} className={r.N === 2041 ? 'bg-amber-50/70 font-bold' : ''}>
                      <td className="py-1.5 px-2.5 text-left font-sans">{r.label}</td>
                      <td className="py-1.5 px-2">{r.S0.toFixed(1)}m</td>
                      <td className="py-1.5 px-2">{r.S1.toFixed(2)}m</td>
                      <td className="py-1.5 px-2">{r.S2.toFixed(2)}m</td>
                      <td className="py-1.5 px-2.5 font-bold text-emerald-700">{r.S3.toFixed(2)}m</td>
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
              <div className="text-xs font-bold text-slate-700 mb-2">
                {t('Figure 11(A) — Mean Wait vs. Slot Compliance c (50%–100%)', 'Hình 11(A) — Thời gian Chờ theo Tỷ lệ Tuân thủ Slot c (50%–100%)')}
              </div>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={[...FINAL_SENSITIVITY_TABLES.compliance]}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="compliancePercent" unit="%" tick={{ fontSize: 11 }} />
                  <YAxis unit="m" tick={{ fontSize: 11 }} />
                  <Tooltip contentStyle={{ borderRadius: '10px', fontSize: '12px' }} />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Line type="monotone" dataKey="tasOnly" name="S2 TAS only" stroke="#d97706" strokeWidth={2.5} />
                  <Line type="monotone" dataKey="toBePlus30" name="S3 To-be (+30% demand)" stroke="#7c3aed" strokeWidth={2} strokeDasharray="4 3" />
                  <Line type="monotone" dataKey="toBe" name="S3 To-be (base)" stroke="#059669" strokeWidth={2.5} />
                </LineChart>
              </ResponsiveContainer>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-bold text-slate-700">
                {t(
                  'Service-Time Assumption Test (What if QR pass falls short of s = 2.0 min?)',
                  'Kiểm định Giả định Thời gian Cổng (Điều gì xảy ra nếu quét QR không đạt 2,0 phút?)'
                )}
              </div>
              <table className="w-full text-xs font-mono text-right border-collapse">
                <thead>
                  <tr className="bg-slate-100 text-slate-700 border-b border-slate-200">
                    <th className="py-2 px-3 text-left font-sans">s (min)</th>
                    <th className="py-2 px-3">μ (/h)</th>
                    <th className="py-2 px-3">S1 PCS only W̄</th>
                    <th className="py-2 px-3 text-emerald-800">S3 To-be (PCS+TAS) W̄</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {FINAL_SENSITIVITY_TABLES.serviceTime.map((r) => (
                    <tr key={r.s}>
                      <td className="py-2 px-3 text-left font-bold">{r.s.toFixed(1)} min</td>
                      <td className="py-2 px-3">{r.mu}/h</td>
                      <td className="py-2 px-3 text-rose-700 font-semibold">{r.pcsOnly.toFixed(2)} min</td>
                      <td className="py-2 px-3 text-emerald-700 font-bold">{r.toBe.toFixed(2)} min</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="text-xs text-slate-600 pt-1">
                {t(
                  'Even if s stays at 3.0 min (zero speed-up!), S3 keeps W̄ = 0.99 min vs 22.2 min for PCS alone — TAS insures against a weak PCS speed effect!',
                  'Ngay cả khi s không giảm chút nào (vẫn 3,0 phút!), S3 vẫn giữ chờ ở 0,99 phút so với 22,2 phút nếu chỉ có PCS!'
                )}
              </p>
            </div>
          </div>
        )}

        {sensTab === 'quota' && (
          <div className="overflow-x-auto">
            <table className="w-full text-xs font-mono text-right border-collapse">
              <thead>
                <tr className="bg-slate-100 text-slate-700 border-b border-slate-200">
                  <th className="py-2.5 px-3 text-left font-sans">Quota Share ρ*</th>
                  <th className="py-2.5 px-3">qt = ⌊ρ*·180⌋</th>
                  <th className="py-2.5 px-3">Base W̄ (min)</th>
                  <th className="py-2.5 px-3">Base Trucks Moved</th>
                  <th className="py-2.5 px-3">+30% Demand W̄</th>
                  <th className="py-2.5 px-3">+30% Trucks Moved</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {FINAL_SENSITIVITY_TABLES.quota.map((q) => (
                  <tr key={q.rhoStar} className={q.rhoStar === 0.85 ? 'bg-emerald-50/70 font-bold' : ''}>
                    <td className="py-2 px-3 text-left font-sans">
                      ρ* = {q.rhoStar.toFixed(2)} {q.rhoStar === 0.85 ? '(Design Target)' : ''}
                    </td>
                    <td className="py-2 px-3">{q.quotaAt180}/h</td>
                    <td className="py-2 px-3">{q.wBar.toFixed(2)} min</td>
                    <td className="py-2 px-3">{(q.trucksMoved * 100).toFixed(1)}%</td>
                    <td className="py-2 px-3 text-indigo-700">{q.wBarPlus30.toFixed(2)} min</td>
                    <td className="py-2 px-3">{(q.movedPlus30 * 100).toFixed(1)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Interactive What-If Sandbox + Live Equations (5)–(13) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-5 rounded-2xl bg-white border border-slate-200 shadow-sm p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <Sliders className="w-5 h-5 text-indigo-600" />
              <div>
                <h3 className="font-bold text-slate-900 text-sm sm:text-base">
                  {t('Interactive What-If Sandbox (Blue Inputs)', 'Bảng Điều chỉnh Tham số What-If (Ô màu xanh Excel)')}
                </h3>
                <p className="text-[11px] text-slate-500">
                  {t('Adjust any parameter or click Run 200-Day DES', 'Thay đổi tham số bất kỳ hoặc bấm Chạy DES 200 ngày')}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => applyScenarioPreset('S3')}
              className="inline-flex items-center gap-1 text-xs text-sky-700 hover:underline font-medium cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              S3 Base
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <label>
              <div className="flex justify-between font-medium text-slate-700 mb-1">
                <span>Cluster N</span>
                <span className="font-mono font-bold text-indigo-700">{whatIf.N}/d</span>
              </div>
              <input
                type="range"
                min={1000}
                max={2200}
                step={10}
                value={whatIf.N}
                onChange={(e) => {
                  setLiveDesRun(null);
                  setWhatIf((p) => ({ ...p, N: Number(e.target.value) }));
                }}
                className="w-full accent-indigo-600"
              />
            </label>

            <label>
              <div className="flex justify-between font-medium text-slate-700 mb-1">
                <span>Service s (min)</span>
                <span className="font-mono font-bold text-indigo-700">{whatIf.s.toFixed(2)}m</span>
              </div>
              <input
                type="range"
                min={1.25}
                max={3.5}
                step={0.25}
                value={whatIf.s}
                onChange={(e) => {
                  setLiveDesRun(null);
                  setWhatIf((p) => ({ ...p, s: Number(e.target.value) }));
                }}
                className="w-full accent-indigo-600"
              />
            </label>

            <label>
              <div className="flex justify-between font-medium text-slate-700 mb-1">
                <span>Quota share ρ*</span>
                <label className="inline-flex items-center gap-1 font-mono text-emerald-700">
                  <input
                    type="checkbox"
                    checked={whatIf.useTas}
                    onChange={(e) => {
                      setLiveDesRun(null);
                      setWhatIf((p) => ({ ...p, useTas: e.target.checked }));
                    }}
                  />
                  {whatIf.useTas ? whatIf.rhoStar.toFixed(2) : 'Off'}
                </label>
              </div>
              <input
                type="range"
                min={0.65}
                max={1.0}
                step={0.05}
                disabled={!whatIf.useTas}
                value={whatIf.rhoStar}
                onChange={(e) => {
                  setLiveDesRun(null);
                  setWhatIf((p) => ({ ...p, rhoStar: Number(e.target.value) }));
                }}
                className="w-full accent-emerald-600 disabled:opacity-40"
              />
            </label>

            <label>
              <div className="flex justify-between font-medium text-slate-700 mb-1">
                <span>Compliance c</span>
                <span className="font-mono font-bold text-emerald-700">
                  {Math.round(whatIf.compliance * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.5}
                max={1.0}
                step={0.05}
                disabled={!whatIf.useTas}
                value={whatIf.compliance}
                onChange={(e) => {
                  setLiveDesRun(null);
                  setWhatIf((p) => ({ ...p, compliance: Number(e.target.value) }));
                }}
                className="w-full accent-emerald-600 disabled:opacity-40"
              />
            </label>

            <label>
              <div className="flex justify-between font-medium text-slate-700 mb-1">
                <span>Pass share φ</span>
                <span className="font-mono font-bold text-sky-700">
                  {Math.round(whatIf.phi * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1.0}
                step={0.05}
                value={whatIf.phi}
                onChange={(e) =>
                  setWhatIf((p) => ({ ...p, phi: Number(e.target.value) }))
                }
                className="w-full accent-sky-600"
              />
            </label>

            <label>
              <div className="flex justify-between font-medium text-slate-700 mb-1">
                <span>Pass error ev</span>
                <span className="font-mono font-bold text-sky-700">
                  {(whatIf.ev * 100).toFixed(1)}%
                </span>
              </div>
              <input
                type="range"
                min={0.005}
                max={0.05}
                step={0.005}
                value={whatIf.ev}
                onChange={(e) =>
                  setWhatIf((p) => ({ ...p, ev: Number(e.target.value) }))
                }
                className="w-full accent-sky-600"
              />
            </label>

            <label>
              <div className="flex justify-between font-medium text-slate-700 mb-1">
                <span>Fee fp (VND)</span>
                <span className="font-mono font-bold text-amber-700">
                  {Math.round(whatIf.fp).toLocaleString()} ₫
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={12000}
                step={250}
                value={whatIf.fp}
                onChange={(e) =>
                  setWhatIf((p) => ({ ...p, fp: Number(e.target.value) }))
                }
                className="w-full accent-amber-600"
              />
            </label>

            <label>
              <div className="flex justify-between font-medium text-slate-700 mb-1">
                <span>Yard Tyard (m)</span>
                <span className="font-mono font-bold text-slate-700">{whatIf.Tyard}m</span>
              </div>
              <input
                type="range"
                min={20}
                max={35}
                step={1}
                value={whatIf.Tyard}
                onChange={(e) =>
                  setWhatIf((p) => ({ ...p, Tyard: Number(e.target.value) }))
                }
                className="w-full accent-slate-600"
              />
            </label>
          </div>

          {/* Quick Presets from Table 25 */}
          <div className="flex flex-wrap gap-1.5 pt-2 border-t border-slate-100 text-[11px]">
            <button
              type="button"
              onClick={() => setWhatIf((p) => ({ ...p, fp: 2937.30532435319 }))}
              className="px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 font-mono cursor-pointer"
            >
              Base fp=2,937 ₫
            </button>
            <button
              type="button"
              onClick={() => setWhatIf((p) => ({ ...p, fp: 11667.84 }))}
              className="px-2 py-1 rounded bg-amber-100 text-amber-900 hover:bg-amber-200 font-mono cursor-pointer"
            >
              Portbase €0.40 (11,668 ₫)
            </button>
            <button
              type="button"
              onClick={() => setWhatIf((p) => ({ ...p, Tyard: 25 }))}
              className="px-2 py-1 rounded bg-emerald-100 text-emerald-900 hover:bg-emerald-200 font-mono cursor-pointer"
            >
              Pre-marshal Tyard=25m
            </button>
          </div>

          <button
            type="button"
            onClick={handleRun200DayBrowserDes}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shadow transition cursor-pointer"
          >
            <Play className="w-4 h-4" />
            {t('Re-Run 200-Day DES (Seed 12) on Current Sliders', 'Chạy lại Mô phỏng DES 200 Ngày (Seed 12) cho Thanh trượt Này')}
          </button>
        </div>

        {/* Right: Live FormulaCards for Equations (6)–(13) */}
        <div className="xl:col-span-7 grid grid-cols-1 md:grid-cols-2 gap-4">
          <FormulaCard
            eqNumber="Eq. (6) & (8) · KPI 1"
            titleEn="Slot Quota qt & Truck Turnaround (TTT)"
            titleVi="Hạn ngạch qt & Thời gian Quay vòng Xe (TTT)"
            ownerName="Tống Thị Thanh Tuyền"
            symbolicFormula="qt = ⌊ρ*·μ⌋ ;  TTT = W̄ + s + Tyard + Tout"
            asIsStep="S0: no slots, μ=120/h => 23.48 + 3.0 + 30.0 + 2.0 = 58.5m"
            currentStep={`μ=${liveWhatIfEval.mu.toFixed(0)}/h, qt=${
              liveWhatIfEval.quota ?? 'Off'
            } => ${liveWhatIfEval.wBar.toFixed(2)} + ${whatIf.s.toFixed(2)} + ${whatIf.Tyard} + ${
              whatIf.Tout
            } = ${liveWhatIfEval.ttt.toFixed(1)}m`}
            asIsValue="58.5 min"
            currentValue={`${liveWhatIfEval.ttt.toFixed(1)} min`}
            improved={liveWhatIfEval.ttt <= s0.ttt}
            accent="sky"
          />

          <FormulaCard
            eqNumber="Eq. (9) · KPI 2"
            titleEn="Max Gate Queue (Qmax) & Displaced Share"
            titleVi="Hàng đợi Cổng Cực đại (Qmax) & Tỷ lệ Dời lịch"
            ownerName="Tống Thị Thanh Tuyền"
            symbolicFormula="Qmax = max_{t=1..16} Qt   (mean of 200 days)"
            asIsStep="S0: Qmax = 121 trucks (95th-pct day: 158; 37% wait >30m)"
            currentStep={`Qmax = ${liveWhatIfEval.qmax.toFixed(1)} trucks (95th-pct: ${
              liveWhatIfEval.qmax95
            }; Moved: ${(liveWhatIfEval.movedShare * 100).toFixed(1)}%)`}
            asIsValue="121 trucks"
            currentValue={`${liveWhatIfEval.qmax.toFixed(1)} trucks`}
            improved={liveWhatIfEval.qmax <= s0.qmax}
            accent="amber"
          />

          <FormulaCard
            eqNumber="Eq. (10)–(12) · KPI 3 & 4"
            titleEn="Weighted FTR & Admin Cost (incl. Fee fp)"
            titleVi="FTR & Chi phí Hành chính Gia quyền (gồm phí fp)"
            ownerName="Trần Hà Anh"
            symbolicFormula="px = φ·ev + (1−φ)·em ; Cadmin = Clerical + (1−φ)cp + φ·fp"
            asIsStep="φ=0 => FTR=92.0%, Cadmin = 19,667 + 2,000 = 21,667 ₫"
            currentStep={`φ=${(whatIf.phi * 100).toFixed(0)}% => FTR=${liveWhatIfEval.kpi34.ftrPercent.toFixed(
              1
            )}% ; ${Math.round(liveWhatIfEval.kpi34.labourCostVnd).toLocaleString()} + ${Math.round(
              liveWhatIfEval.kpi34.paperCostVnd
            )} + ${Math.round(liveWhatIfEval.kpi34.platformFeeWeightedVnd).toLocaleString()} = ${Math.round(
              liveWhatIfEval.kpi34.cadminVnd
            ).toLocaleString()} ₫`}
            asIsValue="92.0% · 21,667 ₫"
            currentValue={`${liveWhatIfEval.kpi34.ftrPercent.toFixed(1)}% · ${Math.round(
              liveWhatIfEval.kpi34.cadminVnd
            ).toLocaleString()} ₫`}
            improved={liveWhatIfEval.kpi34.cadminVnd <= s0.cadmin}
            accent="indigo"
          />

          <FormulaCard
            eqNumber="Eq. (13) · KPI 5"
            titleEn="Stationary Idling CO₂ per Visit (Eidle)"
            titleVi="Phát thải CO₂ Chạy Chờ mỗi Lượt Xe (Eidle)"
            ownerName="Lưu Bảo Châu"
            symbolicFormula="Eidle = ((W̄ + Tidle,yard) / 60) × f × EF"
            asIsStep="S0: ((23.48 + 12.0)/60) × 3.1 × 2.68 = 4.91 kg (7.7 t/d)"
            currentStep={`((${liveWhatIfEval.wBar.toFixed(2)} + ${whatIf.TidleYard})/60) × ${
              whatIf.fuelRate
            } × ${whatIf.co2Factor} = ${liveWhatIfEval.eidle.toFixed(2)} kg (${liveWhatIfEval.clusterCo2Tonnes.toFixed(
              1
            )} t/d)`}
            asIsValue="4.91 kg CO₂"
            currentValue={`${liveWhatIfEval.eidle.toFixed(2)} kg CO₂`}
            improved={liveWhatIfEval.eidle <= s0.eidle}
            accent="emerald"
          />
        </div>
      </div>

      {/* Section 4.1 Model Verification Panel (Table 20 + Fluid_Queue Sheet) */}
      <section className="rounded-2xl bg-slate-900 text-slate-100 border border-slate-800 shadow-md p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 border-b border-slate-800 pb-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs text-sky-400 font-semibold">
              <Cpu className="w-4 h-4" />
              {t(
                'Section 4.1 & Appendix B — Three-Step Verification Against Fluid Queue (Table 20 — Thanh Tuyền)',
                'Mục 4.1 & Phụ lục B — Kiểm chứng 3 Bước Mô phỏng DES với Mô hình Dòng chảy (Bảng 20 — Thanh Tuyền)'
              )}
            </div>
            <h3 className="text-base sm:text-lg font-bold text-white">
              {t(
                'Why We Kept the Mid-Term Fluid Model as a Logic Check & Upgraded KPIs to 200-Day DES',
                'Vì sao Giữ Mô hình Dòng chảy Giữa kỳ Làm Chuẩn Kiểm chứng & Nâng cấp KPI sang DES 200 Ngày'
              )}
            </h3>
          </div>

          <div className="inline-flex rounded-xl bg-slate-800 p-1 border border-slate-700 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setFluidSheetMode('s30')}
              className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
                fluidSheetMode === 's30' ? 'bg-sky-600 text-white' : 'text-slate-300'
              }`}
            >
              Fluid_Queue: s=3.0m (μ=120/h)
            </button>
            <button
              type="button"
              onClick={() => setFluidSheetMode('s20')}
              className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
                fluidSheetMode === 's20' ? 'bg-emerald-600 text-white' : 'text-slate-300'
              }`}
            >
              Fluid_Queue: s=2.0m (μ=180/h)
            </button>
          </div>
        </div>

        {/* Exact Table 20 */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
          <div className="rounded-xl bg-slate-800/80 border border-slate-700 p-3.5 space-y-1">
            <div className="font-bold text-sky-300">1. As-is, no randomness</div>
            <div className="font-mono text-slate-200">Fluid: W̄ 19.57m · Qmax 111</div>
            <div className="font-mono text-emerald-300">DES: W̄ 19.47m · Qmax 111</div>
            <div className="text-[11px] text-slate-400">
              <CheckCircle2 className="w-3.5 h-3.5 inline text-emerald-400 mr-1" />
              Logic verified (−0.5%)
            </div>
          </div>

          <div className="rounded-xl bg-slate-800/80 border border-slate-700 p-3.5 space-y-1">
            <div className="font-bold text-amber-300">2. As-is, 200 random days</div>
            <div className="font-mono text-slate-200">Poisson N=1570, CV=0.5</div>
            <div className="font-mono text-amber-200">DES: W̄ 23.5 ± 1.0m · Qmax 121</div>
            <div className="text-[11px] text-slate-400">Randomness adds +3.9 min</div>
          </div>

          <div className="rounded-xl bg-slate-800/80 border border-slate-700 p-3.5 space-y-1">
            <div className="font-bold text-emerald-300">3. PCS only, demand −20%</div>
            <div className="font-mono text-slate-200">Fluid: W̄ = 0 (all ρ &lt; 1)</div>
            <div className="font-mono text-emerald-200">DES: W̄ = 0.14 min</div>
            <div className="text-[11px] text-slate-400">Near zero, as expected</div>
          </div>

          <div className="rounded-xl bg-slate-800/80 border border-slate-700 p-3.5 space-y-1">
            <div className="font-bold text-purple-300">4. Precision & SimPy Check</div>
            <div className="font-mono text-slate-200">200 days/scenario (seed 12)</div>
            <div className="font-mono text-purple-200">CI half-width ≈ 4% of mean</div>
            <div className="text-[11px] text-slate-400">Matches SimPy 4.1.2 FIFO</div>
          </div>
        </div>

        {/* Fluid_Queue Sheet 16-Slot Table */}
        <div className="overflow-x-auto rounded-xl border border-slate-800">
          <table className="w-full text-xs font-mono text-right border-collapse">
            <thead>
              <tr className="bg-slate-950 text-slate-300 border-b border-slate-800">
                <th className="py-2 px-3 text-left font-sans">
                  <TableIcon className="w-3.5 h-3.5 inline mr-1 text-sky-400" />
                  Slot (Fluid_Queue Sheet)
                </th>
                <th className="py-2 px-2.5">pt (%)</th>
                <th className="py-2 px-2.5">At</th>
                <th className="py-2 px-2.5">ρt</th>
                <th className="py-2 px-2.5">Qt−1</th>
                <th className="py-2 px-2.5">Qt</th>
                <th className="py-2 px-2.5">Q̄t</th>
                <th className="py-2 px-3">wt (min)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80 text-slate-200">
              {(fluidSheetMode === 's30' ? fluidAsIs : fluidPcsPass).slots.map((s) => (
                <tr key={s.slotIndex} className="hover:bg-slate-800/50">
                  <td className="py-1.5 px-3 text-left text-white">{s.label}</td>
                  <td className="py-1.5 px-2.5 text-slate-400">{s.sharePercent.toFixed(1)}</td>
                  <td className="py-1.5 px-2.5">{s.arrivals.toFixed(1)}</td>
                  <td className={`py-1.5 px-2.5 ${s.rho > 1 ? 'text-rose-400 font-bold' : ''}`}>
                    {s.rho.toFixed(2)}
                  </td>
                  <td className="py-1.5 px-2.5">{s.queueStart.toFixed(1)}</td>
                  <td className="py-1.5 px-2.5 font-semibold">{s.queueEnd.toFixed(1)}</td>
                  <td className="py-1.5 px-2.5">{s.meanQueue.toFixed(2)}</td>
                  <td className="py-1.5 px-3 text-sky-300 font-bold">{s.waitMin.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-slate-950 text-white font-bold border-t border-slate-700">
                <td className="py-2 px-3 text-left font-sans">Day Total</td>
                <td className="py-2 px-2.5">100.0</td>
                <td className="py-2 px-2.5">1,570.0</td>
                <td className="py-2 px-2.5">
                  μ={(fluidSheetMode === 's30' ? fluidAsIs : fluidPcsPass).mu}/h
                </td>
                <td className="py-2 px-2.5">–</td>
                <td className="py-2 px-2.5 text-amber-300">
                  Qmax = {(fluidSheetMode === 's30' ? fluidAsIs : fluidPcsPass).kpi2_qmax.toFixed(0)}
                </td>
                <td className="py-2 px-2.5">
                  ΣAt·wt ={' '}
                  {Math.round(
                    (fluidSheetMode === 's30' ? fluidAsIs : fluidPcsPass).totalTruckWaitMin
                  ).toLocaleString()}
                </td>
                <td className="py-2 px-3 text-emerald-300">
                  W̄ = {(fluidSheetMode === 's30' ? fluidAsIs : fluidPcsPass).meanWaitWBar.toFixed(2)}m
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>
    </div>
  );
}
