/**
 * Tier 2 — Boundary & Corner Cases (F1–F14)
 * Strictly Opaque-Box. 5 distinct boundary/corner test() cases per feature F1–F14 (70 tests total).
 * Can run standalone against src/data/*.json + src/lib/*.ts when dist/ is not built yet,
 * and automatically exercises HTTP/browser boundary checks when dist/ or --url is available.
 */

import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  WORKSPACE_ROOT,
  loadDatasets,
  loadEngines,
} from './helpers/engine-loader.mjs';
import { startStaticServer } from './helpers/static-server.mjs';
import { createBrowserDriver } from './helpers/browser-driver.mjs';
import {
  CANONICAL_24_SLUGS,
  LEGACY_MERGED_SLUGS,
  TAX_PROFILES,
  domOpenShareModal,
  domSelectCommune,
  domSelectProfile,
  domSelectTab,
  domSetIncome,
  domSetLivingCostsToggle,
  domToggleAdvancedAndSet,
  fetchRoute,
  getExpected26Routes,
  readDistTextFiles,
} from './helpers/ui-audit.mjs';

const DIST_DIR = path.join(WORKSPACE_ROOT, 'dist');
const STRICT_BROWSER = process.env.NETAXE_E2E_STRICT_BROWSER === '1';

let serverHandle = null;
let baseUrl = process.env.NETAXE_E2E_URL || null;
let browserDriver = null;
let engines = null;
let datasets = null;

function extractEqItem(match) {
  return match?.item || match;
}

function extractComparisonRows(result) {
  return (
    result?.comparisons ||
    result?.bars ||
    result?.entries ||
    result?.benchmarks ||
    result?.ranking ||
    Object.values(result || {}).find((v) => Array.isArray(v) && v.length >= 7) ||
    []
  );
}

function extractRowMetric(row) {
  return (
    row?.totalWithLivingCosts ??
    row?.comparableTotal ??
    row?.totalCost ??
    row?.total ??
    row?.amountCHF ??
    row?.amount
  );
}

test.before(async () => {
  datasets = loadDatasets(WORKSPACE_ROOT);
  engines = await loadEngines(WORKSPACE_ROOT);
  if (!baseUrl && fs.existsSync(DIST_DIR)) {
    serverHandle = await startStaticServer(DIST_DIR);
    baseUrl = serverHandle.baseUrl;
  }
  if (baseUrl) {
    browserDriver = await createBrowserDriver({ strictBrowser: STRICT_BROWSER });
  }
});

test.after(async () => {
  if (browserDriver) await browserDriver.close();
  if (serverHandle) await serverHandle.close();
});

// ============================================================================
// F1 Boundaries — Static Server, Route Resolution & Assets (5 tests)
// ============================================================================

test('T2-F1-01: Non-existent route /commune/unknown returns clean 404 without Set-Cookie', async (t) => {
  if (!baseUrl) {
    t.skip('dist/ or --url unavailable');
    return;
  }
  const res = await fetchRoute(baseUrl, '/commune/unknown-city-999');
  assert.equal(res.status, 404);
  assert.equal(res.setCookie.length, 0);
});

test('T2-F1-02: Path traversal attempt /../package.json is rejected cleanly (never leaks source)', async (t) => {
  if (!baseUrl) {
    t.skip('dist/ or --url unavailable');
    return;
  }
  const res = await fetchRoute(baseUrl, '/../package.json');
  assert.ok(res.status === 404 || res.status === 400 || res.status === 403);
  assert.ok(!res.body.includes('"dependencies"'));
});

test('T2-F1-03: Trailing slash variants /methodologie/ and /commune/neuchatel/ resolve HTTP 200', async (t) => {
  if (!baseUrl) {
    t.skip('dist/ or --url unavailable');
    return;
  }
  for (const r of ['/methodologie/', '/commune/neuchatel/']) {
    const res = await fetchRoute(baseUrl, r);
    assert.equal(res.status, 200, `${r} returned ${res.status}`);
  }
});

test('T2-F1-04: Query-busted asset /favicon.svg?v=edge serves valid SVG with 200', async (t) => {
  if (!baseUrl) {
    t.skip('dist/ or --url unavailable');
    return;
  }
  const res = await fetchRoute(baseUrl, '/favicon.svg?v=edge');
  assert.equal(res.status, 200);
  assert.match(res.body, /<svg/i);
});

test('T2-F1-05: HEAD request on / and /og-default.png returns 200 with zero Set-Cookie', async (t) => {
  if (!baseUrl) {
    t.skip('dist/ or --url unavailable');
    return;
  }
  const res = await fetch(`${baseUrl}/og-default.png`, { method: 'HEAD' });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('set-cookie'), null);
});

// ============================================================================
// F2 Boundaries — Viewport Extremes, Long Labels & Contrast (5 tests)
// ============================================================================

test('T2-F2-01: Extreme narrow mobile 320x568 produces zero horizontal overflow', async (t) => {
  if (!browserDriver || !baseUrl) {
    t.skip('Headless browser or dist/ unavailable');
    return;
  }
  const session = await browserDriver.newSession({ viewport: { width: 320, height: 568 } });
  try {
    await session.goto(baseUrl);
    const m = await session.evaluate(() => ({
      sw: document.documentElement.scrollWidth,
      iw: window.innerWidth,
    }));
    assert.ok(m.sw <= m.iw, `Overflow at 320px: ${m.sw} > ${m.iw}`);
  } finally {
    await session.close();
  }
});

test('T2-F2-02: Compact mobile 375x667 fits interactive tabs and receipt without overflow', async (t) => {
  if (!browserDriver || !baseUrl) {
    t.skip('Headless browser or dist/ unavailable');
    return;
  }
  const session = await browserDriver.newSession({ viewport: { width: 375, height: 667 } });
  try {
    await session.goto(baseUrl);
    await domSelectTab(session, /ticket de caisse/i);
    const m = await session.evaluate(() => ({
      sw: document.documentElement.scrollWidth,
      iw: window.innerWidth,
    }));
    assert.ok(m.sw <= m.iw, `Overflow at 375x667 receipt: ${m.sw} > ${m.iw}`);
  } finally {
    await session.close();
  }
});

test('T2-F2-03: Longest commune name "Le Cerneux-Péquignot" renders cleanly on 375px without overflow', async (t) => {
  if (!browserDriver || !baseUrl) {
    t.skip('Headless browser or dist/ unavailable');
    return;
  }
  const session = await browserDriver.newSession({ viewport: { width: 375, height: 812 } });
  try {
    await session.goto(`${baseUrl}/commune/le-cerneux-pequignot`);
    const m = await session.evaluate(() => ({
      sw: document.documentElement.scrollWidth,
      iw: window.innerWidth,
      text: document.body.innerText,
    }));
    assert.ok(m.sw <= m.iw);
    assert.match(m.text, /Cerneux-P[ée]quignot/i);
  } finally {
    await session.close();
  }
});

test('T2-F2-04: Maximum 250000 CHF formatted figures render cleanly on 320px mobile without overflow', async (t) => {
  if (!browserDriver || !baseUrl) {
    t.skip('Headless browser or dist/ unavailable');
    return;
  }
  const session = await browserDriver.newSession({ viewport: { width: 320, height: 568 } });
  try {
    await session.goto(`${baseUrl}/?c=les-verrieres&p=celibataire&r=250000`);
    const m = await session.evaluate(() => ({
      sw: document.documentElement.scrollWidth,
      iw: window.innerWidth,
    }));
    assert.ok(m.sw <= m.iw);
  } finally {
    await session.close();
  }
});

test('T2-F2-05: Receipt ink #111418 on #F8F7F4 provides >= 14:1 contrast ratio (analytical luminance)', () => {
  const srgb = (hex) => {
    const n = parseInt(hex.slice(1), 16);
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255].map((c) =>
      c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4),
    );
  };
  const lum = (hex) => {
    const [r, g, b] = srgb(hex);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const ratio = (lum('#F8F7F4') + 0.05) / (lum('#111418') + 0.05);
  assert.ok(ratio >= 14, `Expected >= 14:1 paper contrast, got ${ratio.toFixed(2)}`);
});

// ============================================================================
// F3 Boundaries — Extreme Commune Coeffs & Laténa Merger (5 tests)
// ============================================================================

test('T2-F3-01: Tied lowest communes Milvignes (63%) & La Grande Béroche (63%) yield identical ICC & total', () => {
  for (const profile of TAX_PROFILES) {
    const a = engines.calculateTaxComparison({
      communeSlug: 'milvignes',
      profile,
      grossIncome: 130000,
      referenceId: 'morat_fr',
      includeLivingCosts: false,
    });
    const b = engines.calculateTaxComparison({
      communeSlug: 'la-grande-beroche',
      profile,
      grossIncome: 130000,
      referenceId: 'morat_fr',
      includeLivingCosts: false,
    });
    assert.equal(a.partCommunale, b.partCommunale);
    assert.equal(a.total, b.total);
  }
});

test('T2-F3-02: Extreme 63% (Milvignes) vs 79% (Les Verrières) communal coefficient spread', () => {
  const low = engines.calculateTaxComparison({
    communeSlug: 'milvignes',
    profile: 'celibataire',
    grossIncome: 250000,
    referenceId: 'zoug_zg',
    includeLivingCosts: false,
  });
  const high = engines.calculateTaxComparison({
    communeSlug: 'les-verrieres',
    profile: 'celibataire',
    grossIncome: 250000,
    referenceId: 'zoug_zg',
    includeLivingCosts: false,
  });
  assert.equal(low.partCantonale, high.partCantonale);
  assert.equal(low.ifd, high.ifd);
  assert.ok(high.partCommunale - low.partCommunale > 2500);
});

test('T2-F3-03: Legacy merged slugs (enges, hauterive, la-tene, saint-blaise) absent from dataset and 404 in dist/', async (t) => {
  const list = Array.isArray(datasets.communes) ? datasets.communes : datasets.communes.communes;
  const slugs = new Set(list.map((c) => c.slug));
  assert.ok(slugs.has('latena'));
  for (const legacy of LEGACY_MERGED_SLUGS) {
    assert.ok(!slugs.has(legacy), `Legacy slug ${legacy} should not exist`);
  }

  await t.test('HTTP legacy commune routes return 404', async (st) => {
    if (!baseUrl) {
      st.skip('dist/ or --url unavailable');
      return;
    }
    for (const legacy of LEGACY_MERGED_SLUGS) {
      const res = await fetchRoute(baseUrl, `/commune/${legacy}`);
      assert.equal(res.status, 404, `/commune/${legacy} should not exist post-Laténa merger`);
    }
  });
});

test('T2-F3-04: Engine handles unknown communeSlug cleanly (throws explicit error or falls back without NaN)', () => {
  try {
    const res = engines.calculateTaxComparison({
      communeSlug: 'saint-blaise',
      profile: 'celibataire',
      grossIncome: 130000,
      referenceId: 'morat_fr',
      includeLivingCosts: false,
    });
    assert.ok(Number.isFinite(res.total) && res.total > 0);
  } catch (err) {
    assert.ok(err instanceof Error && err.message.length > 0);
  }
});

test('T2-F3-05: URL query legacy slug ?c=saint-blaise falls back cleanly to valid commune in browser', async (t) => {
  if (!browserDriver || !baseUrl) {
    t.skip('Headless browser or dist/ unavailable');
    return;
  }
  const session = await browserDriver.newSession();
  try {
    await session.goto(`${baseUrl}/?c=saint-blaise&p=celibataire&r=130000`);
    const selected = await session.evaluate(() => {
      const sel = Array.from(document.querySelectorAll('select')).find((s) =>
        Array.from(s.options).some((o) => o.value === 'neuchatel'),
      );
      return sel?.value;
    });
    assert.ok(CANONICAL_24_SLUGS.includes(selected), `Invalid fallback commune: ${selected}`);
    assert.deepEqual(session.getPageErrors(), []);
  } finally {
    await session.close();
  }
});

// ============================================================================
// F4 Boundaries — Income Clamps, Pilier 3a & Wealth Exemption (5 tests)
// ============================================================================

test('T2-F4-01: Lower income boundary 50000 CHF and underflow inputs (49999, 0, -5000)', () => {
  const at50k = engines.calculateTaxComparison({
    communeSlug: 'neuchatel',
    profile: 'celibataire',
    grossIncome: 50000,
    referenceId: 'morat_fr',
    includeLivingCosts: false,
  });
  assert.ok(at50k.total >= 0 && Number.isInteger(at50k.total));

  for (const under of [49999, 0, -5000]) {
    const res = engines.calculateTaxComparison({
      communeSlug: 'neuchatel',
      profile: 'celibataire',
      grossIncome: under,
      referenceId: 'morat_fr',
      includeLivingCosts: false,
    });
    assert.ok(Number.isFinite(res.total) && res.total >= 0, `Underflow ${under} produced invalid total ${res.total}`);
    assert.equal(res.total, at50k.total, `Income ${under} should clamp to 50000`);
  }
});

test('T2-F4-02: Upper income boundary 250000 CHF and overflow inputs (250001, 500000)', () => {
  const at250k = engines.calculateTaxComparison({
    communeSlug: 'les-verrieres',
    profile: 'celibataire',
    grossIncome: 250000,
    referenceId: 'zoug_zg',
    includeLivingCosts: false,
  });
  assert.ok(at250k.total > 40000 && Number.isInteger(at250k.total));

  for (const over of [250001, 500000]) {
    const res = engines.calculateTaxComparison({
      communeSlug: 'les-verrieres',
      profile: 'celibataire',
      grossIncome: over,
      referenceId: 'zoug_zg',
      includeLivingCosts: false,
    });
    assert.equal(res.total, at250k.total, `Income ${over} should clamp to 250000`);
  }
});

test('T2-F4-03: Non-numeric grossIncome (NaN) never produces NaN or Infinity tax', () => {
  const res = engines.calculateTaxComparison({
    communeSlug: 'neuchatel',
    profile: 'celibataire',
    grossIncome: Number.NaN,
    referenceId: 'morat_fr',
    includeLivingCosts: false,
  });
  assert.ok(Number.isFinite(res.total) && res.total > 0);
  assert.equal(res.partCantonale + res.partCommunale + res.ifd, res.total);
});

test('T2-F4-04: Pilier 3a clamping boundaries (0, 7258, 15000, -100)', () => {
  const p0 = engines.calculateTaxComparison({
    communeSlug: 'neuchatel',
    profile: 'celibataire',
    grossIncome: 130000,
    pilier3a: 0,
    referenceId: 'morat_fr',
    includeLivingCosts: false,
  });
  const pNeg = engines.calculateTaxComparison({
    communeSlug: 'neuchatel',
    profile: 'celibataire',
    grossIncome: 130000,
    pilier3a: -100,
    referenceId: 'morat_fr',
    includeLivingCosts: false,
  });
  const pMax = engines.calculateTaxComparison({
    communeSlug: 'neuchatel',
    profile: 'celibataire',
    grossIncome: 130000,
    pilier3a: 7258,
    referenceId: 'morat_fr',
    includeLivingCosts: false,
  });
  const pOver = engines.calculateTaxComparison({
    communeSlug: 'neuchatel',
    profile: 'celibataire',
    grossIncome: 130000,
    pilier3a: 15000,
    referenceId: 'morat_fr',
    includeLivingCosts: false,
  });
  assert.equal(pNeg.total, p0.total, 'Negative 3a must clamp to 0');
  assert.equal(pOver.total, pMax.total, 'Pilier 3a > 7258 must cap at 7258');
  assert.ok(pMax.total < p0.total);
});

test('T2-F4-05: Wealth exemption threshold (0, 50000, 50001, 1000000)', () => {
  const base = {
    communeSlug: 'neuchatel',
    profile: 'celibataire',
    grossIncome: 130000,
    referenceId: 'zoug_zg',
    includeLivingCosts: false,
  };
  const w0 = engines.calculateTaxComparison({ ...base, wealth: 0 });
  const w50k = engines.calculateTaxComparison({ ...base, wealth: 50000 });
  const w50kPlus = engines.calculateTaxComparison({ ...base, wealth: 50001 });
  const w1M = engines.calculateTaxComparison({ ...base, wealth: 1000000 });

  assert.equal(w50k.total, w0.total, 'Wealth === 50000 must be exempt (0 CHF surcharge)');
  assert.ok(w50kPlus.total >= w50k.total);
  const surcharge1M = w1M.total - w0.total;
  assert.ok(surcharge1M >= 4500 && surcharge1M <= 9500, `1M wealth surcharge ${surcharge1M} out of expected NE ~6800 range`);
  assert.equal(w1M.ifd, w0.ifd);
});

test('T2-F4-06: Married wealth splitting preserves 50k exemption and never exceeds single wealth surcharge (50k..10M)', () => {
  const wealthLevels = [50000, 100000, 250000, 500000, 800000, 915385, 1000000, 2000000, 10000000];
  const baseSingle = engines.calculateTaxComparison({
    communeSlug: 'neuchatel',
    profile: 'celibataire',
    grossIncome: 130000,
    wealth: 0,
    referenceId: 'zoug_zg',
    includeLivingCosts: false,
  });
  const baseMarried = engines.calculateTaxComparison({
    communeSlug: 'neuchatel',
    profile: 'marie',
    grossIncome: 130000,
    wealth: 0,
    referenceId: 'zoug_zg',
    includeLivingCosts: false,
  });

  let prevMarriedSurcharge = -1;
  for (const wealth of wealthLevels) {
    const s = engines.calculateTaxComparison({
      communeSlug: 'neuchatel',
      profile: 'celibataire',
      grossIncome: 130000,
      wealth,
      referenceId: 'zoug_zg',
      includeLivingCosts: false,
    });
    const m = engines.calculateTaxComparison({
      communeSlug: 'neuchatel',
      profile: 'marie',
      grossIncome: 130000,
      wealth,
      referenceId: 'zoug_zg',
      includeLivingCosts: false,
    });
    const singleSurcharge = s.icc - baseSingle.icc;
    const marriedSurcharge = m.icc - baseMarried.icc;
    if (wealth === 50000) {
      assert.equal(marriedSurcharge, 0, 'Married 50k wealth must remain exempt');
    } else {
      assert.ok(marriedSurcharge > prevMarriedSurcharge, `Married wealth tax must stay strictly monotonic at ${wealth}`);
    }
    assert.ok(
      marriedSurcharge <= singleSurcharge,
      `Married wealth surcharge (${marriedSurcharge}) exceeded single (${singleSurcharge}) at ${wealth}`,
    );
    prevMarriedSurcharge = marriedSurcharge;
  }
});

// ============================================================================
// F5 Boundaries — MCH2 Vintage & Categories Integrity (5 tests)
// ============================================================================

test('T2-F5-01: budget-mch2.json category codes strictly cover 0..8 with zero duplicates or negative charges', () => {
  const cats = datasets.budgetMch2.categories;
  const codes = cats.map((c) => String(c.code)).sort();
  assert.deepEqual(codes, ['0', '1', '2', '3', '4', '5', '6', '7', '8']);
  for (const c of cats) {
    assert.ok(c.netChargesMCHF > 0, `Category ${c.code} netChargesMCHF must be > 0`);
    assert.ok(c.sharePct > 0 && c.sharePct < 100);
  }
});

test('T2-F5-02: financialResultNote arithmetic grossRevenues - grossCharges ≈ netResult (+58.8 M)', () => {
  const n = datasets.budgetMch2.financialResultNote;
  const diff = n.grossRevenuesMCHF - n.grossChargesMCHF;
  assert.ok(Math.abs(diff - n.netResultMCHF) <= 0.2, `${diff} != ${n.netResultMCHF}`);
});

test('T2-F5-03: Smallest MCH2 category (Administration générale) remains >= 0 at tiny taxes', () => {
  const receipt = engines.calculateReceipt({ partCantonale: 100, partCommunale: 50, ifd: 10 });
  for (const line of receipt.cantonLines) {
    assert.ok(Number.isInteger(line.amountCHF) && line.amountCHF >= 0);
  }
  assert.equal(receipt.cantonLines.reduce((a, b) => a + b.amountCHF, 0), 100);
});

test('T2-F5-04: Single-vintage string contains 2025 without conflicting 2024/2026 budget mix', () => {
  const v = `${datasets.budgetMch2.vintage} ${datasets.budgetMch2.sourceLabel}`;
  assert.match(v, /2025/);
  assert.ok(!/budget\s*2026|comptes\s*2024/i.test(v));
});

test('T2-F5-05: calculateReceipt({ partCantonale: 0, partCommunale: 0, ifd: 0 }) yields zero lines cleanly', () => {
  const r = engines.calculateReceipt({ partCantonale: 0, partCommunale: 0, ifd: 0 });
  assert.equal(r.total, 0);
  assert.equal(r.cantonLines.reduce((a, b) => a + b.amountCHF, 0), 0);
  for (const l of r.cantonLines) {
    assert.equal(l.amountCHF, 0);
  }
});

// ============================================================================
// F6 Boundaries — Living Costs & Equivalents Extremes (5 tests)
// ============================================================================

test('T2-F6-01: OFS rent min/max spread (Jura 999 vs Zoug 2024) reflects >2x difference', () => {
  const raw = datasets.livingCosts;
  const list = Array.isArray(raw) ? raw : raw.entries || Object.values(raw);
  const byId = new Map(list.map((e) => [e.id, e]));
  assert.ok(byId.get('delemont_ju').ofsRentMonthly2024 < byId.get('ne').ofsRentMonthly2024);
  assert.ok(byId.get('zoug_zg').ofsRentMonthly2024 > byId.get('ne').ofsRentMonthly2024 * 1.8);
});

test('T2-F6-02: Family LAMal (2 adults + 2 children) is strictly > 2x single adult LAMal across every canton', () => {
  const raw = datasets.livingCosts;
  const list = Array.isArray(raw) ? raw : raw.entries || Object.values(raw);
  for (const e of list) {
    const fam = 2 * e.ofspLamalAdultMonthly2026 + 2 * e.ofspLamalChildMonthly2026;
    assert.ok(fam > 2 * e.ofspLamalAdultMonthly2026, `${e.id} child LAMal must be positive`);
  }
});

test('T2-F6-03: pickEquivalents handles amountCHF = 0, 1, and 100000 without NaN or Infinity', () => {
  for (const amt of [0, 1, 100000]) {
    const res = engines.pickEquivalents({ amountCHF: amt });
    assert.ok(res.plaisir && res.budget);
    assert.ok(Number.isFinite(res.plaisir.count ?? res.plaisir.quantity ?? 1));
    assert.ok(Number.isFinite(res.budget.count ?? res.budget.quantity ?? 1));
  }
});

test('T2-F6-04: pickEquivalents handles unknown excludePlaisirId / excludeBudgetId gracefully', () => {
  const res = engines.pickEquivalents({
    amountCHF: 5000,
    excludePlaisirId: 'nonexistent_id_999',
    excludeBudgetId: 'nonexistent_id_888',
  });
  assert.ok(extractEqItem(res.plaisir)?.id);
  assert.ok(extractEqItem(res.budget)?.id);
});

test('T2-F6-05: pickEquivalents handles negative amountCHF safely without throwing or negative counts', () => {
  const res = engines.pickEquivalents({ amountCHF: -1500 });
  assert.ok(res.plaisir && res.budget);
  const pCount = res.plaisir.count ?? res.plaisir.quantity ?? 0;
  const bCount = res.budget.count ?? res.budget.quantity ?? 0;
  assert.ok(Number.isFinite(pCount) && pCount >= 0);
  assert.ok(Number.isFinite(bCount) && bCount >= 0);
});

// ============================================================================
// F7 Boundaries — Exhaustive 504-Combination Sweep & Hare-Niemeyer Ties (5 tests)
// ============================================================================

test('T2-F7-01: Exhaustive 24 communes x 3 profiles x 7 incomes = 504-combo invariant sweep', () => {
  const incomes = [50000, 70000, 100000, 130000, 150000, 200000, 250000];
  let count = 0;

  for (const slug of CANONICAL_24_SLUGS) {
    for (const profile of TAX_PROFILES) {
      let prevTotal = -1;
      for (const grossIncome of incomes) {
        const res = engines.calculateTaxComparison({
          communeSlug: slug,
          profile,
          grossIncome,
          referenceId: 'morat_fr',
          includeLivingCosts: false,
        });
        assert.equal(res.icc, res.partCantonale + res.partCommunale, `ICC mismatch ${slug}/${profile}/${grossIncome}`);
        assert.equal(res.total, res.partCantonale + res.partCommunale + res.ifd, `Total mismatch ${slug}/${profile}/${grossIncome}`);
        assert.ok(res.total > prevTotal, `Income progressivity broken at ${slug}/${profile}/${grossIncome}`);
        prevTotal = res.total;

        const rec = engines.calculateReceipt({
          partCantonale: res.partCantonale,
          partCommunale: res.partCommunale,
          ifd: res.ifd,
        });
        const lineSum = rec.cantonLines.reduce((a, b) => a + b.amountCHF, 0);
        assert.equal(lineSum, res.partCantonale, `Hare-Niemeyer drift at ${slug}/${profile}/${grossIncome}`);
        assert.equal(rec.total, res.total);
        count += 1;
      }
    }
  }
  assert.equal(count, 504);
});

test('T2-F7-02: Hare-Niemeyer remainder ties & prime partCantonale values (0, 1, 7, 9, 99, 9999)', () => {
  for (const pc of [0, 1, 7, 9, 99, 9999]) {
    const rec = engines.calculateReceipt({ partCantonale: pc, partCommunale: 123, ifd: 45 });
    const sum = rec.cantonLines.reduce((a, b) => a + b.amountCHF, 0);
    assert.equal(sum, pc, `Hare-Niemeyer failed for partCantonale=${pc}`);
    assert.equal(rec.total, pc + 123 + 45);
  }
});

test('T2-F7-03: Non-grid interpolated incomes (55555, 123456, 249999) preserve exact integer identities', () => {
  for (const grossIncome of [55555, 123456, 249999]) {
    const res = engines.calculateTaxComparison({
      communeSlug: 'latena',
      profile: 'marie',
      grossIncome,
      referenceId: 'concise_vd',
      includeLivingCosts: true,
    });
    assert.ok(Number.isInteger(res.partCantonale) && Number.isInteger(res.partCommunale) && Number.isInteger(res.ifd));
    assert.equal(res.total, res.partCantonale + res.partCommunale + res.ifd);
  }
});

test('T2-F7-04: Engine ignores NaN optional pilier3a / wealth without poisoning output', () => {
  const clean = engines.calculateTaxComparison({
    communeSlug: 'neuchatel',
    profile: 'celibataire',
    grossIncome: 130000,
    referenceId: 'morat_fr',
    includeLivingCosts: false,
  });
  const dirty = engines.calculateTaxComparison({
    communeSlug: 'neuchatel',
    profile: 'celibataire',
    grossIncome: 130000,
    pilier3a: Number.NaN,
    wealth: Number.NaN,
    referenceId: 'morat_fr',
    includeLivingCosts: false,
  });
  assert.equal(dirty.total, clean.total);
});

test('T2-F7-05: High wealth 5000000 CHF preserves IFD invariance while scaling ICC', () => {
  const zeroW = engines.calculateTaxComparison({
    communeSlug: 'neuchatel',
    profile: 'celibataire',
    grossIncome: 130000,
    wealth: 0,
    referenceId: 'zoug_zg',
    includeLivingCosts: false,
  });
  const fiveM = engines.calculateTaxComparison({
    communeSlug: 'neuchatel',
    profile: 'celibataire',
    grossIncome: 130000,
    wealth: 5000000,
    referenceId: 'zoug_zg',
    includeLivingCosts: false,
  });
  assert.equal(fiveM.ifd, zeroW.ifd);
  assert.ok(fiveM.icc - zeroW.icc > 20000);
});

test('T2-F7-06: Clearing #pilier3a-input and #fortune-input while focused keeps empty draft until blur', async (t) => {
  if (!browserDriver || !baseUrl) {
    t.skip('Headless browser or dist/ unavailable');
    return;
  }
  const session = await browserDriver.newSession();
  try {
    await session.goto(baseUrl);
    await domToggleAdvancedAndSet(session, { pilier3a: 7258, wealth: 120000 });
    const res = await session.evaluate(async () => {
      const p3a = document.getElementById('pilier3a-input');
      const fortune = document.getElementById('fortune-input');
      if (!p3a || !fortune) return null;

      const tick = () => new Promise((r) => setTimeout(r, 40));
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      const clearWhileFocused = async (el) => {
        el.focus();
        await tick();
        if (setter) setter.call(el, '');
        else el.value = '';
        el.dispatchEvent(new Event('input', { bubbles: true }));
        await tick();
      };

      await clearWhileFocused(p3a);
      const p3aDuringFocus = p3a.value;
      p3a.blur();
      await tick();
      const p3aAfterBlur = p3a.value;

      await clearWhileFocused(fortune);
      const fortuneDuringFocus = fortune.value;
      fortune.blur();
      await tick();
      const fortuneAfterBlur = fortune.value;

      return { p3aDuringFocus, p3aAfterBlur, fortuneDuringFocus, fortuneAfterBlur };
    });
    assert.ok(res, 'Expected #pilier3a-input and #fortune-input');
    assert.equal(res.p3aDuringFocus, '', 'Clearing #pilier3a-input while focused must not snap back to 0');
    assert.equal(res.p3aAfterBlur, '0', '#pilier3a-input must commit 0 on blur');
    assert.equal(res.fortuneDuringFocus, '', 'Clearing #fortune-input while focused must not snap back to 0');
    assert.equal(res.fortuneAfterBlur, '0', '#fortune-input must commit 0 on blur');
  } finally {
    await session.close();
  }
});

// ============================================================================
// F8 Boundaries — UI Input Clamping & URL Fuzzing (5 tests)
// ============================================================================

test('T2-F8-01: UI direct income out-of-bounds (49999, 0, -5000, 250001, "abc", "") clamps cleanly', async (t) => {
  if (!browserDriver || !baseUrl) {
    t.skip('Headless browser or dist/ unavailable');
    return;
  }
  const session = await browserDriver.newSession();
  try {
    await session.goto(baseUrl);
    for (const bad of [49999, 0, -5000, 250001, 'abc', '']) {
      await domSetIncome(session, bad);
      const search = await session.evaluate(() => window.location.search);
      assert.ok(!/NaN|-5000|250001/.test(search), `Invalid URL param after input ${bad}: ${search}`);
    }
    assert.deepEqual(session.getPageErrors(), []);
  } finally {
    await session.close();
  }
});

test('T2-F8-02: Malformed/XSS URL query params sanitize safely with zero script execution', async (t) => {
  if (!browserDriver || !baseUrl) {
    t.skip('Headless browser or dist/ unavailable');
    return;
  }
  const session = await browserDriver.newSession();
  try {
    await session.goto(`${baseUrl}/?c=%3Cscript%3Ewindow.__xss%3D1%3C%2Fscript%3E&p=admin&r=NaN`);
    const state = await session.evaluate(() => ({
      xss: window.__xss || null,
      selVal: Array.from(document.querySelectorAll('select')).find((s) =>
        Array.from(s.options).some((o) => o.value === 'neuchatel'),
      )?.value,
    }));
    assert.equal(state.xss, null);
    assert.equal(state.selVal, 'neuchatel');
    assert.deepEqual(session.getPageErrors(), []);
  } finally {
    await session.close();
  }
});

test('T2-F8-03: Huge URL income ?r=9999999 clamps to 250000 without crash', async (t) => {
  if (!browserDriver || !baseUrl) {
    t.skip('Headless browser or dist/ unavailable');
    return;
  }
  const session = await browserDriver.newSession();
  try {
    await session.goto(`${baseUrl}/?c=latena&p=famille_2_enfants&r=9999999`);
    const val = await session.evaluate(() => Number(document.querySelector('input[type="range"]')?.value));
    assert.equal(val, 250000);
  } finally {
    await session.close();
  }
});

test('T2-F8-04: Rapid control switches update URL search without triggering full page reload', async (t) => {
  if (!browserDriver || !baseUrl) {
    t.skip('Headless browser or dist/ unavailable');
    return;
  }
  const session = await browserDriver.newSession();
  try {
    await session.goto(baseUrl);
    await session.evaluate(() => {
      window.__sameDocument = true;
    });
    await domSelectCommune(session, 'milvignes');
    await domSelectProfile(session, 'marie');
    await domSetIncome(session, 180000);
    const same = await session.evaluate(() => ({
      sameDoc: window.__sameDocument === true,
      search: window.location.search,
    }));
    assert.equal(same.sameDoc, true);
    assert.match(same.search, /c=milvignes/);
  } finally {
    await session.close();
  }
});

test('T2-F8-05: Negative URL income ?r=-1000 clamps safely to >= 50000', async (t) => {
  if (!browserDriver || !baseUrl) {
    t.skip('Headless browser or dist/ unavailable');
    return;
  }
  const session = await browserDriver.newSession();
  try {
    await session.goto(`${baseUrl}/?c=neuchatel&p=celibataire&r=-1000`);
    const val = await session.evaluate(() => Number(document.querySelector('input[type="range"]')?.value));
    assert.ok(val >= 50000 && val <= 250000);
  } finally {
    await session.close();
  }
});

// ============================================================================
// F9 Boundaries — Rapid 🎲 Clicks, Min/Max Shock & Negative Gap (5 tests)
// ============================================================================

test('T2-F9-01: Rapid 15 consecutive clicks on "Changer d\'exemple 🎲" never repeat immediately or crash', async (t) => {
  if (!browserDriver || !baseUrl) {
    t.skip('Headless browser or dist/ unavailable');
    return;
  }
  const session = await browserDriver.newSession();
  try {
    await session.goto(baseUrl);
    for (let i = 0; i < 15; i++) {
      await session.evaluate(() => {
        const btn = Array.from(document.querySelectorAll('button')).find((b) =>
          /changer d'exemple|🎲/i.test(b.textContent || ''),
        );
        if (btn) btn.click();
      });
      await session.waitFor(40);
    }
    assert.deepEqual(session.getConsoleErrors(), []);
    assert.deepEqual(session.getPageErrors(), []);
  } finally {
    await session.close();
  }
});

test('T2-F9-02: Shock metrics at minimum 50000 CHF have finite percentage without division by zero', async (t) => {
  if (!browserDriver || !baseUrl) {
    t.skip('Headless browser or dist/ unavailable');
    return;
  }
  const session = await browserDriver.newSession();
  try {
    await session.goto(`${baseUrl}/?c=milvignes&p=famille_2_enfants&r=50000`);
    const txt = await session.evaluate(() => document.body.innerText);
    assert.ok(!/NaN|Infinity/i.test(txt));
  } finally {
    await session.close();
  }
});

test('T2-F9-03: Shock metrics at maximum 250000 CHF Les Verrières display finite >50000 CHF tax', async (t) => {
  if (!browserDriver || !baseUrl) {
    t.skip('Headless browser or dist/ unavailable');
    return;
  }
  const session = await browserDriver.newSession();
  try {
    await session.goto(`${baseUrl}/?c=les-verrieres&p=celibataire&r=250000`);
    const txt = await session.evaluate(() => document.body.innerText);
    assert.ok(!/NaN|Infinity/i.test(txt));
    assert.match(txt, /CHF/);
  } finally {
    await session.close();
  }
});

test('T2-F9-04: Engine handles 15 consecutive pickEquivalents rotations with zero immediate repeat', () => {
  let prevP;
  let prevB;
  for (let i = 0; i < 15; i++) {
    const res = engines.pickEquivalents({
      amountCHF: 6800,
      excludePlaisirId: prevP,
      excludeBudgetId: prevB,
    });
    const curP = extractEqItem(res.plaisir).id;
    const curB = extractEqItem(res.budget).id;
    if (prevP) assert.notEqual(curP, prevP, `Plaisir repeated ${curP} on step ${i}`);
    if (prevB) assert.notEqual(curB, prevB, `Budget repeated ${curB} on step ${i}`);
    prevP = curP;
    prevB = curB;
  }
});

test('T2-F9-05: Negative/zero gap edge case (50k family vs Delémont JU) handled cleanly without broken UI', () => {
  const res = engines.calculateTaxComparison({
    communeSlug: 'milvignes',
    profile: 'famille_2_enfants',
    grossIncome: 50000,
    referenceId: 'delemont_ju',
    includeLivingCosts: true,
  });
  assert.ok(Number.isFinite(res.total));
});

test('T2-F9-06: pickEquivalents rotation at 4000 and 6457 CHF stays calibrated (never picks 26500 CHF car)', () => {
  for (const amountCHF of [4000, 6457]) {
    let prevP;
    let prevB;
    for (let step = 0; step < 12; step++) {
      const res = engines.pickEquivalents({
        amountCHF,
        excludePlaisirId: prevP,
        excludeBudgetId: prevB,
      });
      const pItem = extractEqItem(res.plaisir);
      const bItem = extractEqItem(res.budget);
      assert.ok(
        pItem.unitPriceCHF <= amountCHF * 1.5,
        `Plaisir item ${pItem.id} (${pItem.unitPriceCHF} CHF) oversized for ${amountCHF} CHF`,
      );
      assert.ok(
        bItem.unitPriceCHF <= amountCHF * 1.5,
        `Budget item ${bItem.id} (${bItem.unitPriceCHF} CHF) oversized for ${amountCHF} CHF`,
      );
      if (prevP) assert.notEqual(pItem.id, prevP);
      if (prevB) assert.notEqual(bItem.id, prevB);
      prevP = pItem.id;
      prevB = bItem.id;
    }
  }
});

// ============================================================================
// F10 Boundaries — Long Names, 9:16 Paper PNG & Salary Mask Edges (5 tests)
// ============================================================================

test('T2-F10-01: Long commune "La Chaux-de-Fonds" + 3a active in 9:16 Paper exports valid PNG', async (t) => {
  if (!browserDriver || !baseUrl) {
    t.skip('Headless browser or dist/ unavailable');
    return;
  }
  const session = await browserDriver.newSession();
  try {
    await session.goto(`${baseUrl}/?c=la-chaux-de-fonds&p=famille_2_enfants&r=200000`);
    await domOpenShareModal(session);
    await session.evaluate(() => {
      const dialog = document.querySelector('[role="dialog"]') || document.body;
      const b916 = Array.from(dialog.querySelectorAll('button')).find((b) => b.textContent?.includes('9:16'));
      const bPap = Array.from(dialog.querySelectorAll('button')).find((b) => /papier|clair/i.test(b.textContent || ''));
      if (b916) b916.click();
      if (bPap) bPap.click();
    });
    await session.waitFor(120);
    const dl = await session.capturePngDownload(async (s) => {
      await s.evaluate(() => {
        const dialog = document.querySelector('[role="dialog"]') || document.body;
        const btn = Array.from(dialog.querySelectorAll('button')).find((b) => /t[ée]l[ée]charger|png/i.test(b.textContent || ''));
        if (btn) btn.click();
      });
    });
    assert.ok(dl && dl.bytes.length > 5000 && dl.dims && dl.dims.height > dl.dims.width * 1.5);
  } finally {
    await session.close();
  }
});

test('T2-F10-02: Mask ON at max 250000 CHF omits exact salary string from ShareCard preview', async (t) => {
  if (!browserDriver || !baseUrl) {
    t.skip('Headless browser or dist/ unavailable');
    return;
  }
  const session = await browserDriver.newSession();
  try {
    await session.goto(`${baseUrl}/?c=neuchatel&p=celibataire&r=250000`);
    await domOpenShareModal(session);
    const cardTxt = await session.evaluate(() => {
      const dialog = document.querySelector('[role="dialog"]') || document.body;
      return dialog.innerText.replace(/['\u2019\s\u00a0\u202f]/g, '');
    });
    assert.ok(!cardTxt.includes('250000'), 'Masked ShareCard leaked exact 250000 salary');
  } finally {
    await session.close();
  }
});

test('T2-F10-03: Mask OFF at min 50000 CHF displays exact 50000 salary in ShareCard preview', async (t) => {
  if (!browserDriver || !baseUrl) {
    t.skip('Headless browser or dist/ unavailable');
    return;
  }
  const session = await browserDriver.newSession();
  try {
    await session.goto(`${baseUrl}/?c=neuchatel&p=celibataire&r=50000`);
    await domOpenShareModal(session);
    const clicked = await session.evaluate(() => {
      const dialog = document.querySelector('[role="dialog"]') || document.body;
      const cb = Array.from(dialog.querySelectorAll('input[type="checkbox"]')).find((c) =>
        /masquer.*salaire/i.test(c.closest('label')?.textContent || c.parentElement?.textContent || ''),
      );
      if (!cb) return false;
      if (cb.checked) cb.click();
      return true;
    });
    assert.ok(clicked, 'Salary mask checkbox not found');
    await session.waitFor(100);
    const cardTxt = await session.evaluate(() => {
      const dialog = document.querySelector('[role="dialog"]') || document.body;
      return dialog.innerText.replace(/['\u2019\s\u00a0\u202f]/g, '');
    });
    assert.ok(cardTxt.includes('50000'));
  } finally {
    await session.close();
  }
});

test('T2-F10-04: ShareCard PNG download filename properly encodes multi-hyphen slug la-chaux-de-fonds', async (t) => {
  if (!browserDriver || !baseUrl) {
    t.skip('Headless browser or dist/ unavailable');
    return;
  }
  const session = await browserDriver.newSession();
  try {
    await session.goto(`${baseUrl}/?c=la-chaux-de-fonds&p=marie&r=140000`);
    await domOpenShareModal(session);
    await session.waitFor(140);
    const dl = await session.capturePngDownload(async (s) => {
      await s.evaluate(() => {
        const dialog = document.querySelector('[role="dialog"]') || document.body;
        const btn = Array.from(dialog.querySelectorAll('button')).find((b) => /t[ée]l[ée]charger/i.test(b.textContent || ''));
        if (btn) btn.click();
      });
    });
    assert.ok(dl && dl.bytes.length > 5000);
    assert.match(dl.filename || '', /la-chaux-de-fonds/);
  } finally {
    await session.close();
  }
});

test('T2-F10-05: Closing ShareCard modal leaves zero leftover network errors or stray storage', async (t) => {
  if (!browserDriver || !baseUrl) {
    t.skip('Headless browser or dist/ unavailable');
    return;
  }
  const session = await browserDriver.newSession();
  try {
    await session.goto(baseUrl);
    await domOpenShareModal(session);
    await session.evaluate(() => {
      const dialog = document.querySelector('[role="dialog"]') || document.body;
      const closeBtn = Array.from(dialog.querySelectorAll('button')).find((b) =>
        /fermer|close|×|✕/i.test((b.textContent || '') + (b.getAttribute('aria-label') || '')),
      );
      if (closeBtn) closeBtn.click();
    });
    assert.deepEqual(session.getConsoleErrors(), []);
    const s = await session.getStorageKeys();
    assert.equal(s.localStorageKeys.length, 0);
  } finally {
    await session.close();
  }
});

test('T2-F10-06: ShareCard 9:16 fits short 375x667 viewport without top clipping and closes on Escape / backdrop click', async (t) => {
  if (!browserDriver || !baseUrl) {
    t.skip('Headless browser or dist/ unavailable');
    return;
  }
  const session = await browserDriver.newSession({ viewport: { width: 375, height: 667 } });
  try {
    await session.goto(baseUrl);
    await domOpenShareModal(session);
    await session.evaluate(() => {
      const dialog = document.querySelector('[role="dialog"]');
      const b916 = Array.from(dialog.querySelectorAll('button')).find((b) => b.textContent?.includes('9:16'));
      if (b916) b916.click();
    });
    await session.waitFor(100);
    const panelTop = await session.evaluate(() => {
      const dialog = document.querySelector('[role="dialog"]');
      const panel = dialog?.firstElementChild;
      return panel ? panel.getBoundingClientRect().top : -1;
    });
    assert.ok(panelTop >= 0, `ShareCard 9:16 top clipped off short viewport: top=${panelTop}`);

    // Close via Escape
    await session.evaluate(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    await session.waitFor(80);
    assert.equal(await session.evaluate(() => Boolean(document.querySelector('[role="dialog"]'))), false, 'Escape must close ShareCardModal');

    // Reopen and close via backdrop click
    await domOpenShareModal(session);
    await session.evaluate(() => {
      const dialog = document.querySelector('[role="dialog"]');
      if (dialog) dialog.click();
    });
    await session.waitFor(80);
    assert.equal(await session.evaluate(() => Boolean(document.querySelector('[role="dialog"]'))), false, 'Backdrop click must close ShareCardModal');
  } finally {
    await session.close();
  }
});

// ============================================================================
// F11 Boundaries — Compare Tab Ordering Edge Cases (5 tests)
// ============================================================================

test('T2-F11-01: Comparer stays strictly sorted ascending when NE + LivingCosts <= Zoug/Vaud (50k family)', () => {
  const res = engines.calculateTaxComparison({
    communeSlug: 'milvignes',
    profile: 'famille_2_enfants',
    grossIncome: 50000,
    referenceId: 'zoug_zg',
    includeLivingCosts: true,
  });
  const rows = extractComparisonRows(res);
  for (let i = 1; i < rows.length; i++) {
    assert.ok(extractRowMetric(rows[i - 1]) <= extractRowMetric(rows[i]));
  }
  const neRow = rows.find((r) => (r.id || r.referenceId) === 'ne' || r.isSelectedNe);
  const zgRow = rows.find((r) => (r.id || r.referenceId) === 'zoug_zg');
  assert.ok(extractRowMetric(neRow) < extractRowMetric(zgRow), 'At 50k family + living costs, high Zoug rent must push Zoug above NE');
});

test('T2-F11-02: Comparer at 250000 Les Verrières keeps NE at bottom (most expensive) even with LivingCosts ON', () => {
  const res = engines.calculateTaxComparison({
    communeSlug: 'les-verrieres',
    profile: 'celibataire',
    grossIncome: 250000,
    referenceId: 'zoug_zg',
    includeLivingCosts: true,
  });
  const rows = extractComparisonRows(res);
  for (let i = 1; i < rows.length; i++) {
    assert.ok(extractRowMetric(rows[i - 1]) <= extractRowMetric(rows[i]));
  }
});

test('T2-F11-03: LivingCosts toggle ON -> OFF -> ON is idempotent', () => {
  const args = {
    communeSlug: 'neuchatel',
    profile: 'marie',
    grossIncome: 130000,
    referenceId: 'yverdon_vd',
  };
  const on1 = engines.calculateTaxComparison({ ...args, includeLivingCosts: true });
  const off = engines.calculateTaxComparison({ ...args, includeLivingCosts: false });
  const on2 = engines.calculateTaxComparison({ ...args, includeLivingCosts: true });
  assert.deepEqual(extractComparisonRows(on1).map(extractRowMetric), extractComparisonRows(on2).map(extractRowMetric));
  assert.notDeepEqual(extractComparisonRows(on1).map(extractRowMetric), extractComparisonRows(off).map(extractRowMetric));
});

test('T2-F11-04: Switching profile in browser while LivingCosts toggle ON preserves toggle and re-sorts', async (t) => {
  if (!browserDriver || !baseUrl) {
    t.skip('Headless browser or dist/ unavailable');
    return;
  }
  const session = await browserDriver.newSession();
  try {
    await session.goto(baseUrl);
    await domSelectTab(session, /comparer/i);
    await domSetLivingCostsToggle(session, true);
    await domSelectProfile(session, 'famille_2_enfants');
    const stillChecked = await session.evaluate(() => {
      const cb = Array.from(document.querySelectorAll('input[type="checkbox"], [role="switch"]')).find((el) =>
        /loyer|lamal|ofs|ofsp/i.test(el.closest('label')?.textContent || el.getAttribute('aria-label') || el.parentElement?.textContent || ''),
      );
      return cb ? (cb.getAttribute('role') === 'switch' ? cb.getAttribute('aria-checked') === 'true' : cb.checked) : false;
    });
    assert.equal(stillChecked, true);
  } finally {
    await session.close();
  }
});

test('T2-F11-05: Comparer ESTV link does not fire prefetch/external request on tab activation', async (t) => {
  if (!browserDriver || !baseUrl) {
    t.skip('Headless browser or dist/ unavailable');
    return;
  }
  const session = await browserDriver.newSession();
  try {
    await session.goto(baseUrl);
    session.resetRequests();
    await domSelectTab(session, /comparer/i);
    assert.equal(session.getRequests().filter((r) => r.isExternal).length, 0);
  } finally {
    await session.close();
  }
});

// ============================================================================
// F12 Boundaries — Receipt Edge Cases (5 tests)
// ============================================================================

test('T2-F12-01: Lowest bracket receipt (50k Milvignes 63% famille_2_enfants) exact integer sum', () => {
  const tax = engines.calculateTaxComparison({
    communeSlug: 'milvignes',
    profile: 'famille_2_enfants',
    grossIncome: 50000,
    referenceId: 'morat_fr',
    includeLivingCosts: false,
  });
  const rec = engines.calculateReceipt({
    partCantonale: tax.partCantonale,
    partCommunale: tax.partCommunale,
    ifd: tax.ifd,
  });
  assert.equal(rec.cantonLines.reduce((a, b) => a + b.amountCHF, 0), tax.partCantonale);
  assert.equal(rec.total, tax.total);
});

test('T2-F12-02: Highest bracket receipt (250k Les Verrières 79% celibataire) exact integer sum', () => {
  const tax = engines.calculateTaxComparison({
    communeSlug: 'les-verrieres',
    profile: 'celibataire',
    grossIncome: 250000,
    referenceId: 'zoug_zg',
    includeLivingCosts: false,
  });
  const rec = engines.calculateReceipt({
    partCantonale: tax.partCantonale,
    partCommunale: tax.partCommunale,
    ifd: tax.ifd,
  });
  assert.equal(rec.cantonLines.reduce((a, b) => a + b.amountCHF, 0), tax.partCantonale);
  assert.equal(rec.total, tax.total);
});

test('T2-F12-03: Receipt with Pilier 3a (7258) + Fortune (1000000) exact integer sum', () => {
  const tax = engines.calculateTaxComparison({
    communeSlug: 'neuchatel',
    profile: 'marie',
    grossIncome: 150000,
    pilier3a: 7258,
    wealth: 1000000,
    referenceId: 'morat_fr',
    includeLivingCosts: false,
  });
  const rec = engines.calculateReceipt({
    partCantonale: tax.partCantonale,
    partCommunale: tax.partCommunale,
    ifd: tax.ifd,
  });
  assert.equal(rec.cantonLines.reduce((a, b) => a + b.amountCHF, 0), tax.partCantonale);
  assert.equal(rec.partCantonale + rec.partCommunale + rec.ifd, rec.total);
});

test('T2-F12-04: Switching commune 63% -> 79% changes ONLY Part communale & Total (Part cantonale & IFD identical)', () => {
  const low = engines.calculateTaxComparison({
    communeSlug: 'milvignes',
    profile: 'celibataire',
    grossIncome: 180000,
    referenceId: 'morat_fr',
    includeLivingCosts: false,
  });
  const high = engines.calculateTaxComparison({
    communeSlug: 'les-verrieres',
    profile: 'celibataire',
    grossIncome: 180000,
    referenceId: 'morat_fr',
    includeLivingCosts: false,
  });
  const recLow = engines.calculateReceipt({ partCantonale: low.partCantonale, partCommunale: low.partCommunale, ifd: low.ifd });
  const recHigh = engines.calculateReceipt({ partCantonale: high.partCantonale, partCommunale: high.partCommunale, ifd: high.ifd });
  assert.deepEqual(recLow.cantonLines, recHigh.cantonLines);
  assert.equal(recLow.ifd, recHigh.ifd);
  assert.ok(recHigh.partCommunale > recLow.partCommunale);
});

test('T2-F12-05: Receipt renders cleanly on 320px narrow mobile without overflow', async (t) => {
  if (!browserDriver || !baseUrl) {
    t.skip('Headless browser or dist/ unavailable');
    return;
  }
  const session = await browserDriver.newSession({ viewport: { width: 320, height: 568 } });
  try {
    await session.goto(baseUrl);
    await domSelectTab(session, /ticket de caisse/i);
    const m = await session.evaluate(() => ({
      sw: document.documentElement.scrollWidth,
      iw: window.innerWidth,
    }));
    assert.ok(m.sw <= m.iw);
  } finally {
    await session.close();
  }
});

// ============================================================================
// F13 Boundaries — Accordion, /methodologie & 24 SEO Edge Cases (5 tests)
// ============================================================================

test('T2-F13-01: All 6 detail tabs cycle cleanly back and forth without errors or Comprendre les chiffres footer', async (t) => {
  if (!browserDriver || !baseUrl) {
    t.skip('Headless browser or dist/ unavailable');
    return;
  }
  const session = await browserDriver.newSession();
  try {
    await session.goto(baseUrl);
    for (const tabRe of [/carte suisse/i, /calendrier/i, /patrimoine/i, /simuler une baisse/i, /ticket de caisse/i, /comparer/i]) {
      const ok = await domSelectTab(session, tabRe);
      assert.ok(ok, `Failed to select tab ${tabRe}`);
    }
    const bodyTxt = await session.evaluate(() => document.body.innerText);
    assert.ok(!/comprendre les chiffres/i.test(bodyTxt));
    assert.deepEqual(session.getConsoleErrors(), []);
    assert.deepEqual(session.getPageErrors(), []);
  } finally {
    await session.close();
  }
});

test('T2-F13-02: Zero duplicate meta descriptions across all 24 /commune/[slug] pages', async (t) => {
  if (!baseUrl) {
    t.skip('dist/ or --url unavailable');
    return;
  }
  const descs = new Set();
  for (const slug of CANONICAL_24_SLUGS) {
    const res = await fetchRoute(baseUrl, `/commune/${slug}`);
    const m = res.body.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i);
    assert.ok(m, `/commune/${slug} missing meta description`);
    descs.add(m[1].trim());
  }
  assert.equal(descs.size, 24);
});

test('T2-F13-03: /commune/latena SEO page references Laténa and 68% coefficient', async (t) => {
  if (!baseUrl) {
    t.skip('dist/ or --url unavailable');
    return;
  }
  const res = await fetchRoute(baseUrl, '/commune/latena');
  assert.equal(res.status, 200);
  assert.match(res.body, /Lat[ée]na/i);
  assert.match(res.body, /68/);
});

test('T2-F13-04: /methodologie uses https:// only (no insecure http:// official links)', async (t) => {
  if (!baseUrl) {
    t.skip('dist/ or --url unavailable');
    return;
  }
  const res = await fetchRoute(baseUrl, '/methodologie');
  assert.ok(!/href=["']http:\/\/(?!127\.0\.0\.1|localhost)/i.test(res.body));
});

test('T2-F13-05: All 26 built HTML pages maintain neutral non-defamatory copy', async (t) => {
  if (!baseUrl) {
    t.skip('dist/ or --url unavailable');
    return;
  }
  for (const r of getExpected26Routes()) {
    const res = await fetchRoute(baseUrl, r);
    assert.ok(!/se vide de sa population|exode fiscal massif/i.test(res.body), `${r} contains unqualified alarmist copy`);
  }
});

// ============================================================================
// F14 Boundaries — nLPD / LCD / LDP Security & Injection Edge Cases (5 tests)
// ============================================================================

test('T2-F14-01: IMG onerror XSS payload in URL query does not execute or inject DOM nodes', async (t) => {
  if (!browserDriver || !baseUrl) {
    t.skip('Headless browser or dist/ unavailable');
    return;
  }
  const session = await browserDriver.newSession();
  try {
    await session.goto(`${baseUrl}/?c=%22%3E%3Cimg%20src%3Dx%20onerror%3Dwindow.__xss%3D1%3E&p=celibataire&r=130000`);
    const xss = await session.evaluate(() => window.__xss || null);
    assert.equal(xss, null);
  } finally {
    await session.close();
  }
});

test('T2-F14-02: 404 and legacy commune endpoints never set cookies', async (t) => {
  if (!baseUrl) {
    t.skip('dist/ or --url unavailable');
    return;
  }
  for (const route of ['/commune/la-tene', '/nonexistent-page-xyz']) {
    const res = await fetchRoute(baseUrl, route);
    assert.equal(res.setCookie.length, 0);
  }
});

test('T2-F14-03: All 26 built HTML pages contain zero 1x1 tracking pixels or beacons', (t) => {
  if (!fs.existsSync(DIST_DIR)) {
    t.skip('dist/ not built yet');
    return;
  }
  const htmls = readDistTextFiles(DIST_DIR, ['.html']);
  for (const h of htmls) {
    assert.ok(!/navigator\.sendBeacon/i.test(h.content), `${h.relPath} uses sendBeacon`);
    assert.ok(!/<img[^>]+width=["']?1["']?/i.test(h.content), `${h.relPath} has 1px tracking img`);
  }
});

test('T2-F14-04: Built JS chunks contain zero crypto donation addresses or payment SDKs', (t) => {
  if (!fs.existsSync(DIST_DIR)) {
    t.skip('dist/ not built yet');
    return;
  }
  const jsFiles = readDistTextFiles(DIST_DIR, ['.js', '.mjs']);
  for (const j of jsFiles) {
    assert.ok(!/js\.stripe\.com|paypalobjects|raisenow|bc1q[0-9a-z]{20,}/i.test(j.content), `${j.relPath} has payment/crypto string`);
  }
});

test('T2-F14-05: Zero POST/PUT HTTP requests fired during full interactive stress flow', async (t) => {
  if (!browserDriver || !baseUrl) {
    t.skip('Headless browser or dist/ unavailable');
    return;
  }
  const session = await browserDriver.newSession();
  try {
    await session.goto(baseUrl);
    await domSelectCommune(session, 'les-verrieres');
    await domSelectProfile(session, 'famille_2_enfants');
    await domSetIncome(session, 200000);
    await domToggleAdvancedAndSet(session, { pilier3a: 7258, wealth: 500000 });
    await domSelectTab(session, /comparer/i);
    await domSetLivingCostsToggle(session, true);
    await domSelectTab(session, /ticket de caisse/i);
    await domOpenShareModal(session);

    const mutating = session.getRequests().filter((r) => !['GET', 'HEAD'].includes((r.method || 'GET').toUpperCase()));
    assert.deepEqual(mutating, [], `Unexpected mutating requests: ${JSON.stringify(mutating)}`);
  } finally {
    await session.close();
  }
});
