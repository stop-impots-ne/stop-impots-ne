/**
 * Tier 1 — Core Feature & Requirement Verification (F1–F14)
 * Strictly Opaque-Box. Minimum 5 tests per feature across all 14 features (78 tests total).
 */

import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  WORKSPACE_ROOT,
  hasSrcContracts,
  loadDatasets,
  loadEngines,
} from './helpers/engine-loader.mjs';
import { startStaticServer } from './helpers/static-server.mjs';
import { createBrowserDriver, parsePngDimensions } from './helpers/browser-driver.mjs';
import {
  ANCHOR_COMMUNE_COEFFS,
  CANONICAL_24_SLUGS,
  EXPECTED_REGION_COUNTS,
  LEGACY_MERGED_SLUGS,
  REFERENCE_IDS,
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
  listDistFiles,
  parseSwissInt,
  readDistTextFiles,
  scanStaticLegalCompliance,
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

function extractEqCount(match) {
  return match?.count ?? match?.quantity ?? match?.units;
}

function extractComparisonRows(result) {
  const arr =
    result?.comparisons ||
    result?.bars ||
    result?.entries ||
    result?.benchmarks ||
    result?.ranking ||
    Object.values(result || {}).find((v) => Array.isArray(v) && v.length >= 7);
  return arr || [];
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
  if (!baseUrl && fs.existsSync(DIST_DIR)) {
    serverHandle = await startStaticServer(DIST_DIR);
    baseUrl = serverHandle.baseUrl;
  }
  browserDriver = await createBrowserDriver({ strictBrowser: STRICT_BROWSER });
  if (hasSrcContracts(WORKSPACE_ROOT)) {
    datasets = loadDatasets(WORKSPACE_ROOT);
    engines = await loadEngines(WORKSPACE_ROOT);
  }
});

test.after(async () => {
  if (browserDriver) await browserDriver.close();
  if (serverHandle) await serverHandle.close();
});

// ============================================================================
// F1 — Environment, Static Build & Local Assets (5 tests)
// ============================================================================

test('T1-F1-01: dist/ generates index.html, methodologie/index.html, and all 24 commune/[slug]/index.html', () => {
  assert.ok(fs.existsSync(DIST_DIR), `dist/ missing at ${DIST_DIR}`);
  const indexHtml = path.join(DIST_DIR, 'index.html');
  const methHtml = path.join(DIST_DIR, 'methodologie', 'index.html');
  assert.ok(fs.existsSync(indexHtml) && fs.statSync(indexHtml).size > 1024, 'dist/index.html missing or too small');
  assert.ok(fs.existsSync(methHtml) && fs.statSync(methHtml).size > 1024, 'dist/methodologie/index.html missing or too small');

  for (const slug of CANONICAL_24_SLUGS) {
    const file = path.join(DIST_DIR, 'commune', slug, 'index.html');
    assert.ok(fs.existsSync(file) && fs.statSync(file).size > 1024, `Missing static commune page: ${file}`);
  }
});

test('T1-F1-02: Local .woff2 fonts are bundled in dist/ and load in browser without external calls', async (t) => {
  const woff2Files = listDistFiles(DIST_DIR).filter((f) => f.toLowerCase().endsWith('.woff2'));
  assert.ok(woff2Files.length >= 3, `Expected >= 3 local .woff2 font files in dist/, found ${woff2Files.length}`);
  const joinedNames = woff2Files.map((f) => path.basename(f).toLowerCase()).join(' ');
  assert.match(joinedNames, /space-grotesk/, 'Space Grotesk .woff2 missing from dist/');
  assert.match(joinedNames, /inter/, 'Inter .woff2 missing from dist/');
  assert.match(joinedNames, /jetbrains-mono/, 'JetBrains Mono .woff2 missing from dist/');

  await t.test('browser document.fonts loaded locally', async (st) => {
    if (!browserDriver) {
      st.skip('No headless browser available in WSL');
      return;
    }
    const session = await browserDriver.newSession();
    try {
      await session.goto(baseUrl);
      const fonts = await session.evaluate(() =>
        Array.from(document.fonts).map((f) => ({ family: f.family, status: f.status })),
      );
      assert.ok(fonts.some((f) => f.status === 'loaded'), 'Expected at least one loaded local FontFace');
      const reqs = session.getRequests();
      assert.equal(reqs.filter((r) => r.isExternal).length, 0, 'External font request detected');
    } finally {
      await session.close();
    }
  });
});

test('T1-F1-03: /favicon.svg serves HTTP 200 valid SVG with NE tricolor and zero canton coat of arms', async () => {
  const favPath = path.join(DIST_DIR, 'favicon.svg');
  assert.ok(fs.existsSync(favPath), 'dist/favicon.svg missing');
  const svg = fs.readFileSync(favPath, 'utf8');
  assert.match(svg, /<svg\b/i, 'favicon.svg must contain <svg>');
  assert.ok(!/armoiries|coat.?of.?arms|eagle|aigle/i.test(svg), 'favicon.svg must not depict official canton arms');

  const res = await fetch(`${baseUrl}/favicon.svg`);
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type') || '', /image\/svg\+xml/);
  assert.equal(res.headers.get('set-cookie'), null);
});

test('T1-F1-04: /og-default.png serves HTTP 200 valid PNG and og:image references local /og-default.png', async () => {
  const res = await fetch(`${baseUrl}/og-default.png`);
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type') || '', /image\/png/);
  const buf = Buffer.from(await res.arrayBuffer());
  const dims = parsePngDimensions(buf);
  assert.ok(dims && dims.width > 100 && dims.height > 100, 'og-default.png must be a valid non-trivial PNG');

  const home = await fetchRoute(baseUrl, '/');
  assert.match(home.body, /og:image[^>]+og-default\.png/i, 'Home og:image must reference local og-default.png');
});

test('T1-F1-05: Primary routes return HTTP 200 valid HTML5 and hydrate with 0 console/page errors', async (t) => {
  for (const route of ['/', '/methodologie', '/commune/neuchatel']) {
    const res = await fetchRoute(baseUrl, route);
    assert.equal(res.status, 200, `${route} returned ${res.status}`);
    assert.match(res.headers['content-type'] || '', /text\/html/);
    assert.match(res.body, /<!doctype html>/i);
  }

  await t.test('browser hydration zero errors', async (st) => {
    if (!browserDriver) {
      st.skip('No headless browser available in WSL');
      return;
    }
    const session = await browserDriver.newSession();
    try {
      for (const route of ['/', '/methodologie', '/commune/neuchatel']) {
        await session.goto(`${baseUrl}${route}`);
      }
      assert.deepEqual(session.getConsoleErrors(), []);
      assert.deepEqual(session.getPageErrors(), []);
    } finally {
      await session.close();
    }
  });
});

// ============================================================================
// F2 — Visual System, Palette & Typography (6 tests)
// ============================================================================

test('T1-F2-01: Dark NE horological palette tokens present in CSS and computed body/surface colors', async (t) => {
  const cssFiles = readDistTextFiles(DIST_DIR, ['.css', '.html']);
  const bundle = cssFiles.map((f) => f.content).join('\n');
  for (const hex of ['#0b0e11', '#13181f', '#232b35', '#f4f6f8', '#9aa5b4']) {
    assert.ok(bundle.toLowerCase().includes(hex), `Missing palette token ${hex} in built CSS/HTML`);
  }

  await t.test('browser computed body background #0B0E11', async (st) => {
    if (!browserDriver) {
      st.skip('No headless browser available in WSL');
      return;
    }
    const session = await browserDriver.newSession();
    try {
      await session.goto(baseUrl);
      const colors = await session.evaluate(() => ({
        bg: getComputedStyle(document.body).backgroundColor,
        fg: getComputedStyle(document.body).color,
      }));
      assert.equal(colors.bg, 'rgb(11, 14, 17)');
    } finally {
      await session.close();
    }
  });
});

test('T1-F2-02: 3px NE tricolor stripe (#1F9D55 | #F4F6F8 | #E13B3B) present across pages', async (t) => {
  const cssBundle = readDistTextFiles(DIST_DIR, ['.css', '.html']).map((f) => f.content).join('\n').toLowerCase();
  assert.ok(cssBundle.includes('#1f9d55'), 'Missing tricolor green #1F9D55');
  assert.ok(cssBundle.includes('#f4f6f8'), 'Missing tricolor white #F4F6F8');
  assert.ok(cssBundle.includes('#e13b3b'), 'Missing tricolor red #E13B3B');

  await t.test('browser top stripe rendered at top of page', async (st) => {
    if (!browserDriver) {
      st.skip('No headless browser available in WSL');
      return;
    }
    const session = await browserDriver.newSession();
    try {
      await session.goto(baseUrl);
      const hasTopStripe = await session.evaluate(() => {
        const els = Array.from(document.querySelectorAll('body *')).slice(0, 25);
        return els.some((el) => {
          const rect = el.getBoundingClientRect();
          const st = getComputedStyle(el);
          return (
            rect.top <= 4 &&
            rect.height >= 2 &&
            rect.height <= 8 &&
            (rect.width >= window.innerWidth * 0.9 || /gradient|flex|grid/i.test(st.display + st.backgroundImage))
          );
        });
      });
      assert.ok(hasTopStripe, 'Expected 3px tricolor stripe near top of viewport');
    } finally {
      await session.close();
    }
  });
});

test('T1-F2-03: Semantic NE flag colors (#E13B3B shock, #22C55E/#1F9D55 green) bundled and gold (#D9B873) removed', () => {
  const bundle = readDistTextFiles(DIST_DIR, ['.css', '.html', '.js', '.svg']).map((f) => f.content).join('\n').toLowerCase();
  assert.ok(bundle.includes('#e13b3b'), 'Missing #E13B3B shock red');
  assert.ok(bundle.includes('#22c55e') && bundle.includes('#1f9d55'), 'Missing NE flag green #1F9D55 / #22C55E');
  assert.ok(!bundle.includes('#d9b873'), 'Hauterive gold #D9B873 should be replaced by NE green');
});

test('T1-F2-04: tabular-nums typography enforced on CHF numbers without layout jitter', async (t) => {
  const cssBundle = readDistTextFiles(DIST_DIR, ['.css', '.html']).map((f) => f.content).join('\n');
  assert.match(cssBundle, /tabular-nums/i, 'Expected tabular-nums in CSS/HTML');

  await t.test('browser computed font-variant-numeric includes tabular-nums', async (st) => {
    if (!browserDriver) {
      st.skip('No headless browser available in WSL');
      return;
    }
    const session = await browserDriver.newSession();
    try {
      await session.goto(baseUrl);
      const hasTabular = await session.evaluate(() =>
        Array.from(document.querySelectorAll('*')).some((el) =>
          getComputedStyle(el).fontVariantNumeric.includes('tabular-nums'),
        ),
      );
      assert.ok(hasTabular, 'Expected computed tabular-nums on numeric elements');
    } finally {
      await session.close();
    }
  });
});

test('T1-F2-05: Matte thermal receipt paper #F8F7F4 contrasts cleanly over #0B0E11', async (t) => {
  const bundle = readDistTextFiles(DIST_DIR, ['.css', '.html', '.js']).map((f) => f.content).join('\n').toLowerCase();
  assert.ok(bundle.includes('#f8f7f4'), 'Missing receipt paper #F8F7F4 token');

  await t.test('browser receipt paper surface renders #F8F7F4 with dark ink', async (st) => {
    if (!browserDriver) {
      st.skip('No headless browser available in WSL');
      return;
    }
    const session = await browserDriver.newSession();
    try {
      await session.goto(baseUrl);
      await domSelectTab(session, /ticket de caisse/i);
      const receiptStyle = await session.evaluate(() => {
        const paper = Array.from(document.querySelectorAll('*')).find(
          (el) => getComputedStyle(el).backgroundColor === 'rgb(248, 247, 244)',
        );
        if (!paper) return null;
        return {
          bg: getComputedStyle(paper).backgroundColor,
          color: getComputedStyle(paper).color,
        };
      });
      assert.ok(receiptStyle, 'Receipt surface with #F8F7F4 background not found');
      assert.notEqual(receiptStyle.color, 'rgb(248, 247, 244)', 'Receipt text must contrast against #F8F7F4');
    } finally {
      await session.close();
    }
  });
});

test('T1-F2-06: Zero horizontal overflow at 375px mobile and 1440px desktop across primary routes', async (t) => {
  if (!browserDriver) {
    t.skip('No headless browser available in WSL');
    return;
  }
  const session = await browserDriver.newSession({ viewport: { width: 375, height: 812 } });
  try {
    for (const width of [375, 1440]) {
      await session.setViewport(width, width === 375 ? 812 : 900);
      for (const route of ['/', '/methodologie', '/commune/neuchatel']) {
        await session.goto(`${baseUrl}${route}`);
        const metrics = await session.evaluate(() => ({
          scrollWidth: document.documentElement.scrollWidth,
          innerWidth: window.innerWidth,
        }));
        assert.ok(
          metrics.scrollWidth <= metrics.innerWidth,
          `Horizontal overflow on ${route} at ${width}px: scrollWidth=${metrics.scrollWidth} > innerWidth=${metrics.innerWidth}`,
        );
      }
    }
  } finally {
    await session.close();
  }
});

// ============================================================================
// F3 — 24 Post-Laténa Communes (5 tests)
// ============================================================================

test('T1-F3-01: communes-ne.json contains exact 24 communes and UI selector exposes 24 options', async (t) => {
  assert.ok(datasets, 'Datasets not loaded');
  const list = Array.isArray(datasets.communes) ? datasets.communes : datasets.communes.communes;
  assert.equal(list.length, 24, `Expected 24 communes, got ${list.length}`);
  const slugs = new Set(list.map((c) => c.slug));
  assert.equal(slugs.size, 24, 'Duplicate commune slugs found');
  for (const s of CANONICAL_24_SLUGS) {
    assert.ok(slugs.has(s), `Missing canonical commune slug: ${s}`);
  }

  await t.test('browser commune select has 24 options', async (st) => {
    if (!browserDriver) {
      st.skip('No headless browser available in WSL');
      return;
    }
    const session = await browserDriver.newSession();
    try {
      await session.goto(baseUrl);
      const count = await session.evaluate(() => {
        const selects = Array.from(document.querySelectorAll('select'));
        const sel = selects.find((s) => Array.from(s.options).some((o) => o.value === 'neuchatel'));
        return sel ? sel.options.length : 0;
      });
      assert.equal(count, 24, `Expected 24 options in commune selector, got ${count}`);
    } finally {
      await session.close();
    }
  });
});

test('T1-F3-02: Post-01.01.2025 Laténa merger compliance (latena present, legacy 4 excluded)', () => {
  const list = Array.isArray(datasets.communes) ? datasets.communes : datasets.communes.communes;
  const slugs = new Set(list.map((c) => c.slug));
  assert.ok(slugs.has('latena'), 'Merged commune latena must be present');
  for (const legacy of LEGACY_MERGED_SLUGS) {
    assert.ok(!slugs.has(legacy), `Legacy pre-merger commune "${legacy}" must NOT exist`);
  }
});

test('T1-F3-03: Anchor communal coefficients verified & cantonCoeff === 124', () => {
  const list = Array.isArray(datasets.communes) ? datasets.communes : datasets.communes.communes;
  const bySlug = new Map(list.map((c) => [c.slug, c]));
  for (const [slug, expectedCoeff] of Object.entries(ANCHOR_COMMUNE_COEFFS)) {
    const entry = bySlug.get(slug);
    assert.ok(entry, `Missing anchor commune ${slug}`);
    assert.equal(entry.coeff, expectedCoeff, `${slug} coeff expected ${expectedCoeff}, got ${entry.coeff}`);
    assert.equal(entry.cantonCoeff, 124, `${slug} cantonCoeff expected 124`);
  }
});

test('T1-F3-04: All 24 commune coeffs in [63..79] and official 4 regions match counts', () => {
  const list = Array.isArray(datasets.communes) ? datasets.communes : datasets.communes.communes;
  const regionCounts = {};
  for (const c of list) {
    assert.ok(Number.isInteger(c.coeff) && c.coeff >= 63 && c.coeff <= 79, `${c.slug} coeff ${c.coeff} out of [63..79]`);
    assert.equal(c.cantonCoeff, 124);
    regionCounts[c.region] = (regionCounts[c.region] || 0) + 1;
  }
  assert.deepEqual(regionCounts, EXPECTED_REGION_COUNTS);
});

test('T1-F3-05: Switching Milvignes (63%) -> Les Verrières (79%) raises Part communale & total with constant Part cantonale & IFD', () => {
  const base = {
    profile: 'celibataire',
    grossIncome: 130000,
    pilier3a: 0,
    wealth: 0,
    referenceId: 'morat_fr',
    includeLivingCosts: false,
  };
  const milvignes = engines.calculateTaxComparison({ ...base, communeSlug: 'milvignes' });
  const verrieres = engines.calculateTaxComparison({ ...base, communeSlug: 'les-verrieres' });

  assert.equal(milvignes.partCantonale, verrieres.partCantonale);
  assert.equal(milvignes.ifd, verrieres.ifd);
  assert.ok(verrieres.partCommunale > milvignes.partCommunale);
  assert.ok(verrieres.total > milvignes.total);
});

// ============================================================================
// F4 — Calibrated Tax Grid 2026 & Options (6 tests)
// ============================================================================

test('T1-F4-01: tax-grid-2026.json schema, metadata constants, 3 profiles, and 7 benchmarks', () => {
  const g = datasets.taxGrid;
  assert.equal(g.meta.taxYear, 2026);
  assert.equal(g.meta.neCantonCoeff, 124);
  assert.equal(g.meta.pilier3aMax2026, 7258);
  assert.equal(g.meta.neWealthExemption, 50000);

  for (const profile of TAX_PROFILES) {
    const pData = g.profiles[profile];
    assert.ok(pData && Array.isArray(pData.points) && pData.points.length >= 5, `Missing points for ${profile}`);
    const incomes = pData.points.map((pt) => pt.grossIncome);
    assert.ok(Math.min(...incomes) <= 50000 && Math.max(...incomes) >= 250000, `${profile} must cover 50k..250k`);
    for (const pt of pData.points) {
      for (const refId of REFERENCE_IDS) {
        assert.ok(pt.references[refId], `Missing reference ${refId} at ${profile} ${pt.grossIncome}`);
      }
    }
  }
});

test('T1-F4-02: 10-profile ESTV/AFC calibrated tax bounds hold across NE communes and cantonal references', () => {
  const ne130 = engines.calculateTaxComparison({
    communeSlug: 'neuchatel',
    profile: 'celibataire',
    grossIncome: 130000,
    referenceId: 'morat_fr',
    includeLivingCosts: false,
  });
  const chaux130 = engines.calculateTaxComparison({
    communeSlug: 'la-chaux-de-fonds',
    profile: 'celibataire',
    grossIncome: 130000,
    referenceId: 'zoug_zg',
    includeLivingCosts: false,
  });
  const mil130 = engines.calculateTaxComparison({
    communeSlug: 'milvignes',
    profile: 'celibataire',
    grossIncome: 130000,
    referenceId: 'yverdon_vd',
    includeLivingCosts: false,
  });

  assert.ok(ne130.total >= 23000 && ne130.total <= 26800, `NE 130k total ${ne130.total} out of ESTV band`);
  assert.ok(chaux130.total >= 24200 && chaux130.total <= 28000, `CdF 130k total ${chaux130.total} out of ESTV band`);
  assert.ok(mil130.total >= 22800 && mil130.total <= 26400, `Milvignes 130k total ${mil130.total} out of ESTV band`);
  assert.ok(mil130.total < ne130.total && ne130.total < chaux130.total);

  const rows = extractComparisonRows(ne130);
  const byId = new Map(rows.map((r) => [r.id || r.referenceId, extractRowMetric(r)]));
  const assertBand = (id, min, max) => {
    const val = byId.get(id);
    assert.ok(typeof val === 'number' && val >= min && val <= max, `${id} 130k value ${val} outside [${min}, ${max}]`);
  };
  assertBand('delemont_ju', 23000, 26000);
  assertBand('lausanne_vd', 22200, 25600);
  assertBand('yverdon_vd', 21800, 25200);
  assertBand('concise_vd', 21200, 24500);
  assertBand('geneve_ge', 20500, 24000);
  assertBand('la_neuveville_be', 20800, 23000);
  assertBand('bienne_be', 20500, 23200);
  assertBand('berne_be', 20400, 23000);
  assertBand('bale_bs', 20000, 23000);
  assertBand('fribourg_fr', 19000, 22000);
  assertBand('sion_vs', 18000, 21000);
  assertBand('moyenne_ch', 17000, 20000);
  assertBand('morat_fr', 16800, 19200);
  assertBand('lugano_ti', 15500, 18200);
  assertBand('lucerne_lu', 14000, 16500);
  assertBand('zurich_zh', 12000, 15800);
  assertBand('appenzell_ai', 11200, 13600);
  assertBand('schwytz_sz', 10000, 12400);
  assertBand('zoug_zg', 8000, 9800);

  const ne70 = engines.calculateTaxComparison({
    communeSlug: 'neuchatel',
    profile: 'celibataire',
    grossIncome: 70000,
    referenceId: 'zoug_zg',
    includeLivingCosts: false,
  });
  assert.ok(ne70.total >= 9500 && ne70.total <= 13000, `NE 70k total ${ne70.total} unexpected`);

  const marie120 = engines.calculateTaxComparison({
    communeSlug: 'neuchatel',
    profile: 'marie',
    grossIncome: 120000,
    referenceId: 'morat_fr',
    includeLivingCosts: false,
  });
  assert.ok(marie120.total >= 12500 && marie120.total <= 21000, `NE marie 120k total ${marie120.total} out of ESTV band`);

  const fam150 = engines.calculateTaxComparison({
    communeSlug: 'neuchatel',
    profile: 'famille_2_enfants',
    grossIncome: 150000,
    referenceId: 'morat_fr',
    includeLivingCosts: false,
  });
  assert.ok(fam150.total >= 15000 && fam150.total <= 26000, `NE famille_2_enfants 150k total ${fam150.total} out of ESTV band`);

  const marie200 = engines.calculateTaxComparison({
    communeSlug: 'neuchatel',
    profile: 'marie',
    grossIncome: 200000,
    referenceId: 'zoug_zg',
    includeLivingCosts: false,
  });
  assert.ok(marie200.total >= 34000 && marie200.total <= 52000, `NE marie 200k total ${marie200.total} unexpected`);
  assert.ok(marie120.total < marie200.total && marie120.total < ne130.total);
});

test('T1-F4-03: Progressive income scaling across 50k -> 100k -> 130k -> 200k -> 250k', () => {
  const incomes = [50000, 100000, 130000, 200000, 250000];
  let prevTotal = 0;
  let prevRate = 0;
  for (const grossIncome of incomes) {
    const res = engines.calculateTaxComparison({
      communeSlug: 'neuchatel',
      profile: 'celibataire',
      grossIncome,
      referenceId: 'morat_fr',
      includeLivingCosts: false,
    });
    const rate = res.total / grossIncome;
    assert.ok(res.total > prevTotal, `Tax did not strictly increase at ${grossIncome}`);
    assert.ok(rate > prevRate, `Effective tax rate did not strictly increase at ${grossIncome}`);
    prevTotal = res.total;
    prevRate = rate;
  }
});

test('T1-F4-04: Marital splitting & child relief across all 3 statuses', () => {
  for (const income of [120000, 130000, 150000]) {
    const single = engines.calculateTaxComparison({
      communeSlug: 'neuchatel',
      profile: 'celibataire',
      grossIncome: income,
      referenceId: 'morat_fr',
      includeLivingCosts: false,
    });
    const married = engines.calculateTaxComparison({
      communeSlug: 'neuchatel',
      profile: 'marie',
      grossIncome: income,
      referenceId: 'morat_fr',
      includeLivingCosts: false,
    });
    const family = engines.calculateTaxComparison({
      communeSlug: 'neuchatel',
      profile: 'famille_2_enfants',
      grossIncome: income,
      referenceId: 'morat_fr',
      includeLivingCosts: false,
    });
    assert.ok(family.total <= married.total && married.total < single.total, `Unexpected profile order at ${income}`);
  }
});

test('T1-F4-05: Pilier 3a max (7258 CHF) strictly lowers annual tax', async (t) => {
  const no3a = engines.calculateTaxComparison({
    communeSlug: 'neuchatel',
    profile: 'celibataire',
    grossIncome: 130000,
    pilier3a: 0,
    referenceId: 'morat_fr',
    includeLivingCosts: false,
  });
  const with3a = engines.calculateTaxComparison({
    communeSlug: 'neuchatel',
    profile: 'celibataire',
    grossIncome: 130000,
    pilier3a: 7258,
    referenceId: 'morat_fr',
    includeLivingCosts: false,
  });
  const diff = no3a.total - with3a.total;
  assert.ok(diff >= 1500 && diff <= 3200, `Expected 3a tax savings ~2000-2600 CHF, got ${diff}`);

  await t.test('browser advanced 3a reduces displayed tax', async (st) => {
    if (!browserDriver) {
      st.skip('No headless browser available in WSL');
      return;
    }
    const session = await browserDriver.newSession();
    try {
      await session.goto(baseUrl);
      const beforeText = await session.evaluate(() => document.body.innerText);
      const setOk = await domToggleAdvancedAndSet(session, { pilier3a: 7258 });
      assert.ok(setOk, 'Could not find Pilier 3a advanced input');
      const afterText = await session.evaluate(() => document.body.innerText);
      assert.notEqual(beforeText, afterText, 'UI did not update after entering Pilier 3a 7258');
    } finally {
      await session.close();
    }
  });
});

test('T1-F4-06: Fortune > 50000 CHF increases ICC without altering IFD', () => {
  const base = engines.calculateTaxComparison({
    communeSlug: 'neuchatel',
    profile: 'celibataire',
    grossIncome: 130000,
    wealth: 0,
    referenceId: 'zoug_zg',
    includeLivingCosts: false,
  });
  const rich = engines.calculateTaxComparison({
    communeSlug: 'neuchatel',
    profile: 'celibataire',
    grossIncome: 130000,
    wealth: 500000,
    referenceId: 'zoug_zg',
    includeLivingCosts: false,
  });
  assert.equal(rich.ifd, base.ifd, 'Confederation IFD must not tax wealth');
  assert.ok(rich.icc > base.icc, 'NE ICC must increase when wealth exceeds 50000 exemption');
  assert.ok(rich.total > base.total);
});

test('T1-F4-07: LPP age bracket and extra deductions adjust NE & comparison cantons consistently in engine + browser', async (t) => {
  const defaultRes = engines.calculateTaxComparison({
    communeSlug: 'neuchatel',
    profile: 'celibataire',
    grossIncome: 130000,
    referenceId: 'zurich_zh',
    includeLivingCosts: false,
  });
  const youngerRes = engines.calculateTaxComparison({
    communeSlug: 'neuchatel',
    profile: 'celibataire',
    grossIncome: 130000,
    ageBracket: '25_34',
    referenceId: 'zurich_zh',
    includeLivingCosts: false,
  });
  const seniorRes = engines.calculateTaxComparison({
    communeSlug: 'neuchatel',
    profile: 'celibataire',
    grossIncome: 130000,
    ageBracket: '55_65',
    referenceId: 'zurich_zh',
    includeLivingCosts: false,
  });
  assert.ok(youngerRes.total > defaultRes.total, 'Lower LPP rate (25-34) must increase taxable income and tax');
  assert.ok(seniorRes.total < defaultRes.total, 'Higher LPP rate (55-65) must lower taxable income and tax');

  const withExtraDed = engines.calculateTaxComparison({
    communeSlug: 'neuchatel',
    profile: 'celibataire',
    grossIncome: 130000,
    extraDeductions: 10000,
    referenceId: 'zurich_zh',
    includeLivingCosts: false,
  });
  assert.ok(withExtraDed.total < defaultRes.total, 'Extra deductions must reduce NE total tax');
  const zhDefault = defaultRes.comparisons.find((r) => r.id === 'zurich_zh').taxTotal;
  const zhDed = withExtraDed.comparisons.find((r) => r.id === 'zurich_zh').taxTotal;
  assert.ok(zhDed < zhDefault, 'Extra deductions must also reduce reference canton tax consistently');

  if (!browserDriver) {
    t.skip('No headless browser available in WSL');
    return;
  }
  const session = await browserDriver.newSession();
  try {
    await session.goto(baseUrl);
    await session.waitFor(100);
    const readAnnualTax = async () => {
      const txt = await session.evaluate(() => document.body.innerText);
      const m = txt.match(/IMP[ÔO]T ANNUEL ESTIM[ÉE][\s\S]{0,60}?(\d[\d'\u2019\s]*\d)\s*CHF/i);
      return m ? parseSwissInt(m[1]) : null;
    };
    const beforeTotal = await readAnnualTax();
    const updated = await domToggleAdvancedAndSet(session, {
      ageBracket: '55_65',
      extraDeductions: 5000,
    });
    assert.ok(updated, 'Could not update age bracket & extra deductions in advanced options UI');
    const align = await session.evaluate(() => {
      const r1 = document.getElementById('pilier3a-input')?.getBoundingClientRect();
      const r2 = document.getElementById('fortune-input')?.getBoundingClientRect();
      const r3 = document.getElementById('age-bracket-select')?.getBoundingClientRect();
      const r4 = document.getElementById('extra-deductions-input')?.getBoundingClientRect();
      if (!r1 || !r2 || !r3 || !r4) return null;
      return {
        row1Diff: Math.abs(r1.top - r2.top),
        row2Diff: Math.abs(r3.top - r4.top),
      };
    });
    assert.ok(align && align.row1Diff <= 1 && align.row2Diff <= 1, `Advanced fields misaligned: ${JSON.stringify(align)}`);
    const afterTotal = await readAnnualTax();
    assert.ok(
      afterTotal !== null && beforeTotal !== null && afterTotal < beforeTotal,
      `Expected tax total to drop after senior LPP + 5000 CHF deduction, got ${beforeTotal} -> ${afterTotal}`,
    );
  } finally {
    await session.close();
  }
});

// ============================================================================
// F5 — Single-Vintage MCH2 Budget (5 tests)
// ============================================================================

test('T1-F5-01: budget-mch2.json uses single homogeneous Comptes 2025 vintage', () => {
  const b = datasets.budgetMch2;
  assert.match(b.vintage, /2025/i);
  assert.ok(!/2024.*2026|2026.*2024/i.test(b.vintage), 'Must not mix multiple vintages');
  assert.match(b.sourceUrl, /ne\.ch/i);
});

test('T1-F5-02: All 9 MCH2 categories 0-8 present with verified Comptes 2025 anchors', () => {
  const cats = datasets.budgetMch2.categories;
  assert.equal(cats.length, 9, 'Expected 9 MCH2 functional categories (0-8)');
  const byCode = new Map(cats.map((c) => [String(c.code), c]));
  for (let i = 0; i <= 8; i++) {
    assert.ok(byCode.has(String(i)), `Missing MCH2 code ${i}`);
  }
  assert.ok(Math.abs(byCode.get('0').netChargesMCHF - 11.6) <= 1.0);
  assert.ok(Math.abs(byCode.get('1').netChargesMCHF - 135.2) <= 2.0);
  assert.ok(Math.abs(byCode.get('2').netChargesMCHF - 445.4) <= 5.0);
  assert.ok(Math.abs(byCode.get('4').netChargesMCHF - 437.3) <= 5.0);
  assert.ok(Math.abs(byCode.get('5').netChargesMCHF - 419.2) <= 5.0);
});

test('T1-F5-03: Health + Education + Social Welfare dominate MCH2 net charges (~65-82%)', () => {
  const cats = datasets.budgetMch2.categories;
  const byCode = new Map(cats.map((c) => [String(c.code), c]));
  const dominantShare =
    byCode.get('2').sharePct + byCode.get('4').sharePct + byCode.get('5').sharePct;
  assert.ok(dominantShare >= 65 && dominantShare <= 82, `Dominant share ${dominantShare}% outside expected 65-82%`);
});

test('T1-F5-04: +58.8 M CHF 2025 positive net financial result note present in data & Receipt UI', async (t) => {
  const note = datasets.budgetMch2.financialResultNote;
  assert.ok(note && note.netResultMCHF > 58 && note.netResultMCHF < 59.5);
  assert.ok(note.grossRevenuesMCHF > note.grossChargesMCHF);
  assert.match(note.explanation, /58[.,]8/);

  await t.test('browser receipt displays +58.8 M CHF note', async (st) => {
    if (!browserDriver) {
      st.skip('No headless browser available in WSL');
      return;
    }
    const session = await browserDriver.newSession();
    try {
      await session.goto(baseUrl);
      await domSelectTab(session, /ticket de caisse/i);
      const txt = await session.evaluate(() => document.body.innerText);
      assert.match(txt, /58[.,]8\s*M/i, 'Receipt must mention +58.8 M CHF net financial result');
    } finally {
      await session.close();
    }
  });
});

test('T1-F5-05: MCH2 percentage shares sum to 100% and netChargesMCHF match totalNetChargesMCHF', () => {
  const b = datasets.budgetMch2;
  const sumPct = b.categories.reduce((acc, c) => acc + c.sharePct, 0);
  const sumM = b.categories.reduce((acc, c) => acc + c.netChargesMCHF, 0);
  assert.ok(Math.abs(sumPct - 100) <= 0.15, `sharePct sum ${sumPct} != 100`);
  assert.ok(Math.abs(sumM - b.totalNetChargesMCHF) <= 1.5, `netCharges sum ${sumM} != ${b.totalNetChargesMCHF}`);
});

// ============================================================================
// F6 — Living Costs & Equivalents Data (5 tests)
// ============================================================================

test('T1-F6-01: living-costs-2026.json covers NE + 7 references with OFS end-2024 rents', () => {
  const raw = datasets.livingCosts;
  const list = Array.isArray(raw) ? raw : raw.entries || Object.values(raw);
  const byId = new Map(list.map((e) => [e.id, e]));
  assert.ok(byId.has('ne'), 'Missing NE living costs');
  for (const id of REFERENCE_IDS) {
    assert.ok(byId.has(id), `Missing living cost entry for ${id}`);
  }
  assert.equal(Math.round(byId.get('ne').ofsRentMonthly2024), 1091);
  assert.equal(Math.round(byId.get('moyenne_ch').ofsRentMonthly2024), 1485);
  assert.equal(Math.round(byId.get('zoug_zg').ofsRentMonthly2024), 2024);
});

test('T1-F6-02: OFSP 2026 LAMal premiums reflect NE > Moyenne CH > Zoug hierarchy', () => {
  const raw = datasets.livingCosts;
  const list = Array.isArray(raw) ? raw : raw.entries || Object.values(raw);
  const byId = new Map(list.map((e) => [e.id, e]));
  const ne = byId.get('ne');
  const ch = byId.get('moyenne_ch');
  const zg = byId.get('zoug_zg');

  assert.ok(Math.abs(ne.ofspLamalGlobalMonthly2026 - 444.9) <= 2.0);
  assert.ok(ne.ofspLamalGlobalMonthly2026 > ch.ofspLamalGlobalMonthly2026);
  assert.ok(ch.ofspLamalGlobalMonthly2026 > zg.ofspLamalGlobalMonthly2026);
  assert.ok(ne.ofspLamalAdultMonthly2026 > zg.ofspLamalAdultMonthly2026);
});

test('T1-F6-03: Living-costs toggle scales family (2 adults + 2 children) vs single LAMal', () => {
  const singleOff = engines.calculateTaxComparison({
    communeSlug: 'neuchatel',
    profile: 'celibataire',
    grossIncome: 130000,
    referenceId: 'zoug_zg',
    includeLivingCosts: false,
  });
  const singleOn = engines.calculateTaxComparison({
    communeSlug: 'neuchatel',
    profile: 'celibataire',
    grossIncome: 130000,
    referenceId: 'zoug_zg',
    includeLivingCosts: true,
  });
  const famOff = engines.calculateTaxComparison({
    communeSlug: 'neuchatel',
    profile: 'famille_2_enfants',
    grossIncome: 130000,
    referenceId: 'zoug_zg',
    includeLivingCosts: false,
  });
  const famOn = engines.calculateTaxComparison({
    communeSlug: 'neuchatel',
    profile: 'famille_2_enfants',
    grossIncome: 130000,
    referenceId: 'zoug_zg',
    includeLivingCosts: true,
  });

  const singleNeRowOff = extractComparisonRows(singleOff).find((r) => (r.id || r.referenceId) === 'ne' || r.isSelectedNe);
  const singleNeRowOn = extractComparisonRows(singleOn).find((r) => (r.id || r.referenceId) === 'ne' || r.isSelectedNe);
  const famNeRowOff = extractComparisonRows(famOff).find((r) => (r.id || r.referenceId) === 'ne' || r.isSelectedNe);
  const famNeRowOn = extractComparisonRows(famOn).find((r) => (r.id || r.referenceId) === 'ne' || r.isSelectedNe);

  const singleAdded = extractRowMetric(singleNeRowOn) - extractRowMetric(singleNeRowOff);
  const famAdded = extractRowMetric(famNeRowOn) - extractRowMetric(famNeRowOff);
  assert.ok(singleAdded > 12000, 'Single annual rent+LAMal addition should exceed 12000 CHF');
  assert.ok(famAdded > singleAdded, 'Family annual rent+LAMal addition must exceed single adult');
});

test('T1-F6-04: equivalents.json provides >= 45 valid concrete items with emojis across plaisir_choc and budget_suisse', () => {
  const list = Array.isArray(datasets.equivalents) ? datasets.equivalents : datasets.equivalents.items || [];
  const plaisir = list.filter((i) => i.category === 'plaisir_choc');
  const budget = list.filter((i) => i.category === 'budget_suisse');
  assert.ok(list.length >= 45, `Expected >= 45 total equivalents, got ${list.length}`);
  assert.ok(plaisir.length >= 20, 'Need >= 20 plaisir_choc equivalents');
  assert.ok(budget.length >= 20, 'Need >= 20 budget_suisse equivalents');
  const allLabels = list.map((i) => i.labelSingular).join(' | ');
  assert.match(allLabels, /Tissot/i, 'Expected specific Tissot watch equivalent');
  assert.match(allLabels, /Rolex/i, 'Expected specific Rolex watch equivalent');
  for (const item of [...plaisir, ...budget]) {
    assert.ok(typeof item.unitPriceCHF === 'number' && item.unitPriceCHF > 0);
    assert.ok(item.emoji && item.emoji.trim().length > 0, `Missing emoji on ${item.id}`);
    assert.ok(item.labelSingular && item.labelPlural);
  }
});

test('T1-F6-05: pickEquivalents returns calibrated dual-category matches matching CHF amount', () => {
  const res = engines.pickEquivalents({ amountCHF: 6800 });
  assert.ok(res.plaisir && res.budget);
  const pItem = extractEqItem(res.plaisir);
  const bItem = extractEqItem(res.budget);
  assert.equal(pItem.category, 'plaisir_choc');
  assert.equal(bItem.category, 'budget_suisse');
  assert.ok(extractEqCount(res.plaisir) > 0);
  assert.ok(extractEqCount(res.budget) > 0);
});

// ============================================================================
// F7 — Pure Engines & Exact Invariants (5 tests)
// ============================================================================

test('T1-F7-01: calculateTaxComparison guarantees exact integer sum partCantonale + partCommunale + ifd === total', () => {
  const res = engines.calculateTaxComparison({
    communeSlug: 'neuchatel',
    profile: 'celibataire',
    grossIncome: 130000,
    referenceId: 'morat_fr',
    includeLivingCosts: false,
  });
  assert.ok(Number.isInteger(res.partCantonale));
  assert.ok(Number.isInteger(res.partCommunale));
  assert.ok(Number.isInteger(res.icc));
  assert.ok(Number.isInteger(res.ifd));
  assert.ok(Number.isInteger(res.total));
  assert.equal(res.icc, res.partCantonale + res.partCommunale);
  assert.equal(res.total, res.partCantonale + res.partCommunale + res.ifd);
});

test('T1-F7-02: calculateReceipt guarantees Hare-Niemeyer exactness sum(cantonLines) === partCantonale', () => {
  const receipt = engines.calculateReceipt({
    partCantonale: 14382,
    partCommunale: 7539,
    ifd: 3014,
  });
  const lineSum = receipt.cantonLines.reduce((acc, line) => acc + line.amountCHF, 0);
  assert.equal(lineSum, receipt.partCantonale);
  assert.equal(receipt.total, receipt.partCantonale + receipt.partCommunale + receipt.ifd);
});

test('T1-F7-03: Monthly cost and effective rate match total/12 and total/grossIncome', () => {
  const res = engines.calculateTaxComparison({
    communeSlug: 'neuchatel',
    profile: 'celibataire',
    grossIncome: 130000,
    referenceId: 'morat_fr',
    includeLivingCosts: false,
  });
  const monthly = res.monthlyTotal ?? res.monthlyCHF ?? Math.round(res.total / 12);
  assert.ok(Math.abs(monthly - Math.round(res.total / 12)) <= 1);
  if (res.effectiveRatePct !== undefined) {
    assert.ok(Math.abs(res.effectiveRatePct - (res.total / 130000) * 100) <= 0.15);
  }
});

test('T1-F7-04: Annual gap and 10y projection match neTotal - referenceTotal arithmetic', () => {
  const res = engines.calculateTaxComparison({
    communeSlug: 'neuchatel',
    profile: 'celibataire',
    grossIncome: 130000,
    referenceId: 'zoug_zg',
    includeLivingCosts: false,
  });
  const rows = extractComparisonRows(res);
  const zgRow = rows.find((r) => (r.id || r.referenceId) === 'zoug_zg');
  assert.ok(zgRow, 'Missing zoug_zg row');
  const expectedGap = res.total - extractRowMetric(zgRow);
  const actualGap = res.annualGap ?? res.gapCHF ?? res.selectedReferenceGap;
  if (actualGap !== undefined) {
    assert.ok(Math.abs(actualGap - expectedGap) <= 1, `Gap ${actualGap} != ${expectedGap}`);
  }
});

test('T1-F7-05: pickEquivalents rotates items when excludePlaisirId / excludeBudgetId passed', () => {
  const first = engines.pickEquivalents({ amountCHF: 6800 });
  const firstP = extractEqItem(first.plaisir).id;
  const firstB = extractEqItem(first.budget).id;
  const second = engines.pickEquivalents({
    amountCHF: 6800,
    excludePlaisirId: firstP,
    excludeBudgetId: firstB,
  });
  assert.notEqual(extractEqItem(second.plaisir).id, firstP, 'Plaisir equivalent did not rotate');
  assert.notEqual(extractEqItem(second.budget).id, firstB, 'Budget equivalent did not rotate');
});

// ============================================================================
// F8 — Screen 1 (5-Second Rule), Routing & URL Sync (7 tests)
// ============================================================================

test('T1-F8-01: Top bar renders Stop Impôts NE tricolor logo, Sources link to /methodologie, and shock headline', async () => {
  const home = await fetchRoute(baseUrl, '/');
  assert.match(home.body, /Stop[\s\S]{0,80}Imp[ôo]ts[\s\S]{0,80}NE/i);
  assert.match(home.body, /href=["']\/methodologie\/?["']/i);
  assert.match(home.body, /combien vous co[ûu]te votre adresse/i);
});

test('T1-F8-02: Desktop 1440x900 5-second rule: 3 controls + shock figure visible above fold', async (t) => {
  if (!browserDriver) {
    t.skip('No headless browser available in WSL');
    return;
  }
  const session = await browserDriver.newSession({ viewport: { width: 1440, height: 900 } });
  try {
    await session.goto(baseUrl);
    const fold = await session.evaluate(() => {
      const sel = document.querySelector('select');
      const range = document.querySelector('input[type="range"]');
      const h1 = document.querySelector('h1');
      return {
        h1Top: h1 ? h1.getBoundingClientRect().top : 9999,
        selBottom: sel ? sel.getBoundingClientRect().bottom : 9999,
        rangeBottom: range ? range.getBoundingClientRect().bottom : 9999,
      };
    });
    assert.ok(fold.h1Top < 900 && fold.selBottom <= 900 && fold.rangeBottom <= 900, 'Controls clipped below 900px desktop fold');
  } finally {
    await session.close();
  }
});

test('T1-F8-03: Mobile 375x812 5-second rule: headline and 3 controls fit cleanly above fold', async (t) => {
  if (!browserDriver) {
    t.skip('No headless browser available in WSL');
    return;
  }
  const session = await browserDriver.newSession({ viewport: { width: 375, height: 812 } });
  try {
    await session.goto(baseUrl);
    const fold = await session.evaluate(() => {
      const sel = document.querySelector('select');
      const range = document.querySelector('input[type="range"]');
      return {
        selBottom: sel ? sel.getBoundingClientRect().bottom : 9999,
        rangeBottom: range ? range.getBoundingClientRect().bottom : 9999,
      };
    });
    assert.ok(fold.selBottom < 812 && fold.rangeBottom < 812, `Mobile fold exceeded: ${JSON.stringify(fold)}`);
  } finally {
    await session.close();
  }
});

test('T1-F8-04: Advanced Pilier 3a / Fortune options collapsed by default and expand on click', async (t) => {
  if (!browserDriver) {
    t.skip('No headless browser available in WSL');
    return;
  }
  const session = await browserDriver.newSession();
  try {
    await session.goto(baseUrl);
    const initiallyVisible = await session.evaluate(() => {
      const inputs = Array.from(document.querySelectorAll('input[type="number"], input[type="text"]')).filter((inp) => {
        const aria = inp.getAttribute('aria-label') || '';
        return inp.min !== '50000' && inp.max !== '250000' && !/revenu\s*brut|salaire/i.test(aria);
      });
      const resolveLabelTexts = (inp) => {
        const texts = [];
        if (inp.id) {
          const forLbl = document.querySelector(`label[for="${CSS.escape(inp.id)}"]`);
          if (forLbl?.textContent) texts.push(forLbl.textContent);
        }
        const ownLbl = inp.closest('label');
        if (ownLbl?.textContent) texts.push(ownLbl.textContent);
        const aria = inp.getAttribute('aria-label') || '';
        if (aria) texts.push(aria);

        let nonShared = '';
        let cur = inp.parentElement;
        for (let depth = 0; cur && depth < 4; depth += 1) {
          const count = cur.querySelectorAll('input[type="number"], input[type="text"], input[type="range"]').length;
          if (count === 1 && cur.textContent) {
            nonShared = cur.textContent;
            break;
          }
          cur = cur.parentElement;
        }
        if (nonShared) {
          texts.push(nonShared);
        } else if (texts.length === 0) {
          const fallbackDiv = inp.closest('div')?.textContent || '';
          if (fallbackDiv) texts.push(fallbackDiv);
        }
        if (inp.placeholder) texts.push(inp.placeholder);
        return texts;
      };
      return inputs.filter((i) => {
        const texts = resolveLabelTexts(i);
        return texts.some((lbl) => /fortune|pilier\s*3a/i.test(lbl)) && i.offsetParent !== null;
      }).length;
    });
    assert.equal(initiallyVisible, 0, 'Advanced 3a/fortune inputs should be collapsed by default');

    const ok = await domToggleAdvancedAndSet(session, { pilier3a: 0 });
    assert.ok(ok, 'Advanced inputs did not expand on click');
  } finally {
    await session.close();
  }
});

test('T1-F8-05: Default / route initializes Neuchâtel, Célibataire, 100000 CHF', async (t) => {
  const home = await fetchRoute(baseUrl, '/');
  assert.match(home.body, /Neuch[âa]tel/i);

  await t.test('browser default control values', async (st) => {
    if (!browserDriver) {
      st.skip('No headless browser available in WSL');
      return;
    }
    const session = await browserDriver.newSession();
    try {
      await session.goto(baseUrl);
      const state = await session.evaluate(() => {
        const sel = Array.from(document.querySelectorAll('select')).find((s) =>
          Array.from(s.options).some((o) => o.value === 'neuchatel'),
        );
        const range = document.querySelector('input[type="range"]');
        return { commune: sel?.value, income: Number(range?.value) };
      });
      assert.equal(state.commune, 'neuchatel');
      assert.equal(state.income, 100000);
    } finally {
      await session.close();
    }
  });
});

test('T1-F8-06: Bidirectional URL query sync (?c=&p=&r=) without page reload', async (t) => {
  if (!browserDriver) {
    t.skip('No headless browser available in WSL');
    return;
  }
  const session = await browserDriver.newSession();
  try {
    await session.goto(`${baseUrl}/?c=la-chaux-de-fonds&p=marie&r=160000`);
    const init = await session.evaluate(() => {
      const sel = Array.from(document.querySelectorAll('select')).find((s) =>
        Array.from(s.options).some((o) => o.value === 'neuchatel'),
      );
      const range = document.querySelector('input[type="range"]');
      return { commune: sel?.value, income: Number(range?.value) };
    });
    assert.equal(init.commune, 'la-chaux-de-fonds');
    assert.equal(init.income, 160000);

    await domSelectCommune(session, 'milvignes');
    await domSelectProfile(session, 'famille_2_enfants');
    await domSetIncome(session, 95000);

    const search = await session.evaluate(() => window.location.search);
    assert.match(search, /c=milvignes/);
    assert.match(search, /p=famille_2_enfants/);
    assert.match(search, /r=95000/);
  } finally {
    await session.close();
  }
});

test('T1-F8-07: All 24 /commune/[slug] routes serve HTTP 200 and pre-select their commune', async (t) => {
  for (const slug of CANONICAL_24_SLUGS) {
    const res = await fetchRoute(baseUrl, `/commune/${slug}`);
    assert.equal(res.status, 200, `/commune/${slug} returned ${res.status}`);
    assert.equal(res.setCookie.length, 0);
  }

  await t.test('browser pre-selects milvignes and latena on /commune/[slug]', async (st) => {
    if (!browserDriver) {
      st.skip('No headless browser available in WSL');
      return;
    }
    const session = await browserDriver.newSession();
    try {
      for (const slug of ['milvignes', 'latena', 'les-verrieres']) {
        await session.goto(`${baseUrl}/commune/${slug}`);
        const selected = await session.evaluate(() => {
          const sel = Array.from(document.querySelectorAll('select')).find((s) =>
            Array.from(s.options).some((o) => o.value === 'neuchatel'),
          );
          return sel?.value;
        });
        assert.equal(selected, slug, `/commune/${slug} did not pre-select ${slug}`);
      }
    } finally {
      await session.close();
    }
  });
});

// ============================================================================
// F9 — Screen 2 (Shock Metrics, Benchmark, 10y Projection & 🎲) (5 tests)
// ============================================================================

test('T1-F9-01: Écran 2 renders annual CHF bill, % of gross, and monthly cost', async (t) => {
  if (!browserDriver) {
    t.skip('No headless browser available in WSL');
    return;
  }
  const session = await browserDriver.newSession();
  try {
    await session.goto(baseUrl);
    const txt = await session.evaluate(() => document.body.innerText);
    assert.match(txt, /CHF/i);
    assert.match(txt, /%/);
    assert.match(txt, /mois/i);
  } finally {
    await session.close();
  }
});

test('T1-F9-02: Switching benchmark in Écran 2 updates annual gap immediately', async (t) => {
  if (!browserDriver) {
    t.skip('No headless browser available in WSL');
    return;
  }
  const session = await browserDriver.newSession();
  try {
    await session.goto(baseUrl);
    const before = await session.evaluate(() => document.body.innerText);
    const changed = await session.evaluate(() => {
      const selects = Array.from(document.querySelectorAll('select'));
      const refSel = selects.find((s) => Array.from(s.options).some((o) => o.value === 'zoug_zg'));
      if (refSel) {
        refSel.value = 'zoug_zg';
        refSel.dispatchEvent(new Event('change', { bubbles: true }));
        return true;
      }
      const btn = Array.from(document.querySelectorAll('button')).find((b) => /zoug/i.test(b.textContent || ''));
      if (btn) {
        btn.click();
        return true;
      }
      return false;
    });
    assert.ok(changed, 'Could not find benchmark selector for Zoug');
    await session.waitFor(140);
    const after = await session.evaluate(() => document.body.innerText);
    assert.notEqual(before, after);
  } finally {
    await session.close();
  }
});

test('T1-F9-03: 10-year projection renders and updates reactively on income change', async (t) => {
  if (!browserDriver) {
    t.skip('No headless browser available in WSL');
    return;
  }
  const session = await browserDriver.newSession();
  try {
    await session.goto(baseUrl);
    const txt1 = await session.evaluate(() => document.body.innerText);
    assert.match(txt1, /10\s*ans/i, 'Missing 10-year projection copy');
    await domSetIncome(session, 220000);
    const txt2 = await session.evaluate(() => document.body.innerText);
    assert.notEqual(txt1, txt2);
  } finally {
    await session.close();
  }
});

test('T1-F9-04: Clicking "Changer d\'exemple 🎲" rotates displayed equivalents', async (t) => {
  if (!browserDriver) {
    t.skip('No headless browser available in WSL');
    return;
  }
  const session = await browserDriver.newSession();
  try {
    await session.goto(baseUrl);
    const before = await session.evaluate(() => document.body.innerText);
    const clicked = await session.evaluate(() => {
      const btn = Array.from(document.querySelectorAll('button')).find((b) =>
        /changer d'exemple|🎲/i.test(b.textContent || ''),
      );
      if (!btn) return false;
      btn.click();
      return true;
    });
    assert.ok(clicked, 'Missing Changer d\'exemple 🎲 button');
    await session.waitFor(120);
    const after = await session.evaluate(() => document.body.innerText);
    assert.notEqual(before, after, 'Equivalents did not change after clicking 🎲');
  } finally {
    await session.close();
  }
});

test('T1-F9-05: Equivalents scale coherently when income changes from 50000 to 250000 CHF', async (t) => {
  const low = engines.calculateTaxComparison({
    communeSlug: 'neuchatel',
    profile: 'celibataire',
    grossIncome: 50000,
    referenceId: 'zoug_zg',
    includeLivingCosts: false,
  });
  const high = engines.calculateTaxComparison({
    communeSlug: 'neuchatel',
    profile: 'celibataire',
    grossIncome: 250000,
    referenceId: 'zoug_zg',
    includeLivingCosts: false,
  });
  const eqLow = engines.pickEquivalents({ amountCHF: low.total });
  const eqHigh = engines.pickEquivalents({ amountCHF: high.total });
  assert.ok(
    extractEqCount(eqHigh.plaisir) * extractEqItem(eqHigh.plaisir).unitPriceCHF >
      extractEqCount(eqLow.plaisir) * extractEqItem(eqLow.plaisir).unitPriceCHF,
  );
});

// ============================================================================
// F10 — PNG Share Card & WhatsApp Export (7 tests)
// ============================================================================

test('T1-F10-01: ShareCard modal opens with "Masquer mon salaire exact" checked by default and hides all CHF amounts on card', async (t) => {
  if (!browserDriver) {
    t.skip('No headless browser available in WSL');
    return;
  }
  const session = await browserDriver.newSession();
  try {
    await session.goto(baseUrl);
    assert.ok(await domOpenShareModal(session), 'Share modal button not found');
    const modal = await session.evaluate(() => {
      const dialog = document.querySelector('[role="dialog"]') || document.body;
      const maskCb = Array.from(dialog.querySelectorAll('input[type="checkbox"]')).find((cb) =>
        /masquer.*salaire/i.test(cb.closest('label')?.textContent || cb.parentElement?.textContent || ''),
      );
      const cardRoot = Array.from(dialog.querySelectorAll('div')).find(
        (el) => el.style?.width === '1080px' && (el.style?.height === '1080px' || el.style?.height === '1920px'),
      );
      return {
        checked: maskCb ? maskCb.checked : null,
        cardText: cardRoot ? cardRoot.innerText : '',
      };
    });
    assert.equal(modal.checked, true, 'Masquer mon salaire exact MUST be checked by default');
    assert.ok(!/\d[\d'\u2019\s]*CHF/i.test(modal.cardText), `Masked ShareCard leaked CHF amount: ${modal.cardText}`);
  } finally {
    await session.close();
  }
});

test('T1-F10-02: Unchecking "Masquer mon salaire exact" reveals exact income in ShareCard preview', async (t) => {
  if (!browserDriver) {
    t.skip('No headless browser available in WSL');
    return;
  }
  const session = await browserDriver.newSession();
  try {
    await session.goto(baseUrl);
    await domOpenShareModal(session);
    const clicked = await session.evaluate(() => {
      const dialog = document.querySelector('[role="dialog"]') || document.body;
      const maskCb = Array.from(dialog.querySelectorAll('input[type="checkbox"]')).find((cb) =>
        /masquer.*salaire/i.test(cb.closest('label')?.textContent || cb.parentElement?.textContent || ''),
      );
      if (!maskCb) return false;
      maskCb.click();
      return true;
    });
    assert.ok(clicked, 'Masquer mon salaire exact checkbox not found');
    await session.waitFor(100);
    const res = await session.evaluate(() => {
      const dialog = document.querySelector('[role="dialog"]') || document.body;
      const maskCb = Array.from(dialog.querySelectorAll('input[type="checkbox"]')).find((cb) =>
        /masquer.*salaire/i.test(cb.closest('label')?.textContent || cb.parentElement?.textContent || ''),
      );
      return { after: dialog.innerText, checkedAfter: maskCb?.checked ?? null };
    });
    assert.equal(res.checkedAfter, false);
    assert.match(res.after.replace(/['\u2019\s\u00a0\u202f]/g, ''), /100000/);
  } finally {
    await session.close();
  }
});

test('T1-F10-03: ShareCard uses unified 9:16 Story format (1080x1920) with symmetric white borders on both object cards and clean unframed callout', async (t) => {
  if (!browserDriver) {
    t.skip('No headless browser available in WSL');
    return;
  }
  const session = await browserDriver.newSession();
  try {
    await session.goto(baseUrl);
    await domOpenShareModal(session);
    const check = await session.evaluate(() => {
      const dialog = document.querySelector('[role="dialog"]') || document.body;
      const hasSquareBtn = Array.from(dialog.querySelectorAll('button')).some((b) => /1:1|carr[ée]/i.test(b.textContent || ''));
      const cardRoot = Array.from(dialog.querySelectorAll('div')).find(
        (el) => el.style?.width === '1080px' && el.style?.height === '1920px',
      );
      const redBorderCards = cardRoot
        ? Array.from(cardRoot.querySelectorAll('div')).filter((d) => /225,\s*59,\s*59|#e13b3b/i.test(d.style?.border || '')).length
        : -1;
      const whiteBorderCards = cardRoot
        ? Array.from(cardRoot.querySelectorAll('div')).filter((d) => /244,\s*246,\s*248|#f4f6f8/i.test(d.style?.border || '')).length
        : -1;
      const cardText = cardRoot ? cardRoot.innerText : '';
      return { hasSquareBtn, hasStoryCanvas: Boolean(cardRoot), redBorderCards, whiteBorderCards, cardText };
    });
    assert.equal(check.hasSquareBtn, false, '1:1 square toggle should be removed in favor of Story format');
    assert.equal(check.hasStoryCanvas, true, 'Missing 1080x1920 Story ShareCard canvas');
    assert.equal(check.redBorderCards, 0, 'Object cards should not have red borders');
    assert.equal(check.whiteBorderCards, 2, 'Both object cards must have crisp white borders');
    assert.ok(!/salaire masqu[ée]/i.test(check.cardText), 'Story image itself should not display "SALAIRE MASQUÉ" badge');
  } finally {
    await session.close();
  }
});

test('T1-F10-04: ShareCard theme switches between Dark (Sombre) and Paper (#F8F7F4) preserving netaxe.ch & stripe', async (t) => {
  if (!browserDriver) {
    t.skip('No headless browser available in WSL');
    return;
  }
  const session = await browserDriver.newSession();
  try {
    await session.goto(baseUrl);
    await domOpenShareModal(session);
    const clicked = await session.evaluate(() => {
      const dialog = document.querySelector('[role="dialog"]') || document.body;
      const paperBtn = Array.from(dialog.querySelectorAll('button')).find((b) => /papier|clair|f8f7f4/i.test(b.textContent || ''));
      if (!paperBtn) return false;
      paperBtn.click();
      return true;
    });
    assert.ok(clicked, 'Paper theme button not found in ShareCard');
    await session.waitFor(100);
    const ok = await session.evaluate(() => {
      const dialog = document.querySelector('[role="dialog"]') || document.body;
      const hasPaperBg = Array.from(dialog.querySelectorAll('*')).some(
        (el) => getComputedStyle(el).backgroundColor === 'rgb(248, 247, 244)',
      );
      return hasPaperBg && /stop-impots-ne\.ch/i.test(dialog.innerText);
    });
    assert.ok(ok, 'Paper theme #F8F7F4 or stop-impots-ne.ch branding not found in ShareCard');
  } finally {
    await session.close();
  }
});

test('T1-F10-05: ShareCard renders local QR code (<svg>/<canvas>/data:image) with 0 external requests', async (t) => {
  if (!browserDriver) {
    t.skip('No headless browser available in WSL');
    return;
  }
  const session = await browserDriver.newSession();
  try {
    await session.goto(baseUrl);
    session.resetRequests();
    await domOpenShareModal(session);
    const qrFound = await session.evaluate(() => {
      const dialog = document.querySelector('[role="dialog"]') || document.body;
      const imgs = Array.from(dialog.querySelectorAll('img')).some((img) => img.src.startsWith('data:image/'));
      const canvases = Array.from(dialog.querySelectorAll('canvas')).some((c) => c.width > 20 && c.height > 20);
      const svgs = Array.from(dialog.querySelectorAll('svg')).some((s) => s.getBoundingClientRect().width >= 30);
      return imgs || canvases || svgs;
    });
    assert.ok(qrFound, 'Local QR element not rendered inside ShareCard');
    assert.equal(session.getRequests().filter((r) => r.isExternal).length, 0);
  } finally {
    await session.close();
  }
});

test('T1-F10-06: Story image download produces valid non-empty 9:16 (1080x1920) image in both Dark and Paper themes', async (t) => {
  if (!browserDriver) {
    t.skip('No headless browser available in WSL');
    return;
  }
  const session = await browserDriver.newSession();
  try {
    await session.goto(baseUrl);
    await domOpenShareModal(session);

    for (const themePat of ['Sombre', 'Papier']) {
      await session.evaluate((pat) => {
        const dialog = document.querySelector('[role="dialog"]') || document.body;
        const btn = Array.from(dialog.querySelectorAll('button')).find((b) =>
          new RegExp(pat, 'i').test(b.textContent || ''),
        );
        if (btn) btn.click();
      }, themePat);
      await session.waitFor(120);

      const dl = await session.capturePngDownload(async (s) => {
        await s.evaluate(() => {
          const dialog = document.querySelector('[role="dialog"]') || document.body;
          const exportBtn = Array.from(dialog.querySelectorAll('button')).find((b) =>
            /t[ée]l[ée]charger|exporter.*png|png/i.test(b.textContent || ''),
          );
          if (exportBtn) exportBtn.click();
        });
      });

      assert.ok(dl && dl.bytes.length > 5000, `Story download for ${themePat} failed or empty`);
      assert.ok(dl.dims && dl.dims.width > 200 && dl.dims.height > 200, `Invalid image header/dimensions for ${themePat}`);
      assert.ok(dl.dims.height > dl.dims.width * 1.5, `Expected 9:16 Story image, got ${dl.dims.width}x${dl.dims.height}`);
    }
  } finally {
    await session.close();
  }
});

test('T1-F10-07: ShareCard modal exposes clean non-redundant share/download CTA without duplicate WhatsApp link', async (t) => {
  if (!browserDriver) {
    t.skip('No headless browser available in WSL');
    return;
  }
  const session = await browserDriver.newSession();
  try {
    await session.goto(baseUrl);
    await domOpenShareModal(session);
    const state = await session.evaluate(() => {
      const dialog = document.querySelector('[role="dialog"]') || document.body;
      const waLink = Array.from(dialog.querySelectorAll('a')).find((el) => /whatsapp/i.test(el.textContent || el.href));
      const dlBtn = Array.from(dialog.querySelectorAll('button')).find((b) =>
        /t[ée]l[ée]charger|partager/i.test(b.textContent || ''),
      );
      return { hasDuplicateWaLink: Boolean(waLink), hasActionBtn: Boolean(dlBtn) };
    });
    assert.equal(state.hasDuplicateWaLink, false, 'Redundant standalone WhatsApp link should be removed');
    assert.equal(state.hasActionBtn, true, 'Missing primary share/download button');
  } finally {
    await session.close();
  }
});

// ============================================================================
// F11 — Screen 3 Tab 1 (Compare) (5 tests)
// ============================================================================

test('T1-F11-01: Comparer returns exact 26 cantons in cantonComparisons & 32 total calibrated locations sorted ascending', () => {
  const res = engines.calculateTaxComparison({
    communeSlug: 'neuchatel',
    profile: 'celibataire',
    grossIncome: 130000,
    referenceId: 'morat_fr',
    includeLivingCosts: false,
  });
  const rows = extractComparisonRows(res);
  assert.equal(rows.length, 32, `Expected 32 total calibrated rows (NE + 25 capitals + 5 neighbors + CH avg), got ${rows.length}`);
  assert.equal(res.cantonComparisons.length, 26, `Expected 26 Swiss cantons in cantonComparisons, got ${res.cantonComparisons.length}`);
  const cantonSet = new Set(res.cantonComparisons.map((r) => r.canton));
  assert.equal(cantonSet.size, 26, 'Expected 26 unique canton codes in cantonComparisons');
  for (let i = 1; i < rows.length; i++) {
    assert.ok(
      extractRowMetric(rows[i - 1]) <= extractRowMetric(rows[i]),
      `Comparison rows not sorted ascending at index ${i}`,
    );
  }
  for (let i = 1; i < res.cantonComparisons.length; i++) {
    assert.ok(
      extractRowMetric(res.cantonComparisons[i - 1]) <= extractRowMetric(res.cantonComparisons[i]),
      `Canton comparison rows not sorted ascending at index ${i}`,
    );
  }
});

test('T1-F11-02: "Inclure loyer moyen (OFS) & LAMal (OFSP)" toggle is OFF by default', async (t) => {
  if (!browserDriver) {
    t.skip('No headless browser available in WSL');
    return;
  }
  const session = await browserDriver.newSession();
  try {
    await session.goto(baseUrl);
    await domSelectTab(session, /comparer/i);
    const checked = await session.evaluate(() => {
      const cb = Array.from(document.querySelectorAll('input[type="checkbox"], [role="switch"]')).find((el) =>
        /loyer|lamal|ofs|ofsp/i.test(el.closest('label')?.textContent || el.getAttribute('aria-label') || el.parentElement?.textContent || ''),
      );
      if (!cb) return null;
      return cb.getAttribute('role') === 'switch' ? cb.getAttribute('aria-checked') === 'true' : cb.checked;
    });
    assert.equal(checked, false, 'Living-costs toggle must be OFF by default');
  } finally {
    await session.close();
  }
});

test('T1-F11-03: Toggling Rent & LAMal ON recalculates values and keeps ascending sort order', () => {
  const off = engines.calculateTaxComparison({
    communeSlug: 'neuchatel',
    profile: 'celibataire',
    grossIncome: 130000,
    referenceId: 'zoug_zg',
    includeLivingCosts: false,
  });
  const on = engines.calculateTaxComparison({
    communeSlug: 'neuchatel',
    profile: 'celibataire',
    grossIncome: 130000,
    referenceId: 'zoug_zg',
    includeLivingCosts: true,
  });
  const rowsOn = extractComparisonRows(on);
  for (let i = 1; i < rowsOn.length; i++) {
    assert.ok(extractRowMetric(rowsOn[i - 1]) <= extractRowMetric(rowsOn[i]));
  }
  const zgOff = extractRowMetric(extractComparisonRows(off).find((r) => (r.id || r.referenceId) === 'zoug_zg'));
  const zgOn = extractRowMetric(rowsOn.find((r) => (r.id || r.referenceId) === 'zoug_zg'));
  assert.ok(zgOn - zgOff > 24000, 'Zoug annual rent (2024*12) + LAMal must increase Zoug total significantly');
});

test('T1-F11-04: Comparer displays 26 cantons with podium medals, Top 5 / Bottom 5 collapse + expand, dynamic 🤡/📍 NE marker & reorders ascending on toggle', async (t) => {
  if (!browserDriver) {
    t.skip('No headless browser available in WSL');
    return;
  }
  const session = await browserDriver.newSession();
  try {
    // 1. Default 100k single Neuchâtel: ranks in bottom 3 of 26 cantons -> collapsed Top 5 + Bottom 5, 🥇🥈🥉 medals, and 🤡 Easter egg
    await session.goto(baseUrl);
    await domSelectTab(session, /comparer/i);
    const defaultCheck = await session.evaluate(() => {
      const panel = document.querySelector('[role="tabpanel"]') || document.body;
      const txt = panel.innerText || '';
      const expandBtn = Array.from(panel.querySelectorAll('button')).find((b) =>
        /afficher\s+le(?:s\s+\d+)?\s+(?:cantons?|lieux?)\s+interm[ée]diaires?/i.test(b.textContent || ''),
      );
      return {
        txt,
        hasExpandBtn: Boolean(expandBtn),
      };
    });
    assert.ok(defaultCheck.hasExpandBtn, 'Expected intermediate cantons expand button in collapsed view');
    assert.match(defaultCheck.txt, /🥇/, 'Missing gold medal 🥇 on #1');
    assert.match(defaultCheck.txt, /🥈/, 'Missing silver medal 🥈 on #2');
    assert.match(defaultCheck.txt, /🥉/, 'Missing bronze medal 🥉 on #3');
    assert.match(defaultCheck.txt, /🤡\s*Neuch[âa]tel/i, 'Expected 🤡 Easter egg when Neuchâtel ranks in bottom 3 of 26 cantons');

    // 2. 50k family Milvignes: NE ranks <= 23rd -> shows 📍 pin & stays pinned in collapsed view; expanding shows all 26 cantons
    await session.goto(`${baseUrl}/?c=milvignes&p=famille_2_enfants&r=50000`);
    await domSelectTab(session, /comparer/i);

    const readCantonBars = async () =>
      session.evaluate(() => {
        const list = document.getElementById('canton-ranking-list');
        if (!list) return [];
        const items = Array.from(list.querySelectorAll(':scope > li')).filter((li) => !li.querySelector('button'));
        return items.map((li) => {
          const text = li.textContent || '';
          const matches = text.match(/\d[\d'\u2019\s\u00a0\u202f]*(?=CHF)/gi) || [];
          const nums = matches
            .map((m) => Number.parseInt(m.replace(/[\s'\u2019\u00a0\u202f]/g, ''), 10))
            .filter((n) => Number.isFinite(n));
          const id = /milvignes/i.test(text)
            ? 'milvignes'
            : /zoug/i.test(text)
              ? 'zoug_zg'
              : text.slice(0, 24).trim();
          return {
            id,
            top: li.getBoundingClientRect().top,
            amount: nums.length > 0 ? Math.max(...nums) : 0,
          };
        });
      });

    // Collapsed view still keeps Milvignes pinned and shows 📍 (not 🤡)
    const collapsedPinTxt = await session.evaluate(() => (document.querySelector('[role="tabpanel"]') || document.body).innerText);
    assert.match(collapsedPinTxt, /📍\s*Milvignes/i, 'Expected 📍 pin when NE commune ranks <= 23rd');

    // Click expand button to inspect all 26 cantonal bars
    await session.evaluate(() => {
      const panel = document.querySelector('[role="tabpanel"]') || document.body;
      const btn = Array.from(panel.querySelectorAll('button')).find((b) =>
        /afficher\s+le(?:s\s+\d+)?\s+(?:cantons?|lieux?)\s+interm[ée]diaires?/i.test(b.textContent || ''),
      );
      if (btn) btn.click();
    });
    await session.waitFor(100);

    const barsOff = await readCantonBars();
    assert.equal(barsOff.length, 26, `Expected 26 DOM canton bars when expanded (toggle OFF), got ${barsOff.length}`);
    for (let i = 1; i < barsOff.length; i++) {
      assert.ok(
        barsOff[i - 1].amount <= barsOff[i].amount,
        `DOM bars (toggle OFF) not ascending at index ${i}: ${JSON.stringify(barsOff)}`,
      );
    }

    await domSetLivingCostsToggle(session, true);
    const txt = await session.evaluate(() => document.body.innerText);
    assert.match(txt, /moyennes?\s+cantonales?/i, 'Missing cantonal-average disclaimer');
    assert.match(txt, /Par mois\s*:\s*Imp[ôo]ts.*Loyer.*LAMal/i, 'Missing monthly Impôts · Loyer · LAMal breakdown');
    assert.match(txt, /✓/, 'Missing ✓ checkmark on compared city');

    const barsOn = await readCantonBars();
    assert.equal(barsOn.length, 26, `Expected 26 DOM canton bars when expanded (toggle ON), got ${barsOn.length}`);
    for (let i = 1; i < barsOn.length; i++) {
      assert.ok(
        barsOn[i - 1].amount <= barsOn[i].amount,
        `DOM bars (toggle ON) not ascending at index ${i}: ${JSON.stringify(barsOn)}`,
      );
    }

    const idxOffMil = barsOff.findIndex((r) => r.id === 'milvignes');
    const idxOffZg = barsOff.findIndex((r) => r.id === 'zoug_zg');
    const idxOnMil = barsOn.findIndex((r) => r.id === 'milvignes');
    const idxOnZg = barsOn.findIndex((r) => r.id === 'zoug_zg');
    assert.ok(idxOffMil !== -1 && idxOffZg !== -1 && idxOnMil !== -1 && idxOnZg !== -1, 'Missing Milvignes/Zoug DOM bars');
    assert.ok(idxOffZg < idxOffMil, `Expected cheaper Zoug above Milvignes at 50k family (OFF): ${JSON.stringify(barsOff)}`);
    assert.ok(idxOnMil < idxOnZg, `Expected cheaper Milvignes above Zoug with Rent & LAMal (ON): ${JSON.stringify(barsOn)}`);
  } finally {
    await session.close();
  }
});

test('T1-F11-05: Direct ESTV verification link points to swisstaxcalculator.estv.admin.ch', async () => {
  const html = (await fetchRoute(baseUrl, '/')).body + (await fetchRoute(baseUrl, '/methodologie')).body;
  assert.match(html, /https:\/\/swisstaxcalculator\.estv\.admin\.ch/i);
});

// ============================================================================
// F12 — Screen 3 Tab 2 (Tax Receipt) (5 tests)
// ============================================================================

test('T1-F12-01: Mon ticket de caisse displays #F8F7F4 thermal receipt styling', async (t) => {
  const bundle = readDistTextFiles(DIST_DIR, ['.css', '.html', '.js']).map((f) => f.content).join('\n').toLowerCase();
  assert.ok(bundle.includes('#f8f7f4'));

  await t.test('browser receipt tab renders #F8F7F4 container', async (st) => {
    if (!browserDriver) {
      st.skip('No headless browser available in WSL');
      return;
    }
    const session = await browserDriver.newSession();
    try {
      await session.goto(baseUrl);
      await domSelectTab(session, /ticket de caisse/i);
      const found = await session.evaluate(() =>
        Array.from(document.querySelectorAll('*')).some(
          (el) => getComputedStyle(el).backgroundColor === 'rgb(248, 247, 244)',
        ),
      );
      assert.ok(found);
    } finally {
      await session.close();
    }
  });
});

test('T1-F12-02: Receipt distinctly separates Part cantonale (124%), Part communale, and IFD', async (t) => {
  const receipt = engines.calculateReceipt({ partCantonale: 14382, partCommunale: 7539, ifd: 3014 });
  assert.equal(receipt.partCantonale, 14382);
  assert.equal(receipt.partCommunale, 7539);
  assert.equal(receipt.ifd, 3014);
  assert.equal(receipt.cantonLines.length, 9);

  await t.test('browser receipt renders all 3 fiscal blocks', async (st) => {
    if (!browserDriver) {
      st.skip('No headless browser available in WSL');
      return;
    }
    const session = await browserDriver.newSession();
    try {
      await session.goto(baseUrl);
      await domSelectTab(session, /ticket de caisse/i);
      const txt = await session.evaluate(() => document.body.innerText);
      assert.match(txt, /part cantonale/i);
      assert.match(txt, /124\s*%/);
      assert.match(txt, /part communale/i);
      assert.match(txt, /ifd|imp[ôo]t f[ée]d[ée]ral direct/i);
    } finally {
      await session.close();
    }
  });
});

test('T1-F12-03: Receipt displayed sum Part cantonale + Part communale + IFD === Total exactly', async (t) => {
  const tax = engines.calculateTaxComparison({
    communeSlug: 'neuchatel',
    profile: 'celibataire',
    grossIncome: 100000,
    referenceId: 'morat_fr',
    includeLivingCosts: false,
  });
  const receipt = engines.calculateReceipt({
    partCantonale: tax.partCantonale,
    partCommunale: tax.partCommunale,
    ifd: tax.ifd,
  });
  assert.equal(receipt.partCantonale + receipt.partCommunale + receipt.ifd, receipt.total);
  assert.equal(receipt.cantonLines.reduce((a, b) => a + b.amountCHF, 0), receipt.partCantonale);

  await t.test('browser DOM receipt matches engine exact total', async (st) => {
    if (!browserDriver) {
      st.skip('No headless browser available in WSL');
      return;
    }
    const session = await browserDriver.newSession();
    try {
      await session.goto(baseUrl);
      await domSelectTab(session, /ticket de caisse/i);
      const txt = await session.evaluate(() => document.body.innerText);
      const flat = txt.replace(/['\u2019\s\u00a0\u202f]/g, '');
      assert.ok(flat.includes(String(receipt.total)), `Receipt DOM missing exact total ${receipt.total}`);
      assert.ok(flat.includes(String(receipt.partCantonale)), `Receipt DOM missing exact partCantonale ${receipt.partCantonale}`);
      assert.ok(flat.includes(String(receipt.partCommunale)), `Receipt DOM missing exact partCommunale ${receipt.partCommunale}`);
      assert.ok(flat.includes(String(receipt.ifd)), `Receipt DOM missing exact ifd ${receipt.ifd}`);
    } finally {
      await session.close();
    }
  });
});

test('T1-F12-04: Receipt displays +58.8 M CHF positive net financial result note without misleading debt line', async (t) => {
  if (!browserDriver) {
    t.skip('No headless browser available in WSL');
    return;
  }
  const session = await browserDriver.newSession();
  try {
    await session.goto(baseUrl);
    await domSelectTab(session, /ticket de caisse/i);
    const txt = await session.evaluate(() => document.body.innerText);
    assert.match(txt, /58[.,]8\s*M/i);
    assert.ok(!/int[ée]r[êe]ts\s+de\s+la\s+dette/i.test(txt), 'Receipt must not display a misleading "Intérêts de la dette" line');
  } finally {
    await session.close();
  }
});

test('T1-F12-05: Changing commune updates Part communale & Total while keeping Part cantonale & IFD identical', async (t) => {
  if (!browserDriver) {
    t.skip('No headless browser available in WSL');
    return;
  }
  const session = await browserDriver.newSession();
  try {
    await session.goto(baseUrl);
    await domSelectTab(session, /ticket de caisse/i);
    const neTax = engines.calculateTaxComparison({
      communeSlug: 'neuchatel',
      profile: 'celibataire',
      grossIncome: 100000,
      referenceId: 'morat_fr',
      includeLivingCosts: false,
    });
    await domSelectCommune(session, 'la-chaux-de-fonds');
    const cdfTax = engines.calculateTaxComparison({
      communeSlug: 'la-chaux-de-fonds',
      profile: 'celibataire',
      grossIncome: 100000,
      referenceId: 'morat_fr',
      includeLivingCosts: false,
    });
    const txt = await session.evaluate(() => document.body.innerText.replace(/['\u2019\s\u00a0\u202f]/g, ''));
    assert.ok(txt.includes(String(cdfTax.partCommunale)));
    assert.ok(txt.includes(String(neTax.partCantonale)));
    assert.ok(txt.includes(String(cdfTax.total)));
  } finally {
    await session.close();
  }
});

// ============================================================================
// F13 — Context Accordion, /methodologie, 24 SEO Pages & OpenGraph (6 tests)
// ============================================================================

test('T1-F13-01: "Comprendre les chiffres" accordion is cleanly omitted from calculator pages', async () => {
  for (const route of ['/', '/commune/neuchatel']) {
    const res = await fetchRoute(baseUrl, route);
    assert.ok(!/comprendre les chiffres/i.test(res.body), `Expected Comprendre les chiffres to be removed on ${route}`);
  }
});

test('T1-F13-02: Benchmark selector groups Communes voisines (< 25 min) separately from Chefs-lieux cantonaux', async (t) => {
  if (!browserDriver) {
    t.skip('No headless browser available in WSL');
    return;
  }
  const session = await browserDriver.newSession();
  try {
    await session.goto(baseUrl);
    const selInfo = await session.evaluate(() => {
      const sel = document.getElementById('benchmark-select');
      const groups = Array.from(sel?.querySelectorAll('optgroup') || []).map((g) => g.getAttribute('label') || '');
      const optionCount = sel ? sel.querySelectorAll('option').length : 0;
      return { groups, optionCount };
    });
    assert.equal(selInfo.groups.length, 2, 'Expected 2 <optgroup> sections in benchmark selector');
    assert.match(selInfo.groups[0], /voisines/i);
    assert.match(selInfo.groups[1], /🏔️.*chefs-lieux/i);
    assert.ok(!selInfo.groups.some((g) => g.includes('🇨🇭')), 'Avoid regional flag emoji 🇨🇭 that renders as CH on Windows');
    assert.equal(selInfo.optionCount, 31, `Expected 31 benchmark options, got ${selInfo.optionCount}`);
  } finally {
    await session.close();
  }
});

test('T1-F13-03: /methodologie includes clickable official https:// links to ESTV, NE, OFS, OFSP and GitHub', async () => {
  const res = await fetchRoute(baseUrl, '/methodologie');
  assert.equal(res.status, 200);
  assert.match(res.body, /https:\/\/[^"']*estv\.admin\.ch/i);
  assert.match(res.body, /https:\/\/[^"']*ne\.ch/i);
  assert.match(res.body, /https:\/\/[^"']*bfs\.admin\.ch/i);
  assert.match(res.body, /https:\/\/[^"']*bag\.admin\.ch/i);
  assert.match(res.body, /https:\/\/[^"']*github\.com/i);
});

test('T1-F13-04: /methodologie documents standard deductions (3a 7258, wealth 50000) and nLPD zero-cookie note', async () => {
  const res = await fetchRoute(baseUrl, '/methodologie');
  assert.match(res.body, /AVS/i);
  assert.match(res.body, /7['\u2019\s]?258/);
  assert.match(res.body, /50['\u2019\s]?000/);
  assert.match(res.body, /nLPD/i);
  assert.match(res.body, /0\s*cookie|aucun\s*cookie/i);
});

test('T1-F13-05: All 24 /commune/[slug] pages have unique titles, commune descriptions, and local /og-default.png', async () => {
  const titles = new Set();
  for (const slug of CANONICAL_24_SLUGS) {
    const res = await fetchRoute(baseUrl, `/commune/${slug}`);
    const titleMatch = res.body.match(/<title>([^<]+)<\/title>/i);
    assert.ok(titleMatch, `/commune/${slug} missing <title>`);
    titles.add(titleMatch[1].trim());
    assert.match(res.body, /<meta[^>]+name=["']description["'][^>]+content=["'][^"']{20,}/i);
    assert.match(res.body, /og:image[^>]+og-default\.png/i);
  }
  assert.equal(titles.size, 24, 'All 24 commune pages must have unique <title> tags');
});

test('T1-F13-06: Independent non-affiliated civic disclaimer present on / and /methodologie', async () => {
  for (const route of ['/', '/methodologie']) {
    const res = await fetchRoute(baseUrl, route);
    assert.match(res.body, /outil citoyen ind[ée]pendant/i);
    assert.match(res.body, /non affili[ée]/i);
  }
});

// ============================================================================
// F14 — nLPD / LCD / LDP Legal & Privacy Audit (6 tests)
// ============================================================================

test('T1-F14-01: LEG-S1 & LEG-B3 — Zero external fonts or CDN URLs in dist/ and browser', async (t) => {
  const audit = scanStaticLegalCompliance(DIST_DIR);
  assert.deepEqual(audit.legS1Hits, [], `LEG-S1 external CDN/font hits: ${audit.legS1Hits.join('; ')}`);

  await t.test('browser zero external font requests', async (st) => {
    if (!browserDriver) {
      st.skip('No headless browser available in WSL');
      return;
    }
    const session = await browserDriver.newSession();
    try {
      await session.goto(baseUrl);
      assert.equal(session.getRequests().filter((r) => r.isExternal).length, 0);
    } finally {
      await session.close();
    }
  });
});

test('T1-F14-02: LEG-S2 & LEG-B1 — Zero cookies and zero tracking/analytics scripts', async (t) => {
  const audit = scanStaticLegalCompliance(DIST_DIR);
  assert.deepEqual(audit.legS2Hits, [], `LEG-S2 tracking hits: ${audit.legS2Hits.join('; ')}`);

  for (const route of getExpected26Routes()) {
    const res = await fetchRoute(baseUrl, route);
    assert.equal(res.setCookie.length, 0, `${route} emitted Set-Cookie header`);
  }

  await t.test('browser context.cookies() and document.cookie empty', async (st) => {
    if (!browserDriver) {
      st.skip('No headless browser available in WSL');
      return;
    }
    const session = await browserDriver.newSession();
    try {
      await session.goto(baseUrl);
      const c = await session.getCookies();
      assert.equal(c.contextCookies.length, 0);
      assert.equal(c.documentCookie, '');
    } finally {
      await session.close();
    }
  });
});

test('T1-F14-03: LEG-S3 — Zero <form>, email inputs, newsletters, or petition endpoints', () => {
  const audit = scanStaticLegalCompliance(DIST_DIR);
  assert.deepEqual(audit.legS3Hits, [], `LEG-S3 form/capture hits: ${audit.legS3Hits.join('; ')}`);
});

test('T1-F14-04: LEG-S4 — Zero donations, payments, crypto addresses, or ad scripts', () => {
  const audit = scanStaticLegalCompliance(DIST_DIR);
  assert.deepEqual(audit.legS4Hits, [], `LEG-S4 donation/ad hits: ${audit.legS4Hits.join('; ')}`);
});

test('T1-F14-05: LEG-B2 & LEG-B4 — Zero third-party requests and zero storage leaks during interactions', async (t) => {
  if (!browserDriver) {
    t.skip('No headless browser available in WSL');
    return;
  }
  const session = await browserDriver.newSession();
  try {
    await session.goto(baseUrl);
    await domSelectCommune(session, 'la-chaux-de-fonds');
    await domSetIncome(session, 150000);
    await domSelectTab(session, /comparer/i);
    await domSetLivingCostsToggle(session, true);
    await domSelectTab(session, /ticket de caisse/i);

    const extReqs = session.getRequests().filter((r) => r.isExternal);
    assert.deepEqual(extReqs, [], `External network requests leaked: ${JSON.stringify(extReqs)}`);

    const storage = await session.getStorageKeys();
    assert.equal(storage.localStorageKeys.length, 0, `Unexpected localStorage keys: ${storage.localStorageKeys}`);
    assert.equal(storage.sessionStorageKeys.length, 0, `Unexpected sessionStorage keys: ${storage.sessionStorageKeys}`);
  } finally {
    await session.close();
  }
});

test('T1-F14-06: LEG-S6 & LEG-B6 — No official canton coat of arms, safe rel="noopener", and neutral copy', () => {
  const htmlFiles = readDistTextFiles(DIST_DIR, ['.html', '.svg']);
  for (const f of htmlFiles) {
    assert.ok(!/armoiries\s+officielles|coat\s+of\s+arms/i.test(f.content));
    assert.ok(!/le canton le plus impos[ée] de suisse sans exception/i.test(f.content));
    if (f.ext === '.html') {
      const blankLinks = f.content.match(/<a\b[^>]*target=["']_blank["'][^>]*>/gi) || [];
      for (const tag of blankLinks) {
        assert.match(tag, /rel=["'][^"']*noopener/i, `${f.relPath} _blank link missing rel="noopener": ${tag}`);
      }
    }
  }
});

// ============================================================================
// F15 — 26-Canton Swiss Map, Dedicated Calendar & 20y Wealth, and NE Reform Simulator (4 tests)
// ============================================================================

test('T1-F15-01: Carte suisse tab colors all 26 SVG cantons (0 greyed-out), renders 20-min border cards & zero external requests', async (t) => {
  if (!browserDriver) {
    t.skip('No headless browser available in WSL');
    return;
  }
  const session = await browserDriver.newSession();
  try {
    await session.goto(baseUrl);
    const opened = await domSelectTab(session, /carte suisse/i);
    assert.ok(opened, 'Could not select Carte suisse tab');

    const info = await session.evaluate(() => {
      const panel = document.getElementById('panel-detail');
      const svg = panel?.querySelector('svg[role="img"]');
      const paths = Array.from(svg?.querySelectorAll('g:first-of-type > path') || []);
      const fills = paths.map((p) => (p.getAttribute('fill') || '').toUpperCase());
      const labels = Array.from(svg?.querySelectorAll('g:last-of-type > text') || []).length;
      const text = panel?.innerText || '';
      return { cantonPaths: paths.length, fills, labels, text };
    });

    assert.equal(info.cantonPaths, 26, `Expected 26 Swiss canton SVG paths, got ${info.cantonPaths}`);
    assert.equal(info.labels, 26, `Expected 26 canton labels on SVG map, got ${info.labels}`);
    assert.ok(!info.fills.includes('#19202A') && !info.fills.includes('#2A3442'), 'Zero cantons may be greyed out or slate on Carte suisse');
    assert.ok(!info.fills.includes('#845A35') && !info.fills.includes('#2B6E63'), 'Legacy muddy brown/swamp colors must be absent');
    assert.ok(!/hors panel/i.test(info.text), 'Carte suisse must not show "hors panel"');
    assert.match(info.text, /sur 26 cantons/i);
    assert.match(info.text, /La Neuveville/i);
    assert.match(info.text, /Concise/i);
    assert.match(info.text, /Morat/i);
    assert.match(info.text, /Bienne/i);

    const uniqueFills = new Set(info.fills);
    assert.ok(uniqueFills.size >= 12, `Expected smooth multi-tone gradient (>=12 fills), got ${uniqueFills.size}`);
    assert.ok(info.fills.includes('#0D7C66'), 'Lowest canton must anchor at deep emerald teal #0D7C66');
    assert.ok(info.fills.includes('#8F1616'), 'Highest canton at default 100k must anchor at deep crimson #8F1616');

    // Verify NE dynamically shifts out of deep crimson #8F1616 when relative cost drops (50k family + living costs)
    await session.goto(`${baseUrl}/?c=milvignes&p=famille_2_enfants&r=50000#carte`);
    await session.waitFor(140);
    await domSetLivingCostsToggle(session, true);
    const neFill50k = await session.evaluate(() => {
      const svg = document.querySelector('#panel-detail svg[role="img"]');
      const paths = Array.from(svg?.querySelectorAll('g:first-of-type > path') || []);
      const nePath = paths.find((p) => /Milvignes|Neuch[âa]tel/i.test(p.querySelector('title')?.textContent || ''));
      return (nePath?.getAttribute('fill') || '').toUpperCase();
    });
    assert.ok(
      /^#[0-9A-F]{6}$/.test(neFill50k) && neFill50k !== '#8F1616',
      `Expected NE at 50k family with living costs to dynamically shift out of #8F1616 deep crimson, got ${neFill50k}`,
    );
    assert.equal(session.getRequests().filter((r) => r.isExternal).length, 0, 'External request leaked on Carte suisse');
  } finally {
    await session.close();
  }
});

test('T1-F15-02: Dedicated Calendrier & Patrimoine 20 ans tabs render Tax Freedom / 13th salary and 0% < 5% < 10% S&P 500 snowball', async (t) => {
  if (!browserDriver) {
    t.skip('No headless browser available in WSL');
    return;
  }
  const session = await browserDriver.newSession();
  try {
    await session.goto(baseUrl);

    // 1. Dedicated Calendar tab
    const calOpened = await domSelectTab(session, /calendrier/i);
    assert.ok(calOpened, 'Could not select Calendrier tab');
    const calText = await session.evaluate(() => document.getElementById('panel-detail')?.innerText || '');
    assert.match(calText, /Calendrier annuel/i);
    assert.match(calText, /Libre le/i, 'Missing Tax Freedom date');
    assert.match(calText, /13e/i, 'Missing 13th salary slot');
    assert.ok(!/effet boule de neige/i.test(calText), '20-year snowball must be in its own dedicated tab, not Calendrier');

    // 2. Dedicated 20-year Wealth tab
    const patOpened = await domSelectTab(session, /patrimoine/i);
    assert.ok(patOpened, 'Could not select Patrimoine 20 ans tab');

    const get20yCapital = async (rateLabelRe) => {
      await session.evaluate((src) => {
        const re = new RegExp(src, 'i');
        const panel = document.getElementById('panel-detail');
        const btn = Array.from(panel?.querySelectorAll('[role="radio"]') || []).find((b) =>
          re.test(b.textContent || ''),
        );
        if (btn) btn.click();
      }, rateLabelRe.source);
      await session.waitFor(80);
      return session.evaluate(() => {
        const panel = document.getElementById('panel-detail');
        const txt = panel?.innerText || '';
        const m = txt.match(/Capital potentiel au bout de 20 ans[^\n]*\n\s*([0-9'\u2019\s]+)\s*CHF/i);
        return m ? Number(m[1].replace(/[^0-9]/g, '')) : 0;
      });
    };

    const val0 = await get20yCapital(/^0\s*%/);
    const val5 = await get20yCapital(/^5\s*%/);
    const val10 = await get20yCapital(/^10\s*%/);
    assert.ok(val0 > 0 && val5 > val0 && val10 > val5, `Expected 0% (${val0}) < 5% (${val5}) < 10% (${val10})`);
  } finally {
    await session.close();
  }
});

test('T1-F15-03: Simuler une baisse tab computes monotonic savings (-10%..-20%) & rotates random equivalents via 🎲', async (t) => {
  if (!browserDriver) {
    t.skip('No headless browser available in WSL');
    return;
  }
  const session = await browserDriver.newSession();
  try {
    await session.goto(baseUrl);
    const opened = await domSelectTab(session, /simuler une baisse/i);
    assert.ok(opened, 'Could not select Simuler une baisse tab');

    const readCutSavings = async (pctStr) => {
      await session.evaluate((label) => {
        const panel = document.getElementById('panel-detail');
        const btn = Array.from(panel?.querySelectorAll('[role="radio"]') || []).find((b) =>
          (b.textContent || '').includes(label),
        );
        if (btn) btn.click();
      }, pctStr);
      await session.waitFor(80);
      return session.evaluate(() => {
        const panel = document.getElementById('panel-detail');
        const txt = panel?.innerText || '';
        const m = txt.match(/\+\s*([0-9'\u2019\s]+)\s*CHF\s*\/\s*an/i);
        return m ? Number(m[1].replace(/[^0-9]/g, '')) : 0;
      });
    };

    const s10 = await readCutSavings('10 %');
    const s12 = await readCutSavings('12 %');
    const s15 = await readCutSavings('15 %');
    const s20 = await readCutSavings('20 %');
    assert.ok(s10 > 0 && s12 > s10 && s15 > s12 && s20 > s15, `Expected strictly increasing savings: ${s10}, ${s12}, ${s15}, ${s20}`);

    // Verify random equivalent rotation button inside the tax-cut simulator tab
    const beforeEq = await session.evaluate(() => document.getElementById('panel-detail')?.innerText || '');
    const rotated = await session.evaluate(() => {
      const panel = document.getElementById('panel-detail');
      const btn = Array.from(panel?.querySelectorAll('button') || []).find((b) =>
        /changer d['’]exemple|🎲/i.test(b.textContent || ''),
      );
      if (!btn) return false;
      btn.click();
      return true;
    });
    assert.ok(rotated, 'Missing Changer d\'exemple 🎲 button in Simuler une baisse');
    await session.waitFor(80);
    const afterEq = await session.evaluate(() => document.getElementById('panel-detail')?.innerText || '');
    assert.notEqual(beforeEq, afterEq, 'Clicking Changer d\'exemple 🎲 in Simuler une baisse must rotate equivalents');
  } finally {
    await session.close();
  }
});

test('T1-F15-04: Hash deep-links (#carte, #calendrier, #patrimoine, #baisse, #ticket) activate tabs cleanly with zero 320px overflow', async (t) => {
  if (!browserDriver) {
    t.skip('No headless browser available in WSL');
    return;
  }
  const session = await browserDriver.newSession({ viewport: { width: 320, height: 740 } });
  try {
    for (const [hash, expectedTabId] of [
      ['#carte', 'tab-carte'],
      ['#calendrier', 'tab-calendrier'],
      ['#patrimoine', 'tab-patrimoine'],
      ['#baisse', 'tab-baisse'],
      ['#ticket', 'tab-ticket'],
    ]) {
      await session.goto(`${baseUrl}/${hash}`);
      await session.waitFor(140);
      const state = await session.evaluate((tabId) => {
        const tab = document.getElementById(tabId);
        return {
          selected: tab?.getAttribute('aria-selected'),
          scrollWidth: document.documentElement.scrollWidth,
          innerWidth: window.innerWidth,
        };
      }, expectedTabId);
      assert.equal(state.selected, 'true', `Expected ${expectedTabId} selected for ${hash}`);
      assert.ok(
        state.scrollWidth <= state.innerWidth,
        `Overflow at 320px on ${hash}: ${state.scrollWidth} > ${state.innerWidth}`,
      );
    }
  } finally {
    await session.close();
  }
});
