import { useMemo, useState } from 'react';
import swissMapRaw from '../data/swiss-cantons-svg.json';
import type { ComparisonRow, ReferenceId, TaxComparisonResult } from '../lib/taxEngine';

interface SwissMapTabProps {
  taxResult: TaxComparisonResult;
  includeLivingCosts: boolean;
  onToggleLivingCosts: (checked: boolean) => void;
  onSelectReference: (id: ReferenceId) => void;
  formatCHF: (value: number) => string;
}

interface CantonShape {
  id: number;
  code: string;
  nameFr: string;
  labelX: number;
  labelY: number;
  path: string;
}

const SWISS_MAP = swissMapRaw as {
  source: string;
  viewBox: string;
  width: number;
  height: number;
  lakes: string[];
  cantons: CantonShape[];
};

const CANTON_CAPITAL_REF: Record<string, ReferenceId> = {
  AG: 'aarau_ag',
  AI: 'appenzell_ai',
  AR: 'herisau_ar',
  BE: 'berne_be',
  BL: 'liestal_bl',
  BS: 'bale_bs',
  FR: 'fribourg_fr',
  GE: 'geneve_ge',
  GL: 'glaris_gl',
  GR: 'coire_gr',
  JU: 'delemont_ju',
  LU: 'lucerne_lu',
  NW: 'stans_nw',
  OW: 'sarnen_ow',
  SG: 'saint_gall_sg',
  SH: 'schaffhouse_sh',
  SO: 'soleure_so',
  SZ: 'schwytz_sz',
  TG: 'frauenfeld_tg',
  TI: 'lugano_ti',
  UR: 'altdorf_ur',
  VD: 'lausanne_vd',
  VS: 'sion_vs',
  ZG: 'zoug_zg',
  ZH: 'zurich_zh',
};

interface BorderNeighborSpec {
  refId: ReferenceId;
  city: string;
  canton: string;
  travelBadge: string;
  routeHint: string;
}

const BORDER_NEIGHBORS_20MIN: readonly BorderNeighborSpec[] = [
  {
    refId: 'la_neuveville_be',
    city: 'La Neuveville',
    canton: 'BE',
    travelBadge: '🚗 ~8 min',
    routeHint: 'Depuis Le Landeron / Laténa (bord du lac de Bienne)',
  },
  {
    refId: 'concise_vd',
    city: 'Concise',
    canton: 'VD',
    travelBadge: '🚗 ~12 min',
    routeHint: 'Depuis Vaumarcus / La Grande Béroche (rive nord VD)',
  },
  {
    refId: 'morat_fr',
    city: 'Morat',
    canton: 'FR',
    travelBadge: '🚗 ~20 min',
    routeHint: 'Depuis Marin / La Tène par l’A1 / Chiètres',
  },
  {
    refId: 'bienne_be',
    city: 'Bienne',
    canton: 'BE',
    travelBadge: '🚆 ~20 min',
    routeHint: 'Train direct ICN depuis Neuchâtel gare',
  },
];

/**
 * Pure rank-based fiscal color scale across all 26 cantons (including Neuchâtel):
 * - 1st..4th: deep emerald green (#15803D)
 * - 5th..8th: NE flag green (#1F9D55)
 * - 9th..17th: neutral dark slate (#2A3442)
 * - 18th..25th: soft crimson red (#B23A3E)
 * - 26th (costliest): vivid shock red (#E13B3B)
 */
function getRankChoroplethFill(rank: number, totalCantons: number): string {
  if (rank >= totalCantons) return '#E13B3B';
  if (rank >= 18) return '#B23A3E';
  if (rank >= 9) return '#2A3442';
  if (rank >= 5) return '#1F9D55';
  return '#15803D';
}

const COMPACT_LABEL_CODES = new Set(['AI', 'AR', 'BS', 'BL', 'OW', 'NW', 'ZG', 'SH', 'GE', 'GL']);

export default function SwissMapTab({
  taxResult,
  includeLivingCosts,
  onToggleLivingCosts,
  onSelectReference,
  formatCHF,
}: SwissMapTabProps) {
  const [hoveredCode, setHoveredCode] = useState<string | null>(null);

  const rowById = useMemo(() => {
    const map = new Map<string, ComparisonRow>();
    for (const r of taxResult.comparisons) {
      map.set(r.id, r);
    }
    return map;
  }, [taxResult.comparisons]);

  const cantonRankByCode = useMemo(() => {
    const map = new Map<string, number>();
    taxResult.cantonComparisons.forEach((r, idx) => {
      map.set(r.canton, idx + 1);
    });
    return map;
  }, [taxResult.cantonComparisons]);

  const totalCantons = taxResult.cantonComparisons.length || 26;
  const neRow = rowById.get('ne') ?? taxResult.cantonComparisons[taxResult.cantonComparisons.length - 1];
  const activeRefRow = rowById.get(taxResult.referenceId);
  const neCantonRank = cantonRankByCode.get('NE') ?? totalCantons;

  // Map all 26 cantons to their official cantonal capital (1 canton = 1 official capital)
  const cantonMetrics = useMemo(() => {
    const map = new Map<
      string,
      {
        capitalRow: ComparisonRow;
        capitalRefId: ReferenceId | null;
        cantonRank: number;
        isNe: boolean;
        isActiveRefCanton: boolean;
      }
    >();

    if (neRow) {
      map.set('NE', {
        capitalRow: neRow,
        capitalRefId: null,
        cantonRank: cantonRankByCode.get('NE') ?? totalCantons,
        isNe: true,
        isActiveRefCanton: false,
      });
    }

    for (const [cantonCode, capitalRefId] of Object.entries(CANTON_CAPITAL_REF)) {
      const capRow = rowById.get(capitalRefId);
      if (!capRow) continue;
      const isActiveRefCanton = Boolean(activeRefRow && activeRefRow.canton === cantonCode);
      map.set(cantonCode, {
        capitalRow: capRow,
        capitalRefId,
        cantonRank: cantonRankByCode.get(cantonCode) ?? 1,
        isNe: false,
        isActiveRefCanton,
      });
    }

    return map;
  }, [neRow, activeRefRow, rowById, cantonRankByCode, totalCantons]);

  const activeRefCantonShape = useMemo(
    () => SWISS_MAP.cantons.find((c) => cantonMetrics.get(c.code)?.isActiveRefCanton) ?? null,
    [cantonMetrics],
  );
  const hoveredCantonShape = useMemo(
    () =>
      hoveredCode && hoveredCode !== activeRefCantonShape?.code
        ? (SWISS_MAP.cantons.find((c) => c.code === hoveredCode) ?? null)
        : null,
    [hoveredCode, activeRefCantonShape],
  );
  const neCantonShape = useMemo(() => SWISS_MAP.cantons.find((c) => c.code === 'NE') ?? null, []);

  const inspectedCode = hoveredCode ?? (activeRefRow && activeRefRow.canton !== 'CH' ? activeRefRow.canton : 'FR');
  const inspectedCantonShape =
    SWISS_MAP.cantons.find((c) => c.code === inspectedCode) ?? neCantonShape;
  const inspectedMetric = cantonMetrics.get(inspectedCode);

  const neHeaderRankColor =
    neCantonRank >= 18
      ? 'text-ne-red'
      : neCantonRank <= 8
        ? 'text-ne-green'
        : 'text-ne-text';

  return (
    <div className="space-y-6">
      {/* Top bar: rent/LAMal toggle + click instruction */}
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
          Cliquez sur l&apos;un des 26 cantons pour comparer son chef-lieu
        </span>
      </div>

      {/* 100% local SVG map of all 26 Swiss cantons */}
      <div className="space-y-3 rounded-xl border border-ne-border bg-ne-bg/60 p-3.5 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="horology-label">Les 26 cantons suisses (1 chef-lieu officiel par canton)</p>
            <h3 className="mt-0.5 font-display text-base font-bold text-ne-text sm:text-lg">
              {taxResult.communeName} :{' '}
              <span className={neHeaderRankColor}>
                {neCantonRank === 1 ? '1er' : `${neCantonRank}e`} sur {totalCantons} cantons
              </span>
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 text-[11px] text-ne-muted">
            <span className="inline-flex items-center gap-1">
              <span className="inline-block h-2.5 w-2.5 rounded-sm bg-[#1F9D55]" />
              <span>Bas (1er–8e)</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="inline-block h-2.5 w-2.5 rounded-sm border border-white/20 bg-[#2A3442]" />
              <span>Modéré (9e–17e)</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="inline-block h-2.5 w-2.5 rounded-sm bg-[#B23A3E]" />
              <span>Élevé (18e–25e)</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="inline-block h-2.5 w-2.5 rounded-sm bg-[#E13B3B]" />
              <span>26e</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="inline-block h-2.5 w-2.5 rounded-sm border-2 border-[#F4F6F8] bg-transparent" />
              <span>Comparé</span>
            </span>
          </div>
        </div>

        <div className="w-full overflow-hidden">
          <svg
            viewBox={SWISS_MAP.viewBox}
            role="img"
            aria-label="Carte fiscale interactive des 26 cantons suisses"
            className="h-auto w-full select-none"
          >
            {/* Layer 1: All 26 cantons colored by national rank (1st..26th) */}
            <g>
              {SWISS_MAP.cantons.map((canton) => {
                const metric = cantonMetrics.get(canton.code);
                const rank = metric?.cantonRank ?? 13;
                const fill = getRankChoroplethFill(rank, totalCantons);
                const isHovered = hoveredCode === canton.code;
                const isClickable = Boolean(metric && !metric.isNe && metric.capitalRefId);

                return (
                  <path
                    key={canton.code}
                    d={canton.path}
                    fill={fill}
                    fillOpacity={isHovered ? 1 : 0.94}
                    stroke="#0B0E11"
                    strokeWidth={1.15}
                    strokeLinejoin="round"
                    className={isClickable ? 'cursor-pointer transition-opacity duration-150' : 'cursor-default'}
                    onMouseEnter={() => setHoveredCode(canton.code)}
                    onMouseLeave={() => setHoveredCode(null)}
                    onClick={() => {
                      if (metric?.capitalRefId) {
                        onSelectReference(metric.capitalRefId);
                      }
                    }}
                  >
                    <title>
                      {metric
                        ? `${metric.cantonRank === 1 ? '1er' : `${metric.cantonRank}e`}/${totalCantons} · ${canton.nameFr} (${metric.capitalRow.label}) : ${formatCHF(metric.capitalRow.comparableTotal)}`
                        : canton.nameFr}
                    </title>
                  </path>
                );
              })}
            </g>

            {/* Layer 2: Major Swiss lakes */}
            <g pointerEvents="none">
              {SWISS_MAP.lakes.map((lakePath, idx) => (
                <path
                  key={`lake-${idx}`}
                  d={lakePath}
                  fill="#0B0E11"
                  fillOpacity={0.86}
                  stroke="#1E2733"
                  strokeWidth={0.8}
                />
              ))}
            </g>

            {/* Layer 3: Top-level highlight borders (never clipped by adjacent cantons) */}
            <g pointerEvents="none">
              {hoveredCantonShape && (
                <path
                  d={hoveredCantonShape.path}
                  fill="none"
                  stroke="rgba(244, 246, 248, 0.55)"
                  strokeWidth={2}
                  strokeLinejoin="round"
                />
              )}
              {activeRefCantonShape && (
                <>
                  <path
                    d={activeRefCantonShape.path}
                    fill="none"
                    stroke="#0B0E11"
                    strokeWidth={5}
                    strokeLinejoin="round"
                  />
                  <path
                    d={activeRefCantonShape.path}
                    fill="none"
                    stroke="#F4F6F8"
                    strokeWidth={2.8}
                    strokeLinejoin="round"
                  />
                </>
              )}
            </g>

            {/* Layer 4: Pill badges for NE (dark) and the selected comparison canton (white) */}
            <g pointerEvents="none">
              {neCantonShape && (
                <rect
                  x={neCantonShape.labelX - 18}
                  y={neCantonShape.labelY - 10}
                  width={36}
                  height={20}
                  rx={5}
                  fill="#0B0E11"
                  fillOpacity={0.86}
                  stroke="#F4F6F8"
                  strokeOpacity={0.5}
                  strokeWidth={1.1}
                />
              )}
              {activeRefCantonShape && (
                <rect
                  x={activeRefCantonShape.labelX - 21}
                  y={activeRefCantonShape.labelY - 10}
                  width={42}
                  height={20}
                  rx={5}
                  fill="#F4F6F8"
                  stroke="#0B0E11"
                  strokeWidth={1.4}
                />
              )}
            </g>

            {/* Layer 5: 2-letter ISO codes for all 26 cantons */}
            <g pointerEvents="none">
              {SWISS_MAP.cantons.map((canton) => {
                const metric = cantonMetrics.get(canton.code);
                const isSmall = COMPACT_LABEL_CODES.has(canton.code);
                const isNe = Boolean(metric?.isNe);
                const isActive = Boolean(metric?.isActiveRefCanton);
                return (
                  <text
                    key={`lbl-${canton.code}`}
                    x={canton.labelX}
                    y={canton.labelY}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fill={isActive ? '#0B0E11' : '#F4F6F8'}
                    fontSize={isNe || isActive ? 10.5 : isSmall ? 8.5 : 10}
                    fontWeight={isNe || isActive ? 800 : 600}
                    style={
                      isActive || isNe
                        ? undefined
                        : {
                            paintOrder: 'stroke',
                            stroke: '#0B0E11',
                            strokeWidth: 2.8,
                            strokeLinejoin: 'round',
                          }
                    }
                  >
                    {isActive ? `${canton.code} ✓` : isNe ? `• NE` : canton.code}
                  </text>
                );
              })}
            </g>
          </svg>
        </div>

        {/* Dynamic canton inspection bar below the map */}
        {inspectedMetric && inspectedCantonShape && (
          <div className="flex flex-col justify-between gap-2 rounded-lg border border-ne-border bg-ne-surface p-3 sm:flex-row sm:items-center">
            <div>
              <p className="text-xs font-semibold text-ne-text">
                <span className="font-mono text-ne-muted">
                  {inspectedMetric.cantonRank === 1 ? '1er' : `${inspectedMetric.cantonRank}e`} / {totalCantons} ·{' '}
                </span>
                {inspectedCantonShape.nameFr} —{' '}
                <span className="text-ne-muted">chef-lieu : {inspectedMetric.capitalRow.label}</span>
                {taxResult.referenceId === inspectedMetric.capitalRefId && (
                  <span className="ml-1.5 text-ne-green">✓ Comparé</span>
                )}
              </p>
              <p className="mt-0.5 font-mono text-xs text-ne-muted tabular-nums">
                Facture annuelle :{' '}
                <strong className="text-ne-text">{formatCHF(inspectedMetric.capitalRow.comparableTotal)}</strong>
                {!inspectedMetric.isNe && neRow && (
                  <>
                    {' · '}
                    {neRow.comparableTotal - inspectedMetric.capitalRow.comparableTotal >= 0 ? (
                      <span className="text-ne-green">
                        −{formatCHF(neRow.comparableTotal - inspectedMetric.capitalRow.comparableTotal)}/an vs{' '}
                        {taxResult.communeName}
                      </span>
                    ) : (
                      <span className="text-ne-red">
                        +{formatCHF(Math.abs(neRow.comparableTotal - inspectedMetric.capitalRow.comparableTotal))}/an
                        vs {taxResult.communeName}
                      </span>
                    )}
                  </>
                )}
              </p>
            </div>
            {inspectedMetric.capitalRefId && taxResult.referenceId !== inspectedMetric.capitalRefId && (
              <button
                type="button"
                onClick={() => {
                  if (inspectedMetric.capitalRefId) {
                    onSelectReference(inspectedMetric.capitalRefId);
                  }
                }}
                className="shrink-0 cursor-pointer rounded-lg border border-ne-flag-green bg-ne-flag-green/15 px-3 py-1.5 text-xs font-semibold text-ne-green transition-colors hover:bg-ne-flag-green/25"
              >
                Comparer avec {inspectedMetric.capitalRow.label}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Section 2: Nearby cross-border municipalities (< 20 minutes from Neuchatel) */}
      <div className="space-y-3 border-t border-ne-border pt-5">
        <div>
          <p className="horology-label">Communes voisines hors chefs-lieux (bassin de vie)</p>
          <h4 className="mt-1 font-display text-base font-bold text-ne-text sm:text-lg">
            À moins de 20 minutes de Neuchâtel : combien coûte la frontière cantonale ?
          </h4>
          <p className="mt-1 text-xs leading-relaxed text-ne-muted">
            En complément des 26 chefs-lieux cantonaux ci-dessus, voici l&apos;écart annuel avec{' '}
            <strong className="text-ne-text">{taxResult.communeName}</strong> dans 4 communes limitrophes de l&apos;arc
            jurassien et des Trois-Lacs :
          </p>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {BORDER_NEIGHBORS_20MIN.map((neighbor) => {
            const row = rowById.get(neighbor.refId);
            if (!row || !neRow) return null;
            const annualDiff = neRow.comparableTotal - row.comparableTotal;
            const tenYearDiff = annualDiff * 10;
            const isSelected = taxResult.referenceId === neighbor.refId;

            return (
              <button
                key={neighbor.refId}
                type="button"
                onClick={() => onSelectReference(neighbor.refId)}
                className={`cursor-pointer rounded-xl border p-3.5 text-left transition-colors ${
                  isSelected
                    ? 'border-ne-flag-green bg-ne-flag-green/14 shadow-[0_0_0_1px_rgba(31,157,85,0.25)]'
                    : 'border-ne-border bg-ne-bg/55 hover:border-ne-muted/60 hover:bg-ne-bg/80'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display text-sm font-bold text-ne-text">
                    {neighbor.city} ({neighbor.canton})
                    {isSelected && <span className="ml-1.5 text-ne-green">✓</span>}
                  </span>
                  <span className="rounded-md border border-ne-border bg-ne-surface px-2 py-0.5 font-mono text-[11px] text-ne-muted">
                    {neighbor.travelBadge}
                  </span>
                </div>

                <p className="mt-1 text-[11px] text-ne-muted">{neighbor.routeHint}</p>

                <div className="mt-2.5 flex items-baseline justify-between gap-2 border-t border-ne-border/70 pt-2">
                  <span className="font-mono text-sm font-bold tabular-nums">
                    {annualDiff > 0 ? (
                      <span className="text-ne-green">−{formatCHF(annualDiff)} / an</span>
                    ) : annualDiff < 0 ? (
                      <span className="text-ne-red">+{formatCHF(Math.abs(annualDiff))} / an</span>
                    ) : (
                      <span className="text-ne-text">0 CHF / an</span>
                    )}
                  </span>
                  <span className="font-mono text-xs text-ne-muted tabular-nums">
                    Sur 10 ans :{' '}
                    <strong className={annualDiff > 0 ? 'text-ne-text' : 'text-ne-muted'}>
                      {annualDiff > 0 ? `−${formatCHF(tenYearDiff)}` : formatCHF(Math.abs(tenYearDiff))}
                    </strong>
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
