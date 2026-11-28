/**
 * CLI argument parser and per-tier summary reporter for NETaxe E2E runner.
 * Zero external dependencies (Node.js ESM built-ins only).
 */

export const VALID_TIERS = new Set(['1', '2', '3', '4', 'all']);

export function parseCliArgs(argv) {
  const options = {
    tier: 'all',
    url: null,
    strictBrowser: false,
    help: false,
  };

  for (const rawArg of argv) {
    if (rawArg === '--help' || rawArg === '-h') {
      options.help = true;
      continue;
    }

    if (rawArg === '--strict-browser') {
      options.strictBrowser = true;
      continue;
    }

    if (rawArg.startsWith('--tier=')) {
      const tier = rawArg.slice('--tier='.length).trim();
      if (!VALID_TIERS.has(tier)) {
        return {
          error: `Invalid --tier value "${tier}". Expected one of: 1, 2, 3, 4, all.`,
          exitCode: 2,
          options,
        };
      }
      options.tier = tier;
      continue;
    }

    if (rawArg === '--tier') {
      return {
        error: 'Flag --tier requires a value: --tier=1|2|3|4|all.',
        exitCode: 2,
        options,
      };
    }

    if (rawArg.startsWith('--url=')) {
      const urlText = rawArg.slice('--url='.length).trim();
      if (!urlText) {
        return {
          error: 'Flag --url requires a non-empty http(s) URL.',
          exitCode: 2,
          options,
        };
      }
      let parsed;
      try {
        parsed = new URL(urlText);
      } catch {
        return {
          error: `Invalid --url value "${urlText}". Expected a valid http:// or https:// URL.`,
          exitCode: 2,
          options,
        };
      }
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        return {
          error: `Unsupported URL protocol "${parsed.protocol}". Expected http: or https:.`,
          exitCode: 2,
          options,
        };
      }
      options.url = parsed.toString().replace(/\/+$/, '');
      continue;
    }

    if (rawArg === '--url') {
      return {
        error: 'Flag --url requires a value: --url=http://127.0.0.1:4321.',
        exitCode: 2,
        options,
      };
    }

    return {
      error: `Unknown CLI argument "${rawArg}".`,
      exitCode: 2,
      options,
    };
  }

  return { error: null, exitCode: 0, options };
}

export function getSelectedTiers(tierOption) {
  if (tierOption === 'all') {
    return ['1', '2', '3', '4'];
  }
  return [tierOption];
}

export function getUsageText() {
  return [
    'Usage: node tests/e2e/run-e2e.mjs [options]',
    '',
    'Options:',
    '  --tier=1|2|3|4|all     Select E2E tier(s) to execute (default: all)',
    '  --url=<http-url>       Target a running server URL instead of dist/ static server',
    '  --strict-browser       Fail if no Playwright/Chromium headless browser is installed in WSL',
    '  -h, --help             Show this help message',
  ].join('\n');
}

export function formatDuration(ms) {
  if (ms < 1000) return `${Math.round(ms)}ms`;
  return `${(ms / 1000).toFixed(2)}s`;
}

export function printTierSummary(tierResults, totalDurationMs) {
  let totalPass = 0;
  let totalFail = 0;
  let totalSkip = 0;

  console.log('\n================ NETaxe E2E Summary ================');
  for (const res of tierResults) {
    totalPass += res.pass;
    totalFail += res.fail;
    totalSkip += res.skip;
    const status = res.fail > 0 ? 'FAIL' : 'PASS';
    console.log(
      `[Tier ${res.tier}] ${status} | pass=${res.pass} fail=${res.fail} skip=${res.skip} | ${formatDuration(res.durationMs)} (${res.label})`,
    );
  }
  console.log('----------------------------------------------------');
  console.log(
    `TOTAL | pass=${totalPass} fail=${totalFail} skip=${totalSkip} | ${formatDuration(totalDurationMs)}`,
  );
  console.log('====================================================\n');

  return { totalPass, totalFail, totalSkip };
}
