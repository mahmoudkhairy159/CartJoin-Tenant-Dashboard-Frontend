#!/usr/bin/env node
/**
 * Deep-merges the per-feature i18n fragments produced during a parallel
 * feature build into `public/i18n/{en,ar}.json`.
 *
 * Why a script instead of hand-editing: the catalogues are 6k-line CRLF files,
 * and `JSON.stringify(o, null, 2)` alone rewrites every line (see the repo's
 * i18n mechanics note). This merges key-by-key, writes back as CRLF with a
 * trailing newline, and refuses to finish if it would introduce a key that is
 * present in one locale but not the other, or an Arabic value byte-identical
 * to its English twin — the two failures `core/i18n/catalogue.spec.ts` enforces.
 *
 * Usage:
 *   node scripts/merge-i18n-fragments.mjs            # merge every fragment
 *   node scripts/merge-i18n-fragments.mjs --check    # report, write nothing
 *
 * A fragment is `admin-dashboard-frontend-documentation/.i18n-fragments/<name>.json`
 * shaped `{ "en": { …namespace tree… }, "ar": { …same tree… } }`.
 */

import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const fragmentsDir = join(root, 'admin-dashboard-frontend-documentation', '.i18n-fragments');
const catalogues = {
  en: join(root, 'public', 'i18n', 'en.json'),
  ar: join(root, 'public', 'i18n', 'ar.json'),
};

const checkOnly = process.argv.includes('--check');

// Absent by design between parallel builds: the fragments are a transient
// hand-off, deleted once merged. Nothing to do is success, not failure.
if (!existsSync(fragmentsDir)) {
  console.log(`No fragments directory at ${fragmentsDir} — nothing to merge.`);
  process.exit(0);
}

const isObject = (value) =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Merges `source` into `target` in place, recording every leaf path it adds or changes. */
function deepMerge(target, source, path, added) {
  for (const [key, value] of Object.entries(source)) {
    const here = path ? `${path}.${key}` : key;

    if (isObject(value)) {
      if (!isObject(target[key])) {
        target[key] = {};
      }
      deepMerge(target[key], value, here, added);
      continue;
    }

    if (target[key] !== value) {
      added.push(here);
    }
    target[key] = value;
  }
}

/**
 * Mirrors `core/i18n/catalogue.spec.ts`'s "no untranslated Arabic" rule
 * exactly, rather than a stricter approximation of it: an identical pair only
 * fails when it holds a run of four or more Latin letters, and the deliberate
 * `appearance.language*` pair is exempt. Short shared tokens ("-", "USD",
 * "YYYY-MM-DD") are legitimately the same in both catalogues.
 */
function isUntranslated(path, english, arabic) {
  return (
    typeof arabic === 'string' &&
    arabic === english &&
    !path.startsWith('appearance.language') &&
    /[A-Za-z]{4,}/.test(arabic)
  );
}

function leafPaths(tree, path = '', out = new Map()) {
  for (const [key, value] of Object.entries(tree)) {
    const here = path ? `${path}.${key}` : key;
    if (isObject(value)) {
      leafPaths(value, here, out);
    } else {
      out.set(here, value);
    }
  }
  return out;
}

const fragmentFiles = readdirSync(fragmentsDir).filter((name) => name.endsWith('.json')).sort();

if (fragmentFiles.length === 0) {
  console.log('No fragments to merge.');
  process.exit(0);
}

const trees = {
  en: JSON.parse(readFileSync(catalogues.en, 'utf8')),
  ar: JSON.parse(readFileSync(catalogues.ar, 'utf8')),
};

const touched = { en: [], ar: [] };
const problems = [];

for (const name of fragmentFiles) {
  const fragment = JSON.parse(readFileSync(join(fragmentsDir, name), 'utf8'));

  for (const locale of ['en', 'ar']) {
    if (!isObject(fragment[locale])) {
      problems.push(`${name}: missing a "${locale}" root object`);
      continue;
    }
  }

  if (!isObject(fragment.en) || !isObject(fragment.ar)) {
    continue;
  }

  const enLeaves = leafPaths(fragment.en);
  const arLeaves = leafPaths(fragment.ar);

  for (const path of enLeaves.keys()) {
    if (!arLeaves.has(path)) {
      problems.push(`${name}: "${path}" exists in en but not ar`);
    }
  }
  for (const path of arLeaves.keys()) {
    if (!enLeaves.has(path)) {
      problems.push(`${name}: "${path}" exists in ar but not en`);
    }
  }
  for (const [path, value] of enLeaves) {
    if (isUntranslated(path, value, arLeaves.get(path))) {
      problems.push(`${name}: "${path}" has an Arabic value identical to English ("${value}")`);
    }
  }

  deepMerge(trees.en, fragment.en, '', touched.en);
  deepMerge(trees.ar, fragment.ar, '', touched.ar);
}

// Catalogue-wide parity, so a fragment cannot half-land on top of existing copy.
const allEn = leafPaths(trees.en);
const allAr = leafPaths(trees.ar);
for (const path of allEn.keys()) {
  if (!allAr.has(path)) {
    problems.push(`catalogue: "${path}" exists in en but not ar`);
  }
}
for (const path of allAr.keys()) {
  if (!allEn.has(path)) {
    problems.push(`catalogue: "${path}" exists in ar but not en`);
  }
}

console.log(
  `Fragments: ${fragmentFiles.join(', ')}\n` +
    `Keys added/changed — en: ${touched.en.length}, ar: ${touched.ar.length}`,
);

if (problems.length > 0) {
  console.error(`\n${problems.length} problem(s):`);
  problems.forEach((problem) => console.error(`  - ${problem}`));
  process.exit(1);
}

if (checkOnly) {
  console.log('\n--check: nothing written.');
  process.exit(0);
}

for (const locale of ['en', 'ar']) {
  // CRLF + trailing newline keeps the diff to the keys actually added.
  const serialized = `${JSON.stringify(trees[locale], null, 2)}\n`.replace(/\n/g, '\r\n');
  writeFileSync(catalogues[locale], serialized, 'utf8');
}

console.log('\nMerged into public/i18n/{en,ar}.json.');
