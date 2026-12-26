#!/usr/bin/env node
/**
 * generate-backend-types.mjs
 *
 * Generates TypeScript from the Laravel backend so the frontend never
 * hand-transcribes enum values or permission keys.
 *
 *   Modules/<Mod>/App/Enums/*.php       -> src/app/domain/enums/*.ts
 *   Modules/<Mod>/config/tenant_acl.php -> src/app/core/authorization/permission-keys.ts
 *
 * Only the TENANT-surface ACL (`tenant_acl.php`) is read. `acl.php` (platform
 * admin) and `vendor_acl.php` belong to guards this dashboard does not target.
 *
 * Usage:
 *   bun scripts/generate-backend-types.mjs [--check] [--backend <path>]
 *
 * Backend root resolution, first hit wins:
 *   1. --backend <path>
 *   2. $BACKEND_REPO_PATH
 *   3. ../CartJoin-Backend   (sibling checkout — the default)
 *   4. ./CartJoin-Backend    (in-repo checkout, for CI)
 *   5. The same locations under the legacy Laravel-Multitenancy-Ecommerce-Single-DB name.
 *
 *   --check           Verify committed output matches the backend; exit 1 on drift.
 *                     Writes nothing. Use this in CI.
 *   --permissions-only  Generate or check the tenant permission catalog only.
 *
 * Dependency-free: reads files only. No PHP runtime, no npm packages, no shell.
 */

import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync, rmSync } from 'node:fs';
import { join, resolve, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

// ---------------------------------------------------------------------------
// args
// ---------------------------------------------------------------------------

const argv = process.argv.slice(2);
const CHECK = argv.includes('--check');
const PERMISSIONS_ONLY = argv.includes('--permissions-only');
const BACKEND_DIR_NAMES = ['CartJoin-Backend', 'Laravel-Multitenancy-Ecommerce-Single-DB'];

/**
 * Resolves the backend checkout. Unlike the admin dashboard (which embeds the
 * backend in-repo) this application reads its sibling by default, so the two
 * dashboards and the API share one working copy.
 */
function resolveBackend() {
  const flagIndex = argv.indexOf('--backend');
  const candidates = [];
  if (flagIndex !== -1 && argv[flagIndex + 1]) candidates.push(resolve(argv[flagIndex + 1]));
  if (process.env['BACKEND_REPO_PATH']) candidates.push(resolve(process.env['BACKEND_REPO_PATH']));
  for (const name of BACKEND_DIR_NAMES) {
    candidates.push(resolve(ROOT, '..', name), join(ROOT, name));
  }

  for (const candidate of candidates) {
    if (existsSync(join(candidate, 'Modules'))) return candidate;
  }

  console.error(
    '\x1b[31merror\x1b[0m  Backend not found. Looked in:\n' +
      candidates.map((c) => `         ${c}`).join('\n') +
      '\n\n       Pass --backend <path> or set BACKEND_REPO_PATH.',
  );
  process.exit(1);
  return '';
}

/** Short commit of the backend checkout, read from .git without spawning git. */
function backendCommit(root) {
  try {
    const head = readFileSync(join(root, '.git', 'HEAD'), 'utf8').trim();
    if (!head.startsWith('ref: ')) return head.slice(0, 8);

    const ref = head.slice(5).trim();
    const direct = join(root, '.git', ref);
    if (existsSync(direct)) return readFileSync(direct, 'utf8').trim().slice(0, 8);

    const packed = join(root, '.git', 'packed-refs');
    if (existsSync(packed)) {
      for (const line of readFileSync(packed, 'utf8').split('\n')) {
        const [sha, name] = line.trim().split(' ');
        if (name === ref) return sha.slice(0, 8);
      }
    }
    return 'unknown';
  } catch {
    return 'unknown';
  }
}

const BACKEND = resolveBackend();
const BACKEND_COMMIT = backendCommit(BACKEND);

const MODULES_DIR = join(BACKEND, 'Modules');
const ENUM_OUT = join(ROOT, 'src', 'app', 'domain', 'enums');
const PERM_OUT = join(ROOT, 'src', 'app', 'core', 'authorization', 'permission-keys.ts');

const BANNER = `// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit ${BACKEND_COMMIT}. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
`;

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------

function fail(msg) {
  console.error(`\x1b[31merror\x1b[0m  ${msg}`);
  process.exit(1);
}

function listModules() {
  return readdirSync(MODULES_DIR, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort();
}

/** snake/kebab/dot -> PascalCase */
function pascal(s) {
  return s
    .split(/[^a-zA-Z0-9]+/)
    .filter(Boolean)
    .map((p) => p[0].toUpperCase() + p.slice(1))
    .join('');
}

/** SCREAMING_SNAKE -> "Title Case", used as a fallback display label. */
function humanize(name) {
  return name
    .toLowerCase()
    .split('_')
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join(' ');
}

// ---------------------------------------------------------------------------
// PHP enum parsing
// ---------------------------------------------------------------------------

const ENUM_DECL = /^\s*enum\s+([A-Za-z_]\w*)\s*:\s*(int|string)\b/m;
const ENUM_CASE = /^[ \t]*case\s+([A-Za-z_]\w*)\s*=\s*(?:'([^']*)'|"([^"]*)"|(-?\d+))\s*;/gm;

/**
 * Parses a backed PHP enum. Returns null for non-backed (pure) enums and for
 * files that do not declare an enum at all.
 *
 * Handles `enum Name: int`, `enum Name: string`, and `enum Name: int implements X`.
 */
function parseEnum(source, filePath) {
  const decl = source.match(ENUM_DECL);
  if (!decl) return null;

  const [, name, backing] = decl;

  // Scan only the enum body so a `case` inside a match() in label() cannot leak in.
  const bodyStart = source.indexOf('{', decl.index);
  if (bodyStart === -1) return null;
  const body = source.slice(bodyStart);

  const cases = [...body.matchAll(ENUM_CASE)].map(([, caseName, single, dbl, num]) => {
    const raw = single ?? dbl ?? num;
    return { name: caseName, value: backing === 'int' ? Number(raw) : raw };
  });

  if (cases.length === 0) {
    console.warn(`\x1b[33mwarn\x1b[0m   ${basename(filePath)}: backed enum with no cases — skipped`);
    return null;
  }

  return { name, backing, cases };
}

function collectEnums(modules) {
  const found = [];
  for (const mod of modules) {
    const dir = join(MODULES_DIR, mod, 'App', 'Enums');
    if (!existsSync(dir)) continue;
    for (const file of readdirSync(dir).filter((f) => f.endsWith('.php')).sort()) {
      const path = join(dir, file);
      const parsed = parseEnum(readFileSync(path, 'utf8'), path);
      if (parsed) found.push({ ...parsed, module: mod, file });
    }
  }
  return found;
}

/**
 * Resolves the exported TS symbol for each enum.
 *
 * Names collide across modules — `Order\PaymentStatus` and `Payment\PaymentStatus`
 * both exist. A flat namespace would silently clobber one, so any name claimed by
 * more than one module is prefixed with its module name.
 */
function resolveSymbols(enums) {
  const byName = new Map();
  for (const e of enums) {
    if (!byName.has(e.name)) byName.set(e.name, []);
    byName.get(e.name).push(e);
  }

  const collisions = [];
  for (const e of enums) {
    if (byName.get(e.name).length > 1) {
      e.symbol = `${pascal(e.module)}${e.name}`;
      if (!collisions.includes(e.name)) collisions.push(e.name);
    } else {
      e.symbol = e.name;
    }
  }
  return collisions;
}

/** PascalCase -> kebab-case file name. */
function fileNameFor(e) {
  return e.symbol
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1-$2')
    .toLowerCase();
}

function emitEnum(e) {
  const lit = (v) => (e.backing === 'int' ? String(v) : `'${String(v).replace(/'/g, "\\'")}'`);
  const S = e.symbol;

  const members = e.cases.map((c) => `  ${c.name}: ${lit(c.value)},`).join('\n');
  const labels = e.cases.map((c) => `  [${S}.${c.name}]: '${humanize(c.name)}',`).join('\n');

  return `${BANNER}// Source: Modules/${e.module}/App/Enums/${e.file}  (backed by ${e.backing})

export const ${S} = {
${members}
} as const;

export type ${S} = (typeof ${S})[keyof typeof ${S}];

export const ${S}Values: readonly ${S}[] = Object.values(${S});

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const ${S}Labels: Record<${S}, string> = {
${labels}
};

export function is${S}(value: unknown): value is ${S} {
  return (${S}Values as readonly unknown[]).includes(value);
}
`;
}

function emitEnumIndex(enums) {
  const lines = enums
    .slice()
    .sort((a, b) => a.symbol.localeCompare(b.symbol))
    .map((e) => `export * from './${fileNameFor(e)}';`)
    .join('\n');
  return `${BANNER}
${lines}
`;
}

// ---------------------------------------------------------------------------
// ACL permission-key parsing
// ---------------------------------------------------------------------------

/**
 * Permission keys the tenant routes enforce via `tenantPermission:` but that no
 * `tenant_acl.php` declares — a backend gap. They are emitted so route data and
 * nav config can reference them, and exported separately so the role editor can
 * exclude them from the assignable matrix (nothing can grant an uncatalogued
 * key to a CUSTOM role).
 *
 * Remove an entry as soon as the backend catalogues it; `--check` fails when a
 * listed key turns up in a tenant_acl.php, which is the signal to delete it.
 *
 * currencies.show  — Modules/Currency/config/ has acl.php but no tenant_acl.php,
 *                    while Modules/Currency/routes/tenant-api.php gates every
 *                    route on `tenantPermission:currencies.show`.
 */
const ENFORCED_UNCATALOGUED = ['currencies.show'];

/** Shape A — `['key' => 'orders.show', 'name' => '…']`. The common case. */
const ACL_KEY_LITERAL = /'key'\s*=>\s*'([^']+)'/g;

/**
 * Shape B — a concatenated key inside an `array_map` over an action list:
 *
 *   'permissions' => array_map(
 *     fn (string $action) => ['key' => 'gift-cards.'.$action, 'name' => …],
 *     ['show', 'create', 'cancel'],
 *   )
 *
 * Captures the literal prefix and the trailing string-array literal, then
 * expands the cross product. Used by Modules/GiftCard/config/tenant_acl.php.
 */
const ACL_KEY_ARRAY_MAP =
  /array_map\(\s*fn\s*\([^)]*\)\s*=>\s*\[[^\]]*?'key'\s*=>\s*'([^']*)'\s*\.\s*\$\w+[^\]]*\]\s*,\s*\[([^\]]*)\]\s*,?\s*\)/g;

/**
 * Shape C — the key IS the array key, with no `'key' =>` entry at all:
 *
 *   'storefront' => [
 *     'storefront.settings.manage' => ['name' => '…', 'description' => '…'],
 *   ]
 *
 * Only applied to files with zero shape-A matches, so a normal catalogue's
 * group names (`'orders' => [...]`) are never mistaken for keys. A key must
 * contain a dot, which group names do not.
 */
const ACL_KEY_AS_ARRAY_KEY = /'([a-z0-9_-]+(?:\.[a-z0-9_-]+)+)'\s*=>\s*\[/g;

/** Extracts permission keys from one module's `tenant_acl.php`. */
function parseAcl(source, path) {
  const keys = [...source.matchAll(ACL_KEY_LITERAL)].map((m) => m[1]);

  // Shape B: the literal scan above already captured the bare prefix
  // (`'gift-cards.'`), so record each expanded prefix and drop it afterwards.
  const expandedPrefixes = new Set();
  for (const match of source.matchAll(ACL_KEY_ARRAY_MAP)) {
    const prefix = match[1];
    expandedPrefixes.add(prefix);
    const actions = [...match[2].matchAll(/'([^']+)'/g)].map((m) => m[1]);
    for (const action of actions) keys.push(prefix + action);
  }

  const expanded = keys.filter((k) => !k.endsWith('.'));
  const dangling = keys.filter((k) => k.endsWith('.') && !expandedPrefixes.has(k));
  if (dangling.length) {
    fail(
      `Unexpanded concatenated permission key(s) in ${path}:\n` +
        dangling.map((k) => `         '${k}' . $var`).join('\n') +
        '\n\n       Teach parseAcl() this ACL shape before regenerating.',
    );
  }

  if (expanded.length === 0) {
    return [...source.matchAll(ACL_KEY_AS_ARRAY_KEY)].map((m) => m[1]);
  }
  return expanded;
}

function collectPermissionKeys(modules) {
  const byModule = new Map();
  for (const mod of modules) {
    const path = join(MODULES_DIR, mod, 'config', 'tenant_acl.php');
    if (!existsSync(path)) continue;
    const keys = parseAcl(readFileSync(path, 'utf8'), path);
    if (keys.length) byModule.set(mod, keys);
  }

  const catalogued = new Set([...byModule.values()].flat());
  const nowCatalogued = ENFORCED_UNCATALOGUED.filter((k) => catalogued.has(k));
  if (nowCatalogued.length) {
    fail(
      `Key(s) in ENFORCED_UNCATALOGUED are now declared in a tenant_acl.php:\n` +
        nowCatalogued.map((k) => `         ${k}`).join('\n') +
        '\n\n       Remove them from ENFORCED_UNCATALOGUED in this script.',
    );
  }

  return byModule;
}

function emitPermissionKeys(byModule) {
  const all = [...byModule.values()].flat();
  const catalogued = [...new Set(all)].sort();
  const duplicates = all.length - catalogued.length;
  const unique = [...new Set([...catalogued, ...ENFORCED_UNCATALOGUED])].sort();

  const groups = [...byModule.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([mod, keys]) => {
      const body = [...new Set(keys)]
        .sort()
        .map((k) => `  | '${k}'`)
        .join('\n');
      return `  // ${mod}\n${body}`;
    })
    .join('\n');

  const uncataloguedBlock = ENFORCED_UNCATALOGUED.length
    ? `\n  // enforced by tenantPermission: middleware but absent from every tenant_acl.php\n` +
      [...ENFORCED_UNCATALOGUED].sort().map((k) => `  | '${k}'`).join('\n')
    : '';

  return `${BANNER}// ${catalogued.length} permission keys from ${byModule.size} module tenant_acl.php files${
    ENFORCED_UNCATALOGUED.length
      ? `,\n// plus ${ENFORCED_UNCATALOGUED.length} enforced-but-uncatalogued key(s).`
      : '.'
  }
// Tenant surface only — acl.php (platform admin) / vendor_acl.php are out of scope.
${duplicates > 0 ? `// (${duplicates} duplicate declarations collapsed.)\n` : ''}
/**
 * Every permission key the tenant-admin guard can hold.
 *
 * Keys are opaque strings. Do NOT parse them — the shape is not uniformly
 * \`resource.action\`: some are multi-segment (\`catalog.products.publish\`,
 * \`inventory.locations.show\`, \`loyalty.program.activate\`) and some resources
 * are snake_case (\`user_groups.show\`, \`orders.update_status\`).
 */
export type PermissionKey =
${groups}${uncataloguedBlock};

export const PERMISSION_KEYS: readonly PermissionKey[] = [
${unique.map((k) => `  '${k}',`).join('\n')}
] as const;

/**
 * Keys the backend enforces but never lists in \`GET /permissions\`.
 *
 * A CUSTOM role can therefore never be granted one, so the role editor must
 * exclude them from its matrix. Route guards and nav entries may still use
 * them: an ALL role passes, a CUSTOM role is denied — which matches the server.
 */
export const UNCATALOGUED_PERMISSION_KEYS: readonly PermissionKey[] = [
${[...ENFORCED_UNCATALOGUED].sort().map((k) => `  '${k}',`).join('\n')}
] as const;

export function isPermissionKey(value: unknown): value is PermissionKey {
  return (PERMISSION_KEYS as readonly unknown[]).includes(value);
}
`;
}

// ---------------------------------------------------------------------------
// write / check
// ---------------------------------------------------------------------------

const pending = [];
const stage = (path, contents) => pending.push({ path, contents });
const rel = (p) => p.replace(ROOT + '\\', '').replace(ROOT + '/', '');

// Keep the revision that produced each file until its contents actually change.
// An unrelated backend commit must not invalidate every generated enum.
function comparableSource(path) {
  return readFileSync(path, 'utf8').replace(
    /^(\/\/ Source: Laravel backend \(Modules\/\*\*\) at commit )[a-f0-9]{8}(?=\. Regenerate with:$)/m,
    (_, prefix) => prefix + BACKEND_COMMIT,
  );
}

function flush() {
  const changed = pending.filter(
    ({ path, contents }) => !existsSync(path) || comparableSource(path) !== contents,
  );
  const expected = new Set(pending.map(({ path }) => path));
  const obsolete =
    !PERMISSIONS_ONLY && existsSync(ENUM_OUT)
      ? readdirSync(ENUM_OUT, { withFileTypes: true })
          .filter((entry) => entry.isFile() && entry.name.endsWith('.ts'))
          .map((entry) => join(ENUM_OUT, entry.name))
          .filter((path) => !expected.has(path) && comparableSource(path).startsWith(BANNER))
      : [];

  if (CHECK) {
    const drifted = [...changed, ...obsolete.map((path) => ({ path }))];
    if (drifted.length) {
      console.error(
        `\x1b[31mdrift\x1b[0m  ${drifted.length} generated file(s) are out of date:\n` +
          drifted.map((d) => `         ${rel(d.path)}`).join('\n') +
          `\n\n       Run: bun run gen:types`,
      );
      process.exit(1);
    }
    console.log(`\x1b[32mok\x1b[0m     ${pending.length} generated files match the backend.`);
    return;
  }

  // Remove only obsolete generated files. Preserve hand-written and unchanged files.
  for (const path of obsolete) rmSync(path);
  for (const { path, contents } of changed) {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, contents, 'utf8');
  }
}

// ---------------------------------------------------------------------------
// main
// ---------------------------------------------------------------------------

const modules = listModules();

const enums = PERMISSIONS_ONLY ? [] : collectEnums(modules);
if (!PERMISSIONS_ONLY && enums.length === 0) fail(`No backed enums found under ${MODULES_DIR}.`);

const collisions = resolveSymbols(enums);
if (!PERMISSIONS_ONLY) {
  for (const e of enums) stage(join(ENUM_OUT, `${fileNameFor(e)}.ts`), emitEnum(e));
  stage(join(ENUM_OUT, 'index.ts'), emitEnumIndex(enums));
}

const permsByModule = collectPermissionKeys(modules);
if (permsByModule.size === 0) fail('No tenant_acl.php files found.');
stage(PERM_OUT, emitPermissionKeys(permsByModule));

flush();

if (!CHECK) {
  const intCount = enums.filter((e) => e.backing === 'int').length;
  const strCount = enums.filter((e) => e.backing === 'string').length;
  const keyCount = new Set([...permsByModule.values()].flat()).size;

  console.log(`\x1b[32mgenerated\x1b[0m`);
  console.log(`  backend      ${BACKEND}`);
  if (!PERMISSIONS_ONLY) console.log(`  enums        ${enums.length}  (${intCount} int-backed, ${strCount} string-backed)`);
  console.log(`  permissions  ${keyCount} keys from ${permsByModule.size} modules`);
  if (collisions.length) {
    console.log(`  collisions   ${collisions.join(', ')} — emitted with module prefixes`);
  }
}
