import { useState } from 'react';

interface BulletPoint {
  lead: string;
  body: string;
}

interface AccordionItem {
  id: string;
  question: string;
  bullets: BulletPoint[];
}

const ITEMS: AccordionItem[] = [
  {
    id: 'excedents',
    question: 'Six excédents consécutifs (+57,6 M CHF en 2025) : pourquoi les impôts restent-ils élevés ?',
    bullets: [
      {
        lead: 'Les chiffres officiels :',
        body: "Aux Comptes 2025, l'État de Neuchâtel a bouclé un 6e exercice positif d'affilée (+57,6 M CHF), avec 819,6 M CHF d'impôts des ménages (+37,6 M CHF de plus que prévu au budget).",
      },
      {
        lead: 'Arguments pour une baisse :',
        body: "La Chambre du commerce (CNCI), Avenir Suisse et le PLR / UDC / Le Centre relèvent la hausse continue des rentrées fiscales et des postes à l'État (2'618 équivalents plein temps) pour demander un allègement rapide de l'impôt.",
      },
      {
        lead: "Arguments du Conseil d'État et de la gauche :",
        body: "Le gouvernement, le PS / Verts et le syndicat SSP mettent en avant la baisse des versements fédéraux (péréquation RPT : −52 M CHF en 2026) et la hausse des coûts de la santé et du social, qui obligent le Budget 2026 à puiser dans les réserves.",
      },
    ],
  },
  {
    id: 'loyers',
    question: 'Les loyers bas compensent-ils vraiment la facture fiscale neuchâteloise ?',
    bullets: [
      {
        lead: 'Loyers plus doux, mais assurance-maladie record :',
        body: "En moyenne cantonale (OFS), les loyers neuchâtelois (1'091 CHF/mois, anciens baux inclus) sont plus bas qu'à Genève (1'573 CHF), Zurich (1'768 CHF) ou Zoug (2'024 CHF). En revanche, les primes LAMal 2026 à Neuchâtel (~572 CHF/mois par adulte) figurent parmi les 4 plus chères de Suisse.",
      },
      {
        lead: 'Qui y perd au final ?',
        body: "Pour une personne seule ou un couple actif dès les revenus moyens (p. ex. 130'000 CHF), le surcoût d'impôts et de LAMal dépasse largement l'économie de loyer face à la Suisse alémanique, au Valais ou à Fribourg — surtout si l'on loue au prix actuel du marché sur le Littoral.",
      },
    ],
  },
  {
    id: 'pistes',
    question: 'Comment d’autres cantons ont-ils baissé leurs impôts (et quelles pistes concrètes à Neuchâtel) ?',
    bullets: [
      {
        lead: 'Les exemples romands récents :',
        body: "Genève (dès 2025) puis Vaud (initiative « Baisse d'impôts 12 % » votée à 53,1 % en septembre 2026, appliquée dès 2027) ont inscrit une baisse directement dans leur loi fiscale, incitant l'État à prioriser ses dépenses.",
      },
      {
        lead: 'Les leviers citoyens à Neuchâtel :',
        body: "Le débat porte sur une réduction graduelle du coefficient cantonal (124 %) ou du barème de la loi fiscale (LCdir). Concrètement, tout citoyen peut saisir le Grand Conseil dès 100 signatures via une motion populaire cantonale, ou lancer une initiative cantonale (4'500 signatures).",
      },
    ],
  },
];

export default function ContextAccordion() {
  const [openItems, setOpenItems] = useState<Record<string, boolean>>({});

  const toggleItem = (id: string) => {
    setOpenItems((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <section aria-label="Questions fréquentes" className="space-y-3 pt-2">
      <h2 className="horology-label">Comprendre les chiffres</h2>
      <div className="divide-y divide-ne-border overflow-hidden rounded-xl border border-ne-border bg-ne-surface">
        {ITEMS.map((item) => {
          const isOpen = Boolean(openItems[item.id]);
          const panelId = `faq-panel-${item.id}`;
          return (
            <div key={item.id}>
              <button
                type="button"
                aria-expanded={isOpen}
                aria-controls={panelId}
                onClick={() => toggleItem(item.id)}
                className="flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-3.5 text-left text-sm font-medium text-ne-text transition-colors hover:bg-ne-bg/40"
              >
                <span>{item.question}</span>
                <span className="shrink-0 font-mono text-ne-green">{isOpen ? '−' : '+'}</span>
              </button>
              {isOpen && (
                <div
                  id={panelId}
                  className="border-t border-ne-border/70 bg-ne-bg/40 px-4 py-3.5 text-xs leading-relaxed text-ne-muted sm:text-sm"
                >
                  <ul className="space-y-2.5">
                    {item.bullets.map((b) => (
                      <li key={b.lead} className="flex gap-2">
                        <span className="mt-1 shrink-0 text-ne-green" aria-hidden="true">
                          •
                        </span>
                        <span>
                          <strong className="font-semibold text-ne-text">{b.lead}</strong> {b.body}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
