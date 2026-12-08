import { useEffect, useRef, useState } from 'react';
import {
  LPP_AGE_OPTIONS,
  type CommuneEntry,
  type LppAgeBracket,
  type TaxProfile,
} from '../lib/taxEngine';

interface CalculatorControlsProps {
  communes: CommuneEntry[];
  communeSlug: string;
  onCommuneChange: (slug: string) => void;
  profile: TaxProfile;
  onProfileChange: (profile: TaxProfile) => void;
  grossIncome: number;
  onGrossIncomeChange: (income: number) => void;
  pilier3a: number;
  onPilier3aChange: (val: number) => void;
  wealth: number;
  onWealthChange: (val: number) => void;
  ageBracket: LppAgeBracket;
  onAgeBracketChange: (val: LppAgeBracket) => void;
  extraDeductions: number;
  onExtraDeductionsChange: (val: number) => void;
}

const PROFILE_OPTIONS: { id: TaxProfile; label: string }[] = [
  { id: 'celibataire', label: 'Célibataire' },
  { id: 'marie', label: 'Couple marié' },
  { id: 'famille_2_enfants', label: 'Famille (2 enf.)' },
];

const INCOME_TICKS = [50000, 100000, 150000, 200000, 250000];

export function clampIncome(value: number): number {
  if (!Number.isFinite(value)) return 100000;
  return Math.min(250000, Math.max(50000, Math.round(value)));
}

function formatSwissIntInput(value: number): string {
  const rounded = Math.round(value);
  return String(Math.abs(rounded)).replace(/\B(?=(\d{3})+(?!\d))/g, "'");
}

function parseFlexibleNumber(raw: string): number {
  const cleaned = raw.replace(/['\u2019\s\u00a0\u202f]/g, '');
  if (cleaned === '' || cleaned === '-') return Number.NaN;
  return Number(cleaned);
}

export default function CalculatorControls({
  communes,
  communeSlug,
  onCommuneChange,
  profile,
  onProfileChange,
  grossIncome,
  onGrossIncomeChange,
  pilier3a,
  onPilier3aChange,
  wealth,
  onWealthChange,
  ageBracket,
  onAgeBracketChange,
  extraDeductions,
  onExtraDeductionsChange,
}: CalculatorControlsProps) {
  const [draftIncome, setDraftIncome] = useState<string>(() => formatSwissIntInput(grossIncome));
  const [advOpen, setAdvOpen] = useState<boolean>(false);
  const [draft3a, setDraft3a] = useState<string>(pilier3a > 0 ? String(pilier3a) : '0');
  const [draftWealth, setDraftWealth] = useState<string>(wealth > 0 ? String(wealth) : '0');
  const [draftExtraDed, setDraftExtraDed] = useState<string>(
    extraDeductions > 0 ? String(extraDeductions) : '0',
  );
  const isIncomeFocusedRef = useRef<boolean>(false);
  const is3aFocusedRef = useRef<boolean>(false);
  const isWealthFocusedRef = useRef<boolean>(false);
  const isExtraDedFocusedRef = useRef<boolean>(false);

  useEffect(() => {
    if (!isIncomeFocusedRef.current) {
      setDraftIncome(formatSwissIntInput(grossIncome));
    }
  }, [grossIncome]);

  useEffect(() => {
    if (!is3aFocusedRef.current) {
      setDraft3a(String(pilier3a));
    }
  }, [pilier3a]);

  useEffect(() => {
    if (!isWealthFocusedRef.current) {
      setDraftWealth(String(wealth));
    }
  }, [wealth]);

  useEffect(() => {
    if (!isExtraDedFocusedRef.current) {
      setDraftExtraDed(String(extraDeductions));
    }
  }, [extraDeductions]);

  const handleIncomeDraftChange = (raw: string) => {
    setDraftIncome(raw);
    if (raw.trim() === '') return;
    const parsed = parseFlexibleNumber(raw);
    if (Number.isFinite(parsed) && parsed >= 50000 && parsed <= 250000) {
      onGrossIncomeChange(Math.round(parsed));
    }
  };

  const handleIncomeBlur = () => {
    isIncomeFocusedRef.current = false;
    if (draftIncome.trim() === '') {
      setDraftIncome(formatSwissIntInput(grossIncome));
      return;
    }
    const parsed = parseFlexibleNumber(draftIncome);
    if (!Number.isFinite(parsed)) {
      setDraftIncome(formatSwissIntInput(grossIncome));
      return;
    }
    const clamped = clampIncome(parsed);
    onGrossIncomeChange(clamped);
    setDraftIncome(formatSwissIntInput(clamped));
  };

  const handlePilier3aChange = (raw: string) => {
    setDraft3a(raw);
    if (raw.trim() === '') {
      onPilier3aChange(0);
      return;
    }
    const parsed = Number(raw);
    if (Number.isFinite(parsed)) {
      onPilier3aChange(Math.min(7258, Math.max(0, Math.round(parsed))));
    }
  };

  const handlePilier3aBlur = () => {
    const parsed = Number(draft3a);
    const clamped = Number.isFinite(parsed) ? Math.min(7258, Math.max(0, Math.round(parsed))) : 0;
    onPilier3aChange(clamped);
    setDraft3a(String(clamped));
  };

  const handleWealthChange = (raw: string) => {
    setDraftWealth(raw);
    if (raw.trim() === '') {
      onWealthChange(0);
      return;
    }
    const parsed = Number(raw);
    if (Number.isFinite(parsed)) {
      onWealthChange(Math.max(0, Math.round(parsed)));
    }
  };

  const handleWealthBlur = () => {
    const parsed = Number(draftWealth);
    const clamped = Number.isFinite(parsed) ? Math.max(0, Math.round(parsed)) : 0;
    onWealthChange(clamped);
    setDraftWealth(String(clamped));
  };

  const handleExtraDedChange = (raw: string) => {
    setDraftExtraDed(raw);
    if (raw.trim() === '') {
      onExtraDeductionsChange(0);
      return;
    }
    const parsed = Number(raw);
    if (Number.isFinite(parsed)) {
      onExtraDeductionsChange(Math.min(150000, Math.max(0, Math.round(parsed))));
    }
  };

  const handleExtraDedBlur = () => {
    const parsed = Number(draftExtraDed);
    const clamped = Number.isFinite(parsed) ? Math.min(150000, Math.max(0, Math.round(parsed))) : 0;
    onExtraDeductionsChange(clamped);
    setDraftExtraDed(String(clamped));
  };

  return (
    <section
      aria-label="Paramètres fiscaux"
      className="min-w-0 rounded-xl border border-ne-border bg-ne-surface p-3.5 sm:p-5"
    >
      <div className="space-y-3 sm:space-y-4">
        {/* 1. Neuchatel municipality */}
        <div className="min-w-0">
          <label htmlFor="commune-select" className="horology-label block">
            Votre commune neuchâteloise
          </label>
          <select
            id="commune-select"
            value={communeSlug}
            onChange={(e) => onCommuneChange(e.target.value)}
            className="mt-1 h-10 w-full min-w-0 truncate rounded-lg border border-ne-border bg-ne-bg px-3 text-sm font-medium text-ne-text focus:border-ne-flag-green focus:outline-none"
          >
            {communes.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        {/* 2. Household status (touch targets >= 42px) */}
        <div className="min-w-0">
          <span className="horology-label block" id="profile-group-label">
            Situation familiale
          </span>
          <div
            role="radiogroup"
            aria-labelledby="profile-group-label"
            className="mt-1 grid grid-cols-3 gap-1.5"
          >
            {PROFILE_OPTIONS.map((opt) => {
              const active = profile === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => onProfileChange(opt.id)}
                  className={`flex min-h-[42px] min-w-0 cursor-pointer items-center justify-center rounded-lg border px-1.5 py-2 text-center text-[11px] leading-tight font-medium transition-colors sm:px-2 sm:text-xs ${
                    active
                      ? 'border-ne-flag-green bg-ne-flag-green/20 text-ne-green'
                      : 'border-ne-border bg-ne-bg text-ne-muted hover:border-ne-muted/60 hover:text-ne-text'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* 3. Annual gross income (Swiss formatted 100'000 CHF) */}
        <div className="min-w-0">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="income-number" className="horology-label">
              Revenu brut annuel
            </label>
            <div className="flex items-center gap-1.5">
              <input
                id="income-number"
                type="text"
                inputMode="numeric"
                aria-label="Revenu brut annuel (CHF)"
                value={draftIncome}
                onFocus={() => {
                  isIncomeFocusedRef.current = true;
                }}
                onChange={(e) => handleIncomeDraftChange(e.target.value)}
                onBlur={handleIncomeBlur}
                className="h-9 w-28 rounded-lg border border-ne-border bg-ne-bg px-2.5 text-right font-mono text-sm font-semibold text-ne-text tabular-nums focus:border-ne-flag-green focus:outline-none"
              />
              <span className="font-mono text-xs text-ne-muted">CHF</span>
            </div>
          </div>

          <div className="mt-1.5">
            <input
              id="income-range"
              type="range"
              min={50000}
              max={250000}
              step={1000}
              aria-label="Curseur revenu brut annuel"
              value={grossIncome}
              onChange={(e) => {
                const next = clampIncome(Number(e.target.value));
                onGrossIncomeChange(next);
                setDraftIncome(formatSwissIntInput(next));
              }}
              className="ne-slider w-full"
            />
            <div className="mt-1 flex justify-between text-[10px] font-mono text-ne-muted tabular-nums">
              {INCOME_TICKS.map((tick) => {
                const isNear = Math.abs(grossIncome - tick) <= 10000;
                return (
                  <span key={tick} className={isNear ? 'text-ne-green font-semibold' : ''}>
                    {tick / 1000}k
                  </span>
                );
              })}
            </div>
          </div>
        </div>

        {/* 4. Advanced options (collapsed by default, aligned inputs) */}
        <div className="border-t border-ne-border pt-2">
          <button
            type="button"
            aria-expanded={advOpen}
            aria-controls="advanced-options-panel"
            onClick={() => setAdvOpen((prev) => !prev)}
            className="flex w-full cursor-pointer items-center justify-between py-1 text-left text-xs font-medium text-ne-muted transition-colors hover:text-ne-text"
          >
            <span>Options avancées (LPP, 3e pilier, déductions, fortune)</span>
            <span className="font-mono text-ne-green">{advOpen ? '−' : '+'}</span>
          </button>

          {advOpen && (
            <div id="advanced-options-panel" className="mt-2.5 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="flex min-w-0 flex-col gap-1">
                <label htmlFor="pilier3a-input" className="block truncate text-xs text-ne-muted">
                  Pilier 3a (max 7&apos;258 CHF)
                </label>
                <input
                  id="pilier3a-input"
                  type="number"
                  min={0}
                  max={7258}
                  step={100}
                  aria-label="Pilier 3a (CHF)"
                  value={draft3a}
                  onFocus={() => {
                    is3aFocusedRef.current = true;
                  }}
                  onChange={(e) => handlePilier3aChange(e.target.value)}
                  onBlur={() => {
                    is3aFocusedRef.current = false;
                    handlePilier3aBlur();
                  }}
                  className="h-9 w-full rounded-lg border border-ne-border bg-ne-bg px-2.5 font-mono text-sm text-ne-text tabular-nums focus:border-ne-flag-green focus:outline-none"
                />
              </div>

              <div className="flex min-w-0 flex-col gap-1">
                <label htmlFor="fortune-input" className="block truncate text-xs text-ne-muted">
                  Fortune (dès 50&apos;000 CHF)
                </label>
                <input
                  id="fortune-input"
                  type="number"
                  min={0}
                  step={10000}
                  aria-label="Fortune nette (CHF)"
                  value={draftWealth}
                  onFocus={() => {
                    isWealthFocusedRef.current = true;
                  }}
                  onChange={(e) => handleWealthChange(e.target.value)}
                  onBlur={() => {
                    isWealthFocusedRef.current = false;
                    handleWealthBlur();
                  }}
                  className="h-9 w-full rounded-lg border border-ne-border bg-ne-bg px-2.5 font-mono text-sm text-ne-text tabular-nums focus:border-ne-flag-green focus:outline-none"
                />
              </div>

              <div className="flex min-w-0 flex-col gap-1">
                <label htmlFor="age-bracket-select" className="block truncate text-xs text-ne-muted">
                  Tranche d&apos;âge (LPP)
                </label>
                <select
                  id="age-bracket-select"
                  aria-label="Tranche d'âge (LPP)"
                  value={ageBracket}
                  onChange={(e) => onAgeBracketChange(e.target.value as LppAgeBracket)}
                  className="h-9 w-full min-w-0 truncate rounded-lg border border-ne-border bg-ne-bg px-2.5 text-xs font-medium text-ne-text focus:border-ne-flag-green focus:outline-none"
                >
                  {LPP_AGE_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label} ({opt.rateLabel})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex min-w-0 flex-col gap-1">
                <label htmlFor="extra-deductions-input" className="block truncate text-xs text-ne-muted">
                  Autres déductions (CHF)
                </label>
                <input
                  id="extra-deductions-input"
                  type="number"
                  min={0}
                  max={150000}
                  step={500}
                  aria-label="Autres déductions (CHF)"
                  value={draftExtraDed}
                  onFocus={() => {
                    isExtraDedFocusedRef.current = true;
                  }}
                  onChange={(e) => handleExtraDedChange(e.target.value)}
                  onBlur={() => {
                    isExtraDedFocusedRef.current = false;
                    handleExtraDedBlur();
                  }}
                  className="h-9 w-full rounded-lg border border-ne-border bg-ne-bg px-2.5 font-mono text-sm text-ne-text tabular-nums focus:border-ne-flag-green focus:outline-none"
                />
              </div>

              <p className="text-[10px] leading-snug text-ne-muted sm:col-span-2">
                Autres déductions : trajet effectif, garde d&apos;enfants, rachat 2e pilier, intérêts, dons.
              </p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
