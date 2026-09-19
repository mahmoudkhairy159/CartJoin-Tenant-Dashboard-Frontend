import { Route, Routes } from '@angular/router';
import { PermissionKey } from '@core/authorization/permission-keys';
import { routes } from '../../app.routes';
import { ENTITY_DESTINATIONS, EntityType } from './entity-destinations';

/**
 * Cross-checks the destination registry against the real route table.
 *
 * `ENTITY_DESTINATIONS` promises two things about every entry: the path
 * resolves to a route that can render a *record*, and the declared permission
 * is the one that route is actually guarded by. Neither is enforced by the
 * type system — the `satisfies` clause only proves the permission key exists
 * somewhere in the generated union.
 *
 * Both have already been wrong in this repo:
 *
 * - `commission-adjustment` pointed at a list-only path with no `:id` child,
 *   so anything linking to it landed on the list rather than the record.
 * - `commission-rule` declared `commission.show` while `/commission-rules` is
 *   guarded by `commission.manage`, so a `show`-only role was shown a link the
 *   route guard then refused.
 *
 * Both are the same failure the whole linking convention exists to prevent: a
 * link that goes nowhere. This walks the routes so the next one fails here
 * rather than in front of an operator.
 */

interface ResolvedRoute {
  /** Full path from the root, no leading slash. */
  path: string;
  /** The nearest `data.permission` at or above this route. */
  permission: PermissionKey | null;
  children: Routes | null;
}

async function childrenOf(route: Route): Promise<Routes | null> {
  if (route.children) {
    return route.children;
  }
  if (!route.loadChildren) {
    return null;
  }
  const loaded = await (route.loadChildren as () => Promise<Routes>)();
  return Array.isArray(loaded) ? loaded : null;
}

/** Flattens the (partly lazy) route tree into absolute paths. */
async function flatten(
  input: Routes,
  prefix = '',
  inherited: PermissionKey | null = null,
): Promise<ResolvedRoute[]> {
  const out: ResolvedRoute[] = [];

  for (const route of input) {
    const segment = route.path ?? '';
    const path = [prefix, segment].filter(Boolean).join('/');
    const permission = (route.data?.['permission'] as PermissionKey | undefined) ?? inherited;
    const children = await childrenOf(route);

    out.push({ path, permission, children });

    if (children) {
      out.push(...(await flatten(children, path, permission)));
    }
  }

  return out;
}

describe('ENTITY_DESTINATIONS', () => {
  let resolved: ResolvedRoute[];

  beforeAll(async () => {
    resolved = await flatten(routes);
  });

  const entries = Object.entries(ENTITY_DESTINATIONS) as [
    EntityType,
    (typeof ENTITY_DESTINATIONS)[EntityType],
  ][];

  it('covers every destination', () => {
    expect(entries.length).toBeGreaterThan(0);
  });

  for (const [type, destination] of entries) {
    describe(type, () => {
      const base = destination.path.join('/').replace(/^\//, '');

      it('resolves to a route that can render one record', () => {
        // A destination is only useful if the path accepts an id segment —
        // otherwise `entityCommands` builds a URL the router cannot match and
        // the operator lands on a list, or on nothing.
        const match = resolved.find((route) => route.path === base);
        expect(match, `no route matches ${base}`).toBeDefined();

        const hasIdChild = resolved.some((route) =>
          /^[^:]*\/:[A-Za-z]+$/.test(route.path.replace(`${base}`, `${base}`)) &&
          route.path.startsWith(`${base}/:`),
        );
        expect(hasIdChild, `${base} has no ':id' child route`).toBe(true);
      });

      it('declares the permission its route is actually guarded by', () => {
        const idRoute = resolved.find((route) => route.path.startsWith(`${base}/:`));
        expect(idRoute, `no id route under ${base}`).toBeDefined();

        // The guard may sit on the record route or be inherited from the
        // feature's parent; `flatten` carries the nearest one down.
        expect(
          idRoute!.permission,
          `${type} declares ${destination.permission} but ${idRoute!.path} is guarded by ${idRoute!.permission}`,
        ).toBe(destination.permission);
      });
    });
  }
});
