import { useMemo } from 'react';
import taxGridRaw from '../data/tax-grid-2026.json';
import { calculateTaxFreedom } from '../lib/insightsEngine';
import type { ReferenceId, TaxComparisonResult } from '../lib/taxEngine';

interface CalendarTabProps {
  taxResult: TaxComparisonResult;
}

const REFERENCE_META = taxGridRaw.referenceMeta as Record<
  ReferenceId,
  { id: string; label: string }
>;

const CALENDAR_MONTHS = ['Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Juin', 'Juil', 'Août', 'Sep', 'Oct', 'Nov', 'Déc'];

export default function CalendarTab({ taxResult }: CalendarTabProps) {
  const freedom = useMemo(() => calculateTaxFreedom(taxResult), [taxResult]);
  const refLabel = REFERENCE_META[taxResult.referenceId]?.label ?? 'Morat / Murten (FR)';

  return (
    <div className="space-y-6">
      {/* Section 1: Tax Freedom Day (Jan 1 -> spring) */}
      <div className="space-y-3.5">
        <div>
          <p className="horology-label">Calendrier annuel (du 1er janvier au 31 décembre)</p>
          <h3 className="mt-1 font-display text-base font-bold text-ne-text sm:text-lg">
            Votre « Jour de libération fiscale » à {taxResult.communeName}
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-ne-muted">
            En partant du 1er janvier, voici la date à partir de laquelle vous avez fini de payer vos impôts directs de
            l&apos;année et commencez enfin à gagner pour vous-même :
          </p>
        </div>

        {/* Side-by-side Tax Freedom date cards */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-ne-red/70 bg-ne-red/12 p-4">
            <p className="text-xs font-semibold tracking-wide text-ne-red uppercase">
              À {taxResult.communeName} (NE)
            </p>
            <p className="mt-1 font-display text-2xl font-bold text-ne-text sm:text-3xl">
              Libre le <span className="text-ne-red">{freedom.neDateLabel}</span>
            </p>
            <p className="mt-1 text-xs text-ne-muted tabular-nums">
              <strong className="font-mono text-ne-text">{freedom.neDays} jours</strong> de revenu absorbés par
              l&apos;impôt en début d&apos;année
            </p>
          </div>

          <div className="rounded-xl border border-ne-flag-green/70 bg-ne-flag-green/12 p-4">
            <p className="text-xs font-semibold tracking-wide text-ne-green uppercase">
              À {refLabel}
            </p>
            <p className="mt-1 font-display text-2xl font-bold text-ne-text sm:text-3xl">
              Libre le <span className="text-ne-green">{freedom.refDateLabel}</span>
            </p>
            <p className="mt-1 text-xs text-ne-muted tabular-nums">
              {freedom.extraDaysVsRef > 0 ? (
                <>
                  Soit <strong className="font-mono text-ne-green">{freedom.extraDaysVsRef} jours gagnés</strong> pour
                  vous chaque année ({freedom.refDays} jours d&apos;impôts)
                </>
              ) : freedom.extraDaysVsRef < 0 ? (
                <>
                  Soit <strong className="font-mono text-ne-text">{Math.abs(freedom.extraDaysVsRef)} jours</strong> de
                  plus qu&apos;à {taxResult.communeName}
                </>
              ) : (
                <>Même durée ({freedom.refDays} jours)</>
              )}
            </p>
          </div>
        </div>

        {/* 12-month visual progress timeline */}
        <div className="rounded-xl border border-ne-border bg-ne-bg/60 p-3.5">
          <div className="relative h-5 w-full overflow-hidden rounded-full bg-ne-border">
            <div
              className="h-full bg-ne-red/85 transition-all duration-300"
              style={{ width: `${Math.max(2, freedom.neYearPct)}%` }}
              title={`${taxResult.communeName} : ${freedom.neDays} jours`}
            />
            <div
              className="absolute inset-y-0 left-0 border-r-2 border-white bg-ne-flag-green/90 transition-all duration-300"
              style={{ width: `${Math.max(1.5, freedom.refYearPct)}%` }}
              title={`${refLabel} : ${freedom.refDays} jours`}
            />
          </div>

          <div className="mt-2 grid grid-cols-12 text-center font-mono text-[9px] text-ne-muted sm:text-[10px]">
            {CALENDAR_MONTHS.map((m) => (
              <span key={m}>{m}</span>
            ))}
          </div>

          <div className="mt-2.5 flex flex-wrap items-center gap-4 text-[11px] text-ne-muted">
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-sm bg-ne-flag-green" />
              <span>
                1er janv. → {freedom.refDateLabel} ({refLabel})
              </span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-sm bg-ne-red" />
              <span>
                1er janv. → {freedom.neDateLabel} ({taxResult.communeName})
              </span>
            </span>
          </div>
        </div>
      </div>

      {/* Section 2: 13-month Swiss salary absorption gauge */}
      <div className="space-y-3 border-t border-ne-border pt-5">
        <div>
          <p className="horology-label">Équivalent en mois de paie (base suisse de 13 salaires)</p>
          <h4 className="mt-1 font-display text-base font-bold text-ne-text">
            Où passe votre 13e salaire ?
          </h4>
          <p className="mt-1 text-xs leading-relaxed text-ne-muted">
            Sur 13 salaires bruts par an, vos impôts directs à{' '}
            <strong className="text-ne-text">{taxResult.communeName}</strong> absorbent{' '}
            <strong className="font-mono text-ne-red">
              {String(freedom.neSalaries13).replace('.', ',')} salaires mensuels
            </strong>{' '}
            (contre{' '}
            <strong className="font-mono text-ne-green">
              {String(freedom.refSalaries13).replace('.', ',')} salaire
            </strong>{' '}
            à {refLabel}) :
          </p>
        </div>

        <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-7 lg:grid-cols-13">
          {freedom.salarySlots.map((slot) => {
            const pct = Math.round(slot.absorbedRatio * 100);
            const isFull = pct >= 99;
            const isPartial = pct > 0 && pct < 99;
            return (
              <div
                key={slot.id}
                className={`relative overflow-hidden rounded-lg border px-1.5 py-2 text-center ${
                  slot.isThirteenth ? 'col-span-2 sm:col-span-2 lg:col-span-1 ' : ''
                }${
                  isFull
                    ? 'border-ne-red/80 bg-ne-red/20'
                    : isPartial
                      ? 'border-ne-red/50 bg-ne-bg/70'
                      : 'border-ne-border bg-ne-bg/40'
                }`}
              >
                {isPartial && (
                  <div
                    className="pointer-events-none absolute inset-y-0 left-0 bg-ne-red/25"
                    style={{ width: `${pct}%` }}
                  />
                )}
                <p
                  className={`relative text-[10px] font-semibold ${
                    slot.isThirteenth ? 'text-ne-text' : 'text-ne-muted'
                  }`}
                >
                  {slot.isThirteenth ? '🎁 13e' : slot.shortLabel}
                </p>
                <p
                  className={`relative mt-0.5 font-mono text-[10px] font-bold tabular-nums ${
                    pct > 0 ? 'text-ne-red' : 'text-ne-green'
                  }`}
                >
                  {isFull ? 'Impôts' : isPartial ? `−${pct} %` : 'À vous'}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
