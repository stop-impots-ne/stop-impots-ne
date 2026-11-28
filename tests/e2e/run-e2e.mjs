/**
 * NETaxe E2E Test Runner
 * Usage: node tests/e2e/run-e2e.mjs [--tier=1|2|3|4|all] [--url=http://127.0.0.1:4321] [--strict-browser]
 *
 * Exit codes:
 *   0: All executed assertions passed (skips allowed for optional browser checks without --strict-browser)
 *   1: One or more test failures (or missing browser when --strict-browser is set)
 *   2: Invalid CLI arguments or missing dist/ when --url is omitted for dist/-dependent tiers (1, 3, 4)
 */

import fs from 'node:fs';
import path from 'node:path';
import { run } from 'node:test';
import { fileURLToPath } from 'node:url';
import { parseCliArgs, getSelectedTiers, getUsageText, printTierSummary } from './helpers/cli.mjs';
import { startStaticServer } from './helpers/static-server.mjs';
import { hasSrcContracts } from './helpers/engine-loader.mjs';
import { createBrowserDriver } from './helpers/browser-driver.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..', '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');

const TIER_FILES = {
  '1': { file: path.join(__dirname, 'tier1-features.test.mjs'), label: 'Feature Verification (F1-F14)', needsDist: true },
  '2': { file: path.join(__dirname, 'tier2-boundaries.test.mjs'), label: 'Boundary & Corner Cases (F1-F14)', needsDist: false },
  '3': { file: path.join(__dirname, 'tier3-pairwise.test.mjs'), label: 'Pairwise Combinations', needsDist: true },
  '4': { file: path.join(__dirname, 'tier4-scenarios.test.mjs'), label: 'Real-World Scenarios & nLPD Gate', needsDist: true },
};

async function executeTierFile(tierId, meta) {
  const startMs = performance.now();
  let pass = 0;
  let fail = 0;
  let skip = 0;

  const stream = run({
    files: [meta.file],
    concurrency: false,
  });

  for await (const event of stream) {
    if (event.type === 'test:pass') {
      if (event.data.skip) {
        skip += 1;
      } else if (event.data.nesting === 0) {
        pass += 1;
      }
    } else if (event.type === 'test:fail') {
      if (event.data.nesting === 0) {
        fail += 1;
      }
      const errMsg = event.data.details?.error?.message || String(event.data.details?.error || 'Unknown failure');
      console.error(`  [FAIL][Tier ${tierId}] ${event.data.name}: ${errMsg}`);
    }
  }

  return {
    tier: tierId,
    label: meta.label,
    pass,
    fail,
    skip,
    durationMs: performance.now() - startMs,
  };
}

async function main() {
  const parsed = parseCliArgs(process.argv.slice(2));
  if (parsed.options.help) {
    console.log(getUsageText());
    process.exit(0);
  }
  if (parsed.error) {
    console.error(`Error: ${parsed.error}\n\n${getUsageText()}`);
    process.exit(parsed.exitCode || 2);
  }

  const { tier, url, strictBrowser } = parsed.options;
  const selectedTiers = getSelectedTiers(tier);
  const needsDist = selectedTiers.some((t) => TIER_FILES[t].needsDist);
  const distExists = fs.existsSync(DIST_DIR) && fs.statSync(DIST_DIR).isDirectory();

  if (!url && needsDist && !distExists) {
    const distDependentTiers = selectedTiers.filter((t) => TIER_FILES[t].needsDist);
    console.error(
      `Error: dist/ directory not found at ${DIST_DIR} and --url was omitted for dist/-dependent tier(s) [${distDependentTiers.join(', ')}].`,
    );
    process.exit(2);
  }

  if (selectedTiers.includes('2') && !hasSrcContracts(ROOT_DIR)) {
    console.error(
      `Error: Required src/data/*.json or src/lib/*.ts contracts not found under ${ROOT_DIR}/src.`,
    );
    process.exit(1);
  }

  if (strictBrowser) {
    try {
      const probe = await createBrowserDriver({ strictBrowser: true });
      await probe.close();
    } catch (err) {
      console.error(`Error (--strict-browser): ${err.message}`);
      process.exit(1);
    }
  }

  let serverHandle = null;
  let targetUrl = url;

  try {
    if (!targetUrl && distExists) {
      serverHandle = await startStaticServer(DIST_DIR);
      targetUrl = serverHandle.baseUrl;
    }

    process.env.NETAXE_E2E_ROOT = ROOT_DIR;
    if (targetUrl) {
      process.env.NETAXE_E2E_URL = targetUrl;
    } else {
      delete process.env.NETAXE_E2E_URL;
    }
    process.env.NETAXE_E2E_STRICT_BROWSER = strictBrowser ? '1' : '0';

    const overallStart = performance.now();
    const results = [];

    for (const tId of selectedTiers) {
      const res = await executeTierFile(tId, TIER_FILES[tId]);
      results.push(res);
    }

    const summary = printTierSummary(results, performance.now() - overallStart);
    process.exit(summary.totalFail > 0 ? 1 : 0);
  } finally {
    if (serverHandle) {
      await serverHandle.close();
    }
  }
}

main().catch((err) => {
  console.error('Unhandled runner error:', err);
  process.exit(1);
});
