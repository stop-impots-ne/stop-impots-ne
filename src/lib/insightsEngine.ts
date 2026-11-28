import type { TaxComparisonResult } from './taxEngine';

export interface TaxCutPreset {
  pct: number;
  shortLabel: string;
  subtitle: string;
  contextNote: string;
}

export const TAX_CUT_PRESETS: readonly TaxCutPreset[] = [
  {
    pct: 10,
    shortLabel: '−10 %',
    subtitle: 'Initiative NE',
    contextNote:
      "Correspond à l'ordre de grandeur de l'initiative cantonale « Moins d'impôts dans le Canton de Neuchâtel » (−10 % sur le barème cantonal d'ici 2030).",
  },
  {
    pct: 12,
    shortLabel: '−12 %',
    subtitle: 'Modèle Vaud',
    contextNote:
      "Correspond à l'ampleur de la baisse linéaire de 12 % acceptée en votation populaire par les citoyens vaudois en septembre 2026.",
  },
  {
    pct: 15,
    shortLabel: '−15 %',
    subtitle: 'Cap Romandie',
    contextNote:
      'Rapproche sensiblement les communes neuchâteloises de la moyenne des chefs-lieux romands et bernois voisins.',
  },
  {
    pct: 20,
    shortLabel: '−20 %',
    subtitle: 'Choc d’attractivité',
    contextNote:
      'Repositionne Neuchâtel au cœur du peloton suisse (proche de Fribourg et de la moyenne nationale) pour retenir familles et actifs qualifiés.',
  },
];

export interface TaxCutSimulationResult {
  cutPct: number;
  currentTotal: number;
  newPartCantonale: number;
  newPartCommunale: number;
  newIcc: number;
  ifd: number;
  newTotal: number;
  annualSavings: number;
  monthlySavings: number;
  tenYearSavings: number;
  currentRank: number;
  newRank: number;
  totalLocations: number;
  overtakenCities: string[];
}

/**
 * Simulates a percentage cut on the Neuchâtel LCdir base tax scale
 * (reducing cantonal & communal ICC proportionally while federal IFD stays unchanged).
 */
export function simulateNeTaxCut(
  taxResult: TaxComparisonResult,
  cutPct: number,
): TaxCutSimulationResult {
  const safePct = Math.min(50, Math.max(0, cutPct));
  const factor = 1 - safePct / 100;

  const newPartCantonale = Math.round(taxResult.partCantonale * factor);
  const newPartCommunale = Math.round(taxResult.partCommunale * factor);
  const newIcc = newPartCantonale + newPartCommunale;
  const newTotal = newIcc + taxResult.ifd;

  const annualSavings = Math.max(0, taxResult.total - newTotal);
  const monthlySavings = Math.round(annualSavings / 12);
  const tenYearSavings = annualSavings * 10;

  const rows = taxResult.cantonComparisons;
  const totalLocations = rows.length;
  const currentNeIdx = rows.findIndex((r) => r.isSelectedNe);
  const currentRank = currentNeIdx >= 0 ? currentNeIdx + 1 : totalLocations;

  const neRow = rows.find((r) => r.isSelectedNe);
  const neLiving = neRow ? neRow.livingCostsAnnual : 0;
  const newNeComparable = newTotal + (taxResult.includeLivingCosts ? neLiving : 0);

  // Recompute simulated ranking among the 26 Swiss cantons
  const otherRows = rows.filter((r) => !r.isSelectedNe);
  let betterCount = 0;
  const overtakenCities: string[] = [];

  for (const r of otherRows) {
    if (r.comparableTotal < newNeComparable) {
      betterCount += 1;
    } else if (neRow && r.comparableTotal < neRow.comparableTotal && r.comparableTotal >= newNeComparable) {
      overtakenCities.push(r.label.replace(/\s*\([A-Z]{2}\)\s*$/, ''));
    }
  }

  const newRank = betterCount + 1;

  return {
    cutPct: safePct,
    currentTotal: taxResult.total,
    newPartCantonale,
    newPartCommunale,
    newIcc,
    ifd: taxResult.ifd,
    newTotal,
    annualSavings,
    monthlySavings,
    tenYearSavings,
    currentRank,
    newRank,
    totalLocations,
    overtakenCities,
  };
}

const MONTH_LENGTHS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31] as const;
const MONTH_NAMES_FR = [
  'janvier',
  'février',
  'mars',
  'avril',
  'mai',
  'juin',
  'juillet',
  'août',
  'septembre',
  'octobre',
  'novembre',
  'décembre',
] as const;

export function dayOfYearToFrenchDate(dayOfYear: number): string {
  const clamped = Math.min(365, Math.max(1, Math.round(dayOfYear)));
  let rem = clamped;
  for (let m = 0; m < MONTH_LENGTHS.length; m++) {
    if (rem <= MONTH_LENGTHS[m]) {
      const dayLabel = rem === 1 ? '1er' : String(rem);
      return `${dayLabel} ${MONTH_NAMES_FR[m]}`;
    }
    rem -= MONTH_LENGTHS[m];
  }
  return '31 décembre';
}

export interface SalarySlot {
  id: string;
  shortLabel: string;
  isThirteenth: boolean;
  absorbedRatio: number; // 0..1
}

export interface TaxFreedomResult {
  neDays: number;
  neDateLabel: string;
  neYearPct: number;
  refDays: number;
  refDateLabel: string;
  refYearPct: number;
  extraDaysVsRef: number;
  neSalaries13: number;
  refSalaries13: number;
  salarySlots: SalarySlot[];
}

const SALARY_SLOT_DEFS: ReadonlyArray<{ id: string; shortLabel: string; isThirteenth: boolean }> = [
  { id: '13e', shortLabel: '13e salaire', isThirteenth: true },
  { id: 'm1', shortLabel: 'Janv.', isThirteenth: false },
  { id: 'm2', shortLabel: 'Févr.', isThirteenth: false },
  { id: 'm3', shortLabel: 'Mars', isThirteenth: false },
  { id: 'm4', shortLabel: 'Avr.', isThirteenth: false },
  { id: 'm5', shortLabel: 'Mai', isThirteenth: false },
  { id: 'm6', shortLabel: 'Juin', isThirteenth: false },
  { id: 'm7', shortLabel: 'Juil.', isThirteenth: false },
  { id: 'm8', shortLabel: 'Août', isThirteenth: false },
  { id: 'm9', shortLabel: 'Sept.', isThirteenth: false },
  { id: 'm10', shortLabel: 'Oct.', isThirteenth: false },
  { id: 'm11', shortLabel: 'Nov.', isThirteenth: false },
  { id: 'm12', shortLabel: 'Déc.', isThirteenth: false },
];

/**
 * Computes personalized Tax Freedom Day (from Jan 1) and 13-month paycheck absorption.
 */
export function calculateTaxFreedom(taxResult: TaxComparisonResult): TaxFreedomResult {
  const gross = Math.max(1, taxResult.grossIncome);
  const refRow = taxResult.comparisons.find((r) => r.id === taxResult.referenceId);
  const refTax = refRow ? refRow.taxTotal : taxResult.total;

  const neRatio = Math.min(1, Math.max(0, taxResult.total / gross));
  const refRatio = Math.min(1, Math.max(0, refTax / gross));

  const neDays = Math.max(1, Math.round(neRatio * 365));
  const refDays = Math.max(1, Math.round(refRatio * 365));

  const neSalariesExact = neRatio * 13;
  const refSalariesExact = refRatio * 13;

  const salarySlots: SalarySlot[] = SALARY_SLOT_DEFS.map((slot, index) => {
    const remaining = neSalariesExact - index;
    const absorbedRatio = Math.min(1, Math.max(0, remaining));
    return {
      id: slot.id,
      shortLabel: slot.shortLabel,
      isThirteenth: slot.isThirteenth,
      absorbedRatio,
    };
  });

  return {
    neDays,
    neDateLabel: dayOfYearToFrenchDate(neDays),
    neYearPct: Number((neRatio * 100).toFixed(1)),
    refDays,
    refDateLabel: dayOfYearToFrenchDate(refDays),
    refYearPct: Number((refRatio * 100).toFixed(1)),
    extraDaysVsRef: neDays - refDays,
    neSalaries13: Number(neSalariesExact.toFixed(1)),
    refSalaries13: Number(refSalariesExact.toFixed(1)),
    salarySlots,
  };
}

export type CompoundPresetId = 'epargne_0' | 'prudent_5' | 'sp500_10';

export interface CompoundPreset {
  id: CompoundPresetId;
  ratePct: number;
  shortLabel: string;
  title: string;
  contextNote: string;
}

export const COMPOUND_PRESETS: readonly CompoundPreset[] = [
  {
    id: 'epargne_0',
    ratePct: 0,
    shortLabel: '0 % / an',
    title: 'Compte courant (sans intérêt)',
    contextNote:
      "Cumul nominal brut de l'écart annuel d'impôts sur 20 ans, sans aucun rendement financier (0 %).",
  },
  {
    id: 'prudent_5',
    ratePct: 5,
    shortLabel: '5 % / an',
    title: '3e pilier investi (actions/oblig.)',
    contextNote:
      "Hypothèse long terme en CHF d'un portefeuille de prévoyance diversifié à dominante actions (rendement historique indicatif, non garanti).",
  },
  {
    id: 'sp500_10',
    ratePct: 10,
    shortLabel: '10 % / an',
    title: 'S&P 500 (bourse US historique)',
    contextNote:
      'Moyenne historique nominale du S&P 500 en USD sur longue période (~10 %/an dividendes réinvestis ; exposée à la volatilité boursière et au taux de change USD/CHF).',
  },
];

export interface CompoundMilestone {
  years: number;
  principalCHF: number;
  gainsCHF: number;
  totalCHF: number;
}

export interface CompoundProjectionResult {
  annualContributionCHF: number;
  ratePct: number;
  basisMode: 'surcout_lieu' | 'baisse_12pct';
  principal20y: number;
  gains20y: number;
  total20y: number;
  equity200kPct: number;
  milestones: CompoundMilestone[];
}

const MILESTONE_YEARS = [5, 10, 15, 20] as const;

function computeAnnuityTotal(annualContribution: number, ratePct: number, years: number): number {
  if (annualContribution <= 0 || years <= 0) return 0;
  if (ratePct <= 0) return Math.round(annualContribution * years);
  const r = ratePct / 100;
  return Math.round(annualContribution * ((Math.pow(1 + r, years) - 1) / r));
}

/**
 * Computes 20-year compound opportunity cost (5, 10, 15, 20y milestones)
 * on the annual tax gap vs the selected reference city (or a -12% NE tax cut if gap <= 0).
 */
export function calculateCompoundProjection(
  taxResult: TaxComparisonResult,
  ratePct: number,
): CompoundProjectionResult {
  const hasPositiveGap = taxResult.annualGap > 0;
  const fallbackCut = simulateNeTaxCut(taxResult, 12);
  const annualContributionCHF = hasPositiveGap
    ? Math.round(taxResult.annualGap)
    : Math.max(0, fallbackCut.annualSavings);
  const basisMode: 'surcout_lieu' | 'baisse_12pct' = hasPositiveGap ? 'surcout_lieu' : 'baisse_12pct';

  const milestones: CompoundMilestone[] = MILESTONE_YEARS.map((years) => {
    const principalCHF = Math.round(annualContributionCHF * years);
    const totalCHF = computeAnnuityTotal(annualContributionCHF, ratePct, years);
    const gainsCHF = Math.max(0, totalCHF - principalCHF);
    return {
      years,
      principalCHF,
      gainsCHF,
      totalCHF,
    };
  });

  const last = milestones[milestones.length - 1];
  const equity200kPct = Math.max(0, Math.round((last.totalCHF / 200000) * 100));

  return {
    annualContributionCHF,
    ratePct,
    basisMode,
    principal20y: last.principalCHF,
    gains20y: last.gainsCHF,
    total20y: last.totalCHF,
    equity200kPct,
    milestones,
  };
}
