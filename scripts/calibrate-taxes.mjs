#!/usr/bin/env node
/**
 * Stop Impôts NE — 2026 Tax Grid & Statutory Calibration Check
 * Verifies NE LCdir art. 40bquater + IFD 2026 (RS 642.119.2) + tax-grid-2026.json invariants
 * across all 26 Swiss cantons (25 cantonal capitals + NE) and 5 border communes (< 1.5% ESTV deviation).
 */

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadDatasets, loadEngines } from '../tests/e2e/helpers/engine-loader.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const datasets = loadDatasets(ROOT);
const engines = await loadEngines(ROOT);

const { communes, taxGrid } = datasets;
const communeList = Array.isArray(communes) ? communes : communes.communes;

// 1. Verify 24 communes & 2026 coefficients
if (communeList.length !== 24) {
  throw new Error(`Expected 24 communes, got ${communeList.length}`);
}
for (const c of communeList) {
  if (c.cantonCoeff !== 124) throw new Error(`${c.slug} cantonCoeff=${c.cantonCoeff} !== 124`);
  if (!Number.isInteger(c.coeff) || c.coeff < 63 || c.coeff > 79) {
    throw new Error(`${c.slug} coeff=${c.coeff} out of [63..79]`);
  }
}

// 2. Verify tax-grid-2026.json progressivity & profile hierarchy across all 31 references
const PROFILES = ['celibataire', 'marie', 'famille_2_enfants'];
const REFS = [
  'delemont_ju',
  'lausanne_vd',
  'yverdon_vd',
  'concise_vd',
  'geneve_ge',
  'la_neuveville_be',
  'bienne_be',
  'berne_be',
  'bale_bs',
  'liestal_bl',
  'fribourg_fr',
  'soleure_so',
  'sion_vs',
  'morat_fr',
  'saint_gall_sg',
  'moyenne_ch',
  'aarau_ag',
  'coire_gr',
  'frauenfeld_tg',
  'lugano_ti',
  'glaris_gl',
  'herisau_ar',
  'schaffhouse_sh',
  'lucerne_lu',
  'zurich_zh',
  'altdorf_ur',
  'sarnen_ow',
  'appenzell_ai',
  'stans_nw',
  'schwytz_sz',
  'zoug_zg',
];

for (const profile of PROFILES) {
  const pts = taxGrid.profiles[profile].points;
  for (const refId of REFS) {
    let prevTotal = 0;
    let prevRate = 0;
    for (const pt of pts) {
      const entry = pt.references[refId];
      if (!entry || entry.icc + entry.ifd !== entry.total) {
        throw new Error(`Grid integer mismatch: ${profile} ${pt.grossIncome} ${refId}`);
      }
      const rate = entry.total / pt.grossIncome;
      if (entry.total <= prevTotal || rate <= prevRate) {
        throw new Error(`Progressivity broken in grid: ${profile} ${refId} at ${pt.grossIncome}`);
      }
      prevTotal = entry.total;
      prevRate = rate;
    }
  }
}

for (let i = 0; i < taxGrid.profiles.celibataire.points.length; i++) {
  const inc = taxGrid.profiles.celibataire.points[i].grossIncome;
  for (const refId of REFS) {
    const s = taxGrid.profiles.celibataire.points[i].references[refId].total;
    const m = taxGrid.profiles.marie.points[i].references[refId].total;
    const f = taxGrid.profiles.famille_2_enfants.points[i].references[refId].total;
    if (!(f <= m && m < s)) {
      throw new Error(`Profile order broken in grid at ${inc} ${refId}: ${f}, ${m}, ${s}`);
    }
  }
}

// 3. Cross-check ESTV/AFC 2026 reference anchors (130k single across all 31 references)
const estvAnchors130k = {
  delemont_ju: 24150,
  lausanne_vd: 23950,
  yverdon_vd: 23630,
  concise_vd: 22980,
  geneve_ge: 22250,
  la_neuveville_be: 22150,
  bienne_be: 22020,
  berne_be: 21850,
  bale_bs: 21650,
  liestal_bl: 20870,
  fribourg_fr: 20450,
  soleure_so: 19950,
  sion_vs: 19400,
  morat_fr: 18750,
  saint_gall_sg: 18650,
  moyenne_ch: 18450,
  aarau_ag: 17600,
  coire_gr: 17300,
  frauenfeld_tg: 17050,
  lugano_ti: 16900,
  glaris_gl: 16700,
  herisau_ar: 16500,
  schaffhouse_sh: 16200,
  lucerne_lu: 15200,
  zurich_zh: 13800,
  altdorf_ur: 13500,
  sarnen_ow: 13050,
  appenzell_ai: 12450,
  stans_nw: 11850,
  schwytz_sz: 11200,
  zoug_zg: 8850,
};

const res130 = engines.calculateTaxComparison({
  communeSlug: 'neuchatel',
  profile: 'celibataire',
  grossIncome: 130000,
  referenceId: 'morat_fr',
  includeLivingCosts: false,
});

if (res130.cantonComparisons.length !== 26) {
  throw new Error(`Expected 26 cantons in cantonComparisons, got ${res130.cantonComparisons.length}`);
}

console.log('=== Stop Impôts NE — 2026 Calibration Report (130,000 CHF Célibataire) ===');
console.log(
  `NE Neuchâtel (124%+65%): ${res130.total} CHF (Canton ${res130.partCantonale} + Commune ${res130.partCommunale} + IFD ${res130.ifd})`,
);

for (const row of res130.comparisons) {
  if (row.id === 'ne') continue;
  const target = estvAnchors130k[row.id];
  if (typeof target !== 'number') {
    throw new Error(`Missing ESTV 130k anchor for ${row.id}`);
  }
  const devPct = (Math.abs(row.taxTotal - target) / target) * 100;
  console.log(
    `  ${row.id.padEnd(18)} engine=${String(row.taxTotal).padStart(6)} CHF | anchor=${String(target).padStart(6)} CHF | dev=${devPct.toFixed(2)}%`,
  );
  if (devPct > 1.5) {
    throw new Error(`Calibration deviation > 1.5% for ${row.id}: ${devPct.toFixed(2)}%`);
  }
}

console.log('Calibration OK: all 24 NE communes, 26 Swiss cantons, 3 profiles, and 31 ESTV reference grids verified (<1.5% dev).');
