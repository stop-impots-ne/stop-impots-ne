import { useEffect, useRef, useState } from 'react';
import { toBlob } from 'html-to-image';
import { toDataURL } from 'qrcode';
import taxGridRaw from '../data/tax-grid-2026.json';
import type { PickEquivalentsResult } from '../lib/equivalentsEngine';
import type { ReferenceId, TaxComparisonResult, TaxProfile } from '../lib/taxEngine';

interface ShareCardModalProps {
  isOpen: boolean;
  onClose: () => void;
  taxResult: TaxComparisonResult;
  equivalents: PickEquivalentsResult;
  onRotateEquivalents: () => void;
  formatCHF: (value: number) => string;
  formatPct: (value: number) => string;
}

const REFERENCE_META = taxGridRaw.referenceMeta as Record<
  ReferenceId,
  { id: string; label: string }
>;

const PROFILE_LABELS: Record<TaxProfile, string> = {
  celibataire: 'Profil célibataire',
  marie: 'Profil couple marié',
  famille_2_enfants: 'Profil famille (2 enfants)',
};

interface ShareCardCanvasProps {
  theme: 'dark' | 'paper';
  maskSalary: boolean;
  taxResult: TaxComparisonResult;
  equivalents: PickEquivalentsResult;
  qrDataUrl: string;
  referenceLabel: string;
  formatCHF: (value: number) => string;
  formatPct: (value: number) => string;
}

function ShareCardCanvas({
  theme,
  maskSalary,
  taxResult,
  equivalents,
  qrDataUrl,
  referenceLabel,
  formatCHF,
  formatPct,
}: ShareCardCanvasProps) {
  const isDark = theme === 'dark';

  const bg = isDark ? '#0B0E11' : '#F8F7F4';
  const surface = isDark ? '#13181F' : '#FFFFFF';
  const border = isDark ? '#232B35' : '#D4D0C5';
  const objectCardBorder = isDark ? '#F4F6F8' : '#111418';
  const text = isDark ? '#F4F6F8' : '#111418';
  const muted = isDark ? '#9AA5B4' : '#4B5563';
  const red = isDark ? '#E13B3B' : '#C81E1E';
  const green = isDark ? '#22C55E' : '#15803D';
  const flagGreen = '#1F9D55';

  const gap = taxResult.annualGap;
  const plaisirText = equivalents.plaisir.textOnlyLabel || equivalents.plaisir.formattedLabel;
  const budgetText = equivalents.budget.textOnlyLabel || equivalents.budget.formattedLabel;

  const anchorFallbacks = ['Genève', 'Lausanne', 'Zoug', 'Zurich'];
  const shortRefCity =
    taxResult.referenceId === 'moyenne_ch'
      ? null
      : referenceLabel.replace(/\s*\([A-Z]{2}\)\s*$/, '').split(' / ')[0].trim();
  const calloutCities = shortRefCity
    ? [shortRefCity, ...anchorFallbacks.filter((c) => c.toLowerCase() !== shortRefCity.toLowerCase())].slice(0, 4)
    : ['Zurich', 'Genève', 'Lausanne', 'Zoug'];
  const calloutCitiesPhrase = `${calloutCities.slice(0, 3).join(', ')} ou ${calloutCities[3]}`;

  return (
    <div
      style={{
        width: '1080px',
        height: '1920px',
        backgroundColor: bg,
        color: text,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        fontFamily: '"Inter Variable", ui-sans-serif, system-ui, sans-serif',
        boxSizing: 'border-box',
      }}
    >
      {/* Top NE tricolor stripe */}
      <div
        style={{
          height: '14px',
          width: '100%',
          background:
            'linear-gradient(90deg, #1F9D55 0%, #1F9D55 33.3333%, #F4F6F8 33.3333%, #F4F6F8 66.6667%, #E13B3B 66.6667%, #E13B3B 100%)',
          flexShrink: 0,
        }}
      />

      <div
        style={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '72px 68px',
        }}
      >
        {/* Tricolor Stop Impots NE header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '24px' }}>
          <div
            style={{
              fontSize: '38px',
              fontWeight: 800,
              letterSpacing: '-0.02em',
              textTransform: 'uppercase',
              display: 'flex',
              alignItems: 'baseline',
              gap: '10px',
            }}
          >
            <span style={{ color: green }}>Stop</span>
            <span style={{ color: text }}>Impôts</span>
            <span style={{ color: red }}>NE</span>
          </div>
          <div
            style={{
              border: `2px solid ${border}`,
              backgroundColor: surface,
              borderRadius: '9999px',
              padding: '12px 24px',
              fontSize: '24px',
              fontWeight: 600,
            }}
          >
            {taxResult.communeName}
          </div>
        </div>

        {maskSalary ? (
          /* ================================================================
             DEFAULT PRIVACY MODE: OBJECT COMPARISON ONLY (ZERO CHF AMOUNTS)
             Two crisp white-bordered object cards + clean unframed callout
             ================================================================ */
          <>
            <div style={{ marginTop: '24px' }}>
              <div
                style={{
                  display: 'inline-block',
                  border: `2px solid ${flagGreen}`,
                  backgroundColor: isDark ? 'rgba(31, 157, 85, 0.16)' : 'rgba(21, 128, 61, 0.1)',
                  color: green,
                  borderRadius: '9999px',
                  padding: '8px 20px',
                  fontSize: '20px',
                  fontWeight: 700,
                  letterSpacing: '0.08em',
                  textTransform: 'uppercase',
                }}
              >
                {PROFILE_LABELS[taxResult.profile]} · Comparaison 2026
              </div>
              <div
                style={{
                  marginTop: '36px',
                  fontSize: '52px',
                  lineHeight: 1.18,
                  fontWeight: 700,
                  letterSpacing: '-0.02em',
                }}
              >
                {gap > 0 ? (
                  <>
                    Chaque année, habiter à{' '}
                    <span style={{ color: red }}>{taxResult.communeName}</span> plutôt qu&apos;à{' '}
                    <span style={{ color: green }}>{referenceLabel}</span> me coûte :
                  </>
                ) : (
                  <>
                    Chaque année à <span style={{ color: red }}>{taxResult.communeName}</span>, mes impôts
                    représentent :
                  </>
                )}
              </div>
            </div>

            {/* Two white-bordered object equivalent cards */}
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '28px',
                marginTop: '28px',
              }}
            >
              <div
                style={{
                  backgroundColor: surface,
                  border: `2.5px solid ${objectCardBorder}`,
                  borderRadius: '28px',
                  padding: '44px 46px',
                  minHeight: '232px',
                  boxSizing: 'border-box',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '32px',
                }}
              >
                <div style={{ fontSize: '96px', lineHeight: 1, flexShrink: 0 }}>
                  {equivalents.plaisir.item.emoji || '🏝️'}
                </div>
                <div>
                  <div
                    style={{
                      fontSize: '20px',
                      letterSpacing: '0.12em',
                      textTransform: 'uppercase',
                      color: muted,
                      fontWeight: 600,
                    }}
                  >
                    En vie quotidienne
                  </div>
                  <div
                    style={{
                      marginTop: '8px',
                      fontSize: '54px',
                      lineHeight: 1.12,
                      fontWeight: 700,
                      color: text,
                    }}
                  >
                    {plaisirText}
                  </div>
                </div>
              </div>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '18px',
                }}
              >
                <div style={{ height: '2px', flex: 1, backgroundColor: border }} />
                <span
                  style={{
                    fontSize: '22px',
                    fontWeight: 700,
                    letterSpacing: '0.16em',
                    color: green,
                    textTransform: 'uppercase',
                  }}
                >
                  ou bien
                </span>
                <div style={{ height: '2px', flex: 1, backgroundColor: border }} />
              </div>

              <div
                style={{
                  backgroundColor: surface,
                  border: `2.5px solid ${objectCardBorder}`,
                  borderRadius: '28px',
                  padding: '44px 46px',
                  minHeight: '232px',
                  boxSizing: 'border-box',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '32px',
                }}
              >
                <div style={{ fontSize: '96px', lineHeight: 1, flexShrink: 0 }}>
                  {equivalents.budget.item.emoji || '🏥'}
                </div>
                <div>
                  <div
                    style={{
                      fontSize: '20px',
                      letterSpacing: '0.12em',
                      textTransform: 'uppercase',
                      color: muted,
                      fontWeight: 600,
                    }}
                  >
                    En budget suisse
                  </div>
                  <div
                    style={{
                      marginTop: '8px',
                      fontSize: '54px',
                      lineHeight: 1.12,
                      fontWeight: 700,
                      color: text,
                    }}
                  >
                    {budgetText}
                  </div>
                </div>
              </div>
            </div>

            {/* Dynamic callout sentence featuring the compared city and major Swiss cities */}
            <div
              style={{
                padding: '12px 24px',
                fontSize: '30px',
                lineHeight: 1.38,
                color: muted,
                textAlign: 'center',
                fontWeight: 500,
              }}
            >
              Et vous, combien vous coûte votre adresse neuchâteloise face à {calloutCitiesPhrase} ?
            </div>
          </>
        ) : (
          /* ================================================================
             FULL FIGURES MODE (When salary mask checkbox is unchecked)
             ================================================================ */
          <>
            <div
              style={{
                marginTop: '28px',
                fontSize: '28px',
                color: text,
                fontWeight: 600,
              }}
            >
              {`${PROFILE_LABELS[taxResult.profile]} · Revenu brut ${formatCHF(taxResult.grossIncome)}`}
            </div>

            {/* Main Hero Block */}
            <div
              style={{
                backgroundColor: surface,
                border: `2px solid ${border}`,
                borderRadius: '28px',
                padding: '54px 48px',
                marginTop: '28px',
              }}
            >
              <div
                style={{
                  fontSize: '22px',
                  letterSpacing: '0.12em',
                  textTransform: 'uppercase',
                  color: muted,
                  fontWeight: 600,
                }}
              >
                Impôt direct annuel estimé (2026)
              </div>
              <div
                style={{
                  marginTop: '12px',
                  fontSize: '104px',
                  lineHeight: 1.05,
                  fontWeight: 700,
                  color: red,
                  fontFamily: '"JetBrains Mono", ui-monospace, monospace',
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {formatCHF(taxResult.total)}
              </div>
              <div
                style={{
                  marginTop: '16px',
                  fontSize: '28px',
                  color: muted,
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                <strong style={{ color: text }}>{formatPct(taxResult.effectiveRatePct)}</strong> du salaire brut ·{' '}
                <strong style={{ color: text }}>{formatCHF(taxResult.monthlyTotal)} / mois</strong>
              </div>
            </div>

            {/* Comparison Block */}
            <div
              style={{
                backgroundColor: surface,
                border: `2px solid ${border}`,
                borderRadius: '24px',
                padding: '42px 44px',
                marginTop: '28px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '24px',
              }}
            >
              <div>
                <div style={{ fontSize: '24px', color: muted }}>
                  {gap >= 0 ? `Écart annuel vs ${referenceLabel}` : `Avantage à ${taxResult.communeName} vs ${referenceLabel}`}
                </div>
                <div
                  style={{
                    marginTop: '8px',
                    fontSize: '58px',
                    fontWeight: 700,
                    color: gap > 0 ? red : gap === 0 ? text : green,
                    fontFamily: '"JetBrains Mono", ui-monospace, monospace',
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {gap > 0 ? `+${formatCHF(gap)} / an` : gap === 0 ? '0 CHF / an' : `−${formatCHF(Math.abs(gap))} / an`}
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: '22px', color: muted, textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                  Sur 10 ans
                </div>
                <div
                  style={{
                    marginTop: '6px',
                    fontSize: '38px',
                    fontWeight: 700,
                    color: gap > 0 ? red : gap === 0 ? text : green,
                    fontFamily: '"JetBrains Mono", ui-monospace, monospace',
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {gap > 0 ? `+${formatCHF(taxResult.tenYearGap)}` : gap === 0 ? '0 CHF' : `−${formatCHF(Math.abs(taxResult.tenYearGap))}`}
                </div>
              </div>
            </div>

            {/* Equivalents */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: '24px',
                marginTop: '28px',
              }}
            >
              <div
                style={{
                  backgroundColor: surface,
                  border: `2px solid ${objectCardBorder}`,
                  borderRadius: '20px',
                  padding: '32px 28px',
                }}
              >
                <div style={{ fontSize: '20px', color: muted, textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                  Vie quotidienne
                </div>
                <div style={{ marginTop: '10px', fontSize: '30px', fontWeight: 700 }}>
                  {equivalents.plaisir.formattedLabel}
                </div>
              </div>
              <div
                style={{
                  backgroundColor: surface,
                  border: `2px solid ${objectCardBorder}`,
                  borderRadius: '20px',
                  padding: '32px 28px',
                }}
              >
                <div style={{ fontSize: '20px', color: muted, textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                  Budget suisse
                </div>
                <div style={{ marginTop: '10px', fontSize: '30px', fontWeight: 700 }}>
                  {equivalents.budget.formattedLabel}
                </div>
              </div>
            </div>
          </>
        )}

        {/* Footer with local QR */}
        <div
          style={{
            marginTop: '36px',
            paddingTop: '22px',
            borderTop: `2px solid ${border}`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '24px',
          }}
        >
          <div>
            <div style={{ fontSize: '34px', fontWeight: 700, letterSpacing: '-0.01em' }}>stop-impots-ne.ch</div>
            <div style={{ marginTop: '6px', fontSize: '22px', color: muted }}>
              Comparez votre commune en 5 secondes · Chiffres officiels 2026
            </div>
          </div>
          {qrDataUrl && (
            <img
              src={qrDataUrl}
              alt="QR code stop-impots-ne.ch"
              width={136}
              height={136}
              style={{
                width: '136px',
                height: '136px',
                borderRadius: '14px',
                border: `2px solid ${border}`,
                backgroundColor: surface,
                padding: '6px',
              }}
            />
          )}
        </div>
      </div>
    </div>
  );
}

export default function ShareCardModal({
  isOpen,
  onClose,
  taxResult,
  equivalents,
  onRotateEquivalents,
  formatCHF,
  formatPct,
}: ShareCardModalProps) {
  const [theme, setTheme] = useState<'dark' | 'paper'>('dark');
  const [maskSalary, setMaskSalary] = useState<boolean>(true);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [canNativeShareFile, setCanNativeShareFile] = useState<boolean>(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const captureRef = useRef<HTMLDivElement | null>(null);
  const qrPromiseRef = useRef<Promise<string | null> | null>(null);

  const shareUrl = maskSalary
    ? `https://stop-impots-ne.ch/?c=${taxResult.communeSlug}&p=${taxResult.profile}`
    : `https://stop-impots-ne.ch/?c=${taxResult.communeSlug}&p=${taxResult.profile}&r=${taxResult.grossIncome}`;

  const referenceLabel = REFERENCE_META[taxResult.referenceId]?.label ?? 'Morat / Murten (FR)';

  const whatsappText = maskSalary
    ? taxResult.annualGap > 0
      ? `À ${taxResult.communeName} vs ${referenceLabel}, l'écart d'impôts annuel me coûte l'équivalent de ${equivalents.plaisir.formattedLabel} (ou ${equivalents.budget.formattedLabel}). Et dans votre commune ? ${shareUrl}`
      : `À ${taxResult.communeName}, mes impôts annuels représentent ${equivalents.plaisir.formattedLabel} (ou ${equivalents.budget.formattedLabel}). Simulez votre commune sur ${shareUrl}`
    : `À ${taxResult.communeName} (${PROFILE_LABELS[taxResult.profile]}, ${formatCHF(taxResult.grossIncome)} brut), l'impôt direct annuel estimé est de ${formatCHF(taxResult.total)}. Simulez votre commune sur ${shareUrl}`;

  // api.whatsapp.com/send?text= reliably opens the contact picker with prefilled text on iOS & Android
  const whatsappHref = `https://api.whatsapp.com/send?text=${encodeURIComponent(whatsappText)}`;

  useEffect(() => {
    if (!isOpen) return;
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function' && typeof navigator.canShare === 'function' && typeof File === 'function') {
        const probe = new File([new Uint8Array([137, 80, 78, 71])], 'probe.png', { type: 'image/png' });
        setCanNativeShareFile(navigator.canShare({ files: [probe] }));
      } else {
        setCanNativeShareFile(false);
      }
    } catch {
      setCanNativeShareFile(false);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    const isDark = theme === 'dark';
    setExportError(null);
    const pendingQr = toDataURL(shareUrl, {
      width: 240,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: {
        dark: isDark ? '#F4F6F8' : '#111418',
        light: isDark ? '#13181F' : '#FFFFFF',
      },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
        return url;
      })
      .catch(() => {
        if (active) {
          setQrDataUrl('');
          setExportError('Impossible de générer le QR code local.');
        }
        return null;
      });
    qrPromiseRef.current = pendingQr;

    return () => {
      active = false;
    };
  }, [isOpen, shareUrl, theme]);

  if (!isOpen) return null;

  const cardW = 1080;
  const cardH = 1920;
  const previewScale = 0.19;
  const exportFileName = `stop-impots-ne-${taxResult.communeSlug}-comparatif.png`;

  const renderCardBlob = async (): Promise<Blob | null> => {
    if (!captureRef.current) return null;
    if (qrPromiseRef.current) {
      const resolvedQr = await qrPromiseRef.current;
      if (!resolvedQr) {
        setExportError('Le QR code local n’est pas prêt pour le téléchargement.');
        return null;
      }
      await new Promise<void>((resolve) => {
        requestAnimationFrame(() => resolve());
      });
    }
    if (document.fonts?.ready) {
      await document.fonts.ready;
    }
    // Safari/WebKit sometimes produces an empty SVG/Canvas on the very first pass before decoded images settle
    let blob = await toBlob(captureRef.current, {
      width: cardW,
      height: cardH,
      pixelRatio: 1,
      cacheBust: false,
      backgroundColor: theme === 'dark' ? '#0B0E11' : '#F8F7F4',
    });
    if (!blob || blob.size < 12000) {
      blob = await toBlob(captureRef.current, {
        width: cardW,
        height: cardH,
        pixelRatio: 1,
        cacheBust: false,
        backgroundColor: theme === 'dark' ? '#0B0E11' : '#F8F7F4',
      });
    }
    if (!blob) {
      setExportError("Impossible de créer l'image. Veuillez réessayer.");
      return null;
    }
    return blob;
  };

  const triggerBlobDownload = (blob: Blob) => {
    const blobUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = exportFileName;
    link.rel = 'noopener';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    // Keep Blob URL alive long enough for iOS Safari's asynchronous "Download" confirmation sheet
    window.setTimeout(() => {
      URL.revokeObjectURL(blobUrl);
    }, 60000);
  };

  const handleDownloadPng = async () => {
    if (!captureRef.current || isExporting || !qrDataUrl) return;
    setIsExporting(true);
    setExportError(null);
    try {
      const blob = await renderCardBlob();
      if (!blob) return;
      triggerBlobDownload(blob);
    } catch {
      setExportError("Impossible de créer l'image. Veuillez réessayer.");
    } finally {
      setIsExporting(false);
    }
  };

  const handleNativeShareImage = async () => {
    if (!captureRef.current || isExporting || !qrDataUrl) return;
    setIsExporting(true);
    setExportError(null);
    try {
      const blob = await renderCardBlob();
      if (!blob) return;
      const file = new File([blob], exportFileName, { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: 'Stop Impôts NE — Mon comparatif fiscal',
          text: whatsappText,
        });
      } else {
        triggerBlobDownload(blob);
      }
    } catch (err) {
      // Ignore user cancellation of the native iOS/Android share sheet
      if (err instanceof Error && err.name === 'AbortError') return;
      setExportError("Impossible d'ouvrir le partage natif. Essayez « Télécharger l'image ».");
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Envoyer mon comparatif (WhatsApp/Story)"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/80 p-3 sm:items-center sm:p-4"
    >
      <div className="relative my-auto w-full max-w-lg rounded-2xl border border-ne-border bg-ne-surface p-4 text-ne-text shadow-2xl sm:p-5">
        <div className="flex items-center justify-between gap-2 border-b border-ne-border pb-3">
          <div className="min-w-0">
            <p className="horology-label">WhatsApp, SMS ou Story</p>
            <h2 className="font-display text-base font-bold text-ne-text sm:text-lg">
              Envoyer mon comparatif
            </h2>
          </div>
          <button
            type="button"
            aria-label="Fermer"
            onClick={onClose}
            className="shrink-0 cursor-pointer rounded-lg border border-ne-border bg-ne-bg px-3 py-1.5 text-xs font-semibold whitespace-nowrap text-ne-muted hover:border-ne-text hover:text-ne-text sm:text-sm"
          >
            ✕ Fermer
          </button>
        </div>

        {/* Options */}
        <div className="mt-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="horology-label">Style de l&apos;image</span>
            <div className="inline-grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => setTheme('dark')}
                className={`cursor-pointer rounded-md border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap ${
                  theme === 'dark'
                    ? 'border-ne-flag-green bg-ne-flag-green/20 text-ne-green'
                    : 'border-ne-border bg-ne-bg text-ne-muted'
                }`}
              >
                Sombre
              </button>
              <button
                type="button"
                onClick={() => setTheme('paper')}
                className={`cursor-pointer rounded-md border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap ${
                  theme === 'paper'
                    ? 'border-ne-flag-green bg-ne-flag-green/20 text-ne-green'
                    : 'border-ne-border bg-ne-bg text-ne-muted'
                }`}
              >
                Papier clair
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-ne-border bg-ne-bg/60 px-3 py-2">
            <label className="flex cursor-pointer items-center gap-2.5 text-xs font-medium text-ne-text">
              <input
                type="checkbox"
                checked={maskSalary}
                onChange={(e) => setMaskSalary(e.target.checked)}
                className="h-4 w-4 shrink-0 accent-[#1F9D55]"
              />
              <span>Masquer mon salaire (afficher uniquement des objets)</span>
            </label>
            <button
              type="button"
              onClick={onRotateEquivalents}
              className="cursor-pointer rounded-md border border-ne-flag-green/60 bg-ne-flag-green/15 px-2.5 py-1 text-[11px] font-medium whitespace-nowrap text-ne-green hover:border-ne-green hover:bg-ne-flag-green/25"
            >
              Autres objets 🎲
            </button>
          </div>
        </div>

        {/* Scaled Visible Preview */}
        <div className="mt-3 flex justify-center">
          <div
            className="overflow-hidden rounded-xl border border-ne-border shadow-lg"
            style={{
              width: `${Math.round(cardW * previewScale)}px`,
              height: `${Math.round(cardH * previewScale)}px`,
            }}
          >
            <div
              style={{
                width: `${cardW}px`,
                height: `${cardH}px`,
                transform: `scale(${previewScale})`,
                transformOrigin: 'top left',
              }}
            >
              <ShareCardCanvas
                theme={theme}
                maskSalary={maskSalary}
                taxResult={taxResult}
                equivalents={equivalents}
                qrDataUrl={qrDataUrl}
                referenceLabel={referenceLabel}
                formatCHF={formatCHF}
                formatPct={formatPct}
              />
            </div>
          </div>
        </div>

        {/* Offscreen full-resolution normal-flow capture node */}
        <div
          aria-hidden="true"
          style={{
            position: 'fixed',
            left: '-12000px',
            top: '0px',
            width: `${cardW}px`,
            height: `${cardH}px`,
            pointerEvents: 'none',
            overflow: 'hidden',
          }}
        >
          <div ref={captureRef} style={{ width: `${cardW}px`, height: `${cardH}px` }}>
            <ShareCardCanvas
              theme={theme}
              maskSalary={maskSalary}
              taxResult={taxResult}
              equivalents={equivalents}
              qrDataUrl={qrDataUrl}
              referenceLabel={referenceLabel}
              formatCHF={formatCHF}
              formatPct={formatPct}
            />
          </div>
        </div>

        {/* Actions */}
        <div className="mt-4 space-y-2">
          {canNativeShareFile && (
            <button
              type="button"
              disabled={isExporting || !qrDataUrl}
              onClick={handleNativeShareImage}
              className="w-full cursor-pointer rounded-lg bg-ne-flag-green px-4 py-2.5 text-center font-display text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isExporting ? "Préparation de l'image…" : '📲 Partager l’image (Story, WhatsApp, Photos…)'}
            </button>
          )}

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              disabled={isExporting || !qrDataUrl}
              onClick={handleDownloadPng}
              className="cursor-pointer rounded-lg bg-ne-paper-red px-4 py-2.5 text-center font-display text-sm font-semibold text-ne-text transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isExporting ? "Création de l'image…" : !qrDataUrl ? 'Préparation…' : "Télécharger l'image"}
            </button>

            <a
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center rounded-lg border border-ne-flag-green bg-ne-flag-green/20 px-4 py-2.5 text-center font-display text-sm font-semibold text-ne-text transition-colors hover:bg-ne-flag-green/30"
            >
              Envoyer le lien WhatsApp
            </a>
          </div>
        </div>

        {exportError && (
          <p role="alert" className="mt-2 text-center text-xs font-medium text-ne-red">
            {exportError}
          </p>
        )}

        <p className="mt-2.5 text-center text-[11px] text-ne-muted">
          Image créée directement sur votre appareil : votre salaire reste 100 % confidentiel.
        </p>
      </div>
    </div>
  );
}
