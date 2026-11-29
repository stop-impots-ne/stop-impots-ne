import { useMemo, useState } from 'react';
import { pickEquivalents } from '../lib/equivalentsEngine';
import { simulateNeTaxCut, TAX_CUT_PRESETS } from '../lib/insightsEngine';
import type { TaxComparisonResult } from '../lib/taxEngine';

interface TaxCutTabProps {
  taxResult: TaxComparisonResult;
  formatCHF: (value: number) => string;
}

export default function TaxCutTab({ taxResult, formatCHF }: TaxCutTabProps) {
  const [selectedPct, setSelectedPct] = useState<number>(12);
  const [eqRotationStep, setEqRotationStep] = useState<number>(0);
  const [lastEqIds, setLastEqIds] = useState<{ excludePlaisirId?: string; excludeBudgetId?: string }>({});

  const preset = TAX_CUT_PRESETS.find((p) => p.pct === selectedPct) ?? TAX_CUT_PRESETS[1];

  const sim = useMemo(
    () => simulateNeTaxCut(taxResult, selectedPct),
    [taxResult, selectedPct],
  );

  const savingsEq = useMemo(
    () =>
      pickEquivalents({
        amountCHF: sim.annualSavings,
        excludePlaisirId: lastEqIds.excludePlaisirId,
        excludeBudgetId: lastEqIds.excludeBudgetId,
        rotationStep: eqRotationStep,
      }),
    [sim.annualSavings, lastEqIds.excludePlaisirId, lastEqIds.excludeBudgetId, eqRotationStep],
  );

  const handleRotateSavingsEq = () => {
    setLastEqIds({
      excludePlaisirId: savingsEq.plaisir.item.id,
      excludeBudgetId: savingsEq.budget.item.id,
    });
    setEqRotationStep((prev) => prev + 1);
  };

  const rankGain = sim.currentRank - sim.newRank;
  const clownThreshold = Math.max(18, sim.totalLocations - 2);

  return (
    <div className="space-y-4">
      <div>
        <p className="horology-label">Simulateur de réforme fiscale cantonale</p>
        <h3 className="mt-1 font-display text-base font-bold text-ne-text sm:text-lg">
          Et si Neuchâtel baissait enfin ses impôts : combien gagneriez-vous ?
        </h3>
        <p className="mt-1 text-xs leading-relaxed text-ne-muted">
          Choisissez une baisse du barème fiscal neuchâtelois (appliquée à l&apos;impôt cantonal et communal, l&apos;impôt
          fédéral restant inchangé) pour voir l&apos;impact immédiat sur votre budget à{' '}
          <strong className="text-ne-text">{taxResult.communeName}</strong>.
        </p>
      </div>

      {/* 4 tax-cut scenario buttons */}
      <div
        role="radiogroup"
        aria-label="Scénario de baisse d'impôts"
        className="grid grid-cols-2 gap-2 sm:grid-cols-4"
      >
        {TAX_CUT_PRESETS.map((p) => {
          const active = p.pct === selectedPct;
          return (
            <button
              key={p.pct}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => setSelectedPct(p.pct)}
              className={`flex min-h-[54px] cursor-pointer flex-col items-center justify-center rounded-lg border px-3 py-2 text-center transition-colors ${
                active
                  ? 'border-ne-flag-green bg-ne-flag-green/20 text-ne-green shadow-[0_0_0_1px_rgba(31,157,85,0.25)]'
                  : 'border-ne-border bg-ne-bg text-ne-muted hover:border-ne-muted/70 hover:text-ne-text'
              }`}
            >
              <span className="font-mono text-base font-bold tabular-nums">{p.shortLabel}</span>
              <span className="mt-0.5 text-[11px] font-medium">{p.subtitle}</span>
            </button>
          );
        })}
      </div>

      {/* Household savings highlight + randomized concrete equivalents */}
      <div className="space-y-4 rounded-xl border border-ne-flag-green/70 bg-ne-flag-green/12 p-4 sm:p-5">
        <div>
          <p className="text-xs font-semibold tracking-wide text-ne-green uppercase">
            Argent rendu à votre ménage ({preset.shortLabel})
          </p>
          <p className="mt-1 font-mono text-3xl font-bold text-ne-green tabular-nums sm:text-4xl">
            +{formatCHF(sim.annualSavings)} / an
          </p>
          <p className="mt-1 text-xs text-ne-text/90 tabular-nums">
            Soit <strong className="font-mono">+{formatCHF(sim.monthlySavings)} / mois</strong> dans votre poche ·{' '}
            <strong className="font-mono text-ne-green">+{formatCHF(sim.tenYearSavings)}</strong> gardés sur 10 ans
          </p>
        </div>

        {/* Concrete equivalents with dice randomizer button */}
        <div className="space-y-2 border-t border-ne-flag-green/30 pt-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-medium text-ne-text/90">
              Concrètement chaque année, cette économie représente :
            </p>
            <button
              type="button"
              onClick={handleRotateSavingsEq}
              className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-ne-flag-green/70 bg-ne-bg/85 px-2.5 py-1 text-xs font-medium text-ne-green transition-colors hover:border-ne-green hover:bg-ne-bg"
            >
              Changer d&apos;exemple 🎲
            </button>
          </div>

          <div className="grid grid-cols-1 items-stretch gap-2 sm:grid-cols-[1fr_auto_1fr]">
            <div className="flex min-h-[4.75rem] flex-col justify-between rounded-lg border border-ne-border bg-ne-bg/90 px-3 py-2.5">
              <p className="text-[10px] tracking-wider text-ne-muted uppercase">Vie quotidienne</p>
              <p className="mt-1 flex min-h-[2.25rem] items-center text-sm leading-snug font-semibold text-ne-text">
                {savingsEq.plaisir.formattedLabel}
              </p>
            </div>

            <div className="flex items-center justify-center py-0.5 sm:px-0.5">
              <span className="rounded-full border border-ne-border bg-ne-surface px-2 py-0.5 text-[10px] font-semibold tracking-wider text-ne-muted uppercase">
                ou
              </span>
            </div>

            <div className="flex min-h-[4.75rem] flex-col justify-between rounded-lg border border-ne-border bg-ne-bg/90 px-3 py-2.5">
              <p className="text-[10px] tracking-wider text-ne-muted uppercase">Budget suisse</p>
              <p className="mt-1 flex min-h-[2.25rem] items-center text-sm leading-snug font-semibold text-ne-text">
                {savingsEq.budget.formattedLabel}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Before / After comparison: annual tax bill & rank across 26 cantons */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="rounded-lg border border-ne-border bg-ne-bg/60 p-3.5">
          <p className="horology-label">Votre facture d&apos;impôts annuelle</p>
          <div className="mt-2 flex items-baseline justify-between gap-2 text-sm">
            <span className="text-ne-muted">Aujourd&apos;hui (barème 2026)</span>
            <span className="font-mono font-semibold text-ne-red line-through tabular-nums">
              {formatCHF(sim.currentTotal)}
            </span>
          </div>
          <div className="mt-1.5 flex items-baseline justify-between gap-2 text-base">
            <span className="font-medium text-ne-text">Après baisse de {sim.cutPct}&nbsp;%</span>
            <span className="font-mono text-lg font-bold text-ne-green tabular-nums">
              {formatCHF(sim.newTotal)}
            </span>
          </div>
        </div>

        <div className="rounded-lg border border-ne-border bg-ne-bg/60 p-3.5">
          <p className="horology-label">Position de {taxResult.communeName} (sur {sim.totalLocations} cantons)</p>
          <div className="mt-2.5 grid grid-cols-[1fr_auto_1fr] items-center gap-2">
            <div>
              <p className="text-[11px] text-ne-muted">Aujourd&apos;hui</p>
              <strong className="mt-0.5 inline-block whitespace-nowrap font-mono text-sm text-ne-red tabular-nums sm:text-base">
                {sim.currentRank >= clownThreshold ? '🤡 ' : '📍 '}
                {sim.currentRank === 1 ? '1er' : `${sim.currentRank}e`} / {sim.totalLocations}
              </strong>
            </div>
            <span className="text-ne-muted" aria-hidden="true">
              →
            </span>
            <div className="text-right">
              <p className="text-[11px] text-ne-muted">Après baisse</p>
              <strong className="mt-0.5 inline-block whitespace-nowrap font-mono text-sm text-ne-green tabular-nums sm:text-base">
                {sim.newRank >= clownThreshold ? '🤡 ' : '📍 '}
                {sim.newRank === 1 ? '1er' : `${sim.newRank}e`} / {sim.totalLocations}
              </strong>
            </div>
          </div>
          <p className="mt-2 text-xs leading-snug text-ne-muted">
            {rankGain > 0 && sim.overtakenCities.length > 0 ? (
              <>
                Gain de <strong className="text-ne-green">+{rankGain} {rankGain > 1 ? 'places' : 'place'}</strong> :{' '}
                {taxResult.communeName} repasserait devant{' '}
                <span className="text-ne-text">{sim.overtakenCities.slice(0, 5).join(', ')}</span>
                {sim.overtakenCities.length > 5 ? '…' : '.'}
              </>
            ) : (
              <>L&apos;écart avec les cantons voisins se réduit immédiatement.</>
            )}
          </p>
        </div>
      </div>

      {/* Factual context note for the selected reform scenario */}
      <p className="rounded-lg border border-ne-border bg-ne-bg/40 px-3.5 py-2.5 text-xs leading-relaxed text-ne-muted">
        <strong className="text-ne-text">Repère :</strong> {preset.contextNote}
      </p>
    </div>
  );
}
