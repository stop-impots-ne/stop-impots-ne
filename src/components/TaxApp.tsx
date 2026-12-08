import { useEffect, useMemo, useRef, useState } from 'react';
import communesRaw from '../data/communes-ne.json';
import { pickEquivalents } from '../lib/equivalentsEngine';
import { calculateReceipt } from '../lib/receiptEngine';
import {
  calculateTaxComparison,
  DEFAULT_LPP_AGE_BRACKET,
  type CommuneEntry,
  type LppAgeBracket,
  type ReferenceId,
  type TaxProfile,
} from '../lib/taxEngine';
import CalculatorControls, { clampIncome } from './CalculatorControls';
import CalendarTab from './CalendarTab';
import CompareTab from './CompareTab';
import ImpactHero from './ImpactHero';
import ReceiptTab from './ReceiptTab';
import ShareCardModal from './ShareCardModal';
import SwissMapTab from './SwissMapTab';
import TaxCutTab from './TaxCutTab';
import Wealth20YTab from './Wealth20YTab';

type DetailTabId = 'comparer' | 'carte' | 'calendrier' | 'patrimoine' | 'baisse' | 'ticket';

const HASH_TO_TAB: Record<string, DetailTabId> = {
  '#comparer': 'comparer',
  '#carte': 'carte',
  '#calendrier': 'calendrier',
  '#patrimoine': 'patrimoine',
  '#20ans': 'patrimoine',
  '#baisse': 'baisse',
  '#ticket': 'ticket',
};

interface TaxAppProps {
  initialCommuneSlug?: string;
}

const COMMUNES = communesRaw as CommuneEntry[];
const COMMUNE_SLUG_SET = new Set(COMMUNES.map((c) => c.slug));
const VALID_PROFILES = new Set<TaxProfile>(['celibataire', 'marie', 'famille_2_enfants']);

export function formatCHF(value: number): string {
  const rounded = Math.round(value);
  const abs = Math.abs(rounded);
  const formatted = String(abs).replace(/\B(?=(\d{3})+(?!\d))/g, "'");
  return `${rounded < 0 ? '-' : ''}${formatted} CHF`;
}

export function formatPct(value: number): string {
  return `${value.toFixed(1).replace('.', ',')} %`;
}

export default function TaxApp({ initialCommuneSlug = 'neuchatel' }: TaxAppProps) {
  const safeInitialSlug = COMMUNE_SLUG_SET.has(initialCommuneSlug) ? initialCommuneSlug : 'neuchatel';

  const [communeSlug, setCommuneSlug] = useState<string>(safeInitialSlug);
  const [profile, setProfile] = useState<TaxProfile>('celibataire');
  const [grossIncome, setGrossIncome] = useState<number>(100000);
  const [pilier3a, setPilier3a] = useState<number>(0);
  const [wealth, setWealth] = useState<number>(0);
  const [ageBracket, setAgeBracket] = useState<LppAgeBracket>(DEFAULT_LPP_AGE_BRACKET);
  const [extraDeductions, setExtraDeductions] = useState<number>(0);
  const [referenceId, setReferenceId] = useState<ReferenceId>('zurich_zh');
  const [includeLivingCosts, setIncludeLivingCosts] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<DetailTabId>('comparer');
  const [rotationStep, setRotationStep] = useState<number>(0);
  const [lastEqIds, setLastEqIds] = useState<{ excludePlaisirId?: string; excludeBudgetId?: string }>({});
  const [isShareOpen, setIsShareOpen] = useState<boolean>(false);

  const [urlHydrated, setUrlHydrated] = useState<boolean>(false);
  const shouldSyncUrlRef = useRef<boolean>(false);

  // Post-mount URL query parsing (?c=&p=&r=) avoids React 19 SSR hydration mismatch
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const hasParams = Array.from(params.keys()).length > 0;
    if (hasParams) {
      shouldSyncUrlRef.current = true;
    }

    const rawC = params.get('c');
    if (rawC && COMMUNE_SLUG_SET.has(rawC)) {
      setCommuneSlug(rawC);
    } else if (rawC) {
      setCommuneSlug(safeInitialSlug);
    }

    const rawP = params.get('p') as TaxProfile | null;
    if (rawP && VALID_PROFILES.has(rawP)) {
      setProfile(rawP);
    }

    const rawR = params.get('r');
    if (rawR !== null && rawR.trim() !== '') {
      const parsed = Number(rawR);
      if (Number.isFinite(parsed)) {
        setGrossIncome(clampIncome(parsed));
      }
    }

    setUrlHydrated(true);
  }, [safeInitialSlug]);

  // Sync section tabs from URL hash (#comparer, #carte, #calendrier, #patrimoine, #baisse, #ticket) & header quick-jump links
  useEffect(() => {
    const applyHash = (scrollIntoViewOnMatch: boolean) => {
      const hash = window.location.hash.toLowerCase();
      const matched = HASH_TO_TAB[hash];
      if (matched) {
        setActiveTab(matched);
        if (scrollIntoViewOnMatch) {
          document.getElementById('analyse-detaillee')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }
    };

    applyHash(Boolean(HASH_TO_TAB[window.location.hash.toLowerCase()]));

    const onHashChange = () => applyHash(true);
    const onHeaderNavClick = (e: MouseEvent) => {
      const anchor = (e.target as HTMLElement | null)?.closest?.('a[data-tab-jump]') as HTMLAnchorElement | null;
      if (!anchor) return;
      const tabTarget = anchor.getAttribute('data-tab-jump') as DetailTabId | null;
      if (!tabTarget) return;
      e.preventDefault();
      const nextHash = `#${tabTarget}`;
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}${nextHash}`);
      setActiveTab(tabTarget);
      document.getElementById('analyse-detaillee')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };

    window.addEventListener('hashchange', onHashChange);
    document.addEventListener('click', onHeaderNavClick);
    return () => {
      window.removeEventListener('hashchange', onHashChange);
      document.removeEventListener('click', onHeaderNavClick);
    };
  }, []);

  // Bidirectional URL query sync without page reload
  useEffect(() => {
    if (!urlHydrated || !shouldSyncUrlRef.current) return;
    const params = new URLSearchParams(window.location.search);
    params.set('c', communeSlug);
    params.set('p', profile);
    params.set('r', String(grossIncome));
    const nextUrl = `${window.location.pathname}?${params.toString()}${window.location.hash}`;
    window.history.replaceState(null, '', nextUrl);
  }, [urlHydrated, communeSlug, profile, grossIncome]);

  const handleCommuneChange = (next: string) => {
    shouldSyncUrlRef.current = true;
    setCommuneSlug(COMMUNE_SLUG_SET.has(next) ? next : safeInitialSlug);
  };

  const handleProfileChange = (next: TaxProfile) => {
    shouldSyncUrlRef.current = true;
    setProfile(next);
  };

  const handleGrossIncomeChange = (next: number) => {
    shouldSyncUrlRef.current = true;
    setGrossIncome(clampIncome(next));
  };

  const taxResult = useMemo(
    () =>
      calculateTaxComparison({
        communeSlug,
        profile,
        grossIncome,
        pilier3a,
        wealth,
        ageBracket,
        extraDeductions,
        referenceId,
        includeLivingCosts,
      }),
    [communeSlug, profile, grossIncome, pilier3a, wealth, ageBracket, extraDeductions, referenceId, includeLivingCosts],
  );

  const receiptResult = useMemo(
    () =>
      calculateReceipt({
        partCantonale: taxResult.partCantonale,
        partCommunale: taxResult.partCommunale,
        ifd: taxResult.ifd,
      }),
    [taxResult.partCantonale, taxResult.partCommunale, taxResult.ifd],
  );

  const eqBasisAmount = taxResult.annualGap > 0 ? taxResult.annualGap : taxResult.total;
  const equivalentsResult = useMemo(
    () =>
      pickEquivalents({
        amountCHF: eqBasisAmount,
        excludePlaisirId: lastEqIds.excludePlaisirId,
        excludeBudgetId: lastEqIds.excludeBudgetId,
        rotationStep,
      }),
    [eqBasisAmount, lastEqIds.excludePlaisirId, lastEqIds.excludeBudgetId, rotationStep],
  );

  const handleRotateEquivalents = () => {
    setLastEqIds({
      excludePlaisirId: equivalentsResult.plaisir.item.id,
      excludeBudgetId: equivalentsResult.budget.item.id,
    });
    setRotationStep((prev) => prev + 1);
  };

  return (
    <div className="mx-auto max-w-5xl space-y-5 px-4 pt-3 pb-8 sm:space-y-6 sm:px-6 sm:pt-6">
      <div>
        <h1 className="font-display text-xl leading-tight font-bold tracking-tight text-ne-text sm:text-3xl">
          Neuchâtel : combien vous coûte votre adresse ?
        </h1>
      </div>

      {/* Screen 1 & Screen 2: Calculator controls and impact hero */}
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12 lg:gap-6">
        <div className="min-w-0 lg:col-span-5">
          <CalculatorControls
            communes={COMMUNES}
            communeSlug={communeSlug}
            onCommuneChange={handleCommuneChange}
            profile={profile}
            onProfileChange={handleProfileChange}
            grossIncome={grossIncome}
            onGrossIncomeChange={handleGrossIncomeChange}
            pilier3a={pilier3a}
            onPilier3aChange={setPilier3a}
            wealth={wealth}
            onWealthChange={setWealth}
            ageBracket={ageBracket}
            onAgeBracketChange={setAgeBracket}
            extraDeductions={extraDeductions}
            onExtraDeductionsChange={setExtraDeductions}
          />
        </div>

        <div className="min-w-0 lg:col-span-7">
          <ImpactHero
            taxResult={taxResult}
            referenceId={referenceId}
            onReferenceChange={setReferenceId}
            equivalents={equivalentsResult}
            onRotateEquivalents={handleRotateEquivalents}
            onOpenShare={() => setIsShareOpen(true)}
            formatCHF={formatCHF}
            formatPct={formatPct}
          />
        </div>
      </div>

      {/* Screen 3: 6 dedicated analysis tabs */}
      <section
        id="analyse-detaillee"
        aria-label="Analyse détaillée"
        className="overflow-hidden rounded-xl border border-ne-border bg-ne-surface"
      >
        <div
          role="tablist"
          aria-label="Vue détaillée"
          className="grid grid-cols-2 border-b border-ne-border sm:grid-cols-3 lg:grid-cols-6"
        >
          <button
            type="button"
            role="tab"
            id="tab-comparer"
            aria-selected={activeTab === 'comparer'}
            aria-controls="panel-detail"
            onClick={() => setActiveTab('comparer')}
            className={`cursor-pointer border-b-2 px-1.5 py-2.5 text-center font-display text-[11px] font-semibold transition-colors sm:px-2 sm:py-3 xl:text-xs ${
              activeTab === 'comparer'
                ? 'border-ne-green bg-ne-bg/40 text-ne-green'
                : 'border-transparent text-ne-muted hover:text-ne-text'
            }`}
          >
            📊 Comparer
          </button>
          <button
            type="button"
            role="tab"
            id="tab-carte"
            aria-selected={activeTab === 'carte'}
            aria-controls="panel-detail"
            onClick={() => setActiveTab('carte')}
            className={`cursor-pointer border-b-2 px-1.5 py-2.5 text-center font-display text-[11px] font-semibold transition-colors sm:px-2 sm:py-3 xl:text-xs ${
              activeTab === 'carte'
                ? 'border-ne-green bg-ne-bg/40 text-ne-green'
                : 'border-transparent text-ne-muted hover:text-ne-text'
            }`}
          >
            🗺️ Carte suisse
          </button>
          <button
            type="button"
            role="tab"
            id="tab-calendrier"
            aria-selected={activeTab === 'calendrier'}
            aria-controls="panel-detail"
            onClick={() => setActiveTab('calendrier')}
            className={`cursor-pointer border-b-2 px-1.5 py-2.5 text-center font-display text-[11px] font-semibold transition-colors sm:px-2 sm:py-3 xl:text-xs ${
              activeTab === 'calendrier'
                ? 'border-ne-green bg-ne-bg/40 text-ne-green'
                : 'border-transparent text-ne-muted hover:text-ne-text'
            }`}
          >
            📅 Calendrier
          </button>
          <button
            type="button"
            role="tab"
            id="tab-patrimoine"
            aria-selected={activeTab === 'patrimoine'}
            aria-controls="panel-detail"
            onClick={() => setActiveTab('patrimoine')}
            className={`cursor-pointer border-b-2 px-1.5 py-2.5 text-center font-display text-[11px] font-semibold transition-colors sm:px-2 sm:py-3 xl:text-xs ${
              activeTab === 'patrimoine'
                ? 'border-ne-green bg-ne-bg/40 text-ne-green'
                : 'border-transparent text-ne-muted hover:text-ne-text'
            }`}
          >
            📈 Patrimoine 20 ans
          </button>
          <button
            type="button"
            role="tab"
            id="tab-baisse"
            aria-selected={activeTab === 'baisse'}
            aria-controls="panel-detail"
            onClick={() => setActiveTab('baisse')}
            className={`cursor-pointer border-b-2 px-1.5 py-2.5 text-center font-display text-[11px] font-semibold transition-colors sm:px-2 sm:py-3 xl:text-xs ${
              activeTab === 'baisse'
                ? 'border-ne-green bg-ne-bg/40 text-ne-green'
                : 'border-transparent text-ne-muted hover:text-ne-text'
            }`}
          >
            📉 Simuler une baisse
          </button>
          <button
            type="button"
            role="tab"
            id="tab-ticket"
            aria-selected={activeTab === 'ticket'}
            aria-controls="panel-detail"
            onClick={() => setActiveTab('ticket')}
            className={`cursor-pointer border-b-2 px-1.5 py-2.5 text-center font-display text-[11px] font-semibold transition-colors sm:px-2 sm:py-3 xl:text-xs ${
              activeTab === 'ticket'
                ? 'border-ne-green bg-ne-bg/40 text-ne-green'
                : 'border-transparent text-ne-muted hover:text-ne-text'
            }`}
          >
            🧾 Mon ticket de caisse
          </button>
        </div>

        <div
          role="tabpanel"
          id="panel-detail"
          aria-labelledby={`tab-${activeTab}`}
          className="p-4 sm:p-5"
        >
          {activeTab === 'comparer' ? (
            <CompareTab
              taxResult={taxResult}
              includeLivingCosts={includeLivingCosts}
              onToggleLivingCosts={setIncludeLivingCosts}
              onSelectReference={setReferenceId}
              formatCHF={formatCHF}
            />
          ) : activeTab === 'carte' ? (
            <SwissMapTab
              taxResult={taxResult}
              includeLivingCosts={includeLivingCosts}
              onToggleLivingCosts={setIncludeLivingCosts}
              onSelectReference={setReferenceId}
              formatCHF={formatCHF}
            />
          ) : activeTab === 'calendrier' ? (
            <CalendarTab taxResult={taxResult} />
          ) : activeTab === 'patrimoine' ? (
            <Wealth20YTab taxResult={taxResult} formatCHF={formatCHF} />
          ) : activeTab === 'baisse' ? (
            <TaxCutTab taxResult={taxResult} formatCHF={formatCHF} />
          ) : (
            <ReceiptTab
              receipt={receiptResult}
              communeName={taxResult.communeName}
              communeCoeff={taxResult.communeCoeff}
              cantonCoeff={taxResult.cantonCoeff}
              formatCHF={formatCHF}
            />
          )}
        </div>
      </section>

      <ShareCardModal
        isOpen={isShareOpen}
        onClose={() => setIsShareOpen(false)}
        taxResult={taxResult}
        equivalents={equivalentsResult}
        onRotateEquivalents={handleRotateEquivalents}
        formatCHF={formatCHF}
        formatPct={formatPct}
      />
    </div>
  );
}
