/**
 * Opaque-box static dist/ audit, domain reference constants, and accessible DOM interaction helpers.
 * Strictly avoids importing or coupling to private src/ component internals.
 */

import fs from 'node:fs';
import path from 'node:path';

export const CANONICAL_24_SLUGS = [
  'boudry',
  'brot-plamboz',
  'cornaux',
  'cortaillod',
  'cressier',
  'la-brevine',
  'la-chaux-de-fonds',
  'la-chaux-du-milieu',
  'la-cote-aux-fees',
  'la-grande-beroche',
  'la-sagne',
  'latena',
  'le-cerneux-pequignot',
  'le-landeron',
  'le-locle',
  'les-planchettes',
  'les-ponts-de-martel',
  'les-verrieres',
  'lignieres',
  'milvignes',
  'neuchatel',
  'rochefort',
  'val-de-ruz',
  'val-de-travers',
];

export const LEGACY_MERGED_SLUGS = ['enges', 'hauterive', 'la-tene', 'saint-blaise'];

export const ANCHOR_COMMUNE_COEFFS = {
  milvignes: 63,
  'la-grande-beroche': 63,
  neuchatel: 65,
  lignieres: 67,
  latena: 68,
  'le-locle': 69,
  'la-chaux-de-fonds': 75,
  'les-verrieres': 79,
};

export const EXPECTED_REGION_COUNTS = {
  Littoral: 11,
  Montagnes: 9,
  'Val-de-Ruz': 1,
  'Val-de-Travers': 3,
};

export const TAX_PROFILES = ['celibataire', 'marie', 'famille_2_enfants'];

export const REFERENCE_IDS = [
  'delemont_ju',
  'lausanne_vd',
  'yverdon_vd',
  'concise_vd',
  'geneve_ge',
  'la_neuveville_be',
  'bienne_be',
  'berne_be',
  'bale_bs',
  'liestal_bl',
  'fribourg_fr',
  'soleure_so',
  'sion_vs',
  'morat_fr',
  'saint_gall_sg',
  'moyenne_ch',
  'aarau_ag',
  'coire_gr',
  'frauenfeld_tg',
  'lugano_ti',
  'glaris_gl',
  'herisau_ar',
  'schaffhouse_sh',
  'lucerne_lu',
  'zurich_zh',
  'altdorf_ur',
  'sarnen_ow',
  'appenzell_ai',
  'stans_nw',
  'schwytz_sz',
  'zoug_zg',
];

export function parseSwissInt(text) {
  if (typeof text === 'number') return Math.round(text);
  const cleaned = String(text || '')
    .replace(/[\s'\u2019\u00a0\u202f]/g, '')
    .replace(/[^\d-]/g, '');
  if (!cleaned || cleaned === '-') return NaN;
  return Number.parseInt(cleaned, 10);
}

export function listDistFiles(dirPath) {
  const results = [];
  if (!fs.existsSync(dirPath)) return results;
  const walk = (cur) => {
    for (const entry of fs.readdirSync(cur, { withFileTypes: true })) {
      const full = path.join(cur, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile()) results.push(full);
    }
  };
  walk(dirPath);
  return results;
}

export function readDistTextFiles(distDir, extensions = ['.html', '.css', '.js', '.mjs', '.svg']) {
  return listDistFiles(distDir)
    .filter((f) => extensions.includes(path.extname(f).toLowerCase()))
    .map((f) => ({
      path: f,
      relPath: path.relative(distDir, f).replace(/\\/g, '/'),
      ext: path.extname(f).toLowerCase(),
      content: fs.readFileSync(f, 'utf8'),
    }));
}

export function getExpected26Routes() {
  return ['/', '/methodologie', ...CANONICAL_24_SLUGS.map((slug) => `/commune/${slug}`)];
}

export async function fetchRoute(baseUrl, routePath) {
  const target = `${baseUrl.replace(/\/+$/, '')}${routePath}`;
  const res = await fetch(target, { redirect: 'manual' });
  const body = await res.text();
  return {
    url: target,
    status: res.status,
    headers: Object.fromEntries(res.headers.entries()),
    setCookie: res.headers.getSetCookie ? res.headers.getSetCookie() : (res.headers.get('set-cookie') ? [res.headers.get('set-cookie')] : []),
    body,
  };
}

export function scanStaticLegalCompliance(distDir) {
  const textFiles = readDistTextFiles(distDir, ['.html', '.css', '.js', '.mjs', '.svg']);
  const htmlFiles = textFiles.filter((f) => f.ext === '.html');

  const externalFontCdnPatterns = [
    /fonts\.googleapis\.com/i,
    /fonts\.gstatic\.com/i,
    /use\.typekit\.net/i,
    /cdn\.jsdelivr\.net/i,
    /unpkg\.com/i,
    /cdnjs\.cloudflare\.com/i,
    /googletagmanager\.com/i,
    /google-analytics\.com/i,
    /connect\.facebook\.net/i,
    /static\.cloudflareinsights\.com/i,
    /plausible\.io/i,
    /umami\.is/i,
    /doubleclick\.net/i,
  ];

  const trackingPatterns = [
    /document\.cookie/i,
    /\bgtag\s*\(/i,
    /\bfbq\s*\(/i,
    /\b_paq\b/i,
    /dataLayer/i,
    /<img[^>]+width=["']?1["']?[^>]+height=["']?1["']?/i,
  ];

  const formCapturePatterns = [
    /<form\b/i,
    /<input[^>]+type=["']?email["']?/i,
    /<input[^>]+type=["']?tel["']?/i,
    /abonnez-vous|s'inscrire à la newsletter|signer la pétition/i,
  ];

  const jsFormCapturePatterns = [
    /<form\b/i,
    /createElement\(\s*["']form["']/i,
    /\bjsxs?(?:DEV)?\(\s*["']form["']/i,
    /abonnez-vous|s'inscrire à la newsletter|signer la pétition/i,
    /type:\s*["']email["']/i,
    /type:\s*["']tel["']/i,
  ];

  const donationAdPatterns = [
    /\bstripe\.com\b|js\.stripe\.com/i,
    /\bpaypal\.com\b|paypalobjects/i,
    /\braisenow\b/i,
    /\bko-fi\.com\b/i,
    /\bbuymeacoffee\.com\b/i,
    /pagead2\.googlesyndication|AdSense/i,
    /faire un don|soutenir financièrement/i,
  ];

  const odicTypoPattern = /\bODIC\b/;
  const coatOfArmsPattern = /armoiries\s+officielles|coat\s+of\s+arms/i;
  const editorialGuardrailPattern =
    /travailler pour le fisc|fuite silencieuse|se vide de sa population|exode fiscal massif|canton le plus impos[ée] de suisse sans/i;

  const legS1Hits = [];
  const legS2Hits = [];
  const legS3Hits = [];
  const legS4Hits = [];
  const legS5Hits = [];
  const legS6Hits = [];
  const legS7Hits = [];

  for (const file of textFiles) {
    for (const pat of externalFontCdnPatterns) {
      if (pat.test(file.content)) legS1Hits.push(`${file.relPath}: ${pat}`);
    }
    if (file.ext === '.css' || file.ext === '.html') {
      const cssImportHits = file.content.match(/@import\s+(?:url\(\s*["']?|["'])https?:[^;\n)]+/gi);
      if (cssImportHits) {
        legS1Hits.push(`${file.relPath}: external CSS @import (${cssImportHits.join(', ')})`);
      }
    }
    if (file.ext === '.html' || file.ext === '.js' || file.ext === '.mjs') {
      for (const pat of trackingPatterns) {
        if (pat.test(file.content)) legS2Hits.push(`${file.relPath}: ${pat}`);
      }
      for (const pat of donationAdPatterns) {
        if (pat.test(file.content)) legS4Hits.push(`${file.relPath}: ${pat}`);
      }
      if (odicTypoPattern.test(file.content)) {
        legS5Hits.push(`${file.relPath}: ${odicTypoPattern} typo (expected ODI)`);
      }
      if (editorialGuardrailPattern.test(file.content)) {
        legS6Hits.push(`${file.relPath}: editorial guardrail violation (${editorialGuardrailPattern})`);
      }
    }
    if (file.ext === '.js' || file.ext === '.mjs') {
      for (const pat of jsFormCapturePatterns) {
        if (pat.test(file.content)) legS3Hits.push(`${file.relPath}: ${pat}`);
      }
    }
    if (file.ext === '.html' || file.ext === '.js' || file.ext === '.mjs' || file.ext === '.svg') {
      if (coatOfArmsPattern.test(file.content)) {
        legS6Hits.push(`${file.relPath}: coat of arms reference (${coatOfArmsPattern})`);
      }
    }
  }

  for (const file of htmlFiles) {
    for (const pat of formCapturePatterns) {
      if (pat.test(file.content)) legS3Hits.push(`${file.relPath}: ${pat}`);
    }
    const extScripts = file.content.match(/<script\b[^>]*\bsrc=["']https?:\/\/[^"']*["'][^>]*>/gi);
    if (extScripts) {
      legS1Hits.push(`${file.relPath}: external script (${extScripts.join(', ')})`);
    }
    const linkTags = file.content.match(/<link\b[^>]*>/gi) || [];
    for (const tag of linkTags) {
      if (/\brel=["'][^"']*\bstylesheet\b[^"']*["']/i.test(tag) && /\bhref=["']https?:\/\//i.test(tag)) {
        legS1Hits.push(`${file.relPath}: external stylesheet (${tag})`);
      }
    }
    const blankLinks = file.content.match(/<a\b[^>]*\btarget=["']_blank["'][^>]*>/gi) || [];
    for (const tag of blankLinks) {
      if (!/\brel=["'][^"']*\bnoopener\b/i.test(tag)) {
        legS6Hits.push(`${file.relPath}: _blank link missing rel="noopener" (${tag})`);
      }
    }
  }

  for (const requiredRelPath of ['index.html', 'methodologie/index.html']) {
    const page = htmlFiles.find((f) => f.relPath === requiredRelPath);
    if (!page) {
      legS7Hits.push(`${requiredRelPath}: missing HTML file`);
      continue;
    }
    if (!/outil citoyen ind[ée]pendant/i.test(page.content) || !/non affili[ée]/i.test(page.content)) {
      legS7Hits.push(`${requiredRelPath}: missing independent non-affiliated civic disclaimer`);
    }
  }

  const woff2Files = listDistFiles(distDir).filter((f) => f.toLowerCase().endsWith('.woff2'));

  return {
    htmlFilesCount: htmlFiles.length,
    woff2Count: woff2Files.length,
    legS1Hits,
    legS2Hits,
    legS3Hits,
    legS4Hits,
    legS5Hits,
    legS6Hits,
    legS7Hits,
  };
}

// --- Opaque-box Browser DOM Helpers ---

export async function domSelectCommune(session, slug) {
  const ok = await session.evaluate((targetSlug) => {
    const selects = Array.from(document.querySelectorAll('select'));
    const communeSelect = selects.find((sel) =>
      Array.from(sel.options).some((opt) => opt.value === 'neuchatel' || opt.value === 'milvignes'),
    );
    if (!communeSelect) return false;
    const nativeSetter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set;
    if (nativeSetter) nativeSetter.call(communeSelect, targetSlug);
    else communeSelect.value = targetSlug;
    communeSelect.dispatchEvent(new Event('change', { bubbles: true }));
    return communeSelect.value === targetSlug;
  }, slug);
  await session.waitFor(120);
  return ok;
}

export async function domSelectProfile(session, profileId) {
  const labelMap = {
    celibataire: /c[ée]libataire/i,
    marie: /couple\s+mari[ée]|mari[ée]/i,
    famille_2_enfants: /famille/i,
  };
  const pattern = labelMap[profileId];
  if (!pattern) throw new Error(`Unknown profile ${profileId}`);

  const ok = await session.evaluate((patSource, patFlags, pid) => {
    const re = new RegExp(patSource, patFlags);
    const buttons = Array.from(document.querySelectorAll('button, [role="radio"], [role="tab"], label'));
    const btn = buttons.find((el) => re.test((el.textContent || '').trim()) && !el.closest('[role="tabpanel"]'));
    if (btn) {
      btn.click();
      return true;
    }
    const radios = Array.from(document.querySelectorAll('input[type="radio"]'));
    const radio = radios.find((r) => r.value === pid);
    if (radio) {
      radio.click();
      return true;
    }
    return false;
  }, pattern.source, pattern.flags, profileId);

  await session.waitFor(120);
  return ok;
}

export async function domSetIncome(session, income) {
  const ok = await session.evaluate((val) => {
    const strVal = String(val);
    const inputs = Array.from(document.querySelectorAll('input'));
    const numInput = inputs.find(
      (inp) =>
        (inp.type === 'number' || inp.id === 'income-number') &&
        (Number(inp.min) === 50000 || Number(inp.max) === 250000 || /revenu|salaire/i.test(inp.getAttribute('aria-label') || '')),
    ) || inputs.find((inp) => inp.type === 'range' && (Number(inp.min) === 50000 || Number(inp.max) === 250000));

    if (!numInput) return false;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    if (setter) setter.call(numInput, strVal);
    else numInput.value = strVal;
    numInput.dispatchEvent(new Event('input', { bubbles: true }));
    numInput.dispatchEvent(new Event('change', { bubbles: true }));
    numInput.dispatchEvent(new Event('blur', { bubbles: true }));
    return true;
  }, income);
  await session.waitFor(140);
  return ok;
}

export async function domToggleAdvancedAndSet(
  session,
  { pilier3a, wealth, ageBracket, extraDeductions } = {},
) {
  await session.evaluate(() => {
    const btns = Array.from(document.querySelectorAll('button, summary'));
    const advBtn = btns.find((el) => /3e?\s*pilier|pilier\s*3a|options?\s*avanc|fortune/i.test(el.textContent || ''));
    if (advBtn) {
      const expanded = advBtn.getAttribute('aria-expanded');
      if (expanded === 'false' || (advBtn.tagName === 'SUMMARY' && !advBtn.closest('details')?.open)) {
        advBtn.click();
      }
    }
  });
  await session.waitFor(120);

  const ok = await session.evaluate((p3a, wlth, ageBr, extraDed) => {
    const inputs = Array.from(document.querySelectorAll('input[type="number"], input[type="text"]'))
      .filter((inp) => {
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

    const findInputFor = (re) =>
      inputs.find((inp) => resolveLabelTexts(inp).some((txt) => re.test(txt)));

    const setVal = (inp, v) => {
      if (!inp || v === undefined || v === null) return false;
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      if (setter) setter.call(inp, String(v));
      else inp.value = String(v);
      inp.dispatchEvent(new Event('input', { bubbles: true }));
      inp.dispatchEvent(new Event('change', { bubbles: true }));
      inp.dispatchEvent(new Event('blur', { bubbles: true }));
      return true;
    };

    let touched = false;
    if (p3a != null) {
      const pInput = findInputFor(/3e?\s*pilier|pilier\s*3a/i);
      if (setVal(pInput, p3a)) touched = true;
    }
    if (wlth != null) {
      const wInput = findInputFor(/fortune/i);
      if (setVal(wInput, wlth)) touched = true;
    }
    if (extraDed != null) {
      const dInput = findInputFor(/autres?\s*d[ée]ductions?|d[ée]ductions?\s*suppl/i);
      if (setVal(dInput, extraDed)) touched = true;
    }
    if (ageBr != null) {
      const ageSel = document.getElementById('age-bracket-select');
      if (ageSel) {
        const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set;
        if (setter) setter.call(ageSel, String(ageBr));
        else ageSel.value = String(ageBr);
        ageSel.dispatchEvent(new Event('change', { bubbles: true }));
        touched = true;
      }
    }
    return touched;
  }, pilier3a, wealth, ageBracket, extraDeductions);

  await session.waitFor(140);
  return ok;
}

export async function domSelectTab(session, pattern) {
  const ok = await session.evaluate((src, flags) => {
    const re = new RegExp(src, flags);
    const tabs = Array.from(document.querySelectorAll('[role="tab"], button'));
    const match = tabs.find((el) => re.test((el.textContent || '').trim()));
    if (!match) return false;
    match.click();
    return true;
  }, pattern.source, pattern.flags);
  await session.waitFor(150);
  return ok;
}

export async function domSetLivingCostsToggle(session, desired) {
  const ok = await session.evaluate((targetState) => {
    const checkboxes = Array.from(document.querySelectorAll('input[type="checkbox"], [role="switch"]'));
    const target = checkboxes.find((el) => {
      const label = el.closest('label')?.textContent || el.getAttribute('aria-label') || el.parentElement?.textContent || '';
      return /loyer|lamal|ofs|ofsp/i.test(label);
    });
    if (!target) return null;
    const isChecked =
      target.getAttribute('role') === 'switch'
        ? target.getAttribute('aria-checked') === 'true'
        : Boolean(target.checked);
    if (isChecked !== targetState) {
      target.click();
    }
    return true;
  }, desired);
  await session.waitFor(140);
  return ok;
}

export async function domOpenShareModal(session) {
  const ok = await session.evaluate(() => {
    const btns = Array.from(document.querySelectorAll('button'));
    const btn = btns.find((b) =>
      /partager|envoyer\s*mon\s*comparatif|carte\s*png|g[ée]n[ée]rer.*carte/i.test(b.textContent || ''),
    );
    if (!btn) return false;
    btn.click();
    return true;
  });
  await session.waitFor(250);
  return ok;
}
