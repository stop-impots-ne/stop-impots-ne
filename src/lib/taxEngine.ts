import communesRaw from '../data/communes-ne.json';
import taxGridRaw from '../data/tax-grid-2026.json';
import livingCostsRaw from '../data/living-costs-2026.json';

export type TaxProfile = 'celibataire' | 'marie' | 'famille_2_enfants';

export type LppAgeBracket = 'under_25' | '25_34' | '35_44' | '45_54' | '55_65';

export interface LppAgeOption {
  id: LppAgeBracket;
  label: string;
  rateLabel: string;
  employeeRate: number;
}

// Statutory minimum LPP employee savings contribution rates (~50% of coordinated salary credits)
export const LPP_AGE_OPTIONS: ReadonlyArray<LppAgeOption> = [
  { id: 'under_25', label: '< 25 ans', rateLabel: '0 %', employeeRate: 0 },
  { id: '25_34', label: '25–34 ans', rateLabel: '3,5 %', employeeRate: 0.035 },
  { id: '35_44', label: '35–44 ans', rateLabel: '5,0 %', employeeRate: 0.05 },
  { id: '45_54', label: '45–54 ans', rateLabel: '7,25 %', employeeRate: 0.0725 },
  { id: '55_65', label: '55–65 ans', rateLabel: '9,0 %', employeeRate: 0.09 },
];

export const DEFAULT_LPP_AGE_BRACKET: LppAgeBracket = '45_54';
const LPP_RATE_BY_BRACKET = new Map<LppAgeBracket, number>(
  LPP_AGE_OPTIONS.map((opt) => [opt.id, opt.employeeRate]),
);

export type ReferenceId =
  | 'delemont_ju'
  | 'lausanne_vd'
  | 'yverdon_vd'
  | 'concise_vd'
  | 'geneve_ge'
  | 'la_neuveville_be'
  | 'bienne_be'
  | 'berne_be'
  | 'bale_bs'
  | 'liestal_bl'
  | 'fribourg_fr'
  | 'soleure_so'
  | 'sion_vs'
  | 'morat_fr'
  | 'saint_gall_sg'
  | 'moyenne_ch'
  | 'aarau_ag'
  | 'coire_gr'
  | 'frauenfeld_tg'
  | 'lugano_ti'
  | 'glaris_gl'
  | 'herisau_ar'
  | 'schaffhouse_sh'
  | 'lucerne_lu'
  | 'zurich_zh'
  | 'altdorf_ur'
  | 'sarnen_ow'
  | 'appenzell_ai'
  | 'stans_nw'
  | 'schwytz_sz'
  | 'zoug_zg';

export interface CommuneEntry {
  slug: string;
  name: string;
  coeff: number;
  cantonCoeff: number;
  region: string;
}

export interface TaxComparisonInput {
  communeSlug: string;
  profile: string;
  grossIncome: number;
  pilier3a?: number;
  wealth?: number;
  ageBracket?: LppAgeBracket;
  extraDeductions?: number;
  referenceId?: string;
  includeLivingCosts?: boolean;
}

export type ReferenceRole = 'canton_capital' | 'neighbor' | 'national_avg';

export interface ComparisonRow {
  id: 'ne' | ReferenceId;
  label: string;
  canton: string;
  role: 'ne_commune' | ReferenceRole;
  isSelectedNe: boolean;
  taxTotal: number;
  taxMonthly: number;
  rentMonthly: number;
  lamalMonthly: number;
  livingCostsAnnual: number;
  total: number;
  comparableTotal: number;
  totalWithLivingCosts: number;
}

export interface TaxComparisonResult {
  communeSlug: string;
  communeName: string;
  communeCoeff: number;
  cantonCoeff: number;
  profile: TaxProfile;
  grossIncome: number;
  pilier3a: number;
  wealth: number;
  ageBracket: LppAgeBracket;
  extraDeductions: number;
  referenceId: ReferenceId;
  includeLivingCosts: boolean;
  partCantonale: number;
  partCommunale: number;
  icc: number;
  ifd: number;
  total: number;
  monthlyTotal: number;
  effectiveRatePct: number;
  annualGap: number;
  tenYearGap: number;
  comparisons: ComparisonRow[];
  cantonComparisons: ComparisonRow[];
}

interface LivingCostEntry {
  id: string;
  label: string;
  canton: string;
  ofsRentMonthly2024: number;
  ofspLamalGlobalMonthly2026: number;
  ofspLamalAdultMonthly2026: number;
  ofspLamalChildMonthly2026: number;
}

interface GridPoint {
  grossIncome: number;
  references: Record<string, { icc: number; ifd: number; total: number }>;
}

interface ReferenceMeta {
  id: ReferenceId;
  label: string;
  canton: string;
  role?: ReferenceRole;
  wealthExemption: number;
  wealthRatePerMille: number;
}

const VALID_PROFILES: readonly TaxProfile[] = ['celibataire', 'marie', 'famille_2_enfants'];
export const REFERENCE_IDS: readonly ReferenceId[] = [
  'delemont_ju',
  'lausanne_vd',
  'yverdon_vd',
  'concise_vd',
  'geneve_ge',
  'la_neuveville_be',
  'bienne_be',
  'berne_be',
  'bale_bs',
  'liestal_bl',
  'fribourg_fr',
  'soleure_so',
  'sion_vs',
  'morat_fr',
  'saint_gall_sg',
  'moyenne_ch',
  'aarau_ag',
  'coire_gr',
  'frauenfeld_tg',
  'lugano_ti',
  'glaris_gl',
  'herisau_ar',
  'schaffhouse_sh',
  'lucerne_lu',
  'zurich_zh',
  'altdorf_ur',
  'sarnen_ow',
  'appenzell_ai',
  'stans_nw',
  'schwytz_sz',
  'zoug_zg',
];

const NEIGHBOR_REF_SET = new Set<ReferenceId>([
  'morat_fr',
  'la_neuveville_be',
  'concise_vd',
  'bienne_be',
  'yverdon_vd',
]);

const communesList: CommuneEntry[] = Array.isArray(communesRaw)
  ? (communesRaw as CommuneEntry[])
  : ((communesRaw as { communes?: CommuneEntry[] }).communes ?? []);
const communesBySlug = new Map<string, CommuneEntry>(communesList.map((c) => [c.slug, c]));

const livingCostsList: LivingCostEntry[] = Array.isArray(livingCostsRaw)
  ? (livingCostsRaw as LivingCostEntry[])
  : ((livingCostsRaw as { entries?: LivingCostEntry[] }).entries ?? []);
const livingCostsById = new Map<string, LivingCostEntry>(livingCostsList.map((e) => [e.id, e]));

const taxGrid = taxGridRaw as {
  meta: {
    taxYear: number;
    neCantonCoeff: number;
    pilier3aMax2026: number;
    neWealthExemption: number;
  };
  referenceMeta: Record<ReferenceId, ReferenceMeta>;
  profiles: Record<TaxProfile, { points: GridPoint[] }>;
};

// Official NE art. 40bquater LCdir 2024-2026 progressive base income scale
const NE_INCOME_BRACKETS: ReadonlyArray<{ upTo: number; rate: number }> = [
  { upTo: 7700, rate: 0 },
  { upTo: 10300, rate: 0.0198 },
  { upTo: 15500, rate: 0.0396 },
  { upTo: 20600, rate: 0.0792 },
  { upTo: 30900, rate: 0.11385 },
  { upTo: 41200, rate: 0.1188 },
  { upTo: 51500, rate: 0.12177 },
  { upTo: 61800, rate: 0.12672 },
  { upTo: 72100, rate: 0.13167 },
  { upTo: 82400, rate: 0.13662 },
  { upTo: 92700, rate: 0.14157 },
  { upTo: 103000, rate: 0.14256 },
  { upTo: 113300, rate: 0.14652 },
  { upTo: 123600, rate: 0.14949 },
  { upTo: 133900, rate: 0.15147 },
  { upTo: 144200, rate: 0.15345 },
  { upTo: 154500, rate: 0.15543 },
  { upTo: 164800, rate: 0.15642 },
  { upTo: 175100, rate: 0.15741 },
  { upTo: 185400, rate: 0.1584 },
  { upTo: 206000, rate: 0.16038 },
  { upTo: 309000, rate: 0.13365 },
  { upTo: Number.POSITIVE_INFINITY, rate: 0.13365 },
];

// Official IFD 2026 (RS 642.119.2, art. 36 al. 1 LIFD — single)
const IFD_SINGLE: ReadonlyArray<{ upTo: number; base: number; rate: number }> = [
  { upTo: 15200, base: 0, rate: 0 },
  { upTo: 33200, base: 0, rate: 0.0077 },
  { upTo: 43500, base: 138.6, rate: 0.0088 },
  { upTo: 58000, base: 229.2, rate: 0.0264 },
  { upTo: 76200, base: 612.0, rate: 0.0297 },
  { upTo: 82100, base: 1152.5, rate: 0.0594 },
  { upTo: 108900, base: 1502.95, rate: 0.066 },
  { upTo: 141500, base: 3271.75, rate: 0.088 },
  { upTo: 185100, base: 6140.55, rate: 0.11 },
  { upTo: 796000, base: 10936.55, rate: 0.132 },
];

// Official IFD 2026 (RS 642.119.2, art. 36 al. 2 & 2bis LIFD — married / families)
const IFD_MARRIED: ReadonlyArray<{ upTo: number; base: number; rate: number }> = [
  { upTo: 29700, base: 0, rate: 0 },
  { upTo: 53400, base: 0, rate: 0.01 },
  { upTo: 61300, base: 237.0, rate: 0.02 },
  { upTo: 79100, base: 395.0, rate: 0.03 },
  { upTo: 94900, base: 929.0, rate: 0.04 },
  { upTo: 108700, base: 1561.0, rate: 0.05 },
  { upTo: 120600, base: 2251.0, rate: 0.06 },
  { upTo: 130500, base: 2965.0, rate: 0.07 },
  { upTo: 138400, base: 3658.0, rate: 0.08 },
  { upTo: 144300, base: 4290.0, rate: 0.09 },
  { upTo: 148300, base: 4821.0, rate: 0.1 },
  { upTo: 150400, base: 5221.0, rate: 0.11 },
  { upTo: 152400, base: 5452.0, rate: 0.12 },
  { upTo: 937900, base: 5692.0, rate: 0.13 },
];

function computeNeBaseIncomeTax(taxable: number): number {
  if (taxable <= 0) return 0;
  let prev = 0;
  let tax = 0;
  for (const bracket of NE_INCOME_BRACKETS) {
    if (taxable <= bracket.upTo) {
      return tax + (taxable - prev) * bracket.rate;
    }
    tax += (bracket.upTo - prev) * bracket.rate;
    prev = bracket.upTo;
  }
  return tax;
}

function computeNeBaseWealthTax(wealth: number, isMarried: boolean): number {
  const exemption = taxGrid.meta.neWealthExemption;
  if (wealth <= exemption) return 0;

  const evalSingleScale = (w: number): number => {
    if (w <= exemption) return 0;
    if (w <= 200000) return (w - exemption) * 0.003;
    if (w <= 350000) return 450 + (w - 200000) * 0.004;
    if (w <= 500000) return 1050 + (w - 350000) * 0.005;
    return w * 0.0036;
  };

  if (!isMarried) return evalSingleScale(wealth);
  // Continuous 52% splitting above the 50,000 CHF exemption, capped by the single scale
  // so the flat 0.36% upper tier never produces a marriage penalty above ~800k CHF.
  const singleTax = evalSingleScale(wealth);
  const splitTax = evalSingleScale(exemption + (wealth - exemption) * 0.52) / 0.52;
  return Math.min(singleTax, splitTax);
}

function computeIfd2026(taxable: number, isMarried: boolean, children: number): number {
  if (taxable <= 0) return 0;
  const table = isMarried ? IFD_MARRIED : IFD_SINGLE;
  let raw = 0;
  for (let i = 0; i < table.length; i++) {
    const cur = table[i];
    const prevUpTo = i === 0 ? 0 : table[i - 1].upTo;
    if (taxable <= cur.upTo || i === table.length - 1) {
      raw = cur.base + Math.max(0, taxable - prevUpTo) * cur.rate;
      break;
    }
  }
  return Math.max(0, raw - children * 263);
}

function computeLivingCostsBreakdown(
  id: string,
  profile: TaxProfile,
): { rentMonthly: number; lamalMonthly: number; annual: number } {
  const entry = livingCostsById.get(id);
  if (!entry) return { rentMonthly: 0, lamalMonthly: 0, annual: 0 };
  const lamalRaw =
    profile === 'celibataire'
      ? entry.ofspLamalAdultMonthly2026
      : profile === 'marie'
        ? 2 * entry.ofspLamalAdultMonthly2026
        : 2 * entry.ofspLamalAdultMonthly2026 + 2 * entry.ofspLamalChildMonthly2026;
  return {
    rentMonthly: Math.round(entry.ofsRentMonthly2024),
    lamalMonthly: Math.round(lamalRaw),
    annual: Math.round(12 * (entry.ofsRentMonthly2024 + lamalRaw)),
  };
}

function interpolateReference(
  points: GridPoint[],
  effectiveGross: number,
  refId: ReferenceId,
): { icc: number; ifd: number } {
  const firstPt = points[0];
  if (effectiveGross <= firstPt.grossIncome) {
    // Smooth proportional ramp toward zero below the 40k grid anchor when large deductions apply
    const scale = Math.max(0, (effectiveGross - 12000) / (firstPt.grossIncome - 12000));
    const firstRef = firstPt.references[refId];
    return {
      icc: firstRef.icc * scale,
      ifd: firstRef.ifd * scale,
    };
  }

  const lastIdx = points.length - 1;
  const lastPt = points[lastIdx];
  if (effectiveGross >= lastPt.grossIncome) {
    if (effectiveGross === lastPt.grossIncome || lastIdx < 1) {
      const ref = lastPt.references[refId];
      return { icc: ref.icc, ifd: ref.ifd };
    }
    const prevPt = points[lastIdx - 1];
    const span = lastPt.grossIncome - prevPt.grossIncome;
    const prevRef = prevPt.references[refId];
    const lastRef = lastPt.references[refId];
    const iccSlope = (lastRef.icc - prevRef.icc) / span;
    const ifdSlope = (lastRef.ifd - prevRef.ifd) / span;
    const extra = Math.min(30000, effectiveGross - lastPt.grossIncome);
    return {
      icc: lastRef.icc + extra * iccSlope,
      ifd: lastRef.ifd + extra * ifdSlope,
    };
  }

  for (let i = 1; i < points.length; i++) {
    if (effectiveGross <= points[i].grossIncome) {
      const lo = points[i - 1];
      const hi = points[i];
      const t = (effectiveGross - lo.grossIncome) / (hi.grossIncome - lo.grossIncome);
      const loRef = lo.references[refId];
      const hiRef = hi.references[refId];
      return {
        icc: loRef.icc + t * (hiRef.icc - loRef.icc),
        ifd: loRef.ifd + t * (hiRef.ifd - loRef.ifd),
      };
    }
  }
  const last = lastPt.references[refId];
  return { icc: last.icc, ifd: last.ifd };
}

export function calculateTaxComparison(input: TaxComparisonInput): TaxComparisonResult {
  const fallbackCommune = communesBySlug.get('neuchatel') ?? communesList[0];
  const commune =
    typeof input.communeSlug === 'string' && communesBySlug.has(input.communeSlug)
      ? (communesBySlug.get(input.communeSlug) as CommuneEntry)
      : fallbackCommune;

  const profile: TaxProfile = VALID_PROFILES.includes(input.profile as TaxProfile)
    ? (input.profile as TaxProfile)
    : 'celibataire';

  const rawGross = Number(input.grossIncome);
  const grossIncome = Number.isFinite(rawGross)
    ? Math.min(250000, Math.max(50000, rawGross))
    : 100000;

  const pilier3aMax = taxGrid.meta.pilier3aMax2026;
  const raw3a = input.pilier3a === undefined ? 0 : Number(input.pilier3a);
  const pilier3a = Number.isFinite(raw3a)
    ? Math.min(pilier3aMax, Math.max(0, raw3a))
    : 0;

  const rawWealth = input.wealth === undefined ? 0 : Number(input.wealth);
  const wealth = Number.isFinite(rawWealth) ? Math.max(0, rawWealth) : 0;

  const ageBracket: LppAgeBracket =
    typeof input.ageBracket === 'string' && LPP_RATE_BY_BRACKET.has(input.ageBracket as LppAgeBracket)
      ? (input.ageBracket as LppAgeBracket)
      : DEFAULT_LPP_AGE_BRACKET;
  const lppRate = LPP_RATE_BY_BRACKET.get(ageBracket) ?? 0.0725;

  const rawExtraDed = input.extraDeductions === undefined ? 0 : Number(input.extraDeductions);
  const extraDeductions = Number.isFinite(rawExtraDed)
    ? Math.min(150000, Math.max(0, rawExtraDed))
    : 0;

  const referenceId: ReferenceId = REFERENCE_IDS.includes(input.referenceId as ReferenceId)
    ? (input.referenceId as ReferenceId)
    : 'zurich_zh';

  const includeLivingCosts = Boolean(input.includeLivingCosts);

  // Statutory NE 2026 income & wealth calculation
  const avsAc = grossIncome * 0.053 + Math.min(grossIncome, 148200) * 0.011;
  const coordinatedSalary = Math.max(0, grossIncome - 26460);
  const lppBaseline = coordinatedSalary * 0.0725;
  const lpp = coordinatedSalary * lppRate;
  const lppDelta = lpp - lppBaseline;
  const netSalary = grossIncome - avsAc - lpp;

  const isMarried = profile !== 'celibataire';
  const children = profile === 'famille_2_enfants' ? 2 : 0;

  const proPct = Math.min(4000, Math.max(2000, netSalary * 0.03));
  const transportMeals = 2600;

  const neInsurance = (isMarried ? 4900 : 2500) + children * 800;
  const neChildDed = children * 6700;
  const neTaxableIncome = Math.max(
    0,
    netSalary - proPct - transportMeals - neInsurance - neChildDed - pilier3a - extraDeductions,
  );

  const neBaseIncome = isMarried
    ? computeNeBaseIncomeTax(neTaxableIncome * 0.52) / 0.52
    : computeNeBaseIncomeTax(neTaxableIncome);

  const neBaseWealth = computeNeBaseWealthTax(wealth, isMarried);
  const neTotalBase = neBaseIncome + neBaseWealth;

  const partCantonale = Math.round(neTotalBase * (commune.cantonCoeff / 100));
  const partCommunale = Math.round(neTotalBase * (commune.coeff / 100));
  const icc = partCantonale + partCommunale;

  const ifdInsurance = (isMarried ? 3700 : 1800) + children * 700;
  const ifdMarriedDed = isMarried ? 2800 : 0;
  const ifdChildDed = children * 6800;
  const ifdTaxableIncome = Math.max(
    0,
    netSalary - proPct - transportMeals - ifdInsurance - ifdMarriedDed - ifdChildDed - pilier3a - extraDeductions,
  );
  const ifd = Math.round(computeIfd2026(ifdTaxableIncome, isMarried, children));
  const total = icc + ifd;

  const monthlyTotal = Math.round(total / 12);
  const effectiveRatePct = Number(((total / grossIncome) * 100).toFixed(2));

  // Build comparison rows (NE + 31 calibrated references = 32 locations)
  const neLiving = computeLivingCostsBreakdown('ne', profile);
  const neLivingCosts = neLiving.annual;
  const neComparable = total + (includeLivingCosts ? neLivingCosts : 0);

  const rows: ComparisonRow[] = [
    {
      id: 'ne',
      label: commune.name,
      canton: 'NE',
      role: 'ne_commune',
      isSelectedNe: true,
      taxTotal: total,
      taxMonthly: monthlyTotal,
      rentMonthly: neLiving.rentMonthly,
      lamalMonthly: neLiving.lamalMonthly,
      livingCostsAnnual: neLivingCosts,
      total,
      comparableTotal: neComparable,
      totalWithLivingCosts: neComparable,
    },
  ];

  const profilePoints = taxGrid.profiles[profile].points;
  const effectiveGrossForRefs = Math.max(0, grossIncome - pilier3a - extraDeductions - lppDelta);

  for (const refId of REFERENCE_IDS) {
    const meta = taxGrid.referenceMeta[refId];
    const interp = interpolateReference(profilePoints, effectiveGrossForRefs, refId);
    const refWealthSurcharge =
      wealth > meta.wealthExemption
        ? (wealth - meta.wealthExemption) *
          (meta.wealthRatePerMille / 1000) *
          (isMarried ? 0.9 : 1)
        : 0;
    const refTaxTotal = Math.round(interp.icc + refWealthSurcharge) + Math.round(interp.ifd);
    const refLiving = computeLivingCostsBreakdown(refId, profile);
    const refLivingCosts = refLiving.annual;
    const refComparable = refTaxTotal + (includeLivingCosts ? refLivingCosts : 0);
    const role: ReferenceRole =
      meta.role ??
      (refId === 'moyenne_ch' ? 'national_avg' : NEIGHBOR_REF_SET.has(refId) ? 'neighbor' : 'canton_capital');

    rows.push({
      id: refId,
      label: meta.label,
      canton: meta.canton,
      role,
      isSelectedNe: false,
      taxTotal: refTaxTotal,
      taxMonthly: Math.round(refTaxTotal / 12),
      rentMonthly: refLiving.rentMonthly,
      lamalMonthly: refLiving.lamalMonthly,
      livingCostsAnnual: refLivingCosts,
      total: refTaxTotal,
      comparableTotal: refComparable,
      totalWithLivingCosts: refComparable,
    });
  }

  // Sort ascending: #1 = lowest cost at top -> #N = highest cost at bottom
  rows.sort((a, b) => {
    if (a.comparableTotal !== b.comparableTotal) return a.comparableTotal - b.comparableTotal;
    if (a.taxTotal !== b.taxTotal) return a.taxTotal - b.taxTotal;
    return a.isSelectedNe ? 1 : -1;
  });

  // Exact 26 cantons (your NE commune + the 25 other cantonal capitals)
  const cantonComparisons = rows.filter((r) => r.isSelectedNe || r.role === 'canton_capital');

  const selectedRefRow = rows.find((r) => r.id === referenceId) ?? rows[rows.length - 1];
  const annualGap = neComparable - selectedRefRow.comparableTotal;
  const tenYearGap = annualGap * 10;

  return {
    communeSlug: commune.slug,
    communeName: commune.name,
    communeCoeff: commune.coeff,
    cantonCoeff: commune.cantonCoeff,
    profile,
    grossIncome,
    pilier3a,
    wealth,
    ageBracket,
    extraDeductions,
    referenceId,
    includeLivingCosts,
    partCantonale,
    partCommunale,
    icc,
    ifd,
    total,
    monthlyTotal,
    effectiveRatePct,
    annualGap,
    tenYearGap,
    comparisons: rows,
    cantonComparisons,
  };
}
