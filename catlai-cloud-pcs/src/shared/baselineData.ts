/**
 * Official Final Report & Workbook Baseline Parameters, Scenarios (S0–S3),
 * Sensitivity Tables, and 10-Year Cost–Benefit Inputs (Group 12, INS3229)
 * Reference Terminal: Tan Cang – Cat Lai (Saigon Newport Corporation, HCMC)
 * Aligned 1:1 with Group12_Final_Model.xlsx (Inputs, Fluid_Queue, DES_Results, KPIs, CBA)
 */

export interface BaselineParams {
  /** Daily truck visits in modelled Gate C cluster (trucks/day, 1 truck = 1 container) */
  N: number;
  /** Open gate-in lanes */
  L: number;
  /** Gate-in service time per truck (min/truck) */
  s: number;
  /** Yard retrieval & handling time (min/truck) */
  Tyard: number;
  /** Gate-out check time (min/truck) */
  Tout: number;
  /** Stationary engine-idling time inside yard under RTG crane (min/truck) */
  TidleYard: number;
  /** Heavy-duty diesel truck idling fuel rate f (L/h) — Lim (2003) */
  fuelRate: number;
  /** Diesel CO2 emission factor EF (kg CO2/L) — IPCC (2006) */
  co2Factor: number;
  /** Sampled gate transactions N_total */
  sampleTotal: number;
  /** Rejected/error gate transactions N_error */
  sampleError: number;
  /** Number of manual data re-entries per container n_e */
  reEntries: number;
  /** Clerical time per manual entry t_e (min) */
  reEntryTime: number;
  /** Manual D/O & payment verification time t_r (min) */
  doCheckTime: number;
  /** Exception-lane handling time per rejected transaction t_x (min) */
  exceptionTime: number;
  /** Clerical labour wage rate w (VND/hour) */
  wagePerHour: number;
  /** Paper printing & courier cost per container c_p (VND) */
  paperCost: number;
  /** Cloud PCS + TAS platform cost-recovery fee per container (VND) */
  saasFee: number;
  /** Optional TAS hourly booking cap per 60-minute slot (trucks/hour) */
  slotQuotaCap?: number;
  /** Optional share of dual transactions (0..1) pairing export drop-off + import pick-up */
  dualTxShare?: number;
  /** Optional service-time coefficient of variation for DES (0.5 manual booth, 0.3 QR pass) */
  serviceCv?: number;
  /** Optional TAS slot compliance share c (0..1, 0.85 in Final Report) */
  complianceRate?: number;
  /** Optional share of transactions carrying a pre-validated pass phi (0..1, 0.90 in Final Report) */
  passSharePhi?: number;
}

/**
 * Exact As-Is Gate Cluster Parameters (Inputs sheet & Tables 20, 23–24)
 * Fluid check: mu = 120/h, W_bar = 19.56623 min (19.6), Qmax = 111.0, TTT = 54.6 min, Eidle = 4.38 kg.
 * 200-day DES (S0 As-is, seed 12): W_bar = 23.4776 ± 0.9832 min, Qmax = 120.975 (95th: 158),
 * TTT = 58.4776 min, FTR = 92.0%, Cadmin = 21,666.67 VND, Eidle = 4.9125 kg CO2.
 */
export const AS_IS_PARAMS: BaselineParams = {
  N: 1570,
  L: 6,
  s: 3.0,
  Tyard: 30.0,
  Tout: 2.0,
  TidleYard: 12.0,
  fuelRate: 3.1,
  co2Factor: 2.68,
  sampleTotal: 400,
  sampleError: 32,
  reEntries: 4,
  reEntryTime: 3.0,
  doCheckTime: 10.0,
  exceptionTime: 20.0,
  wagePerHour: 50000,
  paperCost: 2000,
  saasFee: 0,
  serviceCv: 0.5,
  passSharePhi: 0,
};

/**
 * Hourly Arrival Shares p_t (%) across 16 one-hour slots (06:00–22:00)
 * Morning peak (09:00–11:00 = 22%) + Afternoon peak (14:00–16:00 = 20%) = 42% in two peaks.
 */
export const AS_IS_SLOT_SHARES: number[] = [
  5, 5, 8, 11, 11, 6, 3, 6, 10, 10, 8, 6, 4, 3, 2, 2,
];

export const SLOT_LABELS: string[] = [
  '06:00–07:00',
  '07:00–08:00',
  '08:00–09:00',
  '09:00–10:00',
  '10:00–11:00',
  '11:00–12:00',
  '12:00–13:00',
  '13:00–14:00',
  '14:00–15:00',
  '15:00–16:00',
  '16:00–17:00',
  '17:00–18:00',
  '18:00–19:00',
  '19:00–20:00',
  '20:00–21:00',
  '21:00–22:00',
];

/**
 * Fluid Queue Check with PCS Pass (Fluid_Queue sheet rows 26–44):
 * s = 2.0 min -> mu = 180 trucks/h (> peak A_t = 172.7) -> Fluid W_bar = 0, Qmax = 0.
 */
export const PCS_ONLY_PRESET: BaselineParams = {
  ...AS_IS_PARAMS,
  s: 2.0,
  sampleTotal: 1000,
  sampleError: 17, // FTR = 98.3% (phi = 0.9, ev = 1%, em = 8%)
  reEntries: 1.3, // 0.9 * 1 + 0.1 * 4
  reEntryTime: 3.0,
  doCheckTime: 2.8, // 0.9 * 2 + 0.1 * 10
  paperCost: 200, // (1 - 0.9) * 2000
  saasFee: 2643.57479191787, // phi * fp = 0.9 * 2937.3053
  serviceCv: 0.3,
  passSharePhi: 0.9,
};

/**
 * Named Alternative: Bilateral EDI or Email Exchange (Section 4.8 & Table 30)
 * Current practice: bilateral EDI between terminal and large lines, email/PDF/Zalo for everyone else.
 * Wins on 3 non-operational criteria (near-zero CAPEX, no single point of failure, bilateral control),
 * but leaves small firms excluded, FTR at 92.0%, Cadmin at 21,667 VND (129.7 bn/yr), and zero arrival control!
 */
export const BILATERAL_EDI_PRESET: BaselineParams = {
  ...AS_IS_PARAMS,
  sampleError: 32,
  reEntries: 4,
  doCheckTime: 10.0,
  paperCost: 2000,
  saasFee: 0,
};

/**
 * Scenario S2: TAS Only without Cloud PCS (Table 20 & Giuliano & O'Brien, 2007)
 * s = 3.0 min (CV 0.5), mu = 120/h, quota qt = floor(0.85 * 120) = 102/h, c = 85%, phi = 0.
 * Reduces gate queue but displaces 27.28% of trucks (~3.6 h shift per moved truck) and leaves FTR = 92%, Cadmin = 21,667 VND!
 */
export const TAS_ONLY_NO_PCS_PRESET: BaselineParams = {
  ...AS_IS_PARAMS,
  s: 3.0,
  slotQuotaCap: 102,
  serviceCv: 0.5,
  complianceRate: 0.85,
  passSharePhi: 0,
};

/**
 * Scenario S3: Proposed To-Be Design — Cloud PCS + Supporting TAS Module (Table 20 & KPIs sheet)
 * - QR pass + OCR + edge cache shortens s from 3.0 -> 2.0 min (CV 0.3, mu = 180 trucks/h; Virginia Port Authority, 2023)
 * - Slot quota qt = floor(0.85 * 180) = 153 trucks/h, compliance c = 85% -> only 3.88% of trucks moved!
 * - Tyard = 30.0 min, Tout = 2.0 min, TidleYard = 12.0 min kept conservative (pre-marshalling yard gain left as upside)
 * - Weighted pass share phi = 90% (ev = 1%, em = 8%) -> FTR = 98.3%, Cadmin = 8,710.24 VND (incl. phi * fp = 2,643.57 VND)
 */
export const TO_BE_PCS_TAS_PRESET: BaselineParams = {
  ...AS_IS_PARAMS,
  s: 2.0,
  Tyard: 30.0,
  Tout: 2.0,
  TidleYard: 12.0,
  sampleTotal: 1000,
  sampleError: 17, // FTR = 98.3%
  reEntries: 1.3,
  reEntryTime: 3.0,
  doCheckTime: 2.8,
  exceptionTime: 20.0,
  wagePerHour: 50000,
  paperCost: 200,
  saasFee: 2643.57479191787,
  slotQuotaCap: 153,
  serviceCv: 0.3,
  complianceRate: 0.85,
  passSharePhi: 0.9,
};

export type FinalScenarioKey = 'S0' | 'S1' | 'S2' | 'S3';

export interface FinalReportScenario {
  id: FinalScenarioKey;
  code: string;
  nameEn: string;
  nameVi: string;
  arrivalsEn: string;
  arrivalsVi: string;
  documentsEn: string;
  documentsVi: string;
  /** Mean gate-in waiting time W_bar across 200 simulated days, seed 12 (min) */
  wBar: number;
  /** 95% confidence interval half-width on W_bar (min) */
  ciHalfWidth: number;
  /** Mean service time s (min) */
  s: number;
  /** Gamma service-time coefficient of variation */
  cv: number;
  /** Gate cluster capacity mu = 60 * L / s (trucks/h) */
  mu: number;
  /** Hourly slot booking cap q_t = floor(0.85 * mu), or null without TAS */
  quota: number | null;
  /** Slot arrival compliance rate c, or null without TAS */
  compliance: number | null;
  /** KPI 1: Truck Turnaround Time TTT = W_bar + s + Tyard + Tout (min) — Eq. (8) */
  ttt: number;
  /** KPI 2: Mean daily maximum end-of-slot queue Qmax (trucks) — Eq. (9) */
  qmax: number;
  /** 95th-percentile day maximum queue (trucks) */
  qmax95: number;
  /** Share of trucks waiting > 30 minutes at gate-in (0..1) */
  shareOver30m: number;
  /** Share of trucks moved away from preferred slot due to quota cap (0..1) */
  trucksMoved: number;
  /** Mean slot shift across all trucks (hours) */
  meanShiftHours: number;
  /** Mean slot shift among displaced trucks only (hours: ~3.6h in S2, ~1.0h in S3) */
  meanShiftPerMovedTruckHours: number;
  /** Share of transactions carrying a pre-validated QR pass phi (0..1) */
  passSharePhi: number;
  /** KPI 3: First-Time-Right gate rate (%) — Eqs. (10)–(11) */
  ftr: number;
  /** Weighted manual entries per container n_e — Eq. (11) */
  ne: number;
  /** Weighted D/O & payment verification time t_r (min) — Eq. (11) */
  tr: number;
  /** Total clerical + exception time per container (min) */
  clericalMin: number;
  /** Clerical labour cost per container (VND) */
  labourVnd: number;
  /** Remaining paper cost per container (1 - phi) * 2000 (VND) */
  paperVnd: number;
  /** Weighted cost-recovery platform fee phi * f_p (VND) */
  platformFeeVnd: number;
  /** KPI 4: Administrative cost per container incl. platform fee (VND) — Eq. (12) */
  cadmin: number;
  /** Administrative cost excluding platform transfer fee, used in Eq. (14) CBA benefits (VND) */
  cadminWithoutFee: number;
  /** Total stationary idling time T_idle = W_bar + T_idle,yard (min) */
  tIdle: number;
  /** KPI 5: Idling CO2 emissions per truck visit (kg CO2) — Eq. (13) */
  eidle: number;
  /** Daily idling CO2 across the 1,570-truck cluster (tonnes CO2/day) */
  clusterCo2PerDay: number;
}

/**
 * Exact 200-Day Discrete-Event Simulation (seed 12) & KPI Sheet Outputs (Tables 20, 22–25)
 */
export const FINAL_REPORT_SCENARIOS: Record<FinalScenarioKey, FinalReportScenario> = {
  S0: {
    id: 'S0',
    code: 'S0 As-is',
    nameEn: 'S0 As-is (Current Practice)',
    nameVi: 'S0 Hiện trạng (Chưa có PCS & TAS)',
    arrivalsEn: 'Profile, no slots',
    arrivalsVi: 'Tự phát theo giờ cao điểm, không đặt lịch',
    documentsEn: 'Paper; 4 manual entries (φ = 0%)',
    documentsVi: 'Chứng từ giấy; nhập tay 4 lần (φ = 0%)',
    wBar: 23.4776,
    ciHalfWidth: 0.9832,
    s: 3.0,
    cv: 0.5,
    mu: 120,
    quota: null,
    compliance: null,
    ttt: 58.4776,
    qmax: 120.975,
    qmax95: 158,
    shareOver30m: 0.3704,
    trucksMoved: 0,
    meanShiftHours: 0,
    meanShiftPerMovedTruckHours: 0,
    passSharePhi: 0,
    ftr: 92.0,
    ne: 4.0,
    tr: 10.0,
    clericalMin: 23.6,
    labourVnd: 19666.6666666667,
    paperVnd: 2000,
    platformFeeVnd: 0,
    cadmin: 21666.6666666667,
    cadminWithoutFee: 21666.6666666667,
    tIdle: 35.4776,
    eidle: 4.91246501333333,
    clusterCo2PerDay: 7.71257,
  },
  S1: {
    id: 'S1',
    code: 'S1 PCS only',
    nameEn: 'S1 Cloud PCS Only (No TAS)',
    nameVi: 'S1 Chỉ có Cloud PCS (Chưa có TAS)',
    arrivalsEn: 'Profile, no slots',
    arrivalsVi: 'Không đặt lịch slot',
    documentsEn: 'Pre-validated QR pass for φ = 90%',
    documentsVi: 'Mã QR tiền kiểm cho φ = 90% giao dịch',
    wBar: 0.6691,
    ciHalfWidth: 0.0471,
    s: 2.0,
    cv: 0.3,
    mu: 180,
    quota: null,
    compliance: null,
    ttt: 34.6691,
    qmax: 10.97,
    qmax95: 24,
    shareOver30m: 0,
    trucksMoved: 0,
    meanShiftHours: 0,
    meanShiftPerMovedTruckHours: 0,
    passSharePhi: 0.9,
    ftr: 98.3,
    ne: 1.3,
    tr: 2.8,
    clericalMin: 7.04,
    labourVnd: 5866.66666666667,
    paperVnd: 200,
    platformFeeVnd: 2643.57479191787,
    cadmin: 8710.24145858454,
    cadminWithoutFee: 6066.66666666667,
    tIdle: 12.6691,
    eidle: 1.75424804666667,
    clusterCo2PerDay: 2.75417,
  },
  S2: {
    id: 'S2',
    code: 'S2 TAS only',
    nameEn: 'S2 Standalone TAS Only (No PCS)',
    nameVi: 'S2 Chỉ có TAS độc lập (Chưa có PCS)',
    arrivalsEn: 'Quota 102/slot (ρ*=0.85); c = 85%',
    arrivalsVi: 'Hạn ngạch 102 xe/giờ (ρ*=0.85); c = 85%',
    documentsEn: 'Paper; 4 manual entries (φ = 0%)',
    documentsVi: 'Chứng từ giấy; nhập tay 4 lần (φ = 0%)',
    wBar: 1.1516,
    ciHalfWidth: 0.0402,
    s: 3.0,
    cv: 0.5,
    mu: 120,
    quota: 102,
    compliance: 0.85,
    ttt: 36.1516,
    qmax: 8.99,
    qmax95: 16,
    shareOver30m: 0,
    trucksMoved: 0.2728,
    meanShiftHours: 0.9828,
    meanShiftPerMovedTruckHours: 3.6026,
    passSharePhi: 0,
    ftr: 92.0,
    ne: 4.0,
    tr: 10.0,
    clericalMin: 23.6,
    labourVnd: 19666.6666666667,
    paperVnd: 2000,
    platformFeeVnd: 0,
    cadmin: 21666.6666666667,
    cadminWithoutFee: 21666.6666666667,
    tIdle: 13.1516,
    eidle: 1.82105821333333,
    clusterCo2PerDay: 2.85906,
  },
  S3: {
    id: 'S3',
    code: 'S3 To-be (PCS + TAS)',
    nameEn: 'S3 To-Be (Cloud PCS + TAS Module)',
    nameVi: 'S3 Thiết kế Đề xuất (Cloud PCS + TAS)',
    arrivalsEn: 'Quota 153/slot (ρ*=0.85); c = 85%',
    arrivalsVi: 'Hạn ngạch 153 xe/giờ (ρ*=0.85); c = 85%',
    documentsEn: 'Pre-validated QR pass for φ = 90%',
    documentsVi: 'Mã QR tiền kiểm cho φ = 90% giao dịch',
    wBar: 0.3124,
    ciHalfWidth: 0.0118,
    s: 2.0,
    cv: 0.3,
    mu: 180,
    quota: 153,
    compliance: 0.85,
    ttt: 34.3124,
    qmax: 4.535,
    qmax95: 10,
    shareOver30m: 0,
    trucksMoved: 0.0388,
    meanShiftHours: 0.0396,
    meanShiftPerMovedTruckHours: 1.0206,
    passSharePhi: 0.9,
    ftr: 98.3,
    ne: 1.3,
    tr: 2.8,
    clericalMin: 7.04,
    labourVnd: 5866.66666666667,
    paperVnd: 200,
    platformFeeVnd: 2643.57479191787,
    cadmin: 8710.24145858454,
    cadminWithoutFee: 6066.66666666667,
    tIdle: 12.3124,
    eidle: 1.70485698666667,
    clusterCo2PerDay: 2.67663,
  },
};

export const FINAL_REPORT_SCENARIO_LIST: FinalReportScenario[] = [
  FINAL_REPORT_SCENARIOS.S0,
  FINAL_REPORT_SCENARIOS.S1,
  FINAL_REPORT_SCENARIOS.S2,
  FINAL_REPORT_SCENARIOS.S3,
];

/**
 * Exact Sensitivity & Verification Tables from DES_Results Sheet, Table 21, Table 26 & Appendix A Table 38
 */
export const FINAL_SENSITIVITY_TABLES = {
  demandGrowth: [
    { N: 1256, pctChange: -20, label: '1,256 (−20%)', S0: 4.712, S1: 0.144, S2: 0.764, S3: 0.132, asIs: 4.712, pcsOnly: 0.144, tasOnly: 0.764, toBe: 0.132 },
    { N: 1413, pctChange: -10, label: '1,413 (−10%)', S0: 11.638, S1: 0.289, S2: 0.988, S3: 0.220, asIs: 11.638, pcsOnly: 0.289, tasOnly: 0.988, toBe: 0.220 },
    { N: 1570, pctChange: 0, label: '1,570 (Base)', S0: 23.478, S1: 0.669, S2: 1.152, S3: 0.312, asIs: 23.478, pcsOnly: 0.669, tasOnly: 1.152, toBe: 0.312 },
    { N: 1727, pctChange: 10, label: '1,727 (+10%)', S0: 46.781, S1: 1.738, S2: 3.126, S3: 0.418, asIs: 46.781, pcsOnly: 1.738, tasOnly: 3.126, toBe: 0.418 },
    { N: 1884, pctChange: 20, label: '1,884 (+20%)', S0: 77.755, S1: 4.156, S2: 18.580, S3: 0.492, asIs: 77.755, pcsOnly: 4.156, tasOnly: 18.580, toBe: 0.492 },
    { N: 2041, pctChange: 30, label: '2,041 (+30%)', S0: 110.493, S1: 8.246, S2: 55.579, S3: 0.578, asIs: 110.493, pcsOnly: 8.246, tasOnly: 55.579, toBe: 0.578 },
    { N: 2198, pctChange: 40, label: '2,198 (+40%)', S0: 141.943, S1: 13.890, S2: 92.200, S3: 0.659, asIs: 141.943, pcsOnly: 13.890, tasOnly: 92.200, toBe: 0.659 },
  ],
  compliance: [
    { c: 0.50, compliancePercent: 50, tasOnly: 5.721, toBe: 0.388, toBePlus30: 1.766, S2: 5.721, S3: 0.388, S3Plus30: 1.766 },
    { c: 0.60, compliancePercent: 60, tasOnly: 3.637, toBe: 0.361, toBePlus30: 1.173, S2: 3.637, S3: 0.361, S3Plus30: 1.173 },
    { c: 0.70, compliancePercent: 70, tasOnly: 2.176, toBe: 0.339, toBePlus30: 0.818, S2: 2.176, S3: 0.339, S3Plus30: 0.818 },
    { c: 0.80, compliancePercent: 80, tasOnly: 1.378, toBe: 0.320, toBePlus30: 0.629, S2: 1.378, S3: 0.320, S3Plus30: 0.629 },
    { c: 0.85, compliancePercent: 85, tasOnly: 1.152, toBe: 0.312, toBePlus30: 0.578, S2: 1.152, S3: 0.312, S3Plus30: 0.578 },
    { c: 0.90, compliancePercent: 90, tasOnly: 1.023, toBe: 0.306, toBePlus30: 0.541, S2: 1.023, S3: 0.306, S3Plus30: 0.541 },
    { c: 1.00, compliancePercent: 100, tasOnly: 0.902, toBe: 0.294, toBePlus30: 0.499, S2: 0.902, S3: 0.294, S3Plus30: 0.499 },
  ],
  quota: [
    { rhoStar: 0.65, quotaAt180: 117, wBar: 0.1165, trucksMoved: 0.1784, wBarPlus30: 0.2699, movedPlus30: 0.2725 },
    { rhoStar: 0.75, quotaAt180: 135, wBar: 0.1943, trucksMoved: 0.0948, wBarPlus30: 0.2990, movedPlus30: 0.2579 },
    { rhoStar: 0.85, quotaAt180: 153, wBar: 0.3124, trucksMoved: 0.0388, wBarPlus30: 0.5775, movedPlus30: 0.1715 },
    { rhoStar: 0.95, quotaAt180: 171, wBar: 0.4864, trucksMoved: 0.0092, wBarPlus30: 1.3509, movedPlus30: 0.1057 },
    { rhoStar: 1.00, quotaAt180: 180, wBar: 0.5904, trucksMoved: 0.0030, wBarPlus30: 2.5487, movedPlus30: 0.0784 },
  ],
  serviceTime: [
    { s: 1.5, mu: 240, pcsOnly: 0.070, toBe: 0.071, S1: 0.070, S3: 0.071 },
    { s: 2.0, mu: 180, pcsOnly: 0.669, toBe: 0.312, S1: 0.669, S3: 0.312 },
    { s: 2.5, mu: 144, pcsOnly: 6.267, toBe: 0.612, S1: 6.267, S3: 0.612 },
    { s: 3.0, mu: 120, pcsOnly: 22.216, toBe: 0.994, S1: 22.216, S3: 0.994 },
  ],
  cbaCaseRuns: {
    pessimistic: { case: 'Pessimistic', wBar: 1.0669, s: 2.5, compliance: 0.60, qmax: 11.45 },
    base: { case: 'Base', wBar: 0.3124, s: 2.0, compliance: 0.85, qmax: 4.54 },
    optimistic: { case: 'Optimistic', wBar: 0.1714, s: 1.75, compliance: 0.95, qmax: 2.98 },
  },
  verification: {
    fluidWBarAsIs: 19.5662302813466,
    desDeterministicWBarAsIs: 19.4679,
    relativeDiff: -0.00502550976517446,
    fluidQmaxAsIs: 111,
    desDeterministicQmaxAsIs: 111,
    fluidWBarPcsPass: 0,
    fluidQmaxPcsPass: 0,
    desPcsMinus20DemandWBar: 0.144,
    replicationsPerScenario: 200,
    seed: 12,
  },
  workPackages: [
    { id: 'WP1', nameEn: 'PCS core: tenants, roles, e-D/O, payment, e-EIR, notifications', nameVi: 'Lõi PCS: đa thuê bao, phân quyền, e-D/O, thanh toán, e-EIR, thông báo', personMonths: 55 },
    { id: 'WP2', nameEn: 'TAS module: quota engine, booking app and web, QR pass, rules', nameVi: 'Mô-đun TAS: bộ hạn ngạch, app & web đặt lịch, mã QR, quy tắc slot', personMonths: 40 },
    { id: 'WP3', nameEn: 'TOS adaptor: events, slot and ETA feed, pick-up list', nameVi: 'Bộ chuyển đổi TOS: sự kiện, đẩy slot & ETA, danh sách bốc hàng', personMonths: 40 },
    { id: 'WP4', nameEn: 'ePort / e-DO migration and single sign-on', nameVi: 'Di chuyển ePort / e-DO và đăng nhập một lần (SSO)', personMonths: 25 },
    { id: 'WP5', nameEn: 'Customs status link (VASSCM)', nameVi: 'Kết nối trạng thái thông quan Hải quan (VASSCM)', personMonths: 20 },
    { id: 'WP6', nameEn: 'Bank payment APIs (three banks)', nameVi: 'API thanh toán ngân hàng (3 ngân hàng)', personMonths: 15 },
    { id: 'WP7', nameEn: 'Shipping-line mappings: 15 lines × 1.5 person-months', nameVi: 'Ánh xạ EDI/API hãng tàu: 15 hãng × 1,5 người-tháng', personMonths: 22 },
    { id: 'WP8', nameEn: 'Gate integration: QR readers, Autogate OCR link, offline cache', nameVi: 'Tích hợp cổng: đầu đọc QR, kết nối Autogate OCR, bộ đệm ngoại tuyến', personMonths: 18 },
    { id: 'WP9', nameEn: 'Security and privacy: identity, impact assessment, test remediation', nameVi: 'An ninh & dữ liệu cá nhân: IAM, đánh giá tác động, kiểm thử xâm nhập', personMonths: 20 },
    { id: 'WP10', nameEn: 'Testing and data migration', nameVi: 'Kiểm thử tích hợp và chuyển đổi dữ liệu', personMonths: 20 },
    { id: 'WP11', nameEn: 'Project and change management', nameVi: 'Quản trị dự án và quản lý thay đổi', personMonths: 25 },
  ],
} as const;

export interface WeightedKpi3And4Input {
  /** Share of transactions carrying a pre-validated pass phi (0..1, default 0.9) */
  phi?: number;
  passSharePhi?: number;
  /** Residual error rate with pre-validated pass e_v (default 0.01 = 1%) */
  ev?: number;
  errorRatePassEv?: number;
  /** Manual error rate without pass e_m (default 0.08 = 32/400) */
  em?: number;
  errorRateManualEm?: number;
  /** Cost-recovery platform fee per PCS transaction f_p (VND, default 2937.30532435319) */
  fp?: number;
  platformFeePerPcsTxFp?: number;
  /** Manual entries without pass (default 4) */
  neAsIs?: number;
  /** Manual entries with PCS pass (default 1 — VNACCS declaration only) */
  nePcs?: number;
  /** Time per manual entry t_e (min, default 3.0) */
  te?: number;
  /** D/O & payment check time without PCS (min, default 10.0) */
  trAsIs?: number;
  /** D/O & payment check time with PCS (min, default 2.0) */
  trPcs?: number;
  /** Exception handling time per rejected transaction t_x (min, default 20.0) */
  tx?: number;
  /** Clerical wage rate w (VND/hour, default 50,000) */
  w?: number;
  /** Paper cost per container without pass c_p (VND, default 2,000) */
  cp?: number;
}

export interface WeightedKpi3And4Result {
  phi: number;
  ev: number;
  em: number;
  errorSharePx: number;
  ftrShare: number;
  /** KPI 3 in percent (92.0 in As-Is, 98.3 in To-Be) — Eq. (10) */
  ftrPercent: number;
  weightedEntriesNe: number;
  weightedCheckTr: number;
  entriesMinutes: number;
  exceptionMinutes: number;
  clericalMinutes: number;
  labourCostVnd: number;
  paperCostVnd: number;
  platformFeeWeightedVnd: number;
  cadminWithoutFeeVnd: number;
  /** KPI 4 incl. platform fee (21,666.67 in As-Is, 8,710.24 in To-Be) — Eq. (12) */
  cadminVnd: number;
}

/**
 * Exact Final Report Equations (10)–(12) & Table 23 Calculator
 */
export function computeWeightedKpi3And4(
  input: WeightedKpi3And4Input = {}
): WeightedKpi3And4Result {
  const rawPhi = input.phi ?? input.passSharePhi ?? 0.9;
  const phi = Math.min(1, Math.max(0, rawPhi));
  const ev = Math.min(1, Math.max(0, input.ev ?? input.errorRatePassEv ?? 0.01));
  const em = Math.min(1, Math.max(0, input.em ?? input.errorRateManualEm ?? 0.08));
  const fp = Math.max(0, input.fp ?? input.platformFeePerPcsTxFp ?? 2937.30532435319);

  const neAsIs = input.neAsIs ?? 4;
  const nePcs = input.nePcs ?? 1;
  const te = input.te ?? 3.0;
  const trAsIs = input.trAsIs ?? 10.0;
  const trPcs = input.trPcs ?? 2.0;
  const tx = input.tx ?? 20.0;
  const w = input.w ?? 50000;
  const cp = input.cp ?? 2000;

  // Equation (11): Weighted error rate, entries, and D/O check time
  const errorSharePx = phi * ev + (1 - phi) * em;
  const ftrShare = 1 - errorSharePx;
  const ftrPercent = ftrShare * 100;

  const weightedEntriesNe = phi * nePcs + (1 - phi) * neAsIs;
  const weightedCheckTr = phi * trPcs + (1 - phi) * trAsIs;

  const entriesMinutes = weightedEntriesNe * te;
  const exceptionMinutes = errorSharePx * tx;
  const clericalMinutes = entriesMinutes + weightedCheckTr + exceptionMinutes;

  // Equation (12): Labour + remaining paper + weighted platform fee
  const labourCostVnd = clericalMinutes * (w / 60);
  const paperCostVnd = (1 - phi) * cp;
  const platformFeeWeightedVnd = phi * fp;
  const cadminWithoutFeeVnd = labourCostVnd + paperCostVnd;
  const cadminVnd = cadminWithoutFeeVnd + platformFeeWeightedVnd;

  return {
    phi,
    ev,
    em,
    errorSharePx,
    ftrShare,
    ftrPercent,
    weightedEntriesNe,
    weightedCheckTr,
    entriesMinutes,
    exceptionMinutes,
    clericalMinutes,
    labourCostVnd,
    paperCostVnd,
    platformFeeWeightedVnd,
    cadminWithoutFeeVnd,
    cadminVnd,
  };
}

export interface CostLevelInputs {
  personMonths: number;
  costPerPersonMonthMillionVnd: number;
  onboardingBnVnd: number;
  gateLanesEquipped: number;
  costPerLaneMillionVnd: number;
  cybersecurityShare: number;
  contingencyShare: number;
  cloudHostingBnVnd: number;
  appMaintenanceShare: number;
  opsStaffCount: number;
  opsStaffMonthlyMillionVnd: number;
  securityOpsBnVnd: number;
  gateUpkeepShare: number;
}

export interface FinalCbaInputs {
  dailyVisitsTerminal: number;
  operatingDaysPerYear: number;
  dieselPriceVndPerL: number;
  driverWageBaseVndPerMonth: number;
  driverWagePessimisticVndPerMonth: number;
  driverWageOptimisticVndPerMonth: number;
  driverHoursPerMonth: number;
  discountRate: number;
  horizonYears: number;
  rampYear1: number;
  rampYear2: number;
  passSharePhiBase: number;
  passSharePhiPessimistic: number;
  passSharePhiOptimistic: number;
  benefitRealisedPessimistic: number;
  benefitRealisedBase: number;
  benefitRealisedOptimistic: number;
  wBarAsIs: number;
  sAsIs: number;
  wBarToBePessimistic: number;
  sToBePessimistic: number;
  wBarToBeBase: number;
  sToBeBase: number;
  wBarToBeOptimistic: number;
  sToBeOptimistic: number;
  tYard: number;
  tOut: number;
  tIdleYard: number;
  idleFuelRateLPerH: number;
  co2FactorKgPerL: number;
  clericalWagePerHourVnd: number;
  paperCostWithoutPassVnd: number;
  usdSellingRateVnd: number;
  eurSellingRateVnd: number;
  portbaseFeeEur: number;
  co2ShadowLowUsd: number;
  co2ShadowHighUsd: number;
  costLevels: {
    low: CostLevelInputs;
    base: CostLevelInputs;
    high: CostLevelInputs;
  };
}

export const FINAL_CBA_DEFAULTS: FinalCbaInputs = {
  dailyVisitsTerminal: 16400,
  operatingDaysPerYear: 365,
  dieselPriceVndPerL: 26820,
  driverWageBaseVndPerMonth: 25000000,
  driverWagePessimisticVndPerMonth: 17000000,
  driverWageOptimisticVndPerMonth: 35000000,
  driverHoursPerMonth: 208,
  discountRate: 0.10,
  horizonYears: 10,
  rampYear1: 0.30,
  rampYear2: 0.70,
  passSharePhiBase: 0.90,
  passSharePhiPessimistic: 0.75,
  passSharePhiOptimistic: 0.95,
  benefitRealisedPessimistic: 0.50,
  benefitRealisedBase: 1.0,
  benefitRealisedOptimistic: 1.0,
  wBarAsIs: 23.4776,
  sAsIs: 3.0,
  wBarToBePessimistic: 1.0669,
  sToBePessimistic: 2.5,
  wBarToBeBase: 0.3124,
  sToBeBase: 2.0,
  wBarToBeOptimistic: 0.1714,
  sToBeOptimistic: 1.75,
  tYard: 30.0,
  tOut: 2.0,
  tIdleYard: 12.0,
  idleFuelRateLPerH: 3.1,
  co2FactorKgPerL: 2.68,
  clericalWagePerHourVnd: 50000,
  paperCostWithoutPassVnd: 2000,
  usdSellingRateVnd: 25910,
  eurSellingRateVnd: 29169.6,
  portbaseFeeEur: 0.40,
  co2ShadowLowUsd: 40,
  co2ShadowHighUsd: 100,
  costLevels: {
    low: {
      personMonths: 180,
      costPerPersonMonthMillionVnd: 45,
      onboardingBnVnd: 2.0,
      gateLanesEquipped: 30,
      costPerLaneMillionVnd: 40,
      cybersecurityShare: 0.15,
      contingencyShare: 0.10,
      cloudHostingBnVnd: 1.2,
      appMaintenanceShare: 0.15,
      opsStaffCount: 5,
      opsStaffMonthlyMillionVnd: 30,
      securityOpsBnVnd: 0.8,
      gateUpkeepShare: 0.10,
    },
    base: {
      personMonths: 300,
      costPerPersonMonthMillionVnd: 57,
      onboardingBnVnd: 3.5,
      gateLanesEquipped: 60,
      costPerLaneMillionVnd: 40,
      cybersecurityShare: 0.15,
      contingencyShare: 0.20,
      cloudHostingBnVnd: 2.5,
      appMaintenanceShare: 0.20,
      opsStaffCount: 8,
      opsStaffMonthlyMillionVnd: 30,
      securityOpsBnVnd: 1.5,
      gateUpkeepShare: 0.10,
    },
    high: {
      personMonths: 500,
      costPerPersonMonthMillionVnd: 110,
      onboardingBnVnd: 7.0,
      gateLanesEquipped: 120,
      costPerLaneMillionVnd: 40,
      cybersecurityShare: 0.15,
      contingencyShare: 0.30,
      cloudHostingBnVnd: 5.0,
      appMaintenanceShare: 0.25,
      opsStaffCount: 12,
      opsStaffMonthlyMillionVnd: 30,
      securityOpsBnVnd: 3.0,
      gateUpkeepShare: 0.10,
    },
  },
};

export interface CostLevelBreakdown {
  buildLabourBn: number;
  onboardingBn: number;
  gateEquipmentBn: number;
  directInvestmentBn: number;
  cybersecurityBn: number;
  contingencyBn: number;
  capexBn: number;
  cloudHostingBn: number;
  appMaintenanceBn: number;
  opsTeamBn: number;
  securityOpsBn: number;
  gateUpkeepBn: number;
  opexBn: number;
  crf: number;
  annualisedCostBn: number;
  feePerPcsTxVnd: number;
}

export interface CbaCaseEvaluation {
  caseKey: 'pessimistic' | 'base' | 'optimistic';
  labelEn: string;
  labelVi: string;
  wBarToBe: number;
  sToBe: number;
  passSharePhi: number;
  driverWageVndPerMonth: number;
  benefitRealisedShare: number;
  deltaTttMin: number;
  deltaTIdleMin: number;
  driverCostPerHourVnd: number;
  driverBenefitPerVisitVnd: number;
  dieselBenefitPerVisitVnd: number;
  toBeClericalPaperVnd: number;
  clericalBenefitPerVisitVnd: number;
  totalBenefitPerVisitVnd: number;
  driverBenefitAnnualBn: number;
  dieselBenefitAnnualBn: number;
  clericalBenefitAnnualBn: number;
  annualBenefitFullBn: number;
  capexBn: number;
  opexBn: number;
  pvBenefitsBn: number;
  pvCostsBn: number;
  npvBn: number;
  bcr: number;
  paybackYear: number | null;
}

export interface CbaYearRow {
  year: number;
  ramp: number;
  discountFactor: number;
  pvNetPessimisticBn: number;
  pvNetBaseBn: number;
  pvNetOptimisticBn: number;
  cumPessimisticBn: number;
  cumBaseBn: number;
  cumOptimisticBn: number;
}

export interface FinalCbaResult {
  inputs: FinalCbaInputs;
  visitsPerYearV: number;
  crf: number;
  portbaseFeeVnd: number;
  costs: {
    low: CostLevelBreakdown;
    base: CostLevelBreakdown;
    high: CostLevelBreakdown;
  };
  cases: {
    pessimistic: CbaCaseEvaluation;
    base: CbaCaseEvaluation;
    optimistic: CbaCaseEvaluation;
  };
  years: CbaYearRow[];
  breakEvenIdleMinPerVisit: number;
  breakEvenClericalVndPerContainer: number;
  breakEvenClericalMinPerContainer: number;
  co2SavedPerVisitKg: number;
  co2SavedTonnesPerYear: number;
  dieselLitresSavedPerYear: number;
  co2ShadowLowBnVnd: number;
  co2ShadowHighBnVnd: number;
  annualDocCostEdiBnVnd: number;
  annualDocCostToBeInclPlatformBnVnd: number;
  truckerBenefitShare: number;
}

/**
 * Exact Final Report Equations (14)–(16) & CBA Sheet Calculator (Tables 27–29)
 */
export function evaluateFinalCba(
  overrides: Partial<FinalCbaInputs> = {}
): FinalCbaResult {
  const cfg: FinalCbaInputs = {
    ...FINAL_CBA_DEFAULTS,
    ...overrides,
    costLevels: {
      low: {
        ...FINAL_CBA_DEFAULTS.costLevels.low,
        ...(overrides.costLevels?.low ?? {}),
      },
      base: {
        ...FINAL_CBA_DEFAULTS.costLevels.base,
        ...(overrides.costLevels?.base ?? {}),
      },
      high: {
        ...FINAL_CBA_DEFAULTS.costLevels.high,
        ...(overrides.costLevels?.high ?? {}),
      },
    },
  };

  const visitsPerYearV = Math.max(1, cfg.dailyVisitsTerminal * cfg.operatingDaysPerYear);
  const r = Math.max(1e-6, cfg.discountRate);
  const horizon = Math.max(1, Math.round(cfg.horizonYears));
  const crf = r / (1 - Math.pow(1 + r, -horizon));

  const computeCostLevel = (lv: CostLevelInputs): CostLevelBreakdown => {
    const buildLabourBn = (lv.personMonths * lv.costPerPersonMonthMillionVnd) / 1000;
    const onboardingBn = lv.onboardingBnVnd;
    const gateEquipmentBn = (lv.gateLanesEquipped * lv.costPerLaneMillionVnd) / 1000;
    const directInvestmentBn = buildLabourBn + onboardingBn + gateEquipmentBn;
    // Exact CBA!B8:D8 formula: Direct / (1 - cyberShare) - Direct (15% of pre-contingency investment)
    const cybersecurityBn =
      directInvestmentBn / Math.max(0.05, 1 - lv.cybersecurityShare) -
      directInvestmentBn;
    const contingencyBn = (directInvestmentBn + cybersecurityBn) * lv.contingencyShare;
    const capexBn = directInvestmentBn + cybersecurityBn + contingencyBn;

    const cloudHostingBn = lv.cloudHostingBnVnd;
    const appMaintenanceBn = lv.appMaintenanceShare * buildLabourBn;
    const opsTeamBn = (lv.opsStaffCount * lv.opsStaffMonthlyMillionVnd * 12) / 1000;
    const securityOpsBn = lv.securityOpsBnVnd;
    const gateUpkeepBn = lv.gateUpkeepShare * gateEquipmentBn;
    const opexBn =
      cloudHostingBn + appMaintenanceBn + opsTeamBn + securityOpsBn + gateUpkeepBn;

    const annualisedCostBn = capexBn * crf + opexBn;
    const feePerPcsTxVnd =
      (annualisedCostBn * 1e9) /
      (Math.max(0.01, cfg.passSharePhiBase) * visitsPerYearV);

    return {
      buildLabourBn,
      onboardingBn,
      gateEquipmentBn,
      directInvestmentBn,
      cybersecurityBn,
      contingencyBn,
      capexBn,
      cloudHostingBn,
      appMaintenanceBn,
      opsTeamBn,
      securityOpsBn,
      gateUpkeepBn,
      opexBn,
      crf,
      annualisedCostBn,
      feePerPcsTxVnd,
    };
  };

  const costs = {
    low: computeCostLevel(cfg.costLevels.low),
    base: computeCostLevel(cfg.costLevels.base),
    high: computeCostLevel(cfg.costLevels.high),
  };

  const asIsKpi34 = computeWeightedKpi3And4({
    phi: 0,
    w: cfg.clericalWagePerHourVnd,
    cp: cfg.paperCostWithoutPassVnd,
    fp: 0,
  });
  const tttAsIs = cfg.wBarAsIs + cfg.sAsIs + cfg.tYard + cfg.tOut;
  const tIdleAsIs = cfg.wBarAsIs + cfg.tIdleYard;

  const rampForYear = (t: number): number => {
    if (t <= 0) return 0;
    if (t === 1) return cfg.rampYear1;
    if (t === 2) return cfg.rampYear2;
    return 1.0;
  };

  let sumDiscount = 0;
  let sumRampDiscount = 0;
  for (let t = 1; t <= horizon; t++) {
    const df = Math.pow(1 + r, -t);
    sumDiscount += df;
    sumRampDiscount += rampForYear(t) * df;
  }

  const evalCase = (
    caseKey: 'pessimistic' | 'base' | 'optimistic',
    labelEn: string,
    labelVi: string,
    wBarToBe: number,
    sToBe: number,
    phi: number,
    driverWageMonth: number,
    realisedShare: number,
    capexBn: number,
    opexBn: number
  ): CbaCaseEvaluation => {
    const tttToBe = wBarToBe + sToBe + cfg.tYard + cfg.tOut;
    const tIdleToBe = wBarToBe + cfg.tIdleYard;
    const deltaTttMin = tttAsIs - tttToBe;
    const deltaTIdleMin = tIdleAsIs - tIdleToBe;

    const driverCostPerHourVnd = driverWageMonth / Math.max(1, cfg.driverHoursPerMonth);
    const driverBenefitPerVisitVnd =
      (deltaTttMin / 60) * driverCostPerHourVnd * realisedShare;
    const dieselBenefitPerVisitVnd =
      (deltaTIdleMin / 60) *
      cfg.idleFuelRateLPerH *
      cfg.dieselPriceVndPerL *
      realisedShare;

    const toBeDoc = computeWeightedKpi3And4({
      phi,
      w: cfg.clericalWagePerHourVnd,
      cp: cfg.paperCostWithoutPassVnd,
      fp: 0,
    });
    const toBeClericalPaperVnd = toBeDoc.cadminWithoutFeeVnd;
    const clericalBenefitPerVisitVnd =
      (asIsKpi34.cadminWithoutFeeVnd - toBeClericalPaperVnd) * realisedShare;

    const totalBenefitPerVisitVnd =
      driverBenefitPerVisitVnd + dieselBenefitPerVisitVnd + clericalBenefitPerVisitVnd;

    const driverBenefitAnnualBn = (driverBenefitPerVisitVnd * visitsPerYearV) / 1e9;
    const dieselBenefitAnnualBn = (dieselBenefitPerVisitVnd * visitsPerYearV) / 1e9;
    const clericalBenefitAnnualBn = (clericalBenefitPerVisitVnd * visitsPerYearV) / 1e9;
    const annualBenefitFullBn = (totalBenefitPerVisitVnd * visitsPerYearV) / 1e9;

    const pvBenefitsBn = sumRampDiscount * annualBenefitFullBn;
    const pvCostsBn = capexBn + sumDiscount * opexBn;
    const npvBn = pvBenefitsBn - pvCostsBn;
    const bcr = pvCostsBn > 0 ? pvBenefitsBn / pvCostsBn : 0;

    let cum = -capexBn;
    let paybackYear: number | null = null;
    for (let t = 1; t <= horizon; t++) {
      const df = Math.pow(1 + r, -t);
      cum += (rampForYear(t) * annualBenefitFullBn - opexBn) * df;
      if (paybackYear === null && cum >= 0) {
        paybackYear = t;
      }
    }

    return {
      caseKey,
      labelEn,
      labelVi,
      wBarToBe,
      sToBe,
      passSharePhi: phi,
      driverWageVndPerMonth: driverWageMonth,
      benefitRealisedShare: realisedShare,
      deltaTttMin,
      deltaTIdleMin,
      driverCostPerHourVnd,
      driverBenefitPerVisitVnd,
      dieselBenefitPerVisitVnd,
      toBeClericalPaperVnd,
      clericalBenefitPerVisitVnd,
      totalBenefitPerVisitVnd,
      driverBenefitAnnualBn,
      dieselBenefitAnnualBn,
      clericalBenefitAnnualBn,
      annualBenefitFullBn,
      capexBn,
      opexBn,
      pvBenefitsBn,
      pvCostsBn,
      npvBn,
      bcr,
      paybackYear,
    };
  };

  const cases = {
    pessimistic: evalCase(
      'pessimistic',
      'Pessimistic Case (High Costs, 50% Realised)',
      'Kịch bản Bi quan (Chi phí cao, đạt 50% lợi ích)',
      cfg.wBarToBePessimistic,
      cfg.sToBePessimistic,
      cfg.passSharePhiPessimistic,
      cfg.driverWagePessimisticVndPerMonth,
      cfg.benefitRealisedPessimistic,
      costs.high.capexBn,
      costs.high.opexBn
    ),
    base: evalCase(
      'base',
      'Base Case (Tables 20–28)',
      'Kịch bản Cơ sở (Bảng 20–28)',
      cfg.wBarToBeBase,
      cfg.sToBeBase,
      cfg.passSharePhiBase,
      cfg.driverWageBaseVndPerMonth,
      cfg.benefitRealisedBase,
      costs.base.capexBn,
      costs.base.opexBn
    ),
    optimistic: evalCase(
      'optimistic',
      'Optimistic Case (Low Costs, High Adoption)',
      'Kịch bản Lạc quan (Chi phí thấp, áp dụng cao)',
      cfg.wBarToBeOptimistic,
      cfg.sToBeOptimistic,
      cfg.passSharePhiOptimistic,
      cfg.driverWageOptimisticVndPerMonth,
      cfg.benefitRealisedOptimistic,
      costs.low.capexBn,
      costs.low.opexBn
    ),
  };

  const years: CbaYearRow[] = [];
  let cumPess = -cases.pessimistic.capexBn;
  let cumBase = -cases.base.capexBn;
  let cumOpt = -cases.optimistic.capexBn;

  years.push({
    year: 0,
    ramp: 0,
    discountFactor: 1,
    pvNetPessimisticBn: -cases.pessimistic.capexBn,
    pvNetBaseBn: -cases.base.capexBn,
    pvNetOptimisticBn: -cases.optimistic.capexBn,
    cumPessimisticBn: cumPess,
    cumBaseBn: cumBase,
    cumOptimisticBn: cumOpt,
  });

  for (let t = 1; t <= horizon; t++) {
    const ramp = rampForYear(t);
    const df = Math.pow(1 + r, -t);
    const pvPess =
      (ramp * cases.pessimistic.annualBenefitFullBn - cases.pessimistic.opexBn) * df;
    const pvBase =
      (ramp * cases.base.annualBenefitFullBn - cases.base.opexBn) * df;
    const pvOpt =
      (ramp * cases.optimistic.annualBenefitFullBn - cases.optimistic.opexBn) * df;

    cumPess += pvPess;
    cumBase += pvBase;
    cumOpt += pvOpt;

    years.push({
      year: t,
      ramp,
      discountFactor: df,
      pvNetPessimisticBn: pvPess,
      pvNetBaseBn: pvBase,
      pvNetOptimisticBn: pvOpt,
      cumPessimisticBn: cumPess,
      cumBaseBn: cumBase,
      cumOptimisticBn: cumOpt,
    });
  }

  // Equation (16): Break-even idle time and clerical savings under base costs
  const baseDriverHourly =
    cfg.driverWageBaseVndPerMonth / Math.max(1, cfg.driverHoursPerMonth);
  const idleCostPerHourVnd =
    baseDriverHourly + cfg.idleFuelRateLPerH * cfg.dieselPriceVndPerL;
  const breakEvenIdleMinPerVisit =
    (costs.base.annualisedCostBn * 1e9) /
    (visitsPerYearV * (idleCostPerHourVnd / 60));
  const breakEvenClericalVndPerContainer =
    (costs.base.annualisedCostBn * 1e9) / visitsPerYearV;
  const breakEvenClericalMinPerContainer =
    breakEvenClericalVndPerContainer / (cfg.clericalWagePerHourVnd / 60);

  const eidleAsIs =
    (tIdleAsIs / 60) * cfg.idleFuelRateLPerH * cfg.co2FactorKgPerL;
  const eidleToBeBase =
    ((cfg.wBarToBeBase + cfg.tIdleYard) / 60) *
    cfg.idleFuelRateLPerH *
    cfg.co2FactorKgPerL;
  const co2SavedPerVisitKg = eidleAsIs - eidleToBeBase;
  const co2SavedTonnesPerYear = (co2SavedPerVisitKg * visitsPerYearV) / 1000;
  const dieselLitresSavedPerYear =
    (cases.base.deltaTIdleMin / 60) * cfg.idleFuelRateLPerH * visitsPerYearV;

  const co2ShadowLowBnVnd =
    (co2SavedTonnesPerYear * cfg.co2ShadowLowUsd * cfg.usdSellingRateVnd) / 1e9;
  const co2ShadowHighBnVnd =
    (co2SavedTonnesPerYear * cfg.co2ShadowHighUsd * cfg.usdSellingRateVnd) / 1e9;

  // Table 30: Annual document cost (Bilateral EDI/email vs To-Be incl. platform)
  const annualDocCostEdiBnVnd =
    (asIsKpi34.cadminVnd * visitsPerYearV) / 1e9;
  const annualDocCostToBeInclPlatformBnVnd =
    (cases.base.toBeClericalPaperVnd * visitsPerYearV) / 1e9 +
    costs.base.annualisedCostBn;

  const truckerBenefitShare =
    cases.base.totalBenefitPerVisitVnd > 0
      ? (cases.base.driverBenefitPerVisitVnd + cases.base.dieselBenefitPerVisitVnd) /
        cases.base.totalBenefitPerVisitVnd
      : 0;

  const portbaseFeeVnd = cfg.portbaseFeeEur * cfg.eurSellingRateVnd;

  return {
    inputs: cfg,
    visitsPerYearV,
    crf,
    portbaseFeeVnd,
    costs,
    cases,
    years,
    breakEvenIdleMinPerVisit,
    breakEvenClericalVndPerContainer,
    breakEvenClericalMinPerContainer,
    co2SavedPerVisitKg,
    co2SavedTonnesPerYear,
    dieselLitresSavedPerYear,
    co2ShadowLowBnVnd,
    co2ShadowHighBnVnd,
    annualDocCostEdiBnVnd,
    annualDocCostToBeInclPlatformBnVnd,
    truckerBenefitShare,
  };
}

export interface GroupMemberSpec {
  name: string;
  studentId: string;
  midtermSections: string;
  finalReportParts: string;
  sharePercent: number;
  shareLabel: string;
  ownedKpis: string[];
  finalFocusEn: string;
  finalFocusVi: string;
}

/**
 * Exact Authorship & Contribution Mapping from Final Report Table 1 & Table 2 (pp. iv–vi)
 */
export const GROUP_12_MEMBERS: GroupMemberSpec[] = [
  {
    name: 'Trần Hà Anh',
    studentId: '23070526',
    midtermSections: 'Summary, 1.1–1.2, 3.2, 4.3, 4.5, 4.7, 5.1–5.2, 5.7, App. A',
    finalReportParts: 'Summary (Tables 3–4), 1.1–1.2, 3.2, 4.3, 4.5, 4.7, 5.1–5.2, 5.7, Appendix A',
    sharePercent: 100 / 3,
    shareLabel: '33⅓ %',
    ownedKpis: ['KPI 3 (FTR)', 'KPI 4 (Cadmin)'],
    finalFocusEn:
      'Summary & Mid-Term Feedback Response (Tables 3–4), Stakeholders & As-Is/To-Be BPMN, KPI 3–4 (Eqs. 10–12), Five-KPI Comparison (Table 25), 10-Year CBA (Eqs. 14–16, Tables 27–29), 36-Month Roadmap (Table 32), 10-Risk Register (R1–R10, Table 33) & 300-PM Work Packages (Table 38)',
    finalFocusVi:
      'Tóm tắt & Phản hồi Góp ý Giữa kỳ (Bảng 3–4), Các bên liên quan & BPMN Hiện trạng/Đề xuất, KPI 3–4 (PT 10–12), So sánh 5 KPI (Bảng 25), Phân tích Chi phí–Lợi ích 10 năm (PT 14–16, Bảng 27–29), Lộ trình 36 tháng (Bảng 32), Sổ 10 Rủi ro (R1–R10, Bảng 33) & Gói công việc 300 PM (Bảng 38)',
  },
  {
    name: 'Lưu Bảo Châu',
    studentId: '23070252',
    midtermSections: '1.3–1.4, 2.1, 3.1, 3.4, 4.4, 4.8–4.9, 5.3–5.4, AI, References',
    finalReportParts: '1.3–1.4, 2.1, 3.1, 3.4, 4.4, 4.8–4.9, 5.3–5.4, AI Transparence, References',
    sharePercent: 100 / 3,
    shareLabel: '33⅓ %',
    ownedKpis: ['KPI 5 (Eidle)'],
    finalFocusEn:
      'Flow Matrix & Channel Count Eq. (1), Pain Points P1–P4, Cloud PCS Analysis, 5-Layer Vietnam Hybrid SaaS Architecture & RTO/RPO (Table 15), 8 Integration Points (Table 19), KPI 5 Idling CO2 Eq. (13), Bilateral EDI Comparison (Table 30), 2027–2031 Trends (Table 31), Privacy (Law 91/2025, Table 34) & Security (Law 116/2025), AI Transparence (Table 37) & 50 APA Refs',
    finalFocusVi:
      'Ma trận luồng & Độ phức tạp kênh PT (1), 4 Điểm nghẽn P1–P4, Cloud PCS, Kiến trúc Hybrid SaaS 5 tầng tại Việt Nam & RTO/RPO (Bảng 15), 8 Điểm tích hợp (Bảng 19), KPI 5 Phát thải CO2 PT (13), So sánh EDI song phương (Bảng 30), Xu hướng 2027–2031 (Bảng 31), Dữ liệu cá nhân (Luật 91/2025, Bảng 34) & An ninh mạng (Luật 116/2025), Khai báo AI (Bảng 37) & 50 Tài liệu APA',
  },
  {
    name: 'Tống Thị Thanh Tuyền',
    studentId: '23070002',
    midtermSections: '2.2–2.3, 3.3, 4.1–4.2, 4.6, 5.5–5.6, App. B–C',
    finalReportParts: '2.2–2.3, 3.3, 4.1–4.2, 4.6, 5.5–5.6, Appendices B–C',
    sharePercent: 100 / 3,
    shareLabel: '33⅓ %',
    ownedKpis: ['KPI 1 (TTT)', 'KPI 2 (Qmax)'],
    finalFocusEn:
      'TAS Mechanisms & Virginia/LA-LB Evidence (Tables 11–12), 15-Message Booking/Pre-Validation Sequence (Fig. 5) & TAS Rules (Table 18, qt = 153), Fluid Check Eqs. (2)–(4), 200-Day DES Eqs. (5)–(7) & SimPy 4.1.2 Cross-Check (Table 21), KPI 1–2 (Eqs. 8–9), Sensitivity Analysis (Figs. 10–11, Table 26), Workforce Training (Table 35) & Sustainability (Table 36), Reproducible Python/Excel Models',
    finalFocusVi:
      'Cơ chế TAS & dẫn chứng Virginia/LA-LB (Bảng 11–12), Biểu đồ trình tự 15 bản tin đặt lịch/tiền kiểm (Hình 5) & Quy tắc TAS (Bảng 18, qt = 153), Kiểm chứng Hàng đợi Dòng chảy PT (2)–(4), Mô phỏng DES 200 ngày PT (5)–(7) & Đối chiếu SimPy 4.1.2 (Bảng 21), KPI 1–2 (PT 8–9), Phân tích Độ nhạy (Hình 10–11, Bảng 26), Đào tạo Nhân sự (Bảng 35) & Bền vững (Bảng 36), Mô hình Python/Excel tái lập',
  },
];
