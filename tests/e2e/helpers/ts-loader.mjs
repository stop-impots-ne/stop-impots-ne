/**
 * Node.js ESM module loader hook for opaque-box TypeScript + JSON contract imports.
 * Uses built-in node:module stripTypeScriptTypes (Node >= 22.13) with esbuild fallback.
 * Never modifies package.json or src/.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as nodeModule from 'node:module';

const TS_EXTENSIONS = ['.ts', '.mts', '.tsx'];

function resolveCandidateFile(candidatePath) {
  if (fs.existsSync(candidatePath) && fs.statSync(candidatePath).isFile()) {
    return candidatePath;
  }

  for (const ext of TS_EXTENSIONS) {
    const withExt = `${candidatePath}${ext}`;
    if (fs.existsSync(withExt) && fs.statSync(withExt).isFile()) {
      return withExt;
    }
  }

  if (candidatePath.endsWith('.js')) {
    const stem = candidatePath.slice(0, -3);
    for (const ext of TS_EXTENSIONS) {
      const tsSibling = `${stem}${ext}`;
      if (fs.existsSync(tsSibling) && fs.statSync(tsSibling).isFile()) {
        return tsSibling;
      }
    }
  }

  for (const ext of TS_EXTENSIONS) {
    const indexCandidate = path.join(candidatePath, `index${ext}`);
    if (fs.existsSync(indexCandidate) && fs.statSync(indexCandidate).isFile()) {
      return indexCandidate;
    }
  }

  return null;
}

export async function resolve(specifier, context, nextResolve) {
  if (
    specifier.startsWith('./') ||
    specifier.startsWith('../') ||
    specifier.startsWith('file://')
  ) {
    const parentPath = context.parentURL
      ? fileURLToPath(context.parentURL)
      : process.cwd();
    const baseDir = path.dirname(parentPath);
    const targetPath = specifier.startsWith('file://')
      ? fileURLToPath(specifier)
      : path.resolve(baseDir, specifier);

    const resolved = resolveCandidateFile(targetPath);
    if (resolved) {
      return {
        url: pathToFileURL(resolved).href,
        shortCircuit: true,
      };
    }
  }

  return nextResolve(specifier, context);
}

let cachedEsbuild = null;
async function getEsbuildFallback(url) {
  if (cachedEsbuild) return cachedEsbuild;
  const searchStarts = [
    path.dirname(fileURLToPath(url)),
    path.dirname(fileURLToPath(import.meta.url)),
    process.cwd(),
  ];
  for (const startDir of searchStarts) {
    let dir = startDir;
    for (let i = 0; i < 8; i++) {
      const candidate = path.join(dir, 'node_modules', 'esbuild', 'lib', 'main.js');
      if (fs.existsSync(candidate)) {
        cachedEsbuild = await import(pathToFileURL(candidate).href);
        return cachedEsbuild;
      }
      const parent = path.dirname(dir);
      if (parent === dir) break;
      dir = parent;
    }
  }
  return null;
}

function transpileTypeScript(source, url) {
  if (url.endsWith('.tsx')) {
    return null;
  }
  if (typeof nodeModule.stripTypeScriptTypes === 'function') {
    try {
      return nodeModule.stripTypeScriptTypes(source, {
        mode: 'strip',
        sourceUrl: url,
      });
    } catch {
      try {
        return nodeModule.stripTypeScriptTypes(source, {
          mode: 'transform',
          sourceUrl: url,
        });
      } catch {
        return null;
      }
    }
  }
  return null;
}

export async function load(url, context, nextLoad) {
  if (url.startsWith('file://') && url.endsWith('.json')) {
    const filePath = fileURLToPath(url);
    const raw = fs.readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(raw);
    return {
      format: 'module',
      source: `export default ${JSON.stringify(parsed)};\n`,
      shortCircuit: true,
    };
  }

  if (
    url.startsWith('file://') &&
    (url.endsWith('.ts') || url.endsWith('.mts') || url.endsWith('.tsx'))
  ) {
    const filePath = fileURLToPath(url);
    const raw = fs.readFileSync(filePath, 'utf8');
    let jsSource = transpileTypeScript(raw, url);

    if (jsSource === null) {
      const esbuild = await getEsbuildFallback(url);
      if (!esbuild) {
        throw new Error(
          `Cannot load TypeScript module ${filePath}: Node stripTypeScriptTypes unavailable and esbuild fallback not found.`,
        );
      }
      const loader = url.endsWith('.tsx') ? 'tsx' : 'ts';
      const transformed = await esbuild.transform(raw, {
        loader,
        format: 'esm',
        target: 'es2022',
        ...(loader === 'tsx' ? { jsx: 'automatic' } : {}),
      });
      jsSource = transformed.code;
    }

    return {
      format: 'module',
      source: jsSource,
      shortCircuit: true,
    };
  }

  return nextLoad(url, context);
}
