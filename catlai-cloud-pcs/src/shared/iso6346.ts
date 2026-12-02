/**
 * Authentic ISO 6346 Freight Container Identification & Check-Digit Validator
 * Used at Layer 3 (API Gateway / Single-Entry Ingestion) of Cat Lai Cloud PCS
 * to eliminate manual re-keying errors (Pain Point P1) and raise KPI 3 (FTR).
 */

export interface Iso6346Step {
  char: string;
  position: number;
  numericValue: number;
  weight: number;
  product: number;
}

export interface Iso6346Result {
  valid: boolean;
  normalized: string;
  ownerCode: string;
  categoryId: string;
  serialNumber: string;
  providedCheckDigit: number | null;
  expectedCheckDigit: number | null;
  weightedSum?: number;
  remainder?: number;
  steps?: Iso6346Step[];
  errorEn?: string;
  errorVi?: string;
}

/**
 * ISO 6346 letter-to-number assignment:
 * Starts at A = 10 and increments by 1, skipping all multiples of 11 (11, 22, 33).
 */
export const ISO6346_LETTER_VALUES: Record<string, number> = {
  A: 10,
  B: 12,
  C: 13,
  D: 14,
  E: 15,
  F: 16,
  G: 17,
  H: 18,
  I: 19,
  J: 20,
  K: 21,
  L: 23,
  M: 24,
  N: 25,
  O: 26,
  P: 27,
  Q: 28,
  R: 29,
  S: 30,
  T: 31,
  U: 32,
  V: 34,
  W: 35,
  X: 36,
  Y: 37,
  Z: 38,
};

function computeExpectedCheckDigit(firstTen: string): {
  expected: number;
  weightedSum: number;
  remainder: number;
  steps: Iso6346Step[];
} {
  const steps: Iso6346Step[] = [];
  let weightedSum = 0;

  for (let i = 0; i < 10; i++) {
    const ch = firstTen[i];
    const numericValue =
      i < 4 ? ISO6346_LETTER_VALUES[ch] : Number.parseInt(ch, 10);
    const weight = 1 << i; // 2^0 .. 2^9
    const product = numericValue * weight;
    weightedSum += product;
    steps.push({
      char: ch,
      position: i + 1,
      numericValue,
      weight,
      product,
    });
  }

  const remainder = weightedSum % 11;
  // Per ISO 6346, remainder 10 maps to check digit 0
  const expected = remainder === 10 ? 0 : remainder;
  return { expected, weightedSum, remainder, steps };
}

export function validateContainerNumber(raw: string): Iso6346Result {
  const normalized = (raw ?? '')
    .toUpperCase()
    .replace(/[\s\-_/]/g, '')
    .trim();

  if (!normalized) {
    return {
      valid: false,
      normalized: '',
      ownerCode: '',
      categoryId: '',
      serialNumber: '',
      providedCheckDigit: null,
      expectedCheckDigit: null,
      errorEn: 'Container number is required (e.g., MSCU1234566).',
      errorVi: 'Vui lòng nhập số container (ví dụ: MSCU1234566).',
    };
  }

  // If 10 characters match 4 letters + 6 digits, calculate the expected 11th check digit
  if (/^[A-Z]{4}[0-9]{6}$/.test(normalized)) {
    const { expected, weightedSum, remainder, steps } =
      computeExpectedCheckDigit(normalized);
    return {
      valid: false,
      normalized,
      ownerCode: normalized.slice(0, 3),
      categoryId: normalized.slice(3, 4),
      serialNumber: normalized.slice(4, 10),
      providedCheckDigit: null,
      expectedCheckDigit: expected,
      weightedSum,
      remainder,
      steps,
      errorEn: `Missing 11th check digit. Expected check digit is ${expected} (${normalized}${expected}).`,
      errorVi: `Thiếu chữ số kiểm tra thứ 11. Chữ số kiểm tra đúng là ${expected} (${normalized}${expected}).`,
    };
  }

  if (!/^[A-Z]{4}[0-9]{7}$/.test(normalized)) {
    return {
      valid: false,
      normalized,
      ownerCode: normalized.slice(0, 3),
      categoryId: normalized.slice(3, 4),
      serialNumber: normalized.slice(4, 10),
      providedCheckDigit: null,
      expectedCheckDigit: null,
      errorEn:
        'Invalid ISO 6346 format: must be 4 letters (owner + category) followed by 7 digits.',
      errorVi:
        'Sai định dạng ISO 6346: phải gồm 4 chữ cái (mã hãng + loại) và 7 chữ số.',
    };
  }

  const ownerCode = normalized.slice(0, 3);
  const categoryId = normalized.slice(3, 4);
  const serialNumber = normalized.slice(4, 10);
  const providedCheckDigit = Number.parseInt(normalized.slice(10, 11), 10);

  const { expected, weightedSum, remainder, steps } = computeExpectedCheckDigit(
    normalized.slice(0, 10)
  );

  if (!['U', 'J', 'Z', 'R'].includes(categoryId)) {
    return {
      valid: false,
      normalized,
      ownerCode,
      categoryId,
      serialNumber,
      providedCheckDigit,
      expectedCheckDigit: expected,
      weightedSum,
      remainder,
      steps,
      errorEn: `Invalid equipment category '${categoryId}': ISO 6346 requires U (freight container), J, or Z.`,
      errorVi: `Ký tự phân loại '${categoryId}' không hợp lệ: chuẩn ISO 6346 yêu cầu U (container hàng), J hoặc Z.`,
    };
  }

  if (providedCheckDigit !== expected) {
    return {
      valid: false,
      normalized,
      ownerCode,
      categoryId,
      serialNumber,
      providedCheckDigit,
      expectedCheckDigit: expected,
      weightedSum,
      remainder,
      steps,
      errorEn: `ISO 6346 check-digit mismatch: provided ${providedCheckDigit}, expected ${expected} (sum ${weightedSum} mod 11 = ${remainder}).`,
      errorVi: `Sai chữ số kiểm tra ISO 6346: nhập ${providedCheckDigit}, đúng phải là ${expected} (tổng ${weightedSum} mod 11 = ${remainder}).`,
    };
  }

  return {
    valid: true,
    normalized,
    ownerCode,
    categoryId,
    serialNumber,
    providedCheckDigit,
    expectedCheckDigit: expected,
    weightedSum,
    remainder,
    steps,
  };
}

export function generateValidContainerNumber(prefix = 'TCNU'): string {
  const cleanLetters = prefix.toUpperCase().replace(/[^A-Z]/g, '');
  let fourLetters = 'TCNU';
  if (cleanLetters.length >= 4) {
    const cat = ['U', 'J', 'Z'].includes(cleanLetters[3]) ? cleanLetters[3] : 'U';
    fourLetters = cleanLetters.slice(0, 3) + cat;
  } else if (cleanLetters.length === 3) {
    fourLetters = cleanLetters + 'U';
  }

  const randBuf = new Uint32Array(1);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(randBuf);
  } else {
    randBuf[0] = Date.now() % 1_000_000;
  }
  const serialNum = ((randBuf[0] % 900_000) + 100_000).toString().padStart(6, '0');
  const firstTen = `${fourLetters}${serialNum}`;
  const { expected } = computeExpectedCheckDigit(firstTen);
  return `${firstTen}${expected}`;
}
