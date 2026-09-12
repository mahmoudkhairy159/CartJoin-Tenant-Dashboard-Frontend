#!/usr/bin/env node
/**
 * Emits `src/styles/_remixicon-subset.scss` — the `@font-face`, the shared
 * `[class^="ri-"]` rule, the sizing helpers, and **only the icon classes this
 * application actually references**.
 *
 * Why: `remixicon/fonts/remixicon.css` declares ~3,200 icon classes and weighs
 * 156 kB of the 509 kB initial stylesheet. This dashboard uses ~170 of them, so
 * ~150 kB of the CSS every operator downloads is rules for icons that never
 * appear. The font file itself is unchanged — it is fetched on demand and is
 * not part of the initial bundle — so this is purely about the rules.
 *
 * How the icon list is found: every `ri-*` token in `src/**`. That is exhaustive
 * because nothing in this codebase composes an icon name at runtime — there is
 * no `'ri-' + kind` anywhere, by convention, and `--check` fails the build if an
 * icon appears in source but not in the generated file, which is what keeps the
 * convention honest.
 *
 * Usage:
 *   bun scripts/generate-icon-subset.mjs
 *   bun scripts/generate-icon-subset.mjs --check
 */

import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE_CSS = join(ROOT, 'node_modules', 'remixicon', 'fonts', 'remixicon.css');
const OUTPUT = join(ROOT, 'src', 'styles', '_remixicon-subset.scss');
const SCAN_DIR = join(ROOT, 'src');
const SCAN_EXTENSIONS = ['.ts', '.html', '.scss', '.css'];

/** Files that describe the subset itself, and so must not seed it. */
const IGNORED = new Set([OUTPUT]);

const checkOnly = process.argv.includes('--check');

const used = collectUsedIcons();
const generated = buildSubset(used);

if (checkOnly) {
  let current = '';
  try {
    current = readFileSync(OUTPUT, 'utf8');
  } catch {
    fail(`${relative(ROOT, OUTPUT)} is missing. Run: bun run gen:icons`);
  }

  if (normalise(current) !== normalise(generated)) {
    fail(
      `${relative(ROOT, OUTPUT)} is out of date — an icon was added or removed in src/.\n` +
        'Run: bun run gen:icons',
    );
  }

  console.log(`[32mok[0m     ${used.size} icon classes match the sources.`);
  process.exit(0);
}

writeFileSync(OUTPUT, generated, 'utf8');
console.log(
  `Wrote ${relative(ROOT, OUTPUT)} with ${used.size} icon classes ` +
    `(remixicon.css declares ${countDeclaredIcons()}).`,
);

// ---------------------------------------------------------------------------

function collectUsedIcons() {
  const icons = new Set();

  for (const file of walk(SCAN_DIR)) {
    if (IGNORED.has(file) || !SCAN_EXTENSIONS.some((extension) => file.endsWith(extension))) {
      continue;
    }

    const source = readFileSync(file, 'utf8');
    for (const match of source.matchAll(/\bri-[a-z0-9-]+/g)) {
      icons.add(match[0]);
    }
  }

  return icons;
}

function* walk(dir) {
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) {
      yield* walk(path);
      continue;
    }
    yield path;
  }
}

/**
 * Keeps the vendor preamble verbatim — the `@font-face`, the shared class rule
 * and the `ri-lg`/`ri-fw`/rotation helpers — then appends one `:before` rule
 * per used icon, in the vendor's own order so a diff stays readable.
 */
function buildSubset(used) {
  const css = readFileSync(SOURCE_CSS, 'utf8');
  const preambleEnd = css.indexOf('.ri-lg');
  if (preambleEnd < 0) {
    fail('Could not find the shared rules in remixicon.css — the vendor file changed shape.');
  }

  const firstIcon = css.search(/^\.ri-[a-z0-9-]+:before/m);
  if (firstIcon < 0) {
    fail('Could not find any icon rule in remixicon.css — the vendor file changed shape.');
  }

  // The vendor `url()`s are relative to `node_modules/remixicon/fonts/`. This
  // file lives in `src/styles/`, and the esbuild builder resolves `url()`
  // against the containing stylesheet — so each one is rewritten to reach the
  // package from here. The font binaries themselves are untouched.
  const preamble = css
    .slice(0, firstIcon)
    .replace(/url\((['"]?)remixicon/g, "url($1../../node_modules/remixicon/fonts/remixicon")
    .trimEnd();
  const kept = [];
  const seen = new Set();

  for (const match of css.matchAll(/^\.(ri-[a-z0-9-]+):before \{ content: "(\\[0-9a-f]+)"; \}$/gm)) {
    const [, name, content] = match;
    if (used.has(name) && !seen.has(name)) {
      seen.add(name);
      kept.push(`.${name}:before { content: "${content}"; }`);
    }
  }

  const missing = [...used].filter((icon) => !seen.has(icon) && !isHelperClass(icon)).sort();

  return [
    '// ---------------------------------------------------------------------------',
    '// GENERATED FILE — DO NOT EDIT.',
    '// Subset of remixicon/fonts/remixicon.css, holding only the icons this app',
    '// references. Regenerate with:',
    '//   bun run gen:icons',
    '// ---------------------------------------------------------------------------',
    preamble,
    '',
    `// ${kept.length} icon classes in use.`,
    ...kept,
    ...(missing.length > 0
      ? [
          '',
          '// The following classes are referenced in src/ but do not exist in',
          '// remixicon.css. They render as an empty glyph — fix the name in source.',
          ...missing.map((icon) => `// MISSING: ${icon}`),
        ]
      : []),
    '',
  ].join('\n');
}

/** `ri-lg`, `ri-fw`, `ri-spin`… are sizing/rotation helpers, not icons. */
function isHelperClass(name) {
  return ['ri-lg', 'ri-xl', 'ri-xxs', 'ri-xs', 'ri-sm', 'ri-1x', 'ri-2x', 'ri-3x', 'ri-fw'].includes(
    name,
  );
}

function countDeclaredIcons() {
  const css = readFileSync(SOURCE_CSS, 'utf8');
  return [...css.matchAll(/^\.ri-[a-z0-9-]+:before/gm)].length;
}

function normalise(text) {
  return text.replace(/\r\n/g, '\n').trimEnd();
}

function fail(message) {
  console.error(`[31mfail[0m   ${message}`);
  process.exit(1);
}
