/**
 * India Income Tax computation (FY 2025-26 / AY 2026-27).
 * Used by the payroll engine to compute monthly TDS and by the staff portal
 * to show projected tax under both regimes.
 *
 * NOTE: Surcharge & marginal relief are simplified — sufficient for ERP
 * monthly TDS estimates, not a full tax return.
 */

export type Regime = "old" | "new";

export interface TaxInput {
  regime: Regime;
  /** Annual gross taxable salary (before standard deduction & chapter VI-A). */
  annualGross: number;
  /** Old regime only — Chapter VI-A / HRA exemption etc. */
  section_80c?: number;
  section_80d?: number;
  hra_exemption?: number;
  home_loan_interest?: number;
  other_deductions?: number;
  /** Senior citizen flag (not implemented; placeholder). */
  age?: number;
}

export interface TaxBreakdown {
  regime: Regime;
  annualGross: number;
  standardDeduction: number;
  chapterVIA: number;
  taxableIncome: number;
  slabTax: number;
  rebate87A: number;
  taxAfterRebate: number;
  surcharge: number;
  cess: number;
  totalTax: number;
  /** Effective monthly TDS = totalTax / 12 (rounded to nearest rupee). */
  monthlyTDS: number;
  notes: string[];
}

const STANDARD_DEDUCTION = 50_000;
// New regime gets a higher standard deduction since FY 2024-25
const STANDARD_DEDUCTION_NEW = 75_000;
const CESS_RATE = 0.04;

interface Slab { upto: number; rate: number }

// FY 2025-26 New regime (default)
const NEW_SLABS: Slab[] = [
  { upto: 400_000, rate: 0 },
  { upto: 800_000, rate: 0.05 },
  { upto: 1_200_000, rate: 0.10 },
  { upto: 1_600_000, rate: 0.15 },
  { upto: 2_000_000, rate: 0.20 },
  { upto: 2_400_000, rate: 0.25 },
  { upto: Infinity, rate: 0.30 },
];

// Old regime (individuals < 60)
const OLD_SLABS: Slab[] = [
  { upto: 250_000, rate: 0 },
  { upto: 500_000, rate: 0.05 },
  { upto: 1_000_000, rate: 0.20 },
  { upto: Infinity, rate: 0.30 },
];

function applySlabs(taxable: number, slabs: Slab[]): number {
  let prev = 0;
  let tax = 0;
  for (const s of slabs) {
    if (taxable <= prev) break;
    const slice = Math.min(taxable, s.upto) - prev;
    tax += slice * s.rate;
    prev = s.upto;
    if (taxable <= s.upto) break;
  }
  return tax;
}

function surcharge(taxableIncome: number, slabTax: number, regime: Regime): number {
  // Simplified surcharge thresholds
  let rate = 0;
  if (taxableIncome > 50_000_000) rate = regime === "new" ? 0.25 : 0.37;
  else if (taxableIncome > 20_000_000) rate = 0.25;
  else if (taxableIncome > 10_000_000) rate = 0.15;
  else if (taxableIncome > 5_000_000) rate = 0.10;
  return Math.round(slabTax * rate);
}

export function computeTax(input: TaxInput): TaxBreakdown {
  const notes: string[] = [];
  const isNew = input.regime === "new";
  const slabs = isNew ? NEW_SLABS : OLD_SLABS;
  const stdDed = isNew ? STANDARD_DEDUCTION_NEW : STANDARD_DEDUCTION;

  let chapterVIA = 0;
  if (!isNew) {
    const c80c = Math.min(input.section_80c ?? 0, 150_000);
    const c80d = Math.min(input.section_80d ?? 0, 25_000);
    const hra = Math.max(0, input.hra_exemption ?? 0);
    const homeLoan = Math.min(input.home_loan_interest ?? 0, 200_000);
    const other = Math.max(0, input.other_deductions ?? 0);
    chapterVIA = c80c + c80d + hra + homeLoan + other;
  }

  const taxableIncome = Math.max(0, input.annualGross - stdDed - chapterVIA);
  const slabTax = Math.round(applySlabs(taxableIncome, slabs));

  // 87A rebate
  let rebate = 0;
  if (isNew && taxableIncome <= 1_200_000) {
    rebate = Math.min(slabTax, 60_000); // FY25-26 new regime rebate up to 60k
    if (rebate > 0) notes.push("Section 87A rebate applied (new regime, taxable income ≤ ₹12 L)");
  } else if (!isNew && taxableIncome <= 500_000) {
    rebate = Math.min(slabTax, 12_500);
    if (rebate > 0) notes.push("Section 87A rebate applied (old regime, taxable income ≤ ₹5 L)");
  }
  const taxAfterRebate = Math.max(0, slabTax - rebate);
  const sur = surcharge(taxableIncome, taxAfterRebate, input.regime);
  const cess = Math.round((taxAfterRebate + sur) * CESS_RATE);
  const totalTax = Math.max(0, taxAfterRebate + sur + cess);

  if (isNew) notes.push(`New regime standard deduction ₹${stdDed.toLocaleString("en-IN")} applied.`);
  else notes.push(`Old regime standard deduction ₹${stdDed.toLocaleString("en-IN")} + Chapter VI-A ₹${chapterVIA.toLocaleString("en-IN")} applied.`);

  return {
    regime: input.regime,
    annualGross: Math.round(input.annualGross),
    standardDeduction: stdDed,
    chapterVIA,
    taxableIncome: Math.round(taxableIncome),
    slabTax,
    rebate87A: rebate,
    taxAfterRebate,
    surcharge: sur,
    cess,
    totalTax: Math.round(totalTax),
    monthlyTDS: Math.round(totalTax / 12),
    notes,
  };
}

export function compareRegimes(base: Omit<TaxInput, "regime">): { old: TaxBreakdown; new: TaxBreakdown; recommended: Regime } {
  const oldT = computeTax({ ...base, regime: "old" });
  const newT = computeTax({ ...base, regime: "new" });
  return { old: oldT, new: newT, recommended: oldT.totalTax <= newT.totalTax ? "old" : "new" };
}
