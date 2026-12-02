import { describe, expect, it } from 'vitest';
import {
  generateValidContainerNumber,
  validateContainerNumber,
} from './iso6346';
import {
  AS_IS_PARAMS,
  AS_IS_SLOT_SHARES,
  BILATERAL_EDI_PRESET,
  FINAL_CBA_DEFAULTS,
  FINAL_REPORT_SCENARIOS,
  FINAL_SENSITIVITY_TABLES,
  PCS_ONLY_PRESET,
  TAS_ONLY_NO_PCS_PRESET,
  TO_BE_PCS_TAS_PRESET,
  computeWeightedKpi3And4,
  evaluateFinalCba,
} from './baselineData';
import {
  computeChannelCounts,
  evaluateGateAndKpis,
  flattenArrivalsWithQuota,
  runMonteCarloGateQueue,
} from './queueModel';
import {
  parseEdifactMessage,
  SAMPLE_EDIFACT_MESSAGES,
} from '../worker/edifactParser';

describe('Official Final Report Fluid Queue Verification (Eqs. 2–4 & Table 20)', () => {
  it('reproduces Fluid_Queue sheet exactly for As-Is (s = 3.0) and PCS Pass (s = 2.0)', () => {
    const fluidAsIs = evaluateGateAndKpis(AS_IS_PARAMS, AS_IS_SLOT_SHARES);

    // Eq. (2): mu = 60 * 6 / 3.0 = 120 trucks/h
    expect(fluidAsIs.mu).toBe(120);
    expect(fluidAsIs.totalTruckWaitMin).toBeCloseTo(30718.9815, 3);
    expect(fluidAsIs.meanWaitWBar).toBeCloseTo(19.56623, 4);
    expect(Number(fluidAsIs.meanWaitWBar.toFixed(1))).toBe(19.6);
    expect(fluidAsIs.kpi2_qmax).toBeCloseTo(111.0, 4);
    expect(fluidAsIs.peakSlotLabel).toBe('10:00–11:00');

    // Mid-slot queue clearing branch (Eq. 3 second case) at 13:00–14:00 and 18:00–19:00
    expect(fluidAsIs.slots[7].queueEnd).toBeCloseTo(0.0, 4);
    expect(fluidAsIs.slots[7].meanQueue).toBeCloseTo(2.932, 3);
    expect(fluidAsIs.slots[12].queueEnd).toBeCloseTo(0.0, 4);
    expect(fluidAsIs.slots[12].meanQueue).toBeCloseTo(25.301, 3);

    // Fluid_Queue rows 26–44: With PCS pass (s = 2.0 -> mu = 180 > peak A_t = 172.7 -> W_bar = 0, Qmax = 0)
    const fluidPcs = evaluateGateAndKpis(PCS_ONLY_PRESET, AS_IS_SLOT_SHARES);
    expect(fluidPcs.mu).toBe(180);
    expect(fluidPcs.meanWaitWBar).toBe(0);
    expect(fluidPcs.kpi2_qmax).toBe(0);
    expect(fluidPcs.kpi3_ftr).toBeCloseTo(98.3, 4);
    expect(fluidPcs.kpi4_cadmin).toBeCloseTo(8710.24, 1);

    // Table 20: Deterministic DES check within 0.5% of Fluid
    expect(FINAL_SENSITIVITY_TABLES.verification.desDeterministicWBarAsIs).toBeCloseTo(
      19.4679,
      4
    );
    expect(FINAL_SENSITIVITY_TABLES.verification.relativeDiff).toBeCloseTo(
      -0.005026,
      5
    );
  });
});

describe('Official Final Report 200-Day DES Scenarios S0–S3 & Equations (8)–(13)', () => {
  it('matches DES_Results and KPIs sheets 1:1 across S0, S1, S2, and S3 (Tables 19, 21–24)', () => {
    const { S0, S1, S2, S3 } = FINAL_REPORT_SCENARIOS;

    // S0 As-is
    expect(S0.wBar).toBeCloseTo(23.4776, 4);
    expect(S0.ttt).toBeCloseTo(58.4776, 4);
    expect(S0.qmax).toBeCloseTo(120.975, 3);
    expect(S0.qmax95).toBe(158);
    expect(S0.shareOver30m).toBeCloseTo(0.3704, 4);
    expect(S0.ftr).toBe(92.0);
    expect(Math.round(S0.cadmin)).toBe(21667);
    expect(S0.eidle).toBeCloseTo(4.912465, 5);

    // S1 PCS only
    expect(S1.mu).toBe(180);
    expect(S1.wBar).toBeCloseTo(0.6691, 4);
    expect(S1.ttt).toBeCloseTo(34.6691, 4);
    expect(S1.qmax).toBeCloseTo(10.97, 2);
    expect(S1.ftr).toBe(98.3);
    expect(Math.round(S1.cadmin)).toBe(8710);
    expect(S1.eidle).toBeCloseTo(1.754248, 5);

    // S2 TAS only (quota 102/h, c = 85% -> 27.28% moved, ~3.6h shift per moved truck)
    expect(S2.quota).toBe(102);
    expect(S2.wBar).toBeCloseTo(1.1516, 4);
    expect(S2.ttt).toBeCloseTo(36.1516, 4);
    expect(S2.qmax).toBeCloseTo(8.99, 2);
    expect(S2.trucksMoved).toBeCloseTo(0.2728, 4);
    expect(S2.meanShiftPerMovedTruckHours).toBeCloseTo(3.6, 1);
    expect(S2.ftr).toBe(92.0);
    expect(Math.round(S2.cadmin)).toBe(21667);
    expect(S2.eidle).toBeCloseTo(1.821058, 5);

    // S3 To-be (PCS + TAS: quota 153/h, c = 85%, phi = 90% -> only 3.88% moved)
    expect(S3.quota).toBe(153);
    expect(S3.wBar).toBeCloseTo(0.3124, 4);
    expect(S3.ttt).toBeCloseTo(34.3124, 4);
    expect(S3.qmax).toBeCloseTo(4.535, 3);
    expect(S3.qmax95).toBe(10);
    expect(S3.trucksMoved).toBeCloseTo(0.0388, 4);
    expect(S3.ftr).toBe(98.3);
    expect(Math.round(S3.cadmin)).toBe(8710);
    expect(S3.eidle).toBeCloseTo(1.704857, 5);

    // Percentage changes S0 -> S3 (Table 24)
    expect((S3.ttt / S0.ttt - 1) * 100).toBeCloseTo(-41.32, 1);
    expect((S3.qmax / S0.qmax - 1) * 100).toBeCloseTo(-96.25, 1);
    expect(S3.ftr - S0.ftr).toBeCloseTo(6.3, 4);
    expect((S3.cadmin / S0.cadmin - 1) * 100).toBeCloseTo(-59.8, 1);
    expect((S3.eidle / S0.eidle - 1) * 100).toBeCloseTo(-65.3, 1);
  });

  it('computes Weighted KPI 3 & KPI 4 Equations (10)–(12) and Table 22 / Table 25 sensitivities', () => {
    const asIs = computeWeightedKpi3And4({ phi: 0 });
    expect(asIs.ftrPercent).toBeCloseTo(92.0, 5);
    expect(asIs.clericalMinutes).toBeCloseTo(23.6, 5);
    expect(asIs.labourCostVnd).toBeCloseTo(19666.67, 2);
    expect(asIs.paperCostVnd).toBe(2000);
    expect(asIs.cadminVnd).toBeCloseTo(21666.67, 2);

    const toBe = computeWeightedKpi3And4({ phi: 0.9 });
    expect(toBe.errorSharePx).toBeCloseTo(0.017, 5);
    expect(toBe.ftrPercent).toBeCloseTo(98.3, 5);
    expect(toBe.weightedEntriesNe).toBeCloseTo(1.3, 5);
    expect(toBe.weightedCheckTr).toBeCloseTo(2.8, 5);
    expect(toBe.clericalMinutes).toBeCloseTo(7.04, 5);
    expect(toBe.labourCostVnd).toBeCloseTo(5866.67, 2);
    expect(toBe.paperCostVnd).toBeCloseTo(200, 5);
    expect(toBe.platformFeeWeightedVnd).toBeCloseTo(2643.5748, 3);
    expect(toBe.cadminWithoutFeeVnd).toBeCloseTo(6066.67, 2);
    expect(toBe.cadminVnd).toBeCloseTo(8710.2415, 3);

    // Table 25 sensitivity checks: phi = 75% / 95%, ev = 3%, Portbase €0.40 fee
    const phi75 = computeWeightedKpi3And4({ phi: 0.75 });
    expect(Number(phi75.ftrPercent.toFixed(1))).toBe(97.3);
    expect(Math.round(phi75.cadminVnd)).toBe(10870);

    const phi95 = computeWeightedKpi3And4({ phi: 0.95 });
    expect(Number(phi95.ftrPercent.toFixed(1))).toBe(98.7);
    expect(Math.round(phi95.cadminVnd)).toBe(7990);

    const ev3 = computeWeightedKpi3And4({ phi: 0.9, ev: 0.03 });
    expect(ev3.ftrPercent).toBeCloseTo(96.5, 5);

    const portbase = computeWeightedKpi3And4({
      phi: 0.9,
      fp: FINAL_CBA_DEFAULTS.portbaseFeeEur * FINAL_CBA_DEFAULTS.eurSellingRateVnd,
    });
    expect(Math.round(portbase.cadminVnd)).toBe(16568);
  });

  it('reproduces 10-Year Cost–Benefit Model Equations (14)–(16) and Tables 26–29 exactly', () => {
    const cba = evaluateFinalCba();

    expect(cba.visitsPerYearV).toBe(5986000);
    expect(cba.crf).toBeCloseTo(0.16274539, 6);

    // Table 26: Low / Base / High CAPEX, OPEX, Annualised Cost, Cost-Recovery Fee f_p
    expect(cba.costs.low.capexBn).toBeCloseTo(14.623529, 5);
    expect(cba.costs.base.capexBn).toBeCloseTo(32.470588, 5);
    expect(cba.costs.high.capexBn).toBeCloseTo(102.164706, 5);

    expect(cba.costs.low.opexBn).toBeCloseTo(5.135, 5);
    expect(cba.costs.base.opexBn).toBeCloseTo(10.54, 5);
    expect(cba.costs.high.opexBn).toBeCloseTo(26.55, 5);

    expect(cba.costs.low.annualisedCostBn).toBeCloseTo(7.514912, 5);
    expect(cba.costs.base.annualisedCostBn).toBeCloseTo(15.824439, 5);
    expect(cba.costs.high.annualisedCostBn).toBeCloseTo(43.176835, 5);

    expect(cba.costs.low.feePerPcsTxVnd).toBeCloseTo(1394.905, 2);
    expect(cba.costs.base.feePerPcsTxVnd).toBeCloseTo(2937.305, 2);
    expect(cba.costs.high.feePerPcsTxVnd).toBeCloseTo(8014.411, 2);
    expect(cba.portbaseFeeVnd).toBeCloseTo(11667.84, 2);

    // Table 27: Base benefits per visit & per year
    expect(cba.cases.base.driverBenefitPerVisitVnd).toBeCloseTo(48407.85, 2);
    expect(cba.cases.base.dieselBenefitPerVisitVnd).toBeCloseTo(32100.02, 2);
    expect(cba.cases.base.clericalBenefitPerVisitVnd).toBeCloseTo(15600.0, 2);
    expect(cba.cases.base.totalBenefitPerVisitVnd).toBeCloseTo(96107.87, 2);
    expect(cba.cases.base.annualBenefitFullBn).toBeCloseTo(575.3017, 3);
    expect(cba.truckerBenefitShare).toBeCloseTo(0.83768, 4);

    // Table 28: 10-Year NPV, BCR, PV Benefits/Costs, and Discounted Payback
    expect(cba.cases.pessimistic.npvBn).toBeCloseTo(919.6366, 3);
    expect(cba.cases.base.npvBn).toBeCloseTo(2929.0078, 3);
    expect(cba.cases.optimistic.npvBn).toBeCloseTo(3657.7424, 3);

    expect(cba.cases.pessimistic.bcr).toBeCloseTo(4.4664, 3);
    expect(cba.cases.base.bcr).toBeCloseTo(31.1232, 3);
    expect(cba.cases.optimistic.bcr).toBeCloseTo(80.2133, 3);

    expect(cba.cases.pessimistic.paybackYear).toBe(2);
    expect(cba.cases.base.paybackYear).toBe(1);
    expect(cba.cases.optimistic.paybackYear).toBe(1);
    expect(cba.years).toHaveLength(11);

    // Eq. (16) Break-even, CO2 savings, and Table 29 document cost comparison
    expect(cba.breakEvenIdleMinPerVisit).toBeCloseTo(0.7801, 3);
    expect(cba.breakEvenClericalVndPerContainer).toBeCloseTo(2643.5748, 3);
    expect(cba.breakEvenClericalMinPerContainer).toBeCloseTo(3.1723, 3);
    expect(cba.co2SavedTonnesPerYear).toBeCloseTo(19200.74, 1);
    expect(cba.co2ShadowLowBnVnd).toBeCloseTo(19.9, 1);
    expect(cba.co2ShadowHighBnVnd).toBeCloseTo(49.75, 2);
    expect(cba.annualDocCostEdiBnVnd).toBeCloseTo(129.6967, 3);
    expect(cba.annualDocCostToBeInclPlatformBnVnd).toBeCloseTo(52.1395, 3);

    // Appendix A Table 37: 11 work packages summing to 300 person-months
    const totalPm = FINAL_SENSITIVITY_TABLES.workPackages.reduce(
      (sum, wp) => sum + wp.personMonths,
      0
    );
    expect(FINAL_SENSITIVITY_TABLES.workPackages).toHaveLength(11);
    expect(totalPm).toBe(300);
  });

  it('validates scenario presets, Eq. (1) channel scaling, quota flattening, and Appendix B DES engine', () => {
    expect(computeChannelCounts(6)).toMatchObject({ bilateral: 15, platform: 6 });
    expect(computeChannelCounts(10)).toMatchObject({ bilateral: 45, platform: 10 });
    expect(computeChannelCounts(20)).toMatchObject({ bilateral: 190, platform: 20 });

    const edi = evaluateGateAndKpis(BILATERAL_EDI_PRESET);
    expect(edi.kpi2_qmax).toBeCloseTo(111.0, 2);

    const tasOnlyFluid = evaluateGateAndKpis(TAS_ONLY_NO_PCS_PRESET);
    expect(tasOnlyFluid.kpi3_ftr).toBe(92.0);

    const toBeFluid = evaluateGateAndKpis(TO_BE_PCS_TAS_PRESET);
    expect(toBeFluid.mu).toBe(180);
    expect(toBeFluid.kpi2_qmax).toBe(0);
    expect(toBeFluid.kpi3_ftr).toBeCloseTo(98.3, 3);
    expect(toBeFluid.kpi4_cadmin).toBeCloseTo(8710.24, 1);

    const flattened = flattenArrivalsWithQuota(1570, AS_IS_SLOT_SHARES, 153);
    expect(flattened.reduce((a, b) => a + b, 0)).toBeCloseTo(100, 5);
    for (const pct of flattened) {
      expect((1570 * pct) / 100).toBeLessThanOrEqual(153 + 1e-6);
    }

    const mcAsIs = runMonteCarloGateQueue(AS_IS_PARAMS, AS_IS_SLOT_SHARES, 40);
    expect(mcAsIs.slots).toHaveLength(16);
    expect(mcAsIs.maxQueue).toBeGreaterThan(85);

    const mcToBe = runMonteCarloGateQueue(TO_BE_PCS_TAS_PRESET, AS_IS_SLOT_SHARES, 40);
    expect(mcToBe.meanWaitMin).toBeLessThan(2.0);
    expect(mcToBe.trucksMovedShare).toBeGreaterThan(0);
    expect(mcToBe.trucksMovedShare).toBeLessThan(0.12);
  });
});

describe('ISO 6346 Container Check-Digit & UN/EDIFACT Translator', () => {
  it('validates authentic ISO 6346 container numbers and detects typos', () => {
    const validStd = validateContainerNumber('CSQU3054383');
    expect(validStd.valid).toBe(true);
    expect(validStd.expectedCheckDigit).toBe(3);

    const typo = validateContainerNumber('MSCU1234565');
    expect(typo.valid).toBe(false);
    expect(typo.providedCheckDigit).toBe(5);
    expect(typo.expectedCheckDigit).toBe(6);

    expect(validateContainerNumber('MSCU1234566').valid).toBe(true);

    for (const prefix of ['MAEU', 'ONEU', 'CMAU', 'TCNU']) {
      const generated = generateValidContainerNumber(prefix);
      expect(validateContainerNumber(generated).valid).toBe(true);
    }
  });

  it('parses UN/EDIFACT COPRAR, BAPLIE, and CODECO messages with ISO 6346 validation', () => {
    const coprar = parseEdifactMessage(SAMPLE_EDIFACT_MESSAGES.COPRAR);
    expect(coprar.valid).toBe(true);
    expect(coprar.messageType).toBe('COPRAR');
    expect(coprar.containers).toHaveLength(2);
    expect(coprar.containers.every((c) => c.isoValid)).toBe(true);

    const baplie = parseEdifactMessage(SAMPLE_EDIFACT_MESSAGES.BAPLIE);
    expect(baplie.valid).toBe(true);
    expect(baplie.messageType).toBe('BAPLIE');

    const codeco = parseEdifactMessage(SAMPLE_EDIFACT_MESSAGES.CODECO);
    expect(codeco.valid).toBe(true);
    expect(codeco.messageType).toBe('CODECO');
  });
});
