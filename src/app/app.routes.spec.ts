import { Route } from '@angular/router';

import { authGuard } from '@core/guards/auth.guard';
import { routes } from './app.routes';

/**
 * A denied permission or a mistyped URL used to leave the shell: `forbidden`
 * and the wildcard were top-level routes, so the reader lost the sidebar and
 * header along with the page. Both now live inside the authenticated shell;
 * a top-level wildcard remains for the anonymous case, which `authGuard`
 * turns into a login redirect before it is ever reached.
 */
describe('app routes', () => {
  const shell = routes.find(
    (route) => route.path === '' && route.canMatch?.includes(authGuard),
  ) as Route;
  const children = shell.children ?? [];

  it('renders forbidden inside the authenticated shell with title and breadcrumb', () => {
    const forbidden = children.find((route) => route.path === 'forbidden');

    expect(forbidden?.loadComponent).toBeTypeOf('function');
    expect(forbidden?.data).toEqual({
      title: 'errors.forbidden.title',
      breadcrumb: 'errors.forbidden.title',
    });
    expect(routes.some((route) => route.path === 'forbidden')).toBe(false);
  });

  it('renders not-found inside the authenticated shell, as the last child', () => {
    const wildcard = children.at(-1);

    expect(wildcard?.path).toBe('**');
    expect(wildcard?.loadComponent).toBeTypeOf('function');
    expect(wildcard?.data).toEqual({
      title: 'errors.notFound.title',
      breadcrumb: 'errors.notFound.title',
    });
  });

  it('keeps a full-viewport top-level wildcard as the last route', () => {
    const last = routes.at(-1);

    expect(last?.path).toBe('**');
    expect(last?.data?.['fullscreen']).toBe(true);
    expect(routes.filter((route) => route.path === '**')).toHaveLength(1);
  });
});
