/**
 * Headless browser auto-discovery & unified session driver for WSL.
 * Supports Playwright (`playwright` / `playwright-core`) and zero-dep Chromium CDP fallback.
 * If no browser binary is installed in WSL:
 *   - Throws if strictBrowser === true
 *   - Returns null otherwise so browser-only subtests can explicitly t.skip(...)
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawn } from 'node:child_process';

const BROWSER_CANDIDATES = [
  'google-chrome-stable',
  'google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/google-chrome',
  'chromium',
  'chromium-browser',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/snap/bin/chromium',
];

function findExecutableInPath(cmd) {
  if (cmd.startsWith('/')) {
    return fs.existsSync(cmd) ? cmd : null;
  }
  try {
    const out = execFileSync('which', [cmd], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    return out || null;
  } catch {
    return null;
  }
}

function findPlaywrightCachedBrowsers() {
  const found = [];
  const cacheDir = path.join(os.homedir(), '.cache', 'ms-playwright');
  if (!fs.existsSync(cacheDir)) return found;
  try {
    const entries = fs.readdirSync(cacheDir).sort().reverse();
    for (const entry of entries) {
      if (!entry.startsWith('chromium')) continue;
      const candidates = [
        path.join(cacheDir, entry, 'chrome-linux64', 'chrome'),
        path.join(cacheDir, entry, 'chrome-linux', 'chrome'),
        path.join(cacheDir, entry, 'chrome-headless-shell-linux64', 'chrome-headless-shell'),
        path.join(cacheDir, entry, 'chrome-linux', 'headless_shell'),
      ];
      for (const c of candidates) {
        if (fs.existsSync(c)) found.push(c);
      }
    }
  } catch {
    // ignore
  }
  return found;
}

export function discoverBrowserCandidates() {
  const list = [];
  if (process.env.NETAXE_BROWSER_BIN && fs.existsSync(process.env.NETAXE_BROWSER_BIN)) {
    list.push(process.env.NETAXE_BROWSER_BIN);
  }
  for (const pwBin of findPlaywrightCachedBrowsers()) {
    list.push(pwBin);
  }
  for (const candidate of BROWSER_CANDIDATES) {
    const resolved = findExecutableInPath(candidate);
    if (resolved) list.push(resolved);
  }
  return [...new Set(list)];
}

export function discoverBrowserBinary() {
  return discoverBrowserCandidates()[0] || null;
}

export function parsePngDimensions(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 24) return null;
  const isPng =
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a;
  if (!isPng) return null;
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  return { width, height };
}

function isExternalRequestUrl(reqUrl, allowedOrigin) {
  if (
    reqUrl.startsWith('data:') ||
    reqUrl.startsWith('blob:') ||
    reqUrl.startsWith('about:')
  ) {
    return false;
  }
  try {
    const parsed = new URL(reqUrl);
    if (parsed.origin === allowedOrigin) return false;
    if (parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost') {
      return parsed.origin !== allowedOrigin;
    }
    return true;
  } catch {
    return false;
  }
}

async function createPlaywrightDriver(pwModule, executablePath) {
  const launchOpts = {
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  };
  if (executablePath) {
    launchOpts.executablePath = executablePath;
  }
  const browser = await pwModule.chromium.launch(launchOpts);

  return {
    backend: executablePath ? `playwright:${path.basename(executablePath)}` : 'playwright:chromium',
    async newSession({ viewport = { width: 1440, height: 900 } } = {}) {
      const context = await browser.newContext({
        viewport,
        acceptDownloads: true,
      });
      const page = await context.newPage();
      let allowedOrigin = null;
      const requests = [];
      const consoleErrors = [];
      const pageErrors = [];

      page.on('console', (msg) => {
        if (msg.type() === 'error') {
          consoleErrors.push(msg.text());
        }
      });
      page.on('pageerror', (err) => {
        pageErrors.push(String(err));
      });
      page.on('request', (req) => {
        const u = req.url();
        requests.push({
          url: u,
          method: req.method(),
          resourceType: req.resourceType(),
          status: null,
          headers: {},
          isExternal: allowedOrigin ? isExternalRequestUrl(u, allowedOrigin) : false,
        });
      });
      page.on('response', (res) => {
        const u = res.url();
        const entry = [...requests].reverse().find((r) => r.url === u && r.status === null);
        if (entry) {
          entry.status = res.status();
          entry.headers = res.headers();
        }
      });

      const session = {
        async goto(url) {
          allowedOrigin = new URL(url).origin;
          await page.goto(url, { waitUntil: 'networkidle', timeout: 20000 });
          await page.evaluate(() => document.fonts ? document.fonts.ready : Promise.resolve());
          await page.waitForTimeout(150);
        },
        async setViewport(width, height) {
          await page.setViewportSize({ width, height });
          await page.waitForTimeout(80);
        },
        async waitFor(ms = 120) {
          await page.waitForTimeout(ms);
        },
        async evaluate(fn, ...args) {
          if (args.length <= 1) {
            return page.evaluate(fn, args[0]);
          }
          return page.evaluate(({ fnStr, argList }) => {
            // eslint-disable-next-line no-new-func
            const f = new Function(`return (${fnStr})`)();
            return f(...argList);
          }, { fnStr: fn.toString(), argList: args });
        },
        getRequests() {
          return [...requests];
        },
        resetRequests() {
          requests.length = 0;
        },
        getConsoleErrors() {
          return [...consoleErrors];
        },
        getPageErrors() {
          return [...pageErrors];
        },
        async getCookies() {
          const contextCookies = await context.cookies();
          const docCookie = await page.evaluate(() => document.cookie || '');
          return { contextCookies, documentCookie: docCookie };
        },
        async getStorageKeys() {
          return page.evaluate(() => ({
            localStorageKeys: Object.keys(window.localStorage || {}),
            sessionStorageKeys: Object.keys(window.sessionStorage || {}),
          }));
        },
        async capturePngDownload(triggerFn) {
          await page.evaluate(() => {
            window.__netaxeCapturedDownload = null;
            if (!window.__netaxeHookedDownload) {
              window.__netaxeHookedDownload = true;
              const origClick = HTMLAnchorElement.prototype.click;
              HTMLAnchorElement.prototype.click = function (...args) {
                if (this.hasAttribute('download') || (this.href && (this.href.startsWith('data:image/png') || this.href.startsWith('blob:')))) {
                  window.__netaxeCapturedDownload = {
                    href: this.href,
                    download: this.download || 'card.png',
                  };
                }
                return origClick.apply(this, args);
              };
            }
          });

          const downloadPromise = page.waitForEvent('download', { timeout: 8000 }).catch(() => null);
          await triggerFn(session);
          const dl = await downloadPromise;

          if (dl) {
            const dlPath = await dl.path();
            if (dlPath && fs.existsSync(dlPath)) {
              const bytes = fs.readFileSync(dlPath);
              return {
                filename: dl.suggestedFilename() || 'share.png',
                bytes,
                dims: parsePngDimensions(bytes),
              };
            }
          }

          await page.waitForTimeout(500);
          const captured = await page.evaluate(async () => {
            const item = window.__netaxeCapturedDownload;
            if (!item || !item.href) return null;
            if (item.href.startsWith('data:image/png;base64,')) {
              return { filename: item.download, base64: item.href.split(',')[1] };
            }
            if (item.href.startsWith('blob:')) {
              const resp = await fetch(item.href);
              const buf = await resp.arrayBuffer();
              const bytes = new Uint8Array(buf);
              let bin = '';
              for (const b of bytes) bin += String.fromCharCode(b);
              return { filename: item.download, base64: btoa(bin) };
            }
            return null;
          });

          if (!captured || !captured.base64) return null;
          const bytes = Buffer.from(captured.base64, 'base64');
          return {
            filename: captured.filename,
            bytes,
            dims: parsePngDimensions(bytes),
          };
        },
        async close() {
          await context.close();
        },
      };

      return session;
    },
    async close() {
      await browser.close();
    },
  };
}

class CdpClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
  }

  async connect() {
    if (this.ws.readyState === WebSocket.OPEN) return;
    await new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve, { once: true });
      this.ws.addEventListener('error', reject, { once: true });
    });
    this.ws.addEventListener('message', (event) => {
      const msg = JSON.parse(String(event.data));
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message || 'CDP error'));
        else resolve(msg.result);
      } else if (msg.method) {
        const handlers = [...(this.listeners.get(msg.method) || [])];
        for (const h of handlers) h(msg.params, msg.sessionId);
      }
    });
  }

  on(method, fn) {
    const list = this.listeners.get(method) || [];
    list.push(fn);
    this.listeners.set(method, list);
  }

  off(method, fn) {
    const list = this.listeners.get(method);
    if (!list) return;
    const next = list.filter((h) => h !== fn && h._orig !== fn);
    if (next.length === 0) this.listeners.delete(method);
    else this.listeners.set(method, next);
  }

  once(method, fn) {
    const wrapper = (params, sessionId) => {
      this.off(method, wrapper);
      fn(params, sessionId);
    };
    wrapper._orig = fn;
    this.on(method, wrapper);
    return wrapper;
  }

  send(method, params = {}, sessionId = undefined) {
    const id = this.nextId++;
    const payload = { id, method, params };
    if (sessionId) payload.sessionId = sessionId;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify(payload));
    });
  }

  close() {
    this.ws.close();
  }
}

async function createCdpDriver(executablePath) {
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'netaxe-cdp-'));
  const binDir = path.dirname(executablePath);
  const candidateLibDirs = [
    path.resolve(binDir, '..', 'libs', 'usr', 'lib', 'x86_64-linux-gnu'),
    path.resolve(binDir, '..', 'libs', 'usr', 'lib', 'x86_64-linux-gnu', 'nss'),
  ].filter((dir) => fs.existsSync(dir));

  const spawnEnv = { ...process.env };
  if (candidateLibDirs.length > 0) {
    const existing = spawnEnv.LD_LIBRARY_PATH
      ? spawnEnv.LD_LIBRARY_PATH.split(path.delimiter).filter(Boolean)
      : [];
    spawnEnv.LD_LIBRARY_PATH = [...new Set([...candidateLibDirs, ...existing])].join(path.delimiter);
  }

  const proc = spawn(
    executablePath,
    [
      '--headless=new',
      '--no-sandbox',
      '--disable-gpu',
      '--disable-dev-shm-usage',
      '--remote-debugging-port=0',
      `--user-data-dir=${userDataDir}`,
      'about:blank',
    ],
    { stdio: ['ignore', 'pipe', 'pipe'], env: spawnEnv },
  );

  const cleanupStartup = () => {
    try {
      proc.kill('SIGTERM');
    } catch {
      // ignore
    }
    try {
      fs.rmSync(userDataDir, { recursive: true, force: true });
    } catch {
      // ignore
    }
  };

  let wsUrl;
  let cdp;
  try {
    wsUrl = await new Promise((resolve, reject) => {
      let settled = false;
      let stderrBuf = '';
      let onData;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        if (onData) proc.stderr.off('data', onData);
        reject(new Error('Timed out waiting for Chromium DevTools WS'));
      }, 10000);
      onData = (chunk) => {
        stderrBuf += chunk.toString('utf8');
        const m = stderrBuf.match(/DevTools listening on (ws:\/\/[^\s]+)/);
        if (m && !settled) {
          settled = true;
          clearTimeout(timer);
          proc.stderr.off('data', onData);
          resolve(m[1]);
        }
      };
      proc.stderr.on('data', onData);
      proc.once('error', (err) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        proc.stderr.off('data', onData);
        reject(err);
      });
      proc.once('exit', (code) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        proc.stderr.off('data', onData);
        const tail = stderrBuf.trim();
        reject(new Error(`Chromium exited prematurely with code ${code}${tail ? `: ${tail.slice(0, 300)}` : ''}`));
      });
    });

    cdp = new CdpClient(wsUrl);
    await cdp.connect();
  } catch (err) {
    if (cdp) {
      try {
        cdp.close();
      } catch {
        // ignore
      }
    }
    cleanupStartup();
    throw err;
  }

  return {
    backend: `cdp:${path.basename(executablePath)}`,
    async newSession({ viewport = { width: 1440, height: 900 } } = {}) {
      const { browserContextId } = await cdp.send('Target.createBrowserContext');
      const { targetId } = await cdp.send('Target.createTarget', {
        url: 'about:blank',
        browserContextId,
      });
      const { sessionId } = await cdp.send('Target.attachToTarget', {
        targetId,
        flatten: true,
      });

      await cdp.send('Page.enable', {}, sessionId);
      await cdp.send('Network.enable', {}, sessionId);
      await cdp.send('Runtime.enable', {}, sessionId);
      await cdp.send(
        'Emulation.setDeviceMetricsOverride',
        { width: viewport.width, height: viewport.height, deviceScaleFactor: 1, mobile: viewport.width <= 480 },
        sessionId,
      );

      let allowedOrigin = null;
      const requests = [];
      const consoleErrors = [];
      const pageErrors = [];

      const onRequestWillBeSent = (params, sid) => {
        if (sid !== sessionId) return;
        const u = params.request.url;
        requests.push({
          requestId: params.requestId,
          url: u,
          method: params.request.method,
          resourceType: String(params.type || 'other').toLowerCase(),
          status: null,
          headers: {},
          isExternal: allowedOrigin ? isExternalRequestUrl(u, allowedOrigin) : false,
        });
      };

      const onResponseReceived = (params, sid) => {
        if (sid !== sessionId) return;
        const entry = requests.find((r) => r.requestId === params.requestId);
        if (entry) {
          entry.status = resStatus(params.response);
          entry.headers = params.response.headers || {};
        }
      };

      function resStatus(resp) {
        return resp ? resp.status : null;
      }

      const onConsoleApiCalled = (params, sid) => {
        if (sid !== sessionId) return;
        if (params.type === 'error') {
          consoleErrors.push(params.args.map((a) => a.value ?? a.description ?? '').join(' '));
        }
      };

      const onExceptionThrown = (params, sid) => {
        if (sid !== sessionId) return;
        pageErrors.push(params.exceptionDetails?.text || 'Uncaught exception');
      };

      cdp.on('Network.requestWillBeSent', onRequestWillBeSent);
      cdp.on('Network.responseReceived', onResponseReceived);
      cdp.on('Runtime.consoleAPICalled', onConsoleApiCalled);
      cdp.on('Runtime.exceptionThrown', onExceptionThrown);

      const session = {
        async goto(url) {
          allowedOrigin = new URL(url).origin;
          let loadHandler = null;
          let timeoutId = null;
          const loaded = new Promise((resolve) => {
            loadHandler = (_, sid) => {
              if (sid === sessionId) {
                resolve();
              } else {
                cdp.once('Page.loadEventFired', loadHandler);
              }
            };
            cdp.once('Page.loadEventFired', loadHandler);
          });
          try {
            await cdp.send('Page.navigate', { url }, sessionId);
            await Promise.race([
              loaded,
              new Promise((r) => {
                timeoutId = setTimeout(r, 8000);
              }),
            ]);
          } finally {
            if (timeoutId) clearTimeout(timeoutId);
            if (loadHandler) cdp.off('Page.loadEventFired', loadHandler);
          }
          await session.evaluate(() => (document.fonts ? document.fonts.ready : Promise.resolve()));
          await new Promise((r) => setTimeout(r, 250));
        },
        async setViewport(width, height) {
          await cdp.send(
            'Emulation.setDeviceMetricsOverride',
            { width, height, deviceScaleFactor: 1, mobile: width <= 480 },
            sessionId,
          );
          await new Promise((r) => setTimeout(r, 100));
        },
        async waitFor(ms = 120) {
          await new Promise((r) => setTimeout(r, ms));
        },
        async evaluate(fn, ...args) {
          const expression = `(${fn.toString()})(...${JSON.stringify(args)})`;
          const res = await cdp.send(
            'Runtime.evaluate',
            { expression, awaitPromise: true, returnByValue: true },
            sessionId,
          );
          if (res.exceptionDetails) {
            throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text || 'Evaluate error');
          }
          return res.result ? res.result.value : undefined;
        },
        getRequests() {
          return requests.map(({ requestId: _id, ...rest }) => rest);
        },
        resetRequests() {
          requests.length = 0;
        },
        getConsoleErrors() {
          return [...consoleErrors];
        },
        getPageErrors() {
          return [...pageErrors];
        },
        async getCookies() {
          const { cookies } = await cdp.send('Network.getAllCookies', {}, sessionId);
          const docCookie = await session.evaluate(() => document.cookie || '');
          return { contextCookies: cookies || [], documentCookie: docCookie };
        },
        async getStorageKeys() {
          return session.evaluate(() => ({
            localStorageKeys: Object.keys(window.localStorage || {}),
            sessionStorageKeys: Object.keys(window.sessionStorage || {}),
          }));
        },
        async capturePngDownload(triggerFn) {
          await session.evaluate(() => {
            window.__netaxeCapturedDownload = null;
            if (!window.__netaxeHookedDownload) {
              window.__netaxeHookedDownload = true;
              const origClick = HTMLAnchorElement.prototype.click;
              HTMLAnchorElement.prototype.click = function (...args) {
                if (this.hasAttribute('download') || (this.href && (this.href.startsWith('data:image/png') || this.href.startsWith('blob:')))) {
                  window.__netaxeCapturedDownload = {
                    href: this.href,
                    download: this.download || 'card.png',
                  };
                }
                return origClick.apply(this, args);
              };
            }
          });
          await triggerFn(session);
          const deadline = Date.now() + 8000;
          let captured = null;
          while (Date.now() < deadline) {
            captured = await session.evaluate(async () => {
              const item = window.__netaxeCapturedDownload;
              if (!item || !item.href) return null;
              if (item.href.startsWith('data:image/png;base64,')) {
                return { filename: item.download, base64: item.href.split(',')[1] };
              }
              if (item.href.startsWith('blob:')) {
                const resp = await fetch(item.href);
                const buf = await resp.arrayBuffer();
                const bytes = new Uint8Array(buf);
                let bin = '';
                for (const b of bytes) bin += String.fromCharCode(b);
                return { filename: item.download, base64: btoa(bin) };
              }
              return null;
            });
            if (captured && captured.base64) break;
            await new Promise((r) => setTimeout(r, 100));
          }
          if (!captured || !captured.base64) return null;
          const bytes = Buffer.from(captured.base64, 'base64');
          return {
            filename: captured.filename,
            bytes,
            dims: parsePngDimensions(bytes),
          };
        },
        async close() {
          cdp.off('Network.requestWillBeSent', onRequestWillBeSent);
          cdp.off('Network.responseReceived', onResponseReceived);
          cdp.off('Runtime.consoleAPICalled', onConsoleApiCalled);
          cdp.off('Runtime.exceptionThrown', onExceptionThrown);
          await cdp.send('Target.closeTarget', { targetId }).catch(() => {});
          await cdp.send('Target.disposeBrowserContext', { browserContextId }).catch(() => {});
        },
      };

      return session;
    },
    async close() {
      cdp.close();
      if (proc.exitCode === null && proc.signalCode === null) {
        await new Promise((resolve) => {
          const onExit = () => {
            clearTimeout(killTimer);
            resolve();
          };
          const killTimer = setTimeout(() => {
            try {
              proc.kill('SIGKILL');
            } catch {
              // ignore
            }
            resolve();
          }, 2000);
          proc.once('exit', onExit);
          try {
            proc.kill('SIGTERM');
          } catch {
            clearTimeout(killTimer);
            proc.off('exit', onExit);
            resolve();
          }
        });
      }
      for (let attempt = 0; attempt < 5; attempt++) {
        try {
          fs.rmSync(userDataDir, { recursive: true, force: true });
          break;
        } catch {
          await new Promise((r) => setTimeout(r, 100));
        }
      }
    },
  };
}

export async function createBrowserDriver({ strictBrowser = false } = {}) {
  const candidates = discoverBrowserCandidates();
  const binary = candidates[0] || null;

  for (const pkgName of ['playwright', 'playwright-core']) {
    try {
      const mod = await import(pkgName);
      const pw = mod.default || mod;
      if (pw && pw.chromium) {
        if (pkgName === 'playwright-core' && !binary) {
          continue;
        }
        return await createPlaywrightDriver(pw, pkgName === 'playwright-core' ? binary : undefined);
      }
    } catch {
      // Package not installed; continue discovery
    }
  }

  if (candidates.length > 0 && typeof globalThis.WebSocket === 'function') {
    const errors = [];
    for (const candidateBin of candidates) {
      try {
        return await createCdpDriver(candidateBin);
      } catch (err) {
        errors.push(`${candidateBin}: ${err.message}`);
      }
    }
    if (strictBrowser) {
      throw new Error(`Failed to launch CDP session across candidates (${errors.join(' | ')})`);
    }
    console.warn(`[browser-driver] Warning: failed to launch CDP session (${errors.join(' | ')})`);
    return null;
  }

  if (strictBrowser) {
    throw new Error(
      'No Playwright package or local Chromium/Chrome binary found in WSL (--strict-browser set).',
    );
  }
  return null;
}
