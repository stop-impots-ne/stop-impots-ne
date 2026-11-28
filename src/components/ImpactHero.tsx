import taxGridRaw from '../data/tax-grid-2026.json';
import type { PickEquivalentsResult } from '../lib/equivalentsEngine';
import type { ReferenceId, TaxComparisonResult } from '../lib/taxEngine';

interface ImpactHeroProps {
  taxResult: TaxComparisonResult;
  referenceId: ReferenceId;
  onReferenceChange: (id: ReferenceId) => void;
  equivalents: PickEquivalentsResult;
  onRotateEquivalents: () => void;
  onOpenShare: () => void;
  formatCHF: (value: number) => string;
  formatPct: (value: number) => string;
}

const REFERENCE_META = taxGridRaw.referenceMeta as Record<
  ReferenceId,
  { id: string; label: string; canton: string }
>;

const NEIGHBOR_OPTIONS: ReferenceId[] = [
  'morat_fr',
  'la_neuveville_be',
  'concise_vd',
  'bienne_be',
  'yverdon_vd',
  'delemont_ju',
];

const CANTON_AND_BENCHMARK_OPTIONS: ReferenceId[] = [
  'moyenne_ch',
  'fribourg_fr',
  'berne_be',
  'lausanne_vd',
  'geneve_ge',
  'sion_vs',
  'soleure_so',
  'bale_bs',
  'liestal_bl',
  'aarau_ag',
  'zurich_zh',
  'lucerne_lu',
  'lugano_ti',
  'saint_gall_sg',
  'coire_gr',
  'frauenfeld_tg',
  'schaffhouse_sh',
  'glaris_gl',
  'herisau_ar',
  'appenzell_ai',
  'altdorf_ur',
  'sarnen_ow',
  'stans_nw',
  'schwytz_sz',
  'zoug_zg',
];

export default function ImpactHero({
  taxResult,
  referenceId,
  onReferenceChange,
  equivalents,
  onRotateEquivalents,
  onOpenShare,
  formatCHF,
  formatPct,
}: ImpactHeroProps) {
  const selectedRefLabel = REFERENCE_META[referenceId]?.label ?? 'Morat / Murten (FR)';
  const gap = taxResult.annualGap;
  const tenYearGap = taxResult.tenYearGap;
  const gapScopeNote = taxResult.includeLivingCosts ? ' (loyer & LAMal inclus)' : '';

  return (
    <section
      aria-label="Résultat fiscal estimé"
      className="min-w-0 space-y-3 rounded-xl border border-ne-border bg-ne-surface p-4 sm:p-5"
    >
      {/* Estimated annual tax burden */}
      <div className="flex flex-col gap-2.5 border-b border-ne-border pb-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="horology-label">
            Impôt annuel estimé · <span className="text-ne-text">{taxResult.communeName}</span>
          </p>
          <p className="mt-1 font-mono text-3xl font-bold tracking-tight text-ne-red tabular-nums sm:text-4xl">
            {formatCHF(taxResult.total)}
          </p>
          <p className="mt-0.5 text-xs text-ne-muted tabular-nums">
            <span className="font-semibold text-ne-text">{formatPct(taxResult.effectiveRatePct)}</span> du salaire brut ·{' '}
            <span className="font-mono font-semibold text-ne-text whitespace-nowrap">
              {formatCHF(taxResult.monthlyTotal)} / mois
            </span>
          </p>
        </div>

        <div className="w-full shrink-0 sm:w-56">
          <label htmlFor="benchmark-select" className="horology-label block whitespace-nowrap">
            Ville de comparaison
          </label>
          <select
            id="benchmark-select"
            aria-label="Comparer avec"
            value={referenceId}
            onChange={(e) => onReferenceChange(e.target.value as ReferenceId)}
            className="mt-1 h-9 w-full min-w-0 truncate rounded-lg border border-ne-border bg-ne-bg px-2.5 text-xs font-medium text-ne-text focus:border-ne-flag-green focus:outline-none"
          >
            <optgroup label="📍 Communes voisines (< 25 min)">
              {NEIGHBOR_OPTIONS.map((id) => (
                <option key={id} value={id}>
                  {REFERENCE_META[id]?.label ?? id}
                </option>
              ))}
            </optgroup>
            <optgroup label="🏔️ Chefs-lieux cantonaux & Suisse">
              {CANTON_AND_BENCHMARK_OPTIONS.map((id) => (
                <option key={id} value={id}>
                  {REFERENCE_META[id]?.label ?? id}
                </option>
              ))}
            </optgroup>
          </select>
        </div>
      </div>

      {/* Annual tax gap & 10-year projection */}
      <div className="rounded-lg border border-ne-border bg-ne-bg/70 p-3">
        {gap > 0 ? (
          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs text-ne-muted">
                Surcoût annuel face à {selectedRefLabel}
                {gapScopeNote}
              </p>
              <p className="font-mono text-xl font-bold text-ne-red tabular-nums sm:text-2xl">
                +{formatCHF(gap)} / an
              </p>
            </div>
            <div className="sm:text-right">
              <p className="text-[11px] uppercase tracking-wider text-ne-muted">Sur 10 ans</p>
              <p className="font-mono text-base font-semibold text-ne-red tabular-nums">
                +{formatCHF(tenYearGap)}
              </p>
            </div>
          </div>
        ) : gap === 0 ? (
          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs text-ne-muted">
                À l&apos;équilibre face à {selectedRefLabel}
                {gapScopeNote}
              </p>
              <p className="font-mono text-xl font-bold text-ne-text tabular-nums">0 CHF / an</p>
            </div>
            <div className="sm:text-right">
              <p className="text-[11px] uppercase tracking-wider text-ne-muted">Sur 10 ans</p>
              <p className="font-mono text-base font-semibold text-ne-text tabular-nums">0 CHF</p>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs text-ne-muted">
                Avantage à {taxResult.communeName} face à {selectedRefLabel}
                {gapScopeNote}
              </p>
              <p className="font-mono text-xl font-bold text-ne-green tabular-nums sm:text-2xl">
                −{formatCHF(Math.abs(gap))} / an
              </p>
            </div>
            <div className="sm:text-right">
              <p className="text-[11px] uppercase tracking-wider text-ne-muted">Sur 10 ans</p>
              <p className="font-mono text-base font-semibold text-ne-green tabular-nums">
                −{formatCHF(Math.abs(tenYearGap))}
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Concrete everyday equivalents with "or" divider */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-medium text-ne-muted">
            {gap > 0
              ? `Chaque année, cet écart représente par exemple :`
              : `Votre impôt annuel représente par exemple :`}
          </p>
          <button
            type="button"
            onClick={onRotateEquivalents}
            className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-ne-flag-green/70 bg-ne-flag-green/15 px-2.5 py-1 text-xs font-medium text-ne-green transition-colors hover:border-ne-green hover:bg-ne-flag-green/25"
          >
            Changer d&apos;exemple 🎲
          </button>
        </div>

        <div className="relative grid grid-cols-1 items-stretch gap-2 sm:grid-cols-[1fr_auto_1fr]">
          <div className="flex min-h-[5.25rem] flex-col justify-between rounded-lg border border-ne-border bg-ne-bg px-3 py-2.5">
            <p className="text-[10px] uppercase tracking-wider text-ne-muted">Vie quotidienne</p>
            <p className="mt-1 flex min-h-[2.5rem] items-center text-sm leading-snug font-semibold text-ne-text">
              {equivalents.plaisir.formattedLabel}
            </p>
          </div>

          <div className="flex items-center justify-center py-0.5 sm:px-0.5">
            <span className="rounded-full border border-ne-border bg-ne-surface px-2 py-0.5 text-[10px] font-semibold tracking-wider text-ne-muted uppercase">
              ou
            </span>
          </div>

          <div className="flex min-h-[5.25rem] flex-col justify-between rounded-lg border border-ne-border bg-ne-bg px-3 py-2.5">
            <p className="text-[10px] uppercase tracking-wider text-ne-muted">Budget suisse</p>
            <p className="mt-1 flex min-h-[2.5rem] items-center text-sm leading-snug font-semibold text-ne-text">
              {equivalents.budget.formattedLabel}
            </p>
          </div>
        </div>
      </div>

      {/* Primary share CTA */}
      <button
        type="button"
        onClick={onOpenShare}
        className="w-full cursor-pointer rounded-lg bg-ne-paper-red px-4 py-2.5 font-display text-sm font-semibold text-ne-text transition-opacity hover:opacity-90"
      >
        📲 Envoyer mon comparatif (WhatsApp/Story)
      </button>
    </section>
  );
}
