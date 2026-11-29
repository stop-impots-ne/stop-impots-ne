/**
 * Tier 4 — Comprehensive Real-World Scenarios & nLPD/LCD/LDP Security Gate
 * Strictly Opaque-Box. 7 real-world end-to-end scenario test() cases.
 */

import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  WORKSPACE_ROOT,
  hasSrcContracts,
  loadEngines,
} from './helpers/engine-loader.mjs';
import { startStaticServer } from './helpers/static-server.mjs';
import { createBrowserDriver } from './helpers/browser-driver.mjs';
import {
  CANONICAL_24_SLUGS,
  LEGACY_MERGED_SLUGS,
  domOpenShareModal,
  domSelectProfile,
  domSelectTab,
  domSetIncome,
  domSetLivingCostsToggle,
  domToggleAdvancedAndSet,
  fetchRoute,
  getExpected26Routes,
  scanStaticLegalCompliance,
} from './helpers/ui-audit.mjs';

const DIST_DIR = path.join(WORKSPACE_ROOT, 'dist');
const STRICT_BROWSER = process.env.NETAXE_E2E_STRICT_BROWSER === '1';

let serverHandle = null;
let baseUrl = process.env.NETAXE_E2E_URL || null;
let browserDriver = null;
let engines = null;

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
  if (!baseUrl && fs.existsSync(DIST_DIR)) {
    serverHandle = await startStaticServer(DIST_DIR);
    baseUrl = serverHandle.baseUrl;
  }
  browserDriver = await createBrowserDriver({ strictBrowser: STRICT_BROWSER });
  if (hasSrcContracts(WORKSPACE_ROOT)) {
    engines = await loadEngines(WORKSPACE_ROOT);
  }
});

test.after(async () => {
  if (browserDriver) await browserDriver.close();
  if (serverHandle) await serverHandle.close();
});

// ============================================================================
// Scenario 1: Single 130k Neuchâtel-Ville vs Morat/Yverdon/Zoug on 375x812 Mobile
// ============================================================================
test('T4-01: Single 130k CHF Neuchâtel-Ville vs Morat/Yverdon/Zoug on 375x812 mobile end-to-end', async (t) => {
  const taxOff = engines.calculateTaxComparison({
    communeSlug: 'neuchatel',
    profile: 'celibataire',
    grossIncome: 130000,
    referenceId: 'morat_fr',
    includeLivingCosts: false,
  });
  const taxOn = engines.calculateTaxComparison({
    communeSlug: 'neuchatel',
    profile: 'celibataire',
    grossIncome: 130000,
    referenceId: 'zoug_zg',
    includeLivingCosts: true,
  });
  assert.ok(taxOff.total >= 23000 && taxOff.total <= 26800);
  const rowsOff = extractComparisonRows(taxOff);
  const byIdOff = new Map(rowsOff.map((r) => [r.id || r.referenceId, extractRowMetric(r)]));
  assert.ok(taxOff.total > byIdOff.get('yverdon_vd'));
  assert.ok(byIdOff.get('yverdon_vd') > byIdOff.get('morat_fr'));
  assert.ok(byIdOff.get('morat_fr') > byIdOff.get('zoug_zg'));

  const rowsOn = extractComparisonRows(taxOn);
  const byIdOn = new Map(rowsOn.map((r) => [r.id || r.referenceId, extractRowMetric(r)]));
  assert.ok(byIdOn.get('zoug_zg') - byIdOff.get('zoug_zg') > 24000);

  await t.test('mobile 375x812 full interactive journey + 9:16 Paper PNG + WhatsApp', async (st) => {
    if (!browserDriver) {
      st.skip('No headless browser available in WSL');
      return;
    }
    const session = await browserDriver.newSession({ viewport: { width: 375, height: 812 } });
    try {
      await session.goto(`${baseUrl}/?c=neuchatel&p=celibataire&r=130000`);
      const fold = await session.evaluate(() => ({
        sw: document.documentElement.scrollWidth,
        iw: window.innerWidth,
        rangeBottom: document.querySelector('input[type="range"]')?.getBoundingClientRect().bottom || 9999,
      }));
      assert.ok(fold.sw <= fold.iw);
      assert.ok(fold.rangeBottom < 812);

      // Click 🎲 twice
      for (let i = 0; i < 2; i++) {
        await session.evaluate(() => {
          const btn = Array.from(document.querySelectorAll('button')).find((b) => /changer d'exemple|🎲/i.test(b.textContent || ''));
          if (btn) btn.click();
        });
        await session.waitFor(80);
      }

      // Compare + toggle ON
      await domSelectTab(session, /comparer/i);
      await domSetLivingCostsToggle(session, true);
      const compTxt = await session.evaluate(() => document.body.innerText);
      assert.match(compTxt, /moyennes?\s+cantonales?/i);

      // Receipt exactness
      await domSelectTab(session, /ticket de caisse/i);
      const recTxt = await session.evaluate(() => document.body.innerText.replace(/['\u2019\s\u00a0\u202f]/g, ''));
      assert.ok(recTxt.includes(String(taxOff.total)));

      // ShareCard 9:16 Paper + default mask + PNG download + WhatsApp
      await domOpenShareModal(session);
      const modalState = await session.evaluate(() => {
        const dialog = document.querySelector('[role="dialog"]') || document.body;
        const mask = Array.from(dialog.querySelectorAll('input[type="checkbox"]')).find((c) =>
          /masquer.*salaire/i.test(c.closest('label')?.textContent || c.parentElement?.textContent || ''),
        );
        const b916 = Array.from(dialog.querySelectorAll('button')).find((b) => b.textContent?.includes('9:16'));
        const bPap = Array.from(dialog.querySelectorAll('button')).find((b) => /papier|clair/i.test(b.textContent || ''));
        if (b916) b916.click();
        if (bPap) bPap.click();
        const wa = Array.from(dialog.querySelectorAll('a')).find((a) => /whatsapp/i.test(a.textContent || a.href));
        const hasQr =
          Array.from(dialog.querySelectorAll('img')).some((img) => img.src.startsWith('data:image/')) ||
          Array.from(dialog.querySelectorAll('canvas')).some((c) => c.width > 20 && c.height > 20) ||
          Array.from(dialog.querySelectorAll('svg')).some((s) => s.getBoundingClientRect().width >= 30);
        return { maskChecked: mask?.checked, waHref: wa?.href || '', hasQr };
      });
      assert.equal(modalState.maskChecked, true);
      assert.ok(modalState.hasQr, 'ShareCard dialog missing local QR element (img/canvas/svg)');
      assert.match(modalState.waHref, /^https:\/\/(wa\.me|api\.whatsapp\.com)\//i);

      const dl = await session.capturePngDownload(async (s) => {
        await s.evaluate(() => {
          const dialog = document.querySelector('[role="dialog"]') || document.body;
          const btn = Array.from(dialog.querySelectorAll('button')).find((b) => /t[ée]l[ée]charger|png/i.test(b.textContent || ''));
          if (btn) btn.click();
        });
      });
      assert.ok(dl && dl.bytes.length > 5000 && dl.dims && dl.dims.height > dl.dims.width * 1.5);

      const c = await session.getCookies();
      assert.equal(c.contextCookies.length, 0);
      assert.equal(session.getRequests().filter((r) => r.isExternal).length, 0);
      assert.deepEqual(session.getConsoleErrors(), []);
      assert.deepEqual(session.getPageErrors(), []);
    } finally {
      await session.close();
    }
  });
});

// ============================================================================
// Scenario 2: Family (2 kids) 120k entering via /commune/la-chaux-de-fonds at 1440x900
// ============================================================================
test('T4-02: Family (2 kids) 120k CHF via /commune/la-chaux-de-fonds at 1440x900 with 3a, toggle & 1:1 Dark PNG unmasked', async (t) => {
  const taxOff = engines.calculateTaxComparison({
    communeSlug: 'la-chaux-de-fonds',
    profile: 'famille_2_enfants',
    grossIncome: 120000,
    pilier3a: 7258,
    referenceId: 'yverdon_vd',
    includeLivingCosts: false,
  });
  const taxOn = engines.calculateTaxComparison({
    communeSlug: 'la-chaux-de-fonds',
    profile: 'famille_2_enfants',
    grossIncome: 120000,
    pilier3a: 7258,
    referenceId: 'yverdon_vd',
    includeLivingCosts: true,
  });
  assert.equal(taxOff.partCantonale + taxOff.partCommunale + taxOff.ifd, taxOff.total);
  const gapOff = taxOff.total - extractRowMetric(extractComparisonRows(taxOff).find((r) => (r.id || r.referenceId) === 'yverdon_vd'));
  const gapOn =
    extractRowMetric(extractComparisonRows(taxOn).find((r) => (r.id || r.referenceId) === 'ne' || r.isSelectedNe)) -
    extractRowMetric(extractComparisonRows(taxOn).find((r) => (r.id || r.referenceId) === 'yverdon_vd'));
  assert.ok(gapOn < gapOff, 'Living-costs toggle should narrow NE vs VD gap due to lower NE rent');

  await t.test('desktop 1440x900 /commune/la-chaux-de-fonds flow + 1:1 Dark PNG unmasked', async (st) => {
    if (!browserDriver) {
      st.skip('No headless browser available in WSL');
      return;
    }
    const session = await browserDriver.newSession({ viewport: { width: 1440, height: 900 } });
    try {
      await session.goto(`${baseUrl}/commune/la-chaux-de-fonds`);
      await domSelectProfile(session, 'famille_2_enfants');
      await domSetIncome(session, 120000);
      await domToggleAdvancedAndSet(session, { pilier3a: 7258 });

      const search = await session.evaluate(() => window.location.search);
      assert.match(search, /c=la-chaux-de-fonds/);
      assert.match(search, /p=famille_2_enfants/);
      assert.match(search, /r=120000/);

      await domSelectTab(session, /comparer/i);
      await domSetLivingCostsToggle(session, true);

      await domOpenShareModal(session);
      await session.evaluate(() => {
        const dialog = document.querySelector('[role="dialog"]') || document.body;
        const b11 = Array.from(dialog.querySelectorAll('button')).find((b) => b.textContent?.includes('1:1'));
        const bDark = Array.from(dialog.querySelectorAll('button')).find((b) => /sombre|cadran/i.test(b.textContent || ''));
        if (b11) b11.click();
        if (bDark) bDark.click();
        const mask = Array.from(dialog.querySelectorAll('input[type="checkbox"]')).find((c) =>
          /masquer.*salaire/i.test(c.closest('label')?.textContent || c.parentElement?.textContent || ''),
        );
        if (mask && mask.checked) mask.click();
      });
      await session.waitFor(100);
      const unmaskedText = await session.evaluate(() => (document.querySelector('[role="dialog"]') || document.body).innerText.replace(/['\u2019\s\u00a0\u202f]/g, ''));
      assert.ok(unmaskedText.includes('120000'));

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
});

// ============================================================================
// Scenario 3: Young single 70k in Milvignes (63%) with 3a vs Les Verrières (79%)
// ============================================================================
test('T4-03: Young single 70k CHF in Milvignes (63%) with Pilier 3a vs Les Verrières (79%)', () => {
  const milNo3a = engines.calculateTaxComparison({
    communeSlug: 'milvignes',
    profile: 'celibataire',
    grossIncome: 70000,
    pilier3a: 0,
    referenceId: 'moyenne_ch',
    includeLivingCosts: false,
  });
  const milWith3a = engines.calculateTaxComparison({
    communeSlug: 'milvignes',
    profile: 'celibataire',
    grossIncome: 70000,
    pilier3a: 7258,
    referenceId: 'moyenne_ch',
    includeLivingCosts: false,
  });
  const verWith3a = engines.calculateTaxComparison({
    communeSlug: 'les-verrieres',
    profile: 'celibataire',
    grossIncome: 70000,
    pilier3a: 7258,
    referenceId: 'moyenne_ch',
    includeLivingCosts: false,
  });

  assert.ok(milWith3a.total < milNo3a.total);
  assert.ok(milWith3a.partCommunale < verWith3a.partCommunale);
  assert.equal(milWith3a.partCantonale, verWith3a.partCantonale);
  assert.equal(milWith3a.ifd, verWith3a.ifd);

  const rec = engines.calculateReceipt({
    partCantonale: verWith3a.partCantonale,
    partCommunale: verWith3a.partCommunale,
    ifd: verWith3a.ifd,
  });
  assert.equal(rec.cantonLines.reduce((a, b) => a + b.amountCHF, 0), verWith3a.partCantonale);
});

// ============================================================================
// Scenario 4: Retiree / Wealth 1,000,000 CHF (50,000 exemption boundary vs Zoug)
// ============================================================================
test('T4-04: High-wealth 1,000,000 CHF case (50,000 CHF exemption boundary vs Zoug)', () => {
  const w50k = engines.calculateTaxComparison({
    communeSlug: 'neuchatel',
    profile: 'marie',
    grossIncome: 100000,
    wealth: 50000,
    referenceId: 'zoug_zg',
    includeLivingCosts: false,
  });
  const w1M = engines.calculateTaxComparison({
    communeSlug: 'neuchatel',
    profile: 'marie',
    grossIncome: 100000,
    wealth: 1000000,
    referenceId: 'zoug_zg',
    includeLivingCosts: false,
  });

  assert.equal(w1M.ifd, w50k.ifd);
  const wealthSurcharge = w1M.total - w50k.total;
  assert.ok(wealthSurcharge >= 4500 && wealthSurcharge <= 9500);

  const rows50k = new Map(extractComparisonRows(w50k).map((r) => [r.id || r.referenceId, extractRowMetric(r)]));
  const rows1M = new Map(extractComparisonRows(w1M).map((r) => [r.id || r.referenceId, extractRowMetric(r)]));
  const zgWealthSurcharge = rows1M.get('zoug_zg') - rows50k.get('zoug_zg');
  assert.ok(wealthSurcharge > zgWealthSurcharge * 2, 'NE wealth tax surcharge must far exceed Zoug');
});

// ============================================================================
// Scenario 5: Cross-commune Laténa (01.01.2025 merger) & legacy slug recovery
// ============================================================================
test('T4-05: Cross-commune Laténa (01.01.2025 merger, 68%) & legacy slug recovery', async (t) => {
  const latenaRes = await fetchRoute(baseUrl, '/commune/latena');
  assert.equal(latenaRes.status, 200);
  assert.match(latenaRes.body, /Lat[ée]na/i);

  for (const legacy of LEGACY_MERGED_SLUGS) {
    const res = await fetchRoute(baseUrl, `/commune/${legacy}`);
    assert.equal(res.status, 404);
  }

  await t.test('browser recovers cleanly on ?c=saint-blaise and works on /commune/latena', async (st) => {
    if (!browserDriver) {
      st.skip('No headless browser available in WSL');
      return;
    }
    const session = await browserDriver.newSession();
    try {
      await session.goto(`${baseUrl}/?c=saint-blaise&p=celibataire&r=130000`);
      const selFallback = await session.evaluate(() =>
        Array.from(document.querySelectorAll('select')).find((s) =>
          Array.from(s.options).some((o) => o.value === 'neuchatel'),
        )?.value,
      );
      assert.equal(selFallback, 'neuchatel');

      await session.goto(`${baseUrl}/commune/latena`);
      const selLatena = await session.evaluate(() =>
        Array.from(document.querySelectorAll('select')).find((s) =>
          Array.from(s.options).some((o) => o.value === 'neuchatel'),
        )?.value,
      );
      assert.equal(selLatena, 'latena');
      assert.deepEqual(session.getPageErrors(), []);
    } finally {
      await session.close();
    }
  });
});

// ============================================================================
// Scenario 6: Civic Fact-Checker Audit (+57.6 M vs +58.8 M, /methodologie, ESTV)
// ============================================================================
test('T4-06: Civic fact-checker audit (+57.6 M accordion vs +58.8 M receipt, /methodologie links & nLPD)', async (t) => {
  const receipt = engines.calculateReceipt({
    partCantonale: 14382,
    partCommunale: 7539,
    ifd: 3014,
  });
  const noteText =
    typeof receipt.financialResultNote === 'string'
      ? receipt.financialResultNote
      : JSON.stringify(receipt.financialResultNote || '');
  assert.match(noteText, /58[.,]8\s*M?/i, 'calculateReceipt financialResultNote must mention +58.8 / 58,8 M CHF');

  const meth = await fetchRoute(baseUrl, '/methodologie');
  assert.equal(meth.status, 200);
  assert.match(meth.body, /estv\.admin\.ch/i);
  assert.match(meth.body, /ne\.ch/i);
  assert.match(meth.body, /bfs\.admin\.ch/i);
  assert.match(meth.body, /bag\.admin\.ch/i);
  assert.match(meth.body, /nLPD/i);
  assert.match(meth.body, /outil citoyen ind[ée]pendant/i);

  await t.test('browser ESTV link, 26-canton map & receipt +58.8 M verification', async (st) => {
    if (!browserDriver) {
      st.skip('No headless browser available in WSL');
      return;
    }
    const session = await browserDriver.newSession();
    try {
      await session.goto(`${baseUrl}/?c=neuchatel&p=celibataire&r=130000`);

      await domSelectTab(session, /comparer/i);
      const estvOk = await session.evaluate(() =>
        Array.from(document.querySelectorAll('a')).some((a) =>
          /swisstaxcalculator\.estv\.admin\.ch/i.test(a.href),
        ),
      );
      assert.ok(estvOk, 'Missing ESTV verification link on Comparer tab');

      await domSelectTab(session, /ticket de caisse/i);
      const body = await session.evaluate(() => document.body.innerText);
      assert.match(body, /58[.,]8\s*M/i);
    } finally {
      await session.close();
    }
  });
});

// ============================================================================
// Scenario 7: Exhaustive 26-Route Crawl (375px & 1440px) + Full nLPD/LCD/LDP Security Gate
// ============================================================================
test('T4-07: Exhaustive 26-route crawl (375px & 1440px) + LEG-S1..S7 & LEG-B1..B7 nLPD/LCD/LDP security gate', async (t) => {
  // Static LEG-S1..S7 checks across dist/
  const audit = scanStaticLegalCompliance(DIST_DIR);
  assert.equal(audit.htmlFilesCount, 26, `Expected 26 static HTML pages, found ${audit.htmlFilesCount}`);
  assert.ok(audit.woff2Count >= 3, 'Local .woff2 fonts missing');
  assert.deepEqual(audit.legS1Hits, []);
  assert.deepEqual(audit.legS2Hits, []);
  assert.deepEqual(audit.legS3Hits, []);
  assert.deepEqual(audit.legS4Hits, []);
  assert.deepEqual(audit.legS5Hits, []);
  assert.deepEqual(audit.legS6Hits, []);
  assert.deepEqual(audit.legS7Hits, []);

  const routes = getExpected26Routes();
  assert.equal(routes.length, 26);
  for (const r of routes) {
    const res = await fetchRoute(baseUrl, r);
    assert.equal(res.status, 200, `${r} returned ${res.status}`);
    assert.equal(res.setCookie.length, 0, `${r} emitted Set-Cookie`);
  }

  await t.test('browser 26-route crawl at 375px & 1440px + LEG-B1..B7', async (st) => {
    if (!browserDriver) {
      st.skip('No headless browser available in WSL');
      return;
    }
    const session = await browserDriver.newSession({ viewport: { width: 375, height: 812 } });
    try {
      for (const route of routes) {
        for (const width of [375, 1440]) {
          await session.setViewport(width, width === 375 ? 812 : 900);
          await session.goto(`${baseUrl}${route}`);
          const check = await session.evaluate(() => ({
            sw: document.documentElement.scrollWidth,
            iw: window.innerWidth,
            forms: document.querySelectorAll('form').length,
          }));
          assert.ok(check.sw <= check.iw, `Overflow on ${route} @${width}px: ${check.sw} > ${check.iw}`);
          assert.equal(check.forms, 0, `Unexpected <form> on ${route}`);
        }
      }

      const cookies = await session.getCookies();
      assert.equal(cookies.contextCookies.length, 0);
      assert.equal(cookies.documentCookie, '');
      const storage = await session.getStorageKeys();
      assert.equal(storage.localStorageKeys.length, 0);
      assert.equal(storage.sessionStorageKeys.length, 0);
      assert.equal(session.getRequests().filter((r) => r.isExternal).length, 0);
      assert.equal(session.getRequests().filter((r) => r.status && r.status >= 400).length, 0);
      assert.deepEqual(session.getConsoleErrors(), []);
      assert.deepEqual(session.getPageErrors(), []);
    } finally {
      await session.close();
    }
  });
});
