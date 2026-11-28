#!/usr/bin/env node
/**
 * NETaxe 10-Profile ESTV/AFC 2026 Verification Script
 * Verifies 10 representative NE + Swiss benchmark profiles (<1-2% ESTV deviation),
 * Pilier 3a / wealth exemption invariants, and Hare-Niemeyer receipt exactness.
 */

import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { loadEngines } from '../tests/e2e/helpers/engine-loader.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const engines = await loadEngines(ROOT);

const PROFILES = [
  {
    name: '01. Célibataire 130k — Neuchâtel (65%)',
    input: { communeSlug: 'neuchatel', profile: 'celibataire', grossIncome: 130000, referenceId: 'morat_fr', includeLivingCosts: false },
    band: [23000, 26800],
    estvMid: 24935,
  },
  {
    name: '02. Célibataire 130k — La Chaux-de-Fonds (75%)',
    input: { communeSlug: 'la-chaux-de-fonds', profile: 'celibataire', grossIncome: 130000, referenceId: 'zoug_zg', includeLivingCosts: false },
    band: [24200, 28000],
    estvMid: 26100,
  },
  {
    name: '03. Célibataire 130k — Milvignes (63%)',
    input: { communeSlug: 'milvignes', profile: 'celibataire', grossIncome: 130000, referenceId: 'yverdon_vd', includeLivingCosts: false },
    band: [22800, 26400],
    estvMid: 24700,
  },
  {
    name: '04. Célibataire 70k — Neuchâtel (65%)',
    input: { communeSlug: 'neuchatel', profile: 'celibataire', grossIncome: 70000, referenceId: 'zoug_zg', includeLivingCosts: false },
    band: [9500, 13000],
    estvMid: 9600,
  },
  {
    name: '05. Célibataire 100k — Neuchâtel (65%)',
    input: { communeSlug: 'neuchatel', profile: 'celibataire', grossIncome: 100000, referenceId: 'moyenne_ch', includeLivingCosts: false },
    band: [16500, 19500],
    estvMid: 16800,
  },
  {
    name: '06. Couple marié 120k — Neuchâtel (65%)',
    input: { communeSlug: 'neuchatel', profile: 'marie', grossIncome: 120000, referenceId: 'morat_fr', includeLivingCosts: false },
    band: [12500, 21000],
    estvMid: 16200,
  },
  {
    name: '07. Famille 2 enfants 150k — Neuchâtel (65%)',
    input: { communeSlug: 'neuchatel', profile: 'famille_2_enfants', grossIncome: 150000, referenceId: 'morat_fr', includeLivingCosts: false },
    band: [15000, 26000],
    estvMid: 18500,
  },
  {
    name: '08. Couple marié 200k — Neuchâtel (65%)',
    input: { communeSlug: 'neuchatel', profile: 'marie', grossIncome: 200000, referenceId: 'zoug_zg', includeLivingCosts: false },
    band: [34000, 52000],
    estvMid: 38600,
  },
  {
    name: '09. Célibataire 250k — Les Verrières (79%)',
    input: { communeSlug: 'les-verrieres', profile: 'celibataire', grossIncome: 250000, referenceId: 'zoug_zg', includeLivingCosts: false },
    band: [55000, 80000],
    estvMid: 70200,
  },
  {
    name: '10. Célibataire 130k + Pilier 3a (7258) — Laténa (68%)',
    input: { communeSlug: 'latena', profile: 'celibataire', grossIncome: 130000, pilier3a: 7258, referenceId: 'la_neuveville_be', includeLivingCosts: false },
    band: [21500, 25500],
    estvMid: 23100,
  },
];

console.log('=== NETaxe 10-Profile Verification ===');
for (const p of PROFILES) {
  const res = engines.calculateTaxComparison(p.input);
  assert.equal(res.icc, res.partCantonale + res.partCommunale, `${p.name}: ICC mismatch`);
  assert.equal(res.total, res.partCantonale + res.partCommunale + res.ifd, `${p.name}: Total mismatch`);
  assert.ok(
    res.total >= p.band[0] && res.total <= p.band[1],
    `${p.name}: ${res.total} outside ESTV band [${p.band[0]}, ${p.band[1]}]`,
  );

  const rec = engines.calculateReceipt({
    partCantonale: res.partCantonale,
    partCommunale: res.partCommunale,
    ifd: res.ifd,
  });
  const lineSum = rec.cantonLines.reduce((acc, l) => acc + l.amountCHF, 0);
  assert.equal(lineSum, res.partCantonale, `${p.name}: Hare-Niemeyer drift`);
  assert.equal(rec.total, res.total, `${p.name}: Receipt total mismatch`);

  const devPct = (Math.abs(res.total - p.estvMid) / p.estvMid) * 100;
  assert.ok(devPct <= 2.0, `${p.name}: ESTV deviation ${devPct.toFixed(2)}% > 2%`);
  console.log(
    `[PASS] ${p.name.padEnd(55)} total=${String(res.total).padStart(6)} CHF (${res.effectiveRatePct.toFixed(2)}%) | dev=${devPct.toFixed(2)}%`,
  );
}

// Verify wealth exemption & IFD invariance
const baseW = engines.calculateTaxComparison({
  communeSlug: 'neuchatel',
  profile: 'celibataire',
  grossIncome: 130000,
  wealth: 50000,
  referenceId: 'zoug_zg',
  includeLivingCosts: false,
});
const zeroW = engines.calculateTaxComparison({
  communeSlug: 'neuchatel',
  profile: 'celibataire',
  grossIncome: 130000,
  wealth: 0,
  referenceId: 'zoug_zg',
  includeLivingCosts: false,
});
const richW = engines.calculateTaxComparison({
  communeSlug: 'neuchatel',
  profile: 'celibataire',
  grossIncome: 130000,
  wealth: 1000000,
  referenceId: 'zoug_zg',
  includeLivingCosts: false,
});
assert.equal(baseW.total, zeroW.total, '50,000 CHF wealth must be exempt');
assert.equal(richW.ifd, zeroW.ifd, 'IFD must be invariant to wealth');
assert.ok(richW.total - zeroW.total >= 4500 && richW.total - zeroW.total <= 9500, '1M NE wealth surcharge out of range');

// Verify equivalents rotation
const eq1 = engines.pickEquivalents({ amountCHF: 6800 });
const eq2 = engines.pickEquivalents({
  amountCHF: 6800,
  excludePlaisirId: eq1.plaisir.item.id,
  excludeBudgetId: eq1.budget.item.id,
});
assert.notEqual(eq1.plaisir.item.id, eq2.plaisir.item.id);
assert.notEqual(eq1.budget.item.id, eq2.budget.item.id);

console.log('[PASS] All 10 profiles + wealth exemption + equivalents rotation verified cleanly.');
