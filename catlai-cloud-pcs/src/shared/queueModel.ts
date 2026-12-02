/**
 * Deterministic 16-Slot Fluid Queue Solver (Eqs. 2–4), 5-KPI Evaluator (Eqs. 8–13),
 * Discrete-Event Simulator (Eqs. 5–7, Appendix B), and Re-exports of Final Report CBA (Eqs. 14–16).
 */

import {
  AS_IS_PARAMS,
  AS_IS_SLOT_SHARES,
  BaselineParams,
  SLOT_LABELS,
} from './baselineData';

export {
  FINAL_REPORT_SCENARIOS,
  FINAL_REPORT_SCENARIO_LIST,
  FINAL_SENSITIVITY_TABLES,
  FINAL_CBA_DEFAULTS,
  computeWeightedKpi3And4,
  evaluateFinalCba,
  type FinalScenarioKey,
  type FinalReportScenario,
  type WeightedKpi3And4Input,
  type WeightedKpi3And4Result,
  type CostLevelInputs,
  type FinalCbaInputs,
  type CostLevelBreakdown,
  type CbaCaseEvaluation,
  type CbaYearRow,
  type FinalCbaResult,
} from './baselineData';

export interface SlotResult {
  /** 0-based index (0..15) */
  slotIndex: number;
  /** 1-based slot number t = 1..16 */
  slotNumber: number;
  /** Time window label, e.g., "06:00–07:00" */
  label: string;
  /** Percentage of daily arrivals in slot t (%) */
  sharePercent: number;
  /** Alias for sharePercent (symbol p_t) */
  pt: number;
  /** Arrivals in slot t: A_t = N * (p_t / 100) */
  arrivals: number;
  /** Alias for arrivals (symbol A_t) */
  At: number;
  /** Gate-in service capacity mu = 60 * L / s (trucks/h) */
  capacity: number;
  /** Utilization ratio rho_t = A_t / mu */
  utilization: number;
  /** Alias for utilization (symbol rho_t) */
  rho: number;
  /** Queue at start of slot Q_{t-1} */
  queueStart: number;
  /** Alias for queueStart (symbol Q_{t-1}) */
  QtPrev: number;
  /** Queue at end of slot Q_t = max(0, Q_{t-1} + A_t - mu) — Eq. (2) */
  queueEnd: number;
  /** Alias for queueEnd (symbol Q_t) */
  Qt: number;
  /** Mean queue during slot Q_bar_t — Eq. (3) */
  meanQueue: number;
  /** Alias for meanQueue (symbol Q_bar_t) */
  QBar: number;
  /** Mean gate-in wait in slot w_t = 60 * Q_bar_t / mu (min) — Eq. (4) */
  waitMin: number;
  /** Alias for waitMin (symbol w_t) */
  wt: number;
  /** Arrival-weighted truck-minutes A_t * w_t */
  arrivalWeightedWait: number;
}

export interface KpiSummary {
  /** Gate service capacity mu = 60 * L / s (trucks/hour) — Eq. (2) */
  mu: number;
  /** Total daily arrivals N (trucks/day) */
  totalArrivals: number;
  /** Sum of A_t * w_t across 16 slots (truck-minutes, 30,718.98 in Fluid As-Is) */
  totalTruckWaitMin: number;
  /** Arrival-weighted daily mean gate-in wait W_bar (min, 19.566 in Fluid As-Is) — Eq. (4) */
  meanWaitWBar: number;
  /** Mean utilization across 16 hours */
  meanUtilization: number;
  /** Unweighted mean of Q_bar_t across 16 hours (32.0 in Fluid As-Is) */
  meanQueueDay: number;
  /** 0-based index of peak queue slot */
  peakSlotIndex: number;
  /** Label of slot where Q_max occurs ("10:00–11:00" in As-Is) */
  peakSlotLabel: string;
  /** KPI 1: Truck Turnaround Time TTT = W_bar + s + Tyard + Tout (min/truck) — Eq. (8) */
  kpi1_ttt: number;
  /** KPI 2: Maximum Gate Queue Q_max = max_t Q_t (trucks) — Eq. (9) */
  kpi2_qmax: number;
  /** KPI 3: First-Time-Right Gate Transactions FTR (%) — Eqs. (10)–(11) */
  kpi3_ftr: number;
  /** KPI 4: Administrative Cost per Container Transaction C_admin (VND) — Eq. (12) */
  kpi4_cadmin: number;
  /** KPI 5: Idling CO2 Emissions per Truck Visit E_idle (kg CO2) — Eq. (13) */
  kpi5_eidle: number;
  /** Gate document rejection probability p_x = 1 - FTR/100 */
  errorRatePx: number;
  /** Total clerical & exception time per container (min, 23.6 As-Is -> 7.04 To-Be) */
  adminMinutesPerTx: number;
  /** Total stationary engine-idling time T_idle = W_bar + T_idle,yard (min) */
  idleMinutesPerTruck: number;
  /** Total truck-hours spent at terminal per day N * TTT / 60 */
  dailyTruckHours: number;
  /** Total cluster idling CO2 per day in metric tonnes */
  dailyCo2Tonnes: number;
  /** Full 16-slot deterministic trajectory */
  slots: SlotResult[];
}

export interface ChannelCountsResult {
  n: number;
  bilateral: number;
  platform: number;
  kBilateral: number;
  kPlatform: number;
  savedChannels: number;
  reductionPercent: number;
  ratio: number;
}

export interface MonteCarloSlotSummary {
  slotIndex: number;
  label: string;
  arrivals: number;
  fluidQueueEnd: number;
  simpyMeanQueue: number;
  fluidWaitMin: number;
  simpyMeanWaitMin: number;
}

export interface MonteCarloResult {
  trials: number;
  seed: number;
  meanWaitMin: number;
  ciHalfWidthMin: number;
  p95WaitMin: number;
  maxQueue: number;
  qmax95: number;
  shareOver30m: number;
  trucksMovedShare: number;
  tttMin: number;
  eidleKg: number;
  fluidMeanWaitMin: number;
  fluidMaxQueue: number;
  slots: MonteCarloSlotSummary[];
}

/**
 * Equation (1): Communication channel scaling
 * K_bilateral = n(n - 1) / 2 vs K_platform = n
 */
export function computeChannelCounts(n: number): ChannelCountsResult {
  const safeN = Math.max(1, Math.round(n));
  const bilateral = (safeN * (safeN - 1)) / 2;
  const platform = safeN;
  const savedChannels = Math.max(0, bilateral - platform);
  const reductionPercent =
    bilateral > 0 ? ((bilateral - platform) / bilateral) * 100 : 0;
  const ratio = platform > 0 ? bilateral / platform : 1;

  return {
    n: safeN,
    bilateral,
    platform,
    kBilateral: bilateral,
    kPlatform: platform,
    savedChannels,
    reductionPercent,
    ratio,
  };
}

/**
 * Normalizes a 16-slot array into percentages summing to 100%.
 */
function normalizeSharesPercent(shares?: number[]): number[] {
  const base =
    shares && shares.length === 16 ? [...shares] : [...AS_IS_SLOT_SHARES];
  const sum = base.reduce((acc, v) => acc + Math.max(0, v), 0);
  if (sum <= 0) {
    return [...AS_IS_SLOT_SHARES];
  }
  return base.map((v) => (Math.max(0, v) / sum) * 100);
}

/**
 * Deterministic Nearest-Slot Quota Flattener (Eq. 6 continuous equivalent):
 * Caps hourly arrivals at `quotaPerHour` and shifts excess peak demand to the
 * nearest free slot (ties broken toward the later slot per Final Report Eq. 6),
 * conserving total daily trucks N. Returns 16 percentages summing to 100%.
 */
export function flattenArrivalsWithQuota(
  N: number,
  slotSharesPercent: number[],
  quotaPerHour: number
): number[] {
  const normalized = normalizeSharesPercent(slotSharesPercent);
  if (N <= 0 || quotaPerHour <= 0) {
    return normalized;
  }

  const arrivals = normalized.map((pct) => (N * pct) / 100);
  const maxDailyCapacity = quotaPerHour * arrivals.length;

  if (maxDailyCapacity <= N) {
    return arrivals.map(() => 100 / arrivals.length);
  }

  const capped = [...arrivals];
  for (let pass = 0; pass < 4; pass++) {
    for (let i = 0; i < capped.length; i++) {
      if (capped[i] <= quotaPerHour + 1e-9) continue;
      let excess = capped[i] - quotaPerHour;
      capped[i] = quotaPerHour;

      for (let dist = 1; dist < capped.length && excess > 1e-9; dist++) {
        // Check later slot first on tie (Eq. 6: ties going to the later slot), then earlier slot,
        // while still splitting when both neighbors are symmetric shoulder slots
        const candidates: number[] = [];
        if (i - dist >= 0 && capped[i - dist] < quotaPerHour - 1e-9) {
          candidates.push(i - dist);
        }
        if (
          i + dist < capped.length &&
          capped[i + dist] < quotaPerHour - 1e-9
        ) {
          candidates.push(i + dist);
        }

        if (candidates.length === 2) {
          const half = excess / 2;
          const addRight = Math.min(
            half,
            quotaPerHour - capped[candidates[1]]
          );
          capped[candidates[1]] += addRight;
          excess -= addRight;

          const addLeft = Math.min(
            excess,
            quotaPerHour - capped[candidates[0]]
          );
          capped[candidates[0]] += addLeft;
          excess -= addLeft;

          if (excess > 1e-9 && capped[candidates[1]] < quotaPerHour - 1e-9) {
            const extraRight = Math.min(
              excess,
              quotaPerHour - capped[candidates[1]]
            );
            capped[candidates[1]] += extraRight;
            excess -= extraRight;
          }
        } else if (candidates.length === 1) {
          const idx = candidates[0];
          const add = Math.min(excess, quotaPerHour - capped[idx]);
          capped[idx] += add;
          excess -= add;
        }
      }
    }
  }

  return capped.map((a) => (a / N) * 100);
}

/**
 * Evaluates Deterministic Fluid Gate Queue Equations (2)–(4) & KPI Equations (8)–(13)
 * across all 16 hourly slots (06:00–22:00).
 * Reproduces Fluid_Queue sheet:
 * - As-is (s = 3.0): mu = 120, W_bar = 19.56623 min (19.6), Qmax = 111.0
 * - With PCS pass (s = 2.0): mu = 180, W_bar = 0.0 min, Qmax = 0.0
 */
export function evaluateGateAndKpis(
  params: BaselineParams = AS_IS_PARAMS,
  slotSharesPercent?: number[]
): KpiSummary {
  const safeN = Math.max(1, params.N);
  const safeL = Math.max(1, params.L);
  const safeS = Math.max(0.1, params.s);

  let effectiveShares = normalizeSharesPercent(slotSharesPercent);
  if (params.slotQuotaCap && params.slotQuotaCap > 0) {
    effectiveShares = flattenArrivalsWithQuota(
      safeN,
      effectiveShares,
      params.slotQuotaCap
    );
  }

  // Equation (2): Gate capacity mu = 60 * L / s
  const mu = (60 * safeL) / safeS;

  const slots: SlotResult[] = [];
  let qPrev = 0;
  let totalTruckWaitMin = 0;
  let sumMeanQueue = 0;
  let sumUtilization = 0;
  let kpi2_qmax = 0;
  let peakSlotIndex = 0;

  for (let i = 0; i < 16; i++) {
    const sharePercent = effectiveShares[i];
    const arrivals = (safeN * sharePercent) / 100;
    const utilization = arrivals / mu;

    // Equation (2): End-of-slot queue Q_t = max(0, Q_{t-1} + A_t - mu)
    const queueEnd = Math.max(0, qPrev + arrivals - mu);

    // Equation (3): Piecewise mean queue Q_bar_t (handles mid-slot queue clearing)
    let meanQueue = 0;
    if (qPrev + arrivals >= mu) {
      meanQueue = (qPrev + queueEnd) / 2;
    } else if (qPrev > 0 && mu > arrivals) {
      meanQueue = (qPrev * qPrev) / (2 * (mu - arrivals));
    } else {
      meanQueue = 0;
    }

    // Equation (4): Slot mean wait w_t = 60 * Q_bar_t / mu
    const waitMin = (60 * meanQueue) / mu;
    const arrivalWeightedWait = arrivals * waitMin;

    totalTruckWaitMin += arrivalWeightedWait;
    sumMeanQueue += meanQueue;
    sumUtilization += utilization;

    if (queueEnd > kpi2_qmax) {
      kpi2_qmax = queueEnd;
      peakSlotIndex = i;
    }

    slots.push({
      slotIndex: i,
      slotNumber: i + 1,
      label: SLOT_LABELS[i] ?? `${String(i + 6).padStart(2, '0')}:00`,
      sharePercent,
      pt: sharePercent,
      arrivals,
      At: arrivals,
      capacity: mu,
      utilization,
      rho: utilization,
      queueStart: qPrev,
      QtPrev: qPrev,
      queueEnd,
      Qt: queueEnd,
      meanQueue,
      QBar: meanQueue,
      waitMin,
      wt: waitMin,
      arrivalWeightedWait,
    });

    qPrev = queueEnd;
  }

  // Equation (4): Daily arrival-weighted mean wait W_bar
  const meanWaitWBar = totalTruckWaitMin / safeN;
  const wBar1dp = Math.round(meanWaitWBar * 10) / 10;

  // Equation (8): KPI 1 — Truck turnaround time TTT = W_bar + s + T_yard + T_out
  const kpi1_ttt = meanWaitWBar + safeS + params.Tyard + params.Tout;

  // Equation (10): KPI 3 — First-time-right gate transactions FTR (%)
  const safeSampleTotal = Math.max(1, params.sampleTotal);
  const clampedErrors = Math.min(
    safeSampleTotal,
    Math.max(0, params.sampleError)
  );
  const kpi3_ftr =
    ((safeSampleTotal - clampedErrors) / safeSampleTotal) * 100;
  const errorRatePx = 1 - kpi3_ftr / 100;

  // Equation (12): KPI 4 — Administrative cost per container transaction C_admin (VND)
  const adminMinutesPerTx =
    params.reEntries * params.reEntryTime +
    params.doCheckTime +
    errorRatePx * params.exceptionTime;
  const kpi4_cadmin =
    adminMinutesPerTx * (params.wagePerHour / 60) +
    params.paperCost +
    (params.saasFee ?? 0);

  // Equation (13): KPI 5 — Idling CO2 per truck visit E_idle (kg CO2)
  const effectiveWForIdle = meanWaitWBar >= 1 ? wBar1dp : meanWaitWBar;
  const idleMinutesPerTruck = effectiveWForIdle + params.TidleYard;
  const kpi5_eidle =
    (idleMinutesPerTruck / 60) * params.fuelRate * params.co2Factor;

  const dailyTruckHours = (safeN * kpi1_ttt) / 60;
  const dailyCo2Tonnes = (safeN * kpi5_eidle) / 1000;

  return {
    mu,
    totalArrivals: safeN,
    totalTruckWaitMin,
    meanWaitWBar,
    meanUtilization: sumUtilization / 16,
    meanQueueDay: sumMeanQueue / 16,
    peakSlotIndex,
    peakSlotLabel: SLOT_LABELS[peakSlotIndex] ?? '10:00–11:00',
    kpi1_ttt,
    kpi2_qmax,
    kpi3_ftr,
    kpi4_cadmin,
    kpi5_eidle,
    errorRatePx,
    adminMinutesPerTx,
    idleMinutesPerTruck,
    dailyTruckHours,
    dailyCo2Tonnes,
    slots,
  };
}

/**
 * Deterministic Mulberry32 PRNG (default seed = 12 per Final Report Appendix B)
 */
function createMulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function sampleStandardNormal(rng: () => number): number {
  const u1 = Math.max(1e-12, rng());
  const u2 = rng();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

function samplePoisson(lambda: number, rng: () => number): number {
  if (lambda <= 0) return 0;
  if (lambda < 30) {
    const L = Math.exp(-lambda);
    let k = 0;
    let p = 1;
    do {
      k++;
      p *= Math.max(1e-12, rng());
    } while (p > L);
    return k - 1;
  }
  const z = sampleStandardNormal(rng);
  return Math.max(0, Math.round(lambda + Math.sqrt(lambda) * z));
}

/**
 * Marsaglia & Tsang (2000) Gamma sampler for service time mean `s` and coefficient of variation `cv`
 * (shape k = 1 / cv^2, scale theta = s * cv^2; CV = 0.5 -> k = 4; CV = 0.3 -> k = 11.11).
 */
function sampleGammaMeanCv(mean: number, cv: number, rng: () => number): number {
  if (cv <= 1e-4) return mean;
  const shape = 1 / (cv * cv);
  const scale = mean * cv * cv;

  if (shape < 1) {
    const u = Math.max(1e-12, rng());
    return sampleGammaMeanCv(1 + shape, 1 / Math.sqrt(1 + shape), rng) *
      ((1 + shape) * Math.pow(u, 1 / shape) * scale);
  }

  const d = shape - 1 / 3;
  const c = 1 / Math.sqrt(9 * d);
  for (let iter = 0; iter < 100; iter++) {
    let x = 0;
    let v = 0;
    do {
      x = sampleStandardNormal(rng);
      v = 1 + c * x;
    } while (v <= 0);
    v = v * v * v;
    const u = Math.max(1e-12, rng());
    if (u < 1 - 0.0331 * (x * x) * (x * x)) {
      return d * v * scale;
    }
    if (Math.log(u) < 0.5 * x * x + d * (1 - v + Math.log(v))) {
      return d * v * scale;
    }
  }
  return mean;
}

/**
 * Browser-side Discrete-Event Simulator implementing Final Report Appendix B (Equations 5–7):
 * - Daily truck count n ~ Poisson(N), preferred slot p_i drawn from arrival profile
 * - With TAS (`slotQuotaCap`), books preferred slot if free else nearest free slot (ties -> later slot, Eq. 6)
 * - Arrives in booked slot with probability `c` (default 0.85) else preferred slot (Eq. 7)
 * - Multi-lane FIFO recursion S_i = max(a_i, min_k F_k) with Gamma(s, CV) service times (Eq. 5)
 */
export function runMonteCarloGateQueue(
  params: BaselineParams = AS_IS_PARAMS,
  slotSharesPercent?: number[],
  trials = 200
): MonteCarloResult {
  const baseShares = normalizeSharesPercent(slotSharesPercent);
  // Fluid reference without double-applying quota if we want raw vs fluid comparison
  const fluid = evaluateGateAndKpis(params, baseShares);

  const safeTrials = Math.max(1, Math.min(500, Math.round(trials)));
  const safeL = Math.max(1, Math.round(params.L));
  const safeS = Math.max(0.1, params.s);
  const serviceCv = params.serviceCv ?? (safeS < 2.5 ? 0.3 : 0.5);
  const quotaCap =
    params.slotQuotaCap && params.slotQuotaCap > 0
      ? Math.floor(params.slotQuotaCap)
      : null;
  const complianceC = Math.min(
    1,
    Math.max(0, params.complianceRate ?? 0.85)
  );
  const seed = 12;
  const rng = createMulberry32(seed);

  // Cumulative CDF of preferred slots from baseShares
  const cdf: number[] = [];
  let acc = 0;
  for (let h = 0; h < 16; h++) {
    acc += baseShares[h] / 100;
    cdf.push(h === 15 ? 1.0 : acc);
  }

  const slotWaitSums = new Array<number>(16).fill(0);
  const slotCountSums = new Array<number>(16).fill(0);
  const slotEndQueueSums = new Array<number>(16).fill(0);
  const dailyMeanWaits: number[] = [];
  const dailyMaxQueues: number[] = [];
  const allWaits: number[] = [];
  let totalMoved = 0;
  let totalGenerated = 0;
  let over30Count = 0;

  for (let rep = 0; rep < safeTrials; rep++) {
    const nTrucks = samplePoisson(params.N, rng);
    const preferredSlots = new Array<number>(nTrucks);
    for (let i = 0; i < nTrucks; i++) {
      const u = rng();
      let sIdx = 15;
      for (let h = 0; h < 16; h++) {
        if (u <= cdf[h]) {
          sIdx = h;
          break;
        }
      }
      preferredSlots[i] = sIdx;
    }

    const arrivalSlots = new Array<number>(nTrucks);
    if (quotaCap !== null) {
      // Shuffle booking order randomly (Appendix B)
      const order = Array.from({ length: nTrucks }, (_, idx) => idx);
      for (let i = nTrucks - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        const tmp = order[i];
        order[i] = order[j];
        order[j] = tmp;
      }

      const bookedCounts = new Array<number>(16).fill(0);
      for (const idx of order) {
        const p = preferredSlots[idx];
        let b = p;
        if (bookedCounts[p] < quotaCap) {
          b = p;
        } else {
          // Equation (6): arg min_{t: n_t < q_t} |t - p|, ties going to the later slot
          let bestSlot = -1;
          let bestDist = 999;
          for (let t = 0; t < 16; t++) {
            if (bookedCounts[t] >= quotaCap) continue;
            const dist = Math.abs(t - p);
            if (dist < bestDist || (dist === bestDist && t > bestSlot)) {
              bestDist = dist;
              bestSlot = t;
            }
          }
          b = bestSlot >= 0 ? bestSlot : p;
        }
        bookedCounts[b]++;
        if (b !== p) totalMoved++;

        // Equation (7): Arrive in booked slot with probability c, else preferred slot
        arrivalSlots[idx] = rng() < complianceC ? b : p;
      }
    } else {
      for (let i = 0; i < nTrucks; i++) {
        arrivalSlots[i] = preferredSlots[i];
      }
    }

    totalGenerated += nTrucks;

    const trucks: Array<{ slot: number; arrTime: number }> = new Array(nTrucks);
    for (let i = 0; i < nTrucks; i++) {
      const sl = arrivalSlots[i];
      trucks[i] = { slot: sl, arrTime: sl * 60 + rng() * 60 };
    }
    trucks.sort((a, b) => a.arrTime - b.arrTime);

    // Equation (5): Multi-lane FIFO recursion S_i = max(a_i, min_k F_k)
    const lanesFreeAt = new Array<number>(safeL).fill(0);
    const serviceRecords: Array<{ arrTime: number; startService: number }> = [];
    let dayWaitSum = 0;

    for (const trk of trucks) {
      let earliestIdx = 0;
      for (let k = 1; k < safeL; k++) {
        if (lanesFreeAt[k] < lanesFreeAt[earliestIdx]) {
          earliestIdx = k;
        }
      }
      const startService = Math.max(trk.arrTime, lanesFreeAt[earliestIdx]);
      const wait = startService - trk.arrTime;
      const dur = sampleGammaMeanCv(safeS, serviceCv, rng);
      lanesFreeAt[earliestIdx] = startService + dur;

      dayWaitSum += wait;
      if (wait > 30) over30Count++;
      slotWaitSums[trk.slot] += wait;
      slotCountSums[trk.slot] += 1;
      allWaits.push(wait);
      serviceRecords.push({ arrTime: trk.arrTime, startService });
    }

    dailyMeanWaits.push(nTrucks > 0 ? dayWaitSum / nTrucks : 0);

    let repMaxQ = 0;
    for (let h = 0; h < 16; h++) {
      const boundary = (h + 1) * 60;
      let qAtBoundary = 0;
      for (const rec of serviceRecords) {
        if (rec.arrTime <= boundary && rec.startService > boundary) {
          qAtBoundary++;
        }
      }
      slotEndQueueSums[h] += qAtBoundary;
      if (qAtBoundary > repMaxQ) {
        repMaxQ = qAtBoundary;
      }
    }
    dailyMaxQueues.push(repMaxQ);
  }

  const meanWaitMin =
    dailyMeanWaits.reduce((s, v) => s + v, 0) / safeTrials;
  const varianceWait =
    safeTrials > 1
      ? dailyMeanWaits.reduce((s, v) => s + Math.pow(v - meanWaitMin, 2), 0) /
        (safeTrials - 1)
      : 0;
  const ciHalfWidthMin =
    safeTrials > 1 ? 1.96 * Math.sqrt(varianceWait / safeTrials) : 0;

  allWaits.sort((a, b) => a - b);
  const p95Idx = Math.min(
    Math.max(0, allWaits.length - 1),
    Math.floor(allWaits.length * 0.95)
  );
  const p95WaitMin = allWaits.length > 0 ? allWaits[p95Idx] : 0;

  const maxQueue =
    dailyMaxQueues.reduce((s, v) => s + v, 0) / safeTrials;
  const sortedMaxQ = [...dailyMaxQueues].sort((a, b) => a - b);
  const q95Idx = Math.min(
    Math.max(0, sortedMaxQ.length - 1),
    Math.floor(sortedMaxQ.length * 0.95)
  );
  const qmax95 = sortedMaxQ.length > 0 ? sortedMaxQ[q95Idx] : 0;

  const shareOver30m = totalGenerated > 0 ? over30Count / totalGenerated : 0;
  const trucksMovedShare = totalGenerated > 0 ? totalMoved / totalGenerated : 0;
  const tttMin = meanWaitMin + safeS + params.Tyard + params.Tout;
  const eidleKg =
    ((meanWaitMin + params.TidleYard) / 60) *
    params.fuelRate *
    params.co2Factor;

  const slots: MonteCarloSlotSummary[] = fluid.slots.map((fs, i) => ({
    slotIndex: i,
    label: fs.label,
    arrivals: slotCountSums[i] / safeTrials,
    fluidQueueEnd: fs.queueEnd,
    simpyMeanQueue: slotEndQueueSums[i] / safeTrials,
    fluidWaitMin: fs.waitMin,
    simpyMeanWaitMin:
      slotCountSums[i] > 0 ? slotWaitSums[i] / slotCountSums[i] : 0,
  }));

  return {
    trials: safeTrials,
    seed,
    meanWaitMin,
    ciHalfWidthMin,
    p95WaitMin,
    maxQueue,
    qmax95,
    shareOver30m,
    trucksMovedShare,
    tttMin,
    eidleKg,
    fluidMeanWaitMin: fluid.meanWaitWBar,
    fluidMaxQueue: fluid.kpi2_qmax,
    slots,
  };
}
