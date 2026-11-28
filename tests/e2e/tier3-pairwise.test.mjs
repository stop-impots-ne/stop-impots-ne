/**
 * Tier 3 — Cross-Feature Pairwise Combinatorial Tests
 * Strictly Opaque-Box. 14 distinct pairwise test() cases covering:
 * { Commune, Profile, Income, Advanced (3a/Fortune), Benchmark, LivingCosts Toggle, ShareCard Config, Viewport }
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
  domOpenShareModal,
  domSelectTab,
  domSetLivingCostsToggle,
  domToggleAdvancedAndSet,
  fetchRoute,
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

const PAIRWISE_CASES = [
  {
    id: 'T3-01',
    communeSlug: 'neuchatel',
    profile: 'celibataire',
    grossIncome: 130000,
    pilier3a: 0,
    wealth: 0,
    referenceId: 'morat_fr',
    includeLivingCosts: false,
    shareRatio: '1:1',
    shareTheme: 'dark',
    maskSalary: true,
    viewport: { width: 375, height: 812 },
  },
  {
    id: 'T3-02',
    communeSlug: 'la-chaux-de-fonds',
    profile: 'famille_2_enfants',
    grossIncome: 115000,
    pilier3a: 0,
    wealth: 0,
    referenceId: 'yverdon_vd',
    includeLivingCosts: true,
    shareRatio: '9:16',
    shareTheme: 'paper',
    maskSalary: true,
    viewport: { width: 1440, height: 900 },
  },
  {
    id: 'T3-03',
    communeSlug: 'milvignes',
    profile: 'marie',
    grossIncome: 200000,
    pilier3a: 7258,
    wealth: 500000,
    referenceId: 'zoug_zg',
    includeLivingCosts: false,
    shareRatio: '1:1',
    shareTheme: 'paper',
    maskSalary: false,
    viewport: { width: 1440, height: 900 },
  },
  {
    id: 'T3-04',
    communeSlug: 'les-verrieres',
    profile: 'celibataire',
    grossIncome: 70000,
    pilier3a: 0,
    wealth: 0,
    referenceId: 'moyenne_ch',
    includeLivingCosts: true,
    shareRatio: '9:16',
    shareTheme: 'dark',
    maskSalary: true,
    viewport: { width: 375, height: 812 },
  },
  {
    id: 'T3-05',
    communeSlug: 'latena',
    profile: 'famille_2_enfants',
    grossIncome: 250000,
    pilier3a: 7258,
    wealth: 0,
    referenceId: 'concise_vd',
    includeLivingCosts: true,
    shareRatio: '1:1',
    shareTheme: 'dark',
    maskSalary: false,
    viewport: { width: 1440, height: 900 },
  },
  {
    id: 'T3-06',
    communeSlug: 'le-locle',
    profile: 'marie',
    grossIncome: 50000,
    pilier3a: 0,
    wealth: 50000,
    referenceId: 'delemont_ju',
    includeLivingCosts: false,
    shareRatio: '9:16',
    shareTheme: 'paper',
    maskSalary: true,
    viewport: { width: 375, height: 812 },
  },
  {
    id: 'T3-07',
    communeSlug: 'neuchatel',
    profile: 'celibataire',
    grossIncome: 180000,
    pilier3a: 0,
    wealth: 1000000,
    referenceId: 'la_neuveville_be',
    includeLivingCosts: true,
    shareRatio: '1:1',
    shareTheme: 'paper',
    maskSalary: true,
    viewport: { width: 375, height: 812 },
  },
  {
    id: 'T3-08',
    communeSlug: 'la-grande-beroche',
    profile: 'celibataire',
    grossIncome: 95000,
    pilier3a: 7258,
    wealth: 150000,
    referenceId: 'morat_fr',
    includeLivingCosts: true,
    shareRatio: '9:16',
    shareTheme: 'dark',
    maskSalary: false,
    viewport: { width: 1440, height: 900 },
  },
  {
    id: 'T3-09',
    communeSlug: 'val-de-ruz',
    profile: 'marie',
    grossIncome: 150000,
    pilier3a: 3600,
    wealth: 0,
    referenceId: 'delemont_ju',
    includeLivingCosts: false,
    shareRatio: '1:1',
    shareTheme: 'dark',
    maskSalary: true,
    viewport: { width: 375, height: 812 },
  },
  {
    id: 'T3-10',
    communeSlug: 'val-de-travers',
    profile: 'famille_2_enfants',
    grossIncome: 130000,
    pilier3a: 7258,
    wealth: 250000,
    referenceId: 'zoug_zg',
    includeLivingCosts: true,
    shareRatio: '9:16',
    shareTheme: 'paper',
    maskSalary: false,
    viewport: { width: 375, height: 812 },
  },
  {
    id: 'T3-11',
    communeSlug: 'boudry',
    profile: 'celibataire',
    grossIncome: 100000,
    pilier3a: 0,
    wealth: 500000,
    referenceId: 'yverdon_vd',
    includeLivingCosts: false,
    shareRatio: '1:1',
    shareTheme: 'paper',
    maskSalary: true,
    viewport: { width: 1440, height: 900 },
  },
  {
    id: 'T3-12',
    communeSlug: 'cortaillod',
    profile: 'marie',
    grossIncome: 220000,
    pilier3a: 7258,
    wealth: 1000000,
    referenceId: 'concise_vd',
    includeLivingCosts: false,
    shareRatio: '9:16',
    shareTheme: 'dark',
    maskSalary: false,
    viewport: { width: 1440, height: 900 },
  },
  {
    id: 'T3-13',
    communeSlug: 'cressier',
    profile: 'famille_2_enfants',
    grossIncome: 85000,
    pilier3a: 0,
    wealth: 0,
    referenceId: 'la_neuveville_be',
    includeLivingCosts: true,
    shareRatio: '1:1',
    shareTheme: 'dark',
    maskSalary: true,
    viewport: { width: 375, height: 812 },
  },
  {
    id: 'T3-14',
    communeSlug: 'lignieres',
    profile: 'celibataire',
    grossIncome: 165000,
    pilier3a: 7258,
    wealth: 0,
    referenceId: 'moyenne_ch',
    includeLivingCosts: false,
    shareRatio: '9:16',
    shareTheme: 'paper',
    maskSalary: false,
    viewport: { width: 1440, height: 900 },
  },
];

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

for (const tc of PAIRWISE_CASES) {
  test(
    `${tc.id}: ${tc.communeSlug} x ${tc.profile} x ${tc.grossIncome} (3a=${tc.pilier3a}, W=${tc.wealth}) x ${tc.referenceId} x living=${tc.includeLivingCosts} x ${tc.shareRatio} ${tc.shareTheme} @${tc.viewport.width}px`,
    async (t) => {
      assert.ok(engines, 'Engine contracts unavailable');
      const tax = engines.calculateTaxComparison({
        communeSlug: tc.communeSlug,
        profile: tc.profile,
        grossIncome: tc.grossIncome,
        pilier3a: tc.pilier3a,
        wealth: tc.wealth,
        referenceId: tc.referenceId,
        includeLivingCosts: tc.includeLivingCosts,
      });

      assert.equal(tax.icc, tax.partCantonale + tax.partCommunale);
      assert.equal(tax.total, tax.partCantonale + tax.partCommunale + tax.ifd);

      const rows = extractComparisonRows(tax);
      assert.equal(rows.length, 32, `${tc.id}: expected 32 calibrated comparison rows`);
      assert.equal(tax.cantonComparisons.length, 26, `${tc.id}: expected 26 Swiss cantons in cantonComparisons`);
      for (let i = 1; i < rows.length; i++) {
        assert.ok(
          extractRowMetric(rows[i - 1]) <= extractRowMetric(rows[i]),
          `${tc.id}: comparison rows not strictly sorted ascending`,
        );
      }

      const rec = engines.calculateReceipt({
        partCantonale: tax.partCantonale,
        partCommunale: tax.partCommunale,
        ifd: tax.ifd,
      });
      assert.equal(rec.cantonLines.reduce((a, b) => a + b.amountCHF, 0), tax.partCantonale);
      assert.equal(rec.total, tax.total);

      const eq = engines.pickEquivalents({ amountCHF: tax.total });
      assert.ok(eq.plaisir && eq.budget);

      const routeRes = await fetchRoute(baseUrl, `/commune/${tc.communeSlug}`);
      assert.equal(routeRes.status, 200, `${tc.id}: HTTP ${routeRes.status} for /commune/${tc.communeSlug}`);
      assert.equal(routeRes.setCookie.length, 0);

      await t.test(`${tc.id} live browser pairwise verification`, async (st) => {
        if (!browserDriver) {
          st.skip('No headless browser available in WSL');
          return;
        }
        const session = await browserDriver.newSession({ viewport: tc.viewport });
        try {
          await session.goto(`${baseUrl}/?c=${tc.communeSlug}&p=${tc.profile}&r=${tc.grossIncome}`);
          if (tc.pilier3a > 0 || tc.wealth > 0) {
            await domToggleAdvancedAndSet(session, {
              pilier3a: tc.pilier3a,
              wealth: tc.wealth,
            });
          }

          await domSelectTab(session, /comparer/i);
          await domSetLivingCostsToggle(session, tc.includeLivingCosts);

          await domSelectTab(session, /ticket de caisse/i);
          const recText = await session.evaluate(() => document.body.innerText.replace(/['\u2019\s\u00a0\u202f]/g, ''));
          assert.ok(recText.includes(String(rec.total)), `${tc.id}: DOM receipt missing total ${rec.total}`);

          await domOpenShareModal(session);
          await session.evaluate(
            ({ ratio, theme, mask }) => {
              const dialog = document.querySelector('[role="dialog"]') || document.body;
              const rBtn = Array.from(dialog.querySelectorAll('button')).find((b) => b.textContent?.includes(ratio));
              if (rBtn) rBtn.click();
              const tBtn = Array.from(dialog.querySelectorAll('button')).find((b) =>
                theme === 'paper' ? /papier|clair/i.test(b.textContent || '') : /sombre|cadran/i.test(b.textContent || ''),
              );
              if (tBtn) tBtn.click();
              const cb = Array.from(dialog.querySelectorAll('input[type="checkbox"]')).find((c) =>
                /masquer.*salaire/i.test(c.closest('label')?.textContent || c.parentElement?.textContent || ''),
              );
              if (cb && cb.checked !== mask) cb.click();
            },
            { ratio: tc.shareRatio, theme: tc.shareTheme, mask: tc.maskSalary },
          );
          await session.waitFor(100);

          const overflow = await session.evaluate(() => ({
            sw: document.documentElement.scrollWidth,
            iw: window.innerWidth,
          }));
          assert.ok(overflow.sw <= overflow.iw, `${tc.id}: overflow ${overflow.sw} > ${overflow.iw}`);
          assert.deepEqual(session.getConsoleErrors(), []);
          assert.deepEqual(session.getPageErrors(), []);
          assert.equal(session.getRequests().filter((r) => r.isExternal).length, 0);
        } finally {
          await session.close();
        }
      });
    },
  );
}
