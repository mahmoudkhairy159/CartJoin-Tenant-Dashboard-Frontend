import AR from '../../../../public/i18n/ar.json';
import EN from '../../../../public/i18n/en.json';

type Catalogue = { [key: string]: string | Catalogue };

const en = EN as Catalogue;
const ar = AR as Catalogue;

/** Raw source of every non-spec TypeScript and template file, provided by Vite at build time. */
const sources = import.meta.glob(['/src/**/*.ts', '/src/**/*.html'], {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

function leafKeys(catalogue: Catalogue, prefix = ''): string[] {
  return Object.entries(catalogue).flatMap(([key, value]) =>
    typeof value === 'string' ? [`${prefix}${key}`] : leafKeys(value, `${prefix}${key}.`),
  );
}

function lookup(catalogue: Catalogue, key: string): string | Catalogue | undefined {
  return key
    .split('.')
    .reduce<string | Catalogue | undefined>(
      (node, part) => (node && typeof node !== 'string' ? node[part] : undefined),
      catalogue,
    );
}

/** Drops block and line comments so illustrative snippets are not scanned. */
function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
}

/**
 * The five keys `createCrudRoutes` derives from a feature's namespace.
 *
 * These are built with a template literal at runtime, so the literal-key
 * patterns below cannot see them. A namespace declared here but missing a key
 * would otherwise ship a raw `tenantAdmins.detail.title` into the page title
 * and breadcrumb — which is exactly what happened once.
 */
function crudRouteKeys(namespace: string, hasDetail: boolean): string[] {
  return [
    `${namespace}.title`,
    `${namespace}.list.title`,
    `${namespace}.form.createTitle`,
    `${namespace}.form.editTitle`,
    // The detail loader is optional: a resource whose `show` adds nothing to
    // the list row declares no `:id` route, so it owns no detail title either.
    ...(hasDetail ? [`${namespace}.detail.title`] : []),
  ];
}

/** Keys referenced through the pipe, through `instant()`, or as route data. */
function referencedKeys(): string[] {
  const keyPattern = '[a-z][a-zA-Z0-9]*(?:\\.[a-zA-Z0-9_-]+){1,6}';
  const patterns = [
    new RegExp(`'(${keyPattern})'\\s*\\|\\s*translate`, 'g'),
    new RegExp(`"(${keyPattern})"\\s*\\|\\s*translate`, 'g'),
    new RegExp(`(?:instant|get)\\(\\s*'(${keyPattern})'`, 'g'),
    new RegExp(`(?:instant|get)\\(\\s*"(${keyPattern})"`, 'g'),
    new RegExp(
      `(?:title|breadcrumb|label|placeholder|helperText|emptyMessage|ariaLabel|confirmLabel|cancelLabel|successMessage|errorMessage|message):\\s*'(${keyPattern})'`,
      'g',
    ),
    new RegExp(
      `(?:title|breadcrumb|label|placeholder|helperText|emptyMessage|ariaLabel|confirmLabel|cancelLabel|successMessage|errorMessage|message):\\s*"(${keyPattern})"`,
      'g',
    ),
  ];
  /** `createCrudRoutes({ namespace: 'tenantAdmins', … })`. */
  const namespacePattern = /namespace:\s*'([a-zA-Z][a-zA-Z0-9]*)'/g;

  const found = new Set<string>();
  for (const [path, rawSource] of Object.entries(sources)) {
    if (path.endsWith('.spec.ts')) {
      continue;
    }

    // Comments hold illustrative snippets — `crud-routes.ts` documents itself
    // with a `namespace: 'brands'` example for a feature that does not exist.
    const source = stripComments(rawSource);

    for (const pattern of patterns) {
      for (const match of source.matchAll(pattern)) {
        if (match[1]) {
          found.add(match[1]);
        }
      }
    }

    // A route file that passes a `detail:` loader has a detail page; one that
    // does not, does not. `crud-routes.ts` itself declares the optional field
    // rather than calling the factory, so its own `detail?:` does not count.
    const declaresDetail = /^\s*detail:\s/m.test(source);
    for (const match of source.matchAll(namespacePattern)) {
      if (match[1]) {
        crudRouteKeys(match[1], declaresDetail).forEach((key) => found.add(key));
      }
    }
  }

  return [...found].sort();
}

describe('translation catalogues', () => {
  it('keeps English and Arabic at exact key parity', () => {
    const english = leafKeys(en).sort();
    const arabic = leafKeys(ar).sort();

    expect(arabic.filter((key) => !english.includes(key))).toEqual([]);
    expect(english.filter((key) => !arabic.includes(key))).toEqual([]);
  });

  it('leaves no Arabic value as untranslated English copy', () => {
    const untranslated = leafKeys(ar).filter((key) => {
      const arabic = lookup(ar, key);
      const english = lookup(en, key);
      // An interpolation placeholder is part of the message *format*, not its
      // prose: `"{{name}} ({{size}})"` is correctly identical in both
      // catalogues, and its placeholder names are not English to translate.
      // Only what is left once they are removed counts as copy.
      const prose = typeof arabic === 'string' ? arabic.replace(/{{\s*[^}]*}}/g, '') : '';
      // Language names are deliberately identical across both catalogues.
      return (
        typeof arabic === 'string' &&
        arabic === english &&
        !key.startsWith('appearance.language') &&
        /[A-Za-z]{4,}/.test(prose)
      );
    });

    expect(untranslated).toEqual([]);
  });

  // Regression: `errors.forbidden` is an object (title/message for the 403
  // page). Asking `instant()` for it yields the raw key, so the 403 toast
  // rendered the literal text "errors.forbidden" to the tenant administrator.
  it('resolves every referenced key to a string, never to a nested object', () => {
    const missing: string[] = [];
    const nonLeaf: string[] = [];

    for (const key of referencedKeys()) {
      const value = lookup(en, key);
      if (value === undefined) {
        missing.push(key);
      } else if (typeof value !== 'string') {
        nonLeaf.push(key);
      }
    }

    expect(missing).toEqual([]);
    expect(nonLeaf).toEqual([]);
  });

  it('finds the keys it claims to scan', () => {
    expect(referencedKeys().length).toBeGreaterThan(40);
  });
});
