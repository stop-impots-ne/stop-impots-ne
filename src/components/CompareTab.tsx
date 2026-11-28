import { useState } from 'react';
import type { ComparisonRow, ReferenceId, TaxComparisonResult } from '../lib/taxEngine';

interface CompareTabProps {
  taxResult: TaxComparisonResult;
  includeLivingCosts: boolean;
  onToggleLivingCosts: (checked: boolean) => void;
  onSelectReference: (id: ReferenceId) => void;
  formatCHF: (value: number) => string;
}

type RenderEntry =
  | { kind: 'row'; row: ComparisonRow; rank: number }
  | { kind: 'gap'; startRank: number; endRank: number; hiddenCount: number };

function getPodiumMedal(rank: number): string {
  if (rank === 1) return '🥇 ';
  if (rank === 2) return '🥈 ';
  if (rank === 3) return '🥉 ';
  return '';
}

export default function CompareTab({
  taxResult,
  includeLivingCosts,
  onToggleLivingCosts,
  onSelectReference,
  formatCHF,
}: CompareTabProps) {
  const [isExpanded, setIsExpanded] = useState<boolean>(false);

  // National ranking strictly compares the 26 Swiss cantons (1 cantonal capital per canton + selected NE municipality)
  const rows = taxResult.cantonComparisons;
  const totalCount = rows.length;
  const activeExtraRef = taxResult.comparisons.find(
    (r) => r.id === taxResult.referenceId && !r.isSelectedNe && r.role !== 'canton_capital',
  );
  const maxMetric = Math.max(
    ...rows.map((r) => r.comparableTotal),
    activeExtraRef?.comparableTotal ?? 0,
    1,
  );

  const neRankIndex = rows.findIndex((r) => r.isSelectedNe);
  const neRank = neRankIndex >= 0 ? neRankIndex + 1 : totalCount;

  // Keep Top 5, Bottom 5, selected NE municipality, and active benchmark visible even when collapsed
  const entries: RenderEntry[] = [];

  if (isExpanded || totalCount <= 10) {
    rows.forEach((row, idx) => {
      entries.push({ kind: 'row', row, rank: idx + 1 });
    });
  } else {
    let gapStart: number | null = null;
    rows.forEach((row, idx) => {
      const rank = idx + 1;
      const isRef = row.id === taxResult.referenceId;
      const shouldShow = rank <= 5 || rank > totalCount - 5 || row.isSelectedNe || isRef;
      if (shouldShow) {
        if (gapStart !== null) {
          const endRank = rank - 1;
          const count = endRank - gapStart + 1;
          entries.push({ kind: 'gap', startRank: gapStart, endRank, hiddenCount: count });
          gapStart = null;
        }
        entries.push({ kind: 'row', row, rank });
      } else if (gapStart === null) {
        gapStart = rank;
      }
    });
    if (gapStart !== null) {
      const count = totalCount - gapStart + 1;
      entries.push({ kind: 'gap', startRank: gapStart, endRank: totalCount, hiddenCount: count });
    }
  }

  const rankBadgeColor =
    neRank >= totalCount - 4
      ? 'text-ne-red'
      : neRank <= 5
        ? 'text-ne-green'
        : 'text-ne-text';

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 rounded-lg border border-ne-border bg-ne-bg/60 p-3 sm:flex-row sm:items-center sm:justify-between">
        <label className="flex cursor-pointer items-center gap-2.5 text-sm font-medium text-ne-text">
          <input
            type="checkbox"
            role="switch"
            aria-checked={includeLivingCosts}
            checked={includeLivingCosts}
            onChange={(e) => onToggleLivingCosts(e.target.checked)}
            className="h-4 w-4 accent-[#1F9D55]"
          />
          <span>Inclure le loyer moyen et l&apos;assurance-maladie (LAMal)</span>
        </label>
        <span className="text-xs text-ne-muted">
          {includeLivingCosts
            ? 'Impôts + loyer moyen + assurance-maladie'
            : 'Impôts annuels (commune + canton + Confédération)'}
        </span>
      </div>

      {/* Position summary across all 26 cantons */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-0.5 text-xs text-ne-muted">
        <span>
          Classement des {totalCount} cantons suisses (chefs-lieux) ·{' '}
          <span className="text-ne-text/80">cliquez sur un canton pour le comparer</span>
        </span>
        <span className="font-mono font-semibold text-ne-text tabular-nums">
          {taxResult.communeName} :{' '}
          <span className={rankBadgeColor}>
            {neRank === 1 ? '1er' : `${neRank}e`} / {totalCount} cantons
          </span>
        </span>
      </div>

      {includeLivingCosts && (
        <p className="rounded-lg border border-ne-flag-green/40 bg-ne-flag-green/10 px-3 py-2 text-xs leading-relaxed text-ne-text">
          Note : les loyers (OFS fin 2024) et primes LAMal (OFSP 2026) utilisés sont des moyennes cantonales
          indicatives (tous logements et anciens baux inclus), utiles pour situer le budget mensuel global.
        </p>
      )}

      {/* Dedicated callout when the active benchmark is a non-capital neighbor municipality or the Swiss average */}
      {activeExtraRef && (
        <div className="rounded-lg border border-ne-flag-green bg-ne-flag-green/14 p-3 shadow-[0_0_0_1px_rgba(31,157,85,0.25)]">
          <div className="flex items-baseline justify-between gap-2 text-sm">
            <span className="font-medium text-ne-text">
              <span className="mr-1.5 text-xs font-semibold text-ne-green uppercase">
                {activeExtraRef.role === 'neighbor' ? 'Commune voisine comparée :' : 'Repère comparé :'}
              </span>
              <span>{activeExtraRef.label}</span>
              <span className="ml-1.5 font-bold text-ne-green" aria-label="Ville comparée">
                ✓
              </span>
            </span>
            <span className="shrink-0 font-mono font-bold text-ne-green tabular-nums">
              {formatCHF(activeExtraRef.comparableTotal)}
            </span>
          </div>
          <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-ne-border">
            <div
              className="h-full rounded-full bg-ne-flag-green transition-all duration-200"
              style={{
                width: `${Math.max(4, Math.round((activeExtraRef.comparableTotal / maxMetric) * 1000) / 10)}%`,
              }}
            />
          </div>
          {includeLivingCosts && (
            <p className="mt-1.5 font-mono text-[11px] text-ne-muted tabular-nums">
              Par mois : Impôts {formatCHF(activeExtraRef.taxMonthly)} · Loyer {formatCHF(activeExtraRef.rentMonthly)} ·
              LAMal {formatCHF(activeExtraRef.lamalMonthly)}
            </p>
          )}
        </div>
      )}

      {/* National ranking of all 26 Swiss cantons (1 cantonal capital per canton) */}
      <ol id="canton-ranking-list" className="space-y-2.5">
        {entries.map((entry) => {
          if (entry.kind === 'gap') {
            const rangeLabel =
              entry.startRank === entry.endRank
                ? `${entry.startRank}e`
                : `${entry.startRank}e – ${entry.endRank}e`;
            return (
              <li key={`gap-${entry.startRank}-${entry.endRank}`} className="list-none py-0.5">
                <button
                  type="button"
                  onClick={() => setIsExpanded(true)}
                  className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-ne-border bg-ne-bg/35 px-3 py-2 text-xs font-medium text-ne-muted transition-colors hover:border-ne-flag-green hover:text-ne-green"
                >
                  <span aria-hidden="true">⋯</span>
                  <span>
                    {entry.hiddenCount === 1
                      ? `Afficher le canton intermédiaire (${rangeLabel})`
                      : `Afficher les ${entry.hiddenCount} cantons intermédiaires (${rangeLabel})`}
                  </span>
                </button>
              </li>
            );
          }

          const { row, rank } = entry;
          const widthPct = Math.max(4, Math.round((row.comparableTotal / maxMetric) * 1000) / 10);
          const isRef = row.id === taxResult.referenceId;
          const canSelectAsRef = !row.isSelectedNe;

          const barColor = row.isSelectedNe
            ? 'bg-ne-red'
            : isRef
              ? 'bg-ne-flag-green'
              : rank <= 3
                ? 'bg-slate-400'
                : 'bg-slate-500';

          const medal = getPodiumMedal(rank);
          // Easter egg: clown on the last 3 ranks (24th, 25th, 26th); pin on 23rd or better
          const neMarker = row.isSelectedNe ? (rank >= totalCount - 2 ? '🤡 ' : '📍 ') : '';

          return (
            <li
              key={row.id}
              value={rank}
              role={canSelectAsRef ? 'button' : undefined}
              tabIndex={canSelectAsRef ? 0 : undefined}
              title={canSelectAsRef ? `Comparer ${taxResult.communeName} avec ${row.label}` : undefined}
              onClick={
                canSelectAsRef
                  ? () => {
                      onSelectReference(row.id as ReferenceId);
                    }
                  : undefined
              }
              onKeyDown={
                canSelectAsRef
                  ? (e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelectReference(row.id as ReferenceId);
                      }
                    }
                  : undefined
              }
              className={`rounded-lg border p-3 transition-colors ${
                row.isSelectedNe
                  ? 'border-ne-red/80 bg-ne-red/12'
                  : isRef
                    ? 'cursor-pointer border-ne-flag-green bg-ne-flag-green/14 shadow-[0_0_0_1px_rgba(31,157,85,0.25)]'
                    : 'cursor-pointer border-ne-border bg-ne-bg/50 hover:border-ne-muted/60 hover:bg-ne-bg/80'
              }`}
            >
              <div className="flex items-baseline justify-between gap-2 text-sm">
                <span className="font-medium text-ne-text">
                  <strong
                    className={`mr-1.5 inline-block min-w-[1.9rem] font-mono text-xs tabular-nums ${
                      row.isSelectedNe
                        ? 'text-ne-red'
                        : isRef
                          ? 'text-ne-green'
                          : rank <= 3
                            ? 'text-ne-text'
                            : 'text-ne-muted'
                    }`}
                  >
                    {rank}.
                  </strong>
                  <span>
                    {medal}
                    {neMarker}
                    {row.label}
                    {row.isSelectedNe && <span className="whitespace-nowrap"> (NE)</span>}
                  </span>
                  {isRef && (
                    <span className="ml-1.5 font-bold text-ne-green" aria-label="Ville comparée">
                      ✓
                    </span>
                  )}
                </span>
                <span
                  className={`shrink-0 font-mono font-bold tabular-nums ${
                    row.isSelectedNe ? 'text-ne-red' : isRef ? 'text-ne-green' : 'text-ne-text'
                  }`}
                >
                  {formatCHF(row.comparableTotal)}
                </span>
              </div>

              <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-ne-border">
                <div
                  className={`h-full rounded-full transition-all duration-200 ${barColor}`}
                  style={{ width: `${widthPct}%` }}
                />
              </div>

              {includeLivingCosts && (
                <p className="mt-1.5 font-mono text-[11px] text-ne-muted tabular-nums">
                  Par mois : Impôts {formatCHF(row.taxMonthly)} · Loyer {formatCHF(row.rentMonthly)} · LAMal{' '}
                  {formatCHF(row.lamalMonthly)}
                </p>
              )}
            </li>
          );
        })}
      </ol>

      {isExpanded && totalCount > 10 && (
        <button
          type="button"
          onClick={() => setIsExpanded(false)}
          className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-ne-border bg-ne-bg/40 px-3 py-2 text-xs font-medium text-ne-muted transition-colors hover:border-ne-flag-green hover:text-ne-text"
        >
          <span>▴ Réduire aux 5 premiers et 5 derniers cantons</span>
        </button>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-ne-border pt-3 text-xs text-ne-muted">
        <span>Les {totalCount} cantons suisses (1 chef-lieu par canton) · barèmes 2026</span>
        <a
          href="https://swisstaxcalculator.estv.admin.ch"
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium text-ne-green underline underline-offset-2 hover:text-ne-text"
        >
          Vérifier au franc près sur le calculateur fédéral (AFC) ↗
        </a>
      </div>
    </div>
  );
}
