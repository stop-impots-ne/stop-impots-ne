import { useMemo, useState } from 'react';
import taxGridRaw from '../data/tax-grid-2026.json';
import {
  COMPOUND_PRESETS,
  calculateCompoundProjection,
  type CompoundPresetId,
} from '../lib/insightsEngine';
import type { ReferenceId, TaxComparisonResult } from '../lib/taxEngine';

interface Wealth20YTabProps {
  taxResult: TaxComparisonResult;
  formatCHF: (value: number) => string;
}

const REFERENCE_META = taxGridRaw.referenceMeta as Record<
  ReferenceId,
  { id: string; label: string }
>;

export default function Wealth20YTab({ taxResult, formatCHF }: Wealth20YTabProps) {
  const [presetId, setPresetId] = useState<CompoundPresetId>('prudent_5');
  const activePreset = COMPOUND_PRESETS.find((p) => p.id === presetId) ?? COMPOUND_PRESETS[1];

  const projection = useMemo(
    () => calculateCompoundProjection(taxResult, activePreset.ratePct),
    [taxResult, activePreset.ratePct],
  );
  const maxProjectionForScale = useMemo(
    () => Math.max(1, calculateCompoundProjection(taxResult, 10).total20y),
    [taxResult],
  );

  const refLabel = REFERENCE_META[taxResult.referenceId]?.label ?? 'Morat / Murten (FR)';

  return (
    <div className="space-y-4">
      <div>
        <p className="horology-label">Coût d&apos;opportunité patrimonial sur 20 ans</p>
        <h3 className="mt-1 font-display text-base font-bold text-ne-text sm:text-lg">
          L&apos;effet boule de neige : que deviendrait cet écart investi sur 20 ans ?
        </h3>
        <p className="mt-1 text-xs leading-relaxed text-ne-muted">
          {projection.basisMode === 'surcout_lieu' ? (
            <>
              Si les <strong className="font-mono text-ne-text">{formatCHF(projection.annualContributionCHF)}/an</strong>{' '}
              d&apos;écart entre <strong className="text-ne-text">{taxResult.communeName}</strong> et{' '}
              <strong className="text-ne-text">{refLabel}</strong> étaient épargnés ou investis chaque année pendant
              20 ans :
            </>
          ) : (
            <>
              À profil égal, {taxResult.communeName} fait jeu égal avec {refLabel}. Voici ce qu&apos;une baisse
              cantonale de −12 % (
              <strong className="font-mono text-ne-text">{formatCHF(projection.annualContributionCHF)}/an</strong>)
              investie chaque année représenterait sur 20 ans :
            </>
          )}
        </p>
      </div>

      {/* Annual return preset selector (0%, 5%, 10%) */}
      <div
        role="radiogroup"
        aria-label="Hypothèse de rendement annuel sur 20 ans"
        className="grid grid-cols-1 gap-2 sm:grid-cols-3"
      >
        {COMPOUND_PRESETS.map((preset) => {
          const isSelected = preset.id === activePreset.id;
          return (
            <button
              key={preset.id}
              type="button"
              role="radio"
              aria-checked={isSelected}
              onClick={() => setPresetId(preset.id)}
              className={`cursor-pointer rounded-xl border px-3 py-2.5 text-left transition-colors ${
                isSelected
                  ? 'border-ne-flag-green bg-ne-flag-green/15 text-ne-text shadow-[inset_0_0_0_1px_rgba(34,197,94,0.3)]'
                  : 'border-ne-border bg-ne-bg/60 text-ne-muted hover:border-ne-muted/50 hover:text-ne-text'
              }`}
            >
              <span
                className={`block font-mono text-sm font-bold tabular-nums ${
                  isSelected ? 'text-ne-green' : 'text-ne-text'
                }`}
              >
                {preset.shortLabel}
              </span>
              <span className="mt-0.5 block text-[11px] font-medium leading-snug">{preset.title}</span>
            </button>
          );
        })}
      </div>

      {/* 20-year compounded capital summary card */}
      <div className="rounded-xl border border-ne-flag-green/70 bg-ne-flag-green/10 p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:items-center">
          <div className="sm:col-span-2">
            <p className="text-xs font-semibold tracking-wide text-ne-green uppercase">
              Capital potentiel au bout de 20 ans ({activePreset.shortLabel})
            </p>
            <p className="mt-1 font-mono text-2xl font-bold text-ne-green tabular-nums sm:text-4xl">
              {formatCHF(projection.total20y)}
            </p>
            <p className="mt-1 text-xs text-ne-muted tabular-nums">
              Dont <strong className="font-mono text-ne-text">{formatCHF(projection.principal20y)}</strong>{' '}
              d&apos;écarts d&apos;impôts versés +{' '}
              <strong className="font-mono text-ne-green">+{formatCHF(projection.gains20y)}</strong> d&apos;intérêts
              composés
            </p>
          </div>

          <div className="rounded-lg border border-ne-border bg-ne-bg/85 p-3">
            <p className="text-[11px] text-ne-muted">🏠 Fonds propres immobiliers</p>
            <p className="mt-0.5 font-mono text-lg font-bold text-ne-text tabular-nums">
              {projection.equity200kPct} %
            </p>
            <p className="mt-0.5 text-[11px] leading-snug text-ne-muted">
              des 200&apos;000 CHF (20 %) requis pour un logement à 1&apos;000&apos;000 CHF
            </p>
          </div>
        </div>
      </div>

      {/* 5, 10, 15, and 20-year milestones (principal + compounded gains) */}
      <div className="space-y-2.5 rounded-xl border border-ne-border bg-ne-bg/50 p-3.5 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-ne-muted">
          <span className="font-semibold text-ne-text">Progression sur 5, 10, 15 et 20 ans</span>
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-sm bg-ne-muted/70" />
              <span>Impôts cumulés</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-sm bg-ne-flag-green" />
              <span>Intérêts composés</span>
            </span>
          </div>
        </div>

        <div className="space-y-2">
          {projection.milestones.map((m) => {
            const principalWidth = Math.min(100, (m.principalCHF / maxProjectionForScale) * 100);
            const gainsWidth = Math.min(100 - principalWidth, (m.gainsCHF / maxProjectionForScale) * 100);
            return (
              <div key={m.years} className="space-y-1">
                <div className="flex items-baseline justify-between gap-2 text-xs">
                  <span className="font-display font-semibold text-ne-text">Après {m.years} ans</span>
                  <span className="font-mono font-bold text-ne-text tabular-nums">
                    {formatCHF(m.totalCHF)}
                    {m.gainsCHF > 0 && (
                      <span className="ml-1.5 text-[11px] font-normal text-ne-green">
                        (+{formatCHF(m.gainsCHF)} d&apos;intérêts)
                      </span>
                    )}
                  </span>
                </div>
                <div className="flex h-3 w-full overflow-hidden rounded-full bg-ne-border">
                  <div
                    className="h-full bg-ne-muted/70 transition-all duration-300"
                    style={{ width: `${Math.max(principalWidth > 0 ? 2 : 0, principalWidth)}%` }}
                  />
                  {m.gainsCHF > 0 && (
                    <div
                      className="h-full bg-ne-flag-green transition-all duration-300"
                      style={{ width: `${Math.max(1, gainsWidth)}%` }}
                    />
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <p className="pt-1 text-[11px] leading-relaxed text-ne-muted">{activePreset.contextNote}</p>
      </div>
    </div>
  );
}
