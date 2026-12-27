#!/usr/bin/env node
/**
 * Emits `src/styles/_remixicon-subset.scss` — the `@font-face`, the shared
 * `[class^="ri-"]` rule, the sizing helpers, and **only the icon classes this
 * application actually references**.
 *
 * The matching WOFF2 contains only the glyphs used here, including mirrored
 * arrows in RTL styles. Only regeneration requires uv and FontTools.
 *
 * Collect literal `ri-*` tokens from the app and the installed dashboard-core
 * templates. Keep icon names literal so a new reference is visible to --check.
 *
 * Usage:
 *   bun run gen:icons
 *   bun run gen:icons:check
 */

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE_CSS = fileURLToPath(import.meta.resolve('remixicon/fonts/remixicon.css'));
const OUTPUT = join(ROOT, 'src', 'styles', '_remixicon-subset.scss');
const FONT = join(dirname(OUTPUT), 'remixicon-subset.woff2');
const SOURCE_FONT = join(dirname(SOURCE_CSS), 'remixicon.ttf');
const APP = join(ROOT, 'src');
const CORE = join(ROOT, 'node_modules', '@cartjoin', 'dashboard-core', 'dist');
const SCAN_EXTENSIONS = ['.ts', '.html', '.scss', '.css', '.js', '.mjs'];

/** Files that describe the subset itself, and so must not seed it. */
const IGNORED = new Set([OUTPUT]);

const checkOnly = process.argv.includes('--check');

const codepoints = new Set();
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
    fail(`${relative(ROOT, OUTPUT)} is out of date. Run: bun run gen:icons`);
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

  for (const file of walk(APP, CORE)) {
    if (IGNORED.has(file) || !SCAN_EXTENSIONS.some((extension) => file.endsWith(extension))) {
      continue;
    }

    const source = readFileSync(file, 'utf8');
    if (file.endsWith('.scss') || file.endsWith('.css')) {
      for (const match of source.matchAll(/content:\s*['"]\\([e-f][a-f0-9]{3})['"]/gi)) {
        codepoints.add(match[1].toLowerCase());
      }
    }
    for (const match of source.matchAll(/\bri-[a-z0-9-]+/g)) {
      icons.add(match[0]);
    }
  }

  return icons;
}

function* walk(...dirs) {
  for (const dir of dirs) {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) yield* walk(path);
      else if (entry.isFile()) yield path;
    }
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

  const preamble = css
    .slice(0, firstIcon)
    .replace(
      /  src: url\([\s\S]*?(?=  font-display:)/,
      "  src: url('./remixicon-subset.woff2') format('woff2');\n",
    )
    .trimEnd();
  const kept = [];
  const seen = new Set();

  for (const match of css.matchAll(
    /^\.(ri-[a-z0-9-]+):before \{ content: "(\\[0-9a-f]+)"; \}$/gm,
  )) {
    const [, name, content] = match;
    if (used.has(name) && !seen.has(name)) {
      seen.add(name);
      codepoints.add(content.slice(1));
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
    fontSignature(),
    preamble,
    '',
    `// ${kept.length} icon classes in use.`,
    ...kept,
    ...(missing.length > 0
      ? [
          '',
          '// The following classes are referenced in the app or dashboard-core but do not exist in',
          '// remixicon.css. They render as an empty glyph — fix the name in source.',
          ...missing.map((icon) => `// MISSING: ${icon}`),
        ]
      : []),
    '',
  ].join('\n');
}

/** `ri-lg`, `ri-fw`, `ri-spin`… are sizing/rotation helpers, not icons. */
function isHelperClass(name) {
  return [
    'ri-lg',
    'ri-xl',
    'ri-xxs',
    'ri-xs',
    'ri-sm',
    'ri-1x',
    'ri-2x',
    'ri-3x',
    'ri-fw',
  ].includes(name);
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

/** Bind the output to the installed font and exact glyph set, without invoking
 * Python during CI or a normal application build. */
function fontSignature() {
  const unicodes = [...codepoints].sort().join(',');
  if (!checkOnly) {
    execFileSync(
      'uv',
      [
        'run',
        '--no-project',
        '--with',
        'fonttools[woff]==4.69.1',
        'pyftsubset',
        SOURCE_FONT,
        '--flavor=woff2',
        '--no-recalc-timestamp',
        '--no-ignore-missing-unicodes',
        '--unicodes=' + unicodes,
        '--output-file=' + FONT,
      ],
      { stdio: 'inherit' },
    );
  }
  const signature = createHash('sha256')
    .update(readFileSync(SOURCE_FONT))
    .update(unicodes)
    .update(readFileSync(FONT))
    .digest('hex');
  return '// Icon font and source glyphs: ' + signature;
}
