import equivalentsRaw from '../data/equivalents.json';

export type EquivalentCategory = 'plaisir_choc' | 'budget_suisse';

export interface EquivalentItem {
  id: string;
  category: EquivalentCategory;
  emoji: string;
  unitPriceCHF: number;
  labelSingular: string;
  labelPlural: string;
}

export interface PickEquivalentsInput {
  amountCHF: number;
  excludePlaisirId?: string;
  excludeBudgetId?: string;
  rotationStep?: number;
}

export interface EquivalentMatch {
  item: EquivalentItem;
  count: number;
  totalCHF: number;
  textOnlyLabel: string;
  formattedLabel: string;
}

export interface PickEquivalentsResult {
  amountCHF: number;
  plaisir: EquivalentMatch;
  budget: EquivalentMatch;
}

const itemsList: EquivalentItem[] = Array.isArray(equivalentsRaw)
  ? (equivalentsRaw as EquivalentItem[])
  : ((equivalentsRaw as { items?: EquivalentItem[] }).items ?? []);

const plaisirItems = itemsList
  .filter((i) => i.category === 'plaisir_choc')
  .sort((a, b) => a.unitPriceCHF - b.unitPriceCHF);

const budgetItems = itemsList
  .filter((i) => i.category === 'budget_suisse')
  .sort((a, b) => a.unitPriceCHF - b.unitPriceCHF);

function selectBestItem(
  pool: EquivalentItem[],
  safeAmount: number,
  excludeId?: string,
  rotationStep?: number,
): EquivalentItem {
  // Rank pool by natural readability for the given CHF amount (sweet spot ~ 1..20 units)
  const ranked = [...pool].sort((a, b) => {
    const score = (item: EquivalentItem): number => {
      if (safeAmount <= 0) return item.unitPriceCHF;
      const ratio = safeAmount / item.unitPriceCHF;
      if (ratio >= 1 && ratio <= 25) return Math.abs(Math.log2(ratio / 3.5));
      if (ratio > 25) return 10 + Math.log2(ratio / 25);
      return 20 + Math.log2(1 / Math.max(ratio, 0.001));
    };
    return score(a) - score(b);
  });

  const maxUnitPrice = Math.max(safeAmount * 1.5, 100);
  const calibrated =
    safeAmount <= 0
      ? ranked
      : ranked.filter((item) => item.unitPriceCHF <= maxUnitPrice);

  // Prefer items that don't produce huge counts (> 60) when cycling through many options
  const readable =
    safeAmount <= 0
      ? calibrated
      : calibrated.filter((item) => safeAmount / item.unitPriceCHF <= 60);

  const candidates =
    readable.length >= 3
      ? readable
      : calibrated.length >= 2
        ? calibrated
        : pool.slice(0, Math.min(2, pool.length));

  if (typeof rotationStep === 'number' && Number.isFinite(rotationStep) && rotationStep > 0) {
    const idx = Math.floor(rotationStep) % candidates.length;
    const candidate = candidates[idx];
    if (excludeId && candidate.id === excludeId && candidates.length > 1) {
      return candidates[(idx + 1) % candidates.length];
    }
    return candidate;
  }

  if (excludeId) {
    const excludedIdx = candidates.findIndex((item) => item.id === excludeId);
    if (excludedIdx !== -1 && candidates.length > 1) {
      return candidates[(excludedIdx + 1) % candidates.length];
    }
  }

  return candidates[0];
}

function buildMatch(item: EquivalentItem, safeAmount: number): EquivalentMatch {
  const emojiPrefix = item.emoji ? `${item.emoji} ` : '';
  if (safeAmount <= 0) {
    const textOnlyLabel = `0 ${item.labelPlural}`;
    return {
      item,
      count: 0,
      totalCHF: 0,
      textOnlyLabel,
      formattedLabel: `${emojiPrefix}${textOnlyLabel}`,
    };
  }
  const count = Math.max(1, Math.round(safeAmount / item.unitPriceCHF));
  const totalCHF = count * item.unitPriceCHF;
  const label = count === 1 ? item.labelSingular : item.labelPlural;
  const textOnlyLabel = `${count} ${label}`;
  return {
    item,
    count,
    totalCHF,
    textOnlyLabel,
    formattedLabel: `${emojiPrefix}${textOnlyLabel}`,
  };
}

export function pickEquivalents(input: PickEquivalentsInput): PickEquivalentsResult {
  const raw = Number(input.amountCHF);
  const safeAmount = Number.isFinite(raw) ? Math.max(0, raw) : 0;

  const plaisirItem = selectBestItem(plaisirItems, safeAmount, input.excludePlaisirId, input.rotationStep);
  const budgetItem = selectBestItem(budgetItems, safeAmount, input.excludeBudgetId, input.rotationStep);

  return {
    amountCHF: safeAmount,
    plaisir: buildMatch(plaisirItem, safeAmount),
    budget: buildMatch(budgetItem, safeAmount),
  };
}
