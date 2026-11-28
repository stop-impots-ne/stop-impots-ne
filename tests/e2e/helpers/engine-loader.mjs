/**
 * Strictly Opaque-Box loader for PROJECT.md § Interface Contracts & public src/data/*.json.
 * Imports ONLY: calculateTaxComparison, calculateReceipt, pickEquivalents.
 */

import fs from 'node:fs';
import path from 'node:path';
import { register } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const WORKSPACE_ROOT = process.env.NETAXE_E2E_ROOT
  ? path.resolve(process.env.NETAXE_E2E_ROOT)
  : path.resolve(__dirname, '..', '..', '..');

let loaderRegistered = false;

export function ensureTsLoader() {
  if (loaderRegistered) return;
  register('./ts-loader.mjs', import.meta.url);
  loaderRegistered = true;
}

export function getRequiredSrcPaths(rootDir = WORKSPACE_ROOT) {
  return {
    dataFiles: {
      communes: path.join(rootDir, 'src', 'data', 'communes-ne.json'),
      taxGrid: path.join(rootDir, 'src', 'data', 'tax-grid-2026.json'),
      budgetMch2: path.join(rootDir, 'src', 'data', 'budget-mch2.json'),
      livingCosts: path.join(rootDir, 'src', 'data', 'living-costs-2026.json'),
      equivalents: path.join(rootDir, 'src', 'data', 'equivalents.json'),
    },
    engineFiles: {
      taxEngine: path.join(rootDir, 'src', 'lib', 'taxEngine.ts'),
      receiptEngine: path.join(rootDir, 'src', 'lib', 'receiptEngine.ts'),
      equivalentsEngine: path.join(rootDir, 'src', 'lib', 'equivalentsEngine.ts'),
    },
  };
}

export function hasSrcContracts(rootDir = WORKSPACE_ROOT) {
  const paths = getRequiredSrcPaths(rootDir);
  return (
    Object.values(paths.dataFiles).every((p) => fs.existsSync(p)) &&
    Object.values(paths.engineFiles).every((p) => fs.existsSync(p))
  );
}

export function loadDatasets(rootDir = WORKSPACE_ROOT) {
  const { dataFiles } = getRequiredSrcPaths(rootDir);
  const readJson = (filePath, label) => {
    if (!fs.existsSync(filePath)) {
      throw new Error(`Missing dataset (${label}): ${filePath}`);
    }
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  };

  return {
    communes: readJson(dataFiles.communes, 'communes-ne.json'),
    taxGrid: readJson(dataFiles.taxGrid, 'tax-grid-2026.json'),
    budgetMch2: readJson(dataFiles.budgetMch2, 'budget-mch2.json'),
    livingCosts: readJson(dataFiles.livingCosts, 'living-costs-2026.json'),
    equivalents: readJson(dataFiles.equivalents, 'equivalents.json'),
  };
}

let cachedEngines = null;

export async function loadEngines(rootDir = WORKSPACE_ROOT) {
  if (cachedEngines && rootDir === WORKSPACE_ROOT) {
    return cachedEngines;
  }

  ensureTsLoader();
  const { engineFiles } = getRequiredSrcPaths(rootDir);

  for (const [name, filePath] of Object.entries(engineFiles)) {
    if (!fs.existsSync(filePath)) {
      throw new Error(`Missing engine contract file (${name}): ${filePath}`);
    }
  }

  const taxMod = await import(pathToFileURL(engineFiles.taxEngine).href);
  const receiptMod = await import(pathToFileURL(engineFiles.receiptEngine).href);
  const eqMod = await import(pathToFileURL(engineFiles.equivalentsEngine).href);

  if (typeof taxMod.calculateTaxComparison !== 'function') {
    throw new Error('Interface contract violation: calculateTaxComparison is not exported.');
  }
  if (typeof receiptMod.calculateReceipt !== 'function') {
    throw new Error('Interface contract violation: calculateReceipt is not exported.');
  }
  if (typeof eqMod.pickEquivalents !== 'function') {
    throw new Error('Interface contract violation: pickEquivalents is not exported.');
  }

  const contracts = {
    calculateTaxComparison: taxMod.calculateTaxComparison,
    calculateReceipt: receiptMod.calculateReceipt,
    pickEquivalents: eqMod.pickEquivalents,
  };

  if (rootDir === WORKSPACE_ROOT) {
    cachedEngines = contracts;
  }
  return contracts;
}
