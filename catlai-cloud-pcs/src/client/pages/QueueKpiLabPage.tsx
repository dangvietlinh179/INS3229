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
  Download,
  RotateCcw,
  CheckCircle2,
  Play,
  FileSpreadsheet,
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
} from '../../shared/queueModel';

interface SimPySlotItem {
  slotIndex: number;
  label: string;
  bookedArrivals?: number;
  arrivals: number;
  simpyMeanQueue: number;
}

interface SimPyPayload {
  scenarios: Record<string, { slots: SimPySlotItem[] }>;
}

type LabTab = 'scenarios' | 'whatif' | 'sensitivity' | 'verification';
type SensitivityTab = 'demand' | 'compliance_service' | 'quota';

export default function QueueKpiLabPage(): React.ReactElement {
  const { t } = useLanguage();

  const [activeTab, setActiveTab] = useState<LabTab>('scenarios');
  const [selectedScenario, setSelectedScenario] = useState<FinalScenarioKey>('S3');
  const [zoomedFig7, setZoomedFig7] = useState<boolean>(false);
  const [sensTab, setSensTab] = useState<SensitivityTab>('demand');
  const [fluidSheetMode, setFluidSheetMode] = useState<'s30' | 's20'>('s30');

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
    trials: number;
  } | null>(null);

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

  const fluidAsIs = useMemo(() => evaluateGateAndKpis({ ...AS_IS_PARAMS, s: 3.0 }), []);
  const fluidPcsPass = useMemo(() => evaluateGateAndKpis({ ...AS_IS_PARAMS, s: 2.0 }), []);

  const liveWhatIfEval = useMemo(() => {
    const mu = (60 * whatIf.L) / whatIf.s;
    const quota = whatIf.useTas ? Math.floor(whatIf.rhoStar * mu) : null;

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
      ({ wBar, ciHalfWidth, qmax, qmax95, movedShare } = liveDesRun);
    } else if (matchedPreset) {
      wBar = matchedPreset.wBar;
      ciHalfWidth = matchedPreset.ciHalfWidth;
      qmax = matchedPreset.qmax;
      qmax95 = matchedPreset.qmax95;
      movedShare = matchedPreset.trucksMoved;
    } else {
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

    return { mu, quota, wBar, ciHalfWidth, qmax, qmax95, movedShare, ttt, kpi34, tIdle, eidle, clusterCo2Tonnes };
  }, [whatIf, liveDesRun]);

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
      trials: mc.trials,
    });
  }, [whatIf]);

  const fig7Data = useMemo(() => {
    const s0Slots = simpyJson?.scenarios?.S0?.slots ?? simpyJson?.scenarios?.S0_as_is?.slots;
    const s1Slots = simpyJson?.scenarios?.S1?.slots ?? simpyJson?.scenarios?.S1_pcs_only?.slots;
    const s2Slots = simpyJson?.scenarios?.S2?.slots ?? simpyJson?.scenarios?.S2_tas_only?.slots;
    const s3Slots = simpyJson?.scenarios?.S3?.slots ?? simpyJson?.scenarios?.S3_to_be?.slots;

    return SLOT_LABELS.map((lbl, idx) => ({
      hour: lbl.slice(0, 5),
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
        asIsArrivals: Number(noSlots.toFixed(1)),
        s2Booked: Number(s2Booked.toFixed(1)),
        s3Booked: Number(s3Booked.toFixed(1)),
      };
    });
  }, [simpyJson]);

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

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('Queue Simulation & KPI Lab', 'Mô phỏng Hàng đợi & Phân tích KPI')}
        subtitle={t(
          '200-day discrete-event simulation at Gate C (1,570 trucks/day, 6 lanes) comparing PCS alone, TAS alone, and both combined.',
          'Mô phỏng 200 ngày tại Cụm Cổng C (1.570 xe/ngày, 6 làn) đối sánh riêng lẻ PCS, TAS và giải pháp kết hợp.'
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
          { id: 'scenarios', label: t('Scenarios & Charts', 'Kịch bản & Biểu đồ') },
          { id: 'whatif', label: t('What-If Simulator', 'Giả lập What-If') },
          { id: 'sensitivity', label: t('Sensitivity Analysis', 'Phân tích Độ nhạy') },
          { id: 'verification', label: t('Model Verification', 'Kiểm chứng Mô hình') },
        ]}
      />

      {/* TAB 1: SCENARIOS & CHARTS */}
      {activeTab === 'scenarios' && (
        <div className="space-y-6">
          {/* 4 Scenario Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {(['S0', 'S1', 'S2', 'S3'] as FinalScenarioKey[]).map((key) => {
              const sc = FINAL_REPORT_SCENARIOS[key];
              const active = selectedScenario === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => applyScenarioPreset(key)}
                  className={`text-left rounded-xl p-4 border transition cursor-pointer flex flex-col justify-between ${
                    active
                      ? 'bg-sky-50/60 border-sky-500 ring-1 ring-sky-500'
                      : 'bg-white border-slate-200/90 hover:border-slate-300'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <span
                        className={`text-xs font-mono font-bold px-2 py-0.5 rounded shrink-0 ${
                          key === 'S3'
                            ? 'bg-emerald-100 text-emerald-800'
                            : active
                            ? 'bg-sky-600 text-white'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {key}
                      </span>
                      <span className="text-[11px] font-mono text-slate-400 whitespace-nowrap">
                        s={sc.s.toFixed(1)}m · μ={sc.mu}/h
                      </span>
                    </div>
                    <h4 className="font-bold text-slate-900 text-sm">
                      {t(sc.nameEn, sc.nameVi)}
                    </h4>
                  </div>

                  <div className="mt-3 pt-2.5 border-t border-slate-100 grid grid-cols-3 gap-2 text-xs font-mono">
                    <div>
                      <div className="text-[10px] font-sans text-slate-400">{t('Wait', 'Chờ')}</div>
                      <div className="font-bold text-slate-900">{sc.wBar.toFixed(1)}m</div>
                    </div>
                    <div>
                      <div className="text-[10px] font-sans text-slate-400">Qmax</div>
                      <div className="font-bold text-slate-900">{sc.qmax.toFixed(1)}</div>
                    </div>
                    <div>
                      <div className="text-[10px] font-sans text-slate-400">{t('Moved', 'Dời')}</div>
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

          {/* 2 Core Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="rounded-xl bg-white border border-slate-200/90 p-5 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    {t('Mean Gate Queue Through the Day', 'Hàng đợi Cổng Bình quân Trong Ngày')}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {zoomedFig7
                      ? t('Zoomed in on S1, S2 & S3', 'Phóng cận cảnh S1, S2 & S3')
                      : t('S0 peaks at ~121 trucks; S3 stays under 5 trucks', 'S0 lên tới ~121 xe; S3 giữ dưới 5 xe')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setZoomedFig7((z) => !z)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium cursor-pointer shrink-0"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                  {zoomedFig7 ? t('Show All', 'Xem tất cả') : t('Zoom S1–S3', 'Phóng S1–S3')}
                </button>
              </div>
              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={fig7Data} margin={{ top: 8, right: 12, left: -10, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="hour" tick={{ fontSize: 11, fill: '#64748b' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                    <Tooltip contentStyle={{ borderRadius: '8px', fontSize: '12px' }} />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    {!zoomedFig7 && (
                      <Line type="monotone" dataKey="S0" name="S0 As-is" stroke="#2563eb" strokeWidth={2.2} dot={false} isAnimationActive={false} />
                    )}
                    <Line type="monotone" dataKey="S1" name="S1 PCS" stroke="#0d9488" strokeWidth={2} dot={false} isAnimationActive={false} />
                    <Line type="monotone" dataKey="S2" name="S2 TAS" stroke="#d97706" strokeWidth={2} dot={false} isAnimationActive={false} />
                    <Line type="monotone" dataKey="S3" name="S3 PCS+TAS" stroke="#059669" strokeWidth={2.5} dot={false} isAnimationActive={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-xl bg-white border border-slate-200/90 p-5 space-y-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {t('Hourly Arrivals: Unscheduled vs. Booked', 'Lượng Xe Đến Theo Giờ: Chưa Đặt vs. Đã Đặt')}
                </h3>
                <p className="text-xs text-slate-500">
                  {t(
                    'TAS alone (102/h) shifts 27% of trucks; PCS + TAS (153/h) shifts only 4%.',
                    'Chỉ TAS (102/h) buộc dời 27% xe; PCS + TAS (153/h) chỉ dời 4%.'
                  )}
                </p>
              </div>
              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={fig8Data} margin={{ top: 8, right: 12, left: -10, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="hour" tick={{ fontSize: 11, fill: '#64748b' }} />
                    <YAxis domain={[0, 195]} tick={{ fontSize: 11, fill: '#64748b' }} />
                    <Tooltip contentStyle={{ borderRadius: '8px', fontSize: '12px' }} />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Bar dataKey="asIsArrivals" name={t('As-is', 'Hiện trạng')} fill="#bfdbfe" radius={[3, 3, 0, 0]} isAnimationActive={false} />
                    <Line type="stepAfter" dataKey="s2Booked" name="S2 (102/h)" stroke="#d97706" strokeWidth={2} dot={false} isAnimationActive={false} />
                    <Line type="stepAfter" dataKey="s3Booked" name="S3 (153/h)" stroke="#059669" strokeWidth={2.2} dot={false} isAnimationActive={false} />
                    <ReferenceLine y={120} stroke="#94a3b8" strokeDasharray="4 4" />
                    <ReferenceLine y={180} stroke="#059669" strokeDasharray="4 4" />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Master 5-KPI Comparison Table */}
          <div className="rounded-xl bg-white border border-slate-200/90 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900">
                {t('5-KPI Summary Across Scenarios (200-Day Mean)', 'Bảng Đối sánh 5 KPI Giữa 4 Kịch bản (Trung bình 200 Ngày)')}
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
                    <th className="py-2.5 px-3 text-right">S0 As-is</th>
                    <th className="py-2.5 px-3 text-right">S1 PCS</th>
                    <th className="py-2.5 px-3 text-right">S2 TAS</th>
                    <th className="py-2.5 px-4 text-right bg-emerald-50/60 text-emerald-900 font-bold">
                      S3 PCS + TAS
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono text-xs">
                  <tr>
                    <td className="py-2.5 px-4 font-sans text-slate-700">{t('Gate Wait W̄ (min)', 'Chờ vào cổng W̄ (phút)')}</td>
                    <td className="py-2.5 px-3 text-right">23.5 ± 1.0</td>
                    <td className="py-2.5 px-3 text-right">0.67</td>
                    <td className="py-2.5 px-3 text-right">1.15</td>
                    <td className="py-2.5 px-4 text-right bg-emerald-50/40 font-bold text-emerald-800">0.31 ± 0.01</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-4 font-sans font-medium text-slate-900">{t('KPI 1 · Turnaround Time (min)', 'KPI 1 · Thời gian quay vòng (phút)')}</td>
                    <td className="py-2.5 px-3 text-right">{s0.ttt.toFixed(1)}</td>
                    <td className="py-2.5 px-3 text-right">{s1.ttt.toFixed(1)}</td>
                    <td className="py-2.5 px-3 text-right">{s2.ttt.toFixed(1)}</td>
                    <td className="py-2.5 px-4 text-right bg-emerald-50/40 font-bold text-emerald-800">
                      {s3.ttt.toFixed(1)} (−41.3%)
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-4 font-sans font-medium text-slate-900">{t('KPI 2 · Peak Queue (trucks)', 'KPI 2 · Hàng đợi cực đại (xe)')}</td>
                    <td className="py-2.5 px-3 text-right">121</td>
                    <td className="py-2.5 px-3 text-right">11</td>
                    <td className="py-2.5 px-3 text-right">9</td>
                    <td className="py-2.5 px-4 text-right bg-emerald-50/40 font-bold text-emerald-800">
                      4.5 (−96.3%)
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-4 font-sans text-slate-700">{t('Trucks Moved from Preferred Hour', 'Tỷ lệ xe bị dời khung giờ')}</td>
                    <td className="py-2.5 px-3 text-right">0%</td>
                    <td className="py-2.5 px-3 text-right">0%</td>
                    <td className="py-2.5 px-3 text-right text-rose-600 font-semibold">27% (~3.6h)</td>
                    <td className="py-2.5 px-4 text-right bg-emerald-50/40 font-bold text-emerald-800">4% (~1.0h)</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-4 font-sans font-medium text-slate-900">{t('KPI 3 · First-Time-Right (%)', 'KPI 3 · Đạt chuẩn lần đầu (%)')}</td>
                    <td className="py-2.5 px-3 text-right">92.0%</td>
                    <td className="py-2.5 px-3 text-right">98.3%</td>
                    <td className="py-2.5 px-3 text-right text-rose-600">92.0%</td>
                    <td className="py-2.5 px-4 text-right bg-emerald-50/40 font-bold text-emerald-800">98.3% (+6.3 pts)</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-4 font-sans font-medium text-slate-900">{t('KPI 4 · Admin Cost (VND)', 'KPI 4 · Chi phí chứng từ (VNĐ)')}</td>
                    <td className="py-2.5 px-3 text-right">21,667 ₫</td>
                    <td className="py-2.5 px-3 text-right">8,710 ₫</td>
                    <td className="py-2.5 px-3 text-right text-rose-600">21,667 ₫</td>
                    <td className="py-2.5 px-4 text-right bg-emerald-50/40 font-bold text-emerald-800">8,710 ₫ (−59.8%)</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-4 font-sans font-medium text-slate-900">{t('KPI 5 · Idling CO₂ (kg/visit)', 'KPI 5 · Phát thải CO₂ (kg/lượt)')}</td>
                    <td className="py-2.5 px-3 text-right">4.91 kg</td>
                    <td className="py-2.5 px-3 text-right">1.75 kg</td>
                    <td className="py-2.5 px-3 text-right">1.82 kg</td>
                    <td className="py-2.5 px-4 text-right bg-emerald-50/40 font-bold text-emerald-800">1.70 kg (−65.3%)</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: INTERACTIVE WHAT-IF SIMULATOR */}
      {activeTab === 'whatif' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Clean Parameter Sliders */}
          <div className="lg:col-span-5 rounded-xl bg-white border border-slate-200/90 p-5 space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900">
                {t('Simulation Parameters', 'Tham số Mô phỏng')}
              </h3>
              <button
                type="button"
                onClick={() => applyScenarioPreset('S3')}
                className="inline-flex items-center gap-1 text-xs text-sky-700 hover:underline font-medium cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                {t('Reset S3', 'Mặc định S3')}
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3.5 text-xs">
              <label>
                <div className="flex justify-between font-medium text-slate-600 mb-1">
                  <span>{t('Daily Trucks (N)', 'Xe/ngày (N)')}</span>
                  <span className="font-mono font-semibold text-slate-900">{whatIf.N}</span>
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
                  className="w-full accent-sky-600"
                />
              </label>

              <label>
                <div className="flex justify-between font-medium text-slate-600 mb-1">
                  <span>{t('Gate Time (s)', 'Thời gian cổng (s)')}</span>
                  <span className="font-mono font-semibold text-slate-900">{whatIf.s.toFixed(2)}m</span>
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
                  className="w-full accent-sky-600"
                />
              </label>

              <label>
                <div className="flex justify-between font-medium text-slate-600 mb-1">
                  <span>{t('Quota ρ*', 'Hạn ngạch ρ*')}</span>
                  <label className="inline-flex items-center gap-1 font-mono text-emerald-700 cursor-pointer">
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
                <div className="flex justify-between font-medium text-slate-600 mb-1">
                  <span>{t('Compliance c', 'Tuân thủ c')}</span>
                  <span className="font-mono font-semibold text-slate-900">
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
                  <span>{t('Yard Time', 'TG bãi')}</span>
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
                className="px-2.5 py-1 rounded-md bg-slate-100 hover:bg-slate-200 text-xs font-mono cursor-pointer"
              >
                fp = 2,937₫
              </button>
              <button
                type="button"
                onClick={() => setWhatIf((p) => ({ ...p, fp: 11667.84 }))}
                className="px-2.5 py-1 rounded-md bg-amber-50 text-amber-800 hover:bg-amber-100 text-xs font-mono cursor-pointer"
              >
                Portbase 11,668₫
              </button>
              <button
                type="button"
                onClick={() => setWhatIf((p) => ({ ...p, Tyard: 25 }))}
                className="px-2.5 py-1 rounded-md bg-emerald-50 text-emerald-800 hover:bg-emerald-100 text-xs font-mono cursor-pointer"
              >
                Tyard = 25m
              </button>
            </div>

            <button
              type="button"
              onClick={handleRun200DayBrowserDes}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold transition cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              {t('Run Exact 200-Day Simulation', 'Chạy Mô phỏng Chính xác 200 Ngày')}
            </button>
          </div>

          {/* Right: Live Results + Expandable Formulas */}
          <div className="lg:col-span-7 space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <KpiStatCard
                label={t('Gate Wait (W̄)', 'Chờ vào cổng (W̄)')}
                value={`${liveWhatIfEval.wBar.toFixed(2)}m`}
                detail={`± ${liveWhatIfEval.ciHalfWidth.toFixed(2)}m · μ=${liveWhatIfEval.mu.toFixed(0)}/h`}
              />
              <KpiStatCard
                label={t('Turnaround (TTT)', 'Quay vòng (TTT)')}
                value={`${liveWhatIfEval.ttt.toFixed(1)}m`}
                delta={liveWhatIfEval.ttt <= s0.ttt ? `${(((liveWhatIfEval.ttt - s0.ttt) / s0.ttt) * 100).toFixed(0)}%` : '+'}
                deltaTone={liveWhatIfEval.ttt <= s0.ttt ? 'positive' : 'negative'}
                detail={`As-Is: ${s0.ttt.toFixed(1)}m`}
              />
              <KpiStatCard
                label={t('Peak Queue (Qmax)', 'Hàng đợi cực đại')}
                value={liveWhatIfEval.qmax.toFixed(1)}
                detail={t(`Moved: ${(liveWhatIfEval.movedShare * 100).toFixed(1)}%`, `Dời lịch: ${(liveWhatIfEval.movedShare * 100).toFixed(1)}%`)}
              />
              <KpiStatCard
                label={t('First-Time-Right', 'Đạt chuẩn lần đầu')}
                value={`${liveWhatIfEval.kpi34.ftrPercent.toFixed(1)}%`}
                detail="As-Is: 92.0%"
              />
              <KpiStatCard
                label={t('Admin Cost', 'Chi phí chứng từ')}
                value={`${Math.round(liveWhatIfEval.kpi34.cadminVnd).toLocaleString()} ₫`}
                detail="As-Is: 21,667 ₫"
              />
              <KpiStatCard
                label={t('Idling CO₂', 'Phát thải CO₂')}
                value={`${liveWhatIfEval.eidle.toFixed(2)} kg`}
                detail={`${liveWhatIfEval.clusterCo2Tonnes.toFixed(1)} t/day`}
              />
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
      )}

      {/* TAB 3: SENSITIVITY ANALYSIS */}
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
                    <Line type="monotone" dataKey="S0" name="S0 As-is" stroke="#2563eb" strokeWidth={2.2} isAnimationActive={false} />
                    <Line type="monotone" dataKey="S2" name="S2 TAS" stroke="#d97706" strokeWidth={2} isAnimationActive={false} />
                    <Line type="monotone" dataKey="S1" name="S1 PCS" stroke="#0d9488" strokeWidth={2} isAnimationActive={false} />
                    <Line type="monotone" dataKey="S3" name="S3 PCS+TAS" stroke="#059669" strokeWidth={2.5} isAnimationActive={false} />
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

      {/* TAB 4: MODEL VERIFICATION */}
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
                title: t('4. Statistical Precision', '4. Độ chính xác'),
                line1: '200 replications (seed 12)',
                line2: '95% CI ≈ ±4% of mean',
                note: t('Verified vs SimPy FIFO', 'Khớp SimPy 4.1.2 FIFO'),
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
