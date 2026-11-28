import budgetRaw from '../data/budget-mch2.json';

export interface ReceiptInput {
  partCantonale: number;
  partCommunale: number;
  ifd: number;
}

export interface ReceiptLine {
  code: string;
  label: string;
  sharePct: number;
  amountCHF: number;
}

export interface FinancialResultNote {
  grossRevenuesMCHF: number;
  grossChargesMCHF: number;
  netResultMCHF: number;
  explanation: string;
}

export interface ReceiptResult {
  partCantonale: number;
  partCommunale: number;
  ifd: number;
  total: number;
  cantonLines: ReceiptLine[];
  vintage: string;
  sourceLabel: string;
  sourceUrl: string;
  financialResultNote: FinancialResultNote;
}

interface BudgetCategory {
  code: string;
  label: string;
  netChargesMCHF: number;
  sharePct: number;
}

const budget = budgetRaw as {
  vintage: string;
  sourceLabel: string;
  sourceUrl: string;
  totalNetChargesMCHF: number;
  categories: BudgetCategory[];
  financialResultNote: FinancialResultNote;
};

function sanitizeCHF(value: number): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.max(0, Math.round(num));
}

export function calculateReceipt(input: ReceiptInput): ReceiptResult {
  const partCantonale = sanitizeCHF(input.partCantonale);
  const partCommunale = sanitizeCHF(input.partCommunale);
  const ifd = sanitizeCHF(input.ifd);
  const total = partCantonale + partCommunale + ifd;

  const categories = budget.categories;
  const totalWeight = categories.reduce((acc, c) => acc + c.sharePct, 0);

  // Hare-Niemeyer (Largest Remainder) exact integer allocation
  const quotas = categories.map((cat, idx) => {
    const exact = totalWeight > 0 ? (partCantonale * cat.sharePct) / totalWeight : 0;
    const floorVal = Math.floor(exact);
    return {
      idx,
      cat,
      floorVal,
      remainder: exact - floorVal,
    };
  });

  const allocatedFloorSum = quotas.reduce((acc, q) => acc + q.floorVal, 0);
  const leftover = partCantonale - allocatedFloorSum;

  const ranked = [...quotas].sort((a, b) => {
    if (b.remainder !== a.remainder) return b.remainder - a.remainder;
    if (b.cat.sharePct !== a.cat.sharePct) return b.cat.sharePct - a.cat.sharePct;
    return a.idx - b.idx;
  });

  const amounts = quotas.map((q) => q.floorVal);
  for (let i = 0; i < leftover; i++) {
    amounts[ranked[i].idx] += 1;
  }

  const cantonLines: ReceiptLine[] = categories.map((cat, idx) => ({
    code: cat.code,
    label: cat.label,
    sharePct: cat.sharePct,
    amountCHF: amounts[idx],
  }));

  return {
    partCantonale,
    partCommunale,
    ifd,
    total,
    cantonLines,
    vintage: budget.vintage,
    sourceLabel: budget.sourceLabel,
    sourceUrl: budget.sourceUrl,
    financialResultNote: budget.financialResultNote,
  };
}
