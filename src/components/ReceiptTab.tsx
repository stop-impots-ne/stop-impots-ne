import type { ReceiptResult } from '../lib/receiptEngine';

interface ReceiptTabProps {
  receipt: ReceiptResult;
  communeName: string;
  communeCoeff: number;
  cantonCoeff: number;
  formatCHF: (value: number) => string;
}

const FRIENDLY_CATEGORY_LABELS: Record<string, string> = {
  '0': '🏛️ Administration & Grand Conseil',
  '1': '👮 Police, justice & secours',
  '2': '🎓 Écoles, apprentissages & UniNE',
  '3': '🎭 Culture, sport & loisirs',
  '4': '🏥 Santé, hôpitaux & subsides LAMal',
  '5': '🤝 Aide sociale, familles & AVS/AI',
  '6': '🚆 Routes & transports publics',
  '7': '🌲 Environnement & territoire',
  '8': '⚙️ Économie, emploi & agriculture',
};

export default function ReceiptTab({
  receipt,
  communeName,
  communeCoeff,
  cantonCoeff,
  formatCHF,
}: ReceiptTabProps) {
  const sortedCantonLines = [...receipt.cantonLines].sort((a, b) => b.amountCHF - a.amountCHF || b.sharePct - a.sharePct);

  return (
    <div className="py-1">
      <div className="receipt-paper mx-auto max-w-md rounded-lg border border-ne-border p-4 font-mono text-[#111418] shadow-xl sm:p-5">
        <div className="border-b-2 border-dashed border-[#111418]/30 pb-3 text-center">
          <p className="text-[11px] font-bold uppercase tracking-[0.14em]">
            Où vont vos impôts · Neuchâtel 2026
          </p>
          <p className="mt-0.5 text-xs">
            {communeName} · {receipt.vintage}
          </p>
        </div>

        {/* Section 1: Cantonal share */}
        <div className="border-b border-dashed border-[#111418]/25 py-3">
          <div className="flex items-baseline justify-between gap-2 text-sm font-bold">
            <span>
              Part cantonale <span className="whitespace-nowrap">({cantonCoeff}&nbsp;%)</span>
            </span>
            <span className="shrink-0 tabular-nums">{formatCHF(receipt.partCantonale)}</span>
          </div>
          <ul className="mt-2 space-y-1.5">
            {sortedCantonLines.map((line) => (
              <li key={line.code} className="flex items-start justify-between gap-3 text-xs leading-snug">
                <span className="min-w-0 flex-1">
                  {FRIENDLY_CATEGORY_LABELS[line.code] ?? line.label}{' '}
                  <span className="whitespace-nowrap text-[#111418]/75">
                    ({line.sharePct.toFixed(1).replace('.', ',')}&nbsp;%)
                  </span>
                </span>
                <span className="shrink-0 font-medium tabular-nums">{formatCHF(line.amountCHF)}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Section 2: Municipal share */}
        <div className="flex items-baseline justify-between gap-2 border-b border-dashed border-[#111418]/25 py-2.5 text-sm font-bold">
          <span>
            Part communale · {communeName}{' '}
            <span className="whitespace-nowrap">({communeCoeff}&nbsp;%)</span>
          </span>
          <span className="shrink-0 tabular-nums">{formatCHF(receipt.partCommunale)}</span>
        </div>

        {/* Section 3: Direct federal tax (IFD) */}
        <div className="flex items-baseline justify-between gap-2 border-b-2 border-dashed border-[#111418]/30 py-2.5 text-sm font-bold">
          <span>Confédération · Impôt fédéral direct</span>
          <span className="shrink-0 tabular-nums">{formatCHF(receipt.ifd)}</span>
        </div>

        {/* Total */}
        <div className="flex items-baseline justify-between gap-2 py-3">
          <span className="text-sm font-bold uppercase tracking-wider">Total annuel</span>
          <span className="text-xl font-bold text-[#C81E1E] tabular-nums">{formatCHF(receipt.total)}</span>
        </div>

        {/* Footer note +58.8 M CHF */}
        <div className="border-t border-[#111418]/20 pt-3 text-[11px] leading-relaxed text-[#111418]/85">
          <p>{receipt.financialResultNote.explanation}</p>
          <p className="mt-1.5">
            Source :{' '}
            <a
              href={receipt.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold underline"
            >
              État de Neuchâtel — Comptes 2025 ↗
            </a>
          </p>
        </div>
      </div>
    </div>
  );
}
