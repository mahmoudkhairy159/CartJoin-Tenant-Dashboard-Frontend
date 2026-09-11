import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { Router, provideRouter } from '@angular/router';

import { PermissionKey } from '@core/authorization/permission-keys';
import { inventoryRoutes } from './inventory.routes';
import { INVENTORY_PERMISSIONS } from './inventory.permissions';
import { signInWith } from '../../../testing/session.stub';
import { provideTranslateStub } from '../../../testing/translate.stub';

/**
 * The four inventory sections carry four separate permission keys, so
 * `/inventory` cannot simply redirect to one of them: a role holding only
 * `inventory.movements.show` would be sent somewhere it cannot go and land on
 * not-found. These cases pin that behaviour.
 */
describe('inventoryRoutes', () => {
  let router: Router;

  function setUp(permissions: readonly PermissionKey[]): void {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'inventory', children: inventoryRoutes },
          { path: 'forbidden', children: [] },
          { path: '**', children: [] },
        ]),
        provideNoopAnimations(),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTranslateStub(),
      ],
    });
    router = TestBed.inject(Router);
    signInWith(permissions);
  }

  async function landOnInventory(): Promise<string> {
    await router.navigateByUrl('/inventory');
    return router.url;
  }

  it('sends a role that can see balances to the balances list', async () => {
    setUp([INVENTORY_PERMISSIONS.balances.show, INVENTORY_PERMISSIONS.movements.show]);

    expect(await landOnInventory()).toBe('/inventory/balances');
  });

  /** The case a plain redirect would break. */
  it('sends a movements-only role to movements, not to not-found', async () => {
    setUp([INVENTORY_PERMISSIONS.movements.show]);

    expect(await landOnInventory()).toBe('/inventory/movements');
  });

  it('sends a locations-only role to locations', async () => {
    setUp([INVENTORY_PERMISSIONS.locations.show]);

    expect(await landOnInventory()).toBe('/inventory/locations');
  });

  it('does not resolve a section the role cannot open', async () => {
    setUp([INVENTORY_PERMISSIONS.movements.show]);

    await router.navigateByUrl('/inventory/locations');

    expect(router.url).not.toBe('/inventory/locations');
  });

  /** No update route exists for an adjustment, so no edit route should either. */
  it('declares no edit route for an adjustment', () => {
    const adjustments = inventoryRoutes.find((route) => route.path === 'adjustments');
    const paths = (adjustments?.children ?? []).map((child) => child.path);

    expect(paths).toContain('new');
    expect(paths).toContain(':id');
    expect(paths).not.toContain(':id/edit');
  });

  /** `new` must be matched before `:id`, or it parses as an adjustment id. */
  it('matches "new" before the detail route', () => {
    const adjustments = inventoryRoutes.find((route) => route.path === 'adjustments');
    const paths = (adjustments?.children ?? []).map((child) => child.path);

    expect(paths.indexOf('new')).toBeLessThan(paths.indexOf(':id'));
  });
});
