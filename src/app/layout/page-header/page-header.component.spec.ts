import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { PageHeaderComponent } from './page-header.component';
import { I18nService } from '@core/i18n/i18n.service';
import { provideTranslateStub } from '../../../testing/translate.stub';

@Component({ standalone: true, template: '' })
class BlankComponent {}

/**
 * The breadcrumb is assembled from the route chain, so its defects are
 * configuration-shaped rather than template-shaped — which is why they survived
 * until the app was opened in a browser in Phase 10.
 */
describe('PageHeaderComponent breadcrumbs', () => {
  const catalogueVersion = signal(0);
  let translations: Record<string, string> = {};
  beforeEach(() => {
    catalogueVersion.set(0);
    translations = {};
  });
  async function renderAt(path: string): Promise<ComponentFixture<PageHeaderComponent>> {
    TestBed.configureTestingModule({
      providers: [
        provideTranslateStub(),
        {
          provide: I18nService,
          useValue: {
            catalogueVersion,
            instant: (key: string) => translations[key] ?? key,
          },
        },
        provideRouter([
          {
            path: 'settlements',
            data: { breadcrumb: 'settlements.title' },
            children: [
              {
                path: '',
                component: BlankComponent,
                data: { breadcrumb: 'settlements.list.title' },
              },
            ],
          },
          {
            path: 'orders',
            data: { title: 'orders.title', breadcrumb: 'orders.title' },
            children: [
              {
                path: '',
                component: BlankComponent,
                data: { title: 'orders.list.title', breadcrumb: 'orders.title' },
              },
              {
                path: 'new',
                component: BlankComponent,
                data: { title: 'orders.form.createTitle', breadcrumb: 'orders.form.createTitle' },
              },
              {
                path: ':id',
                component: BlankComponent,
                // Deliberately no `breadcrumb` of its own, to pin what Angular
                // does with it: parent `data` is merged into the child.
                data: { title: 'orders.detail.title' },
              },
              {
                path: ':id/edit',
                component: BlankComponent,
                data: { title: 'orders.form.editTitle', breadcrumb: 'orders.form.editTitle' },
              },
            ],
          },
        ]),
      ],
    });

    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(path);

    const fixture = TestBed.createComponent(PageHeaderComponent);
    fixture.detectChanges();
    return fixture;
  }

  function labels(fixture: ComponentFixture<PageHeaderComponent>): readonly string[] {
    return fixture.componentInstance.crumbs().map((crumb) => crumb.label);
  }

  /**
   * The defect this spec was written for: a feature's parent route names the
   * feature and its child list route names the screen, and both read "Orders"
   * — so every list screen in the application rendered
   * "Dashboard / Orders / Orders".
   */
  it('collapses a list screen onto its feature crumb', async () => {
    const fixture = await renderAt('/orders');

    expect(labels(fixture)).toEqual(['orders.title']);
  });

  /** The deeper crumb keeps the deeper path, so the link is the useful one. */
  it('keeps the deepest path when it collapses', async () => {
    const fixture = await renderAt('/orders');

    expect(fixture.componentInstance.crumbs()[0]?.path).toBe('/orders');
  });

  it.each(['Settlements', 'التسويات'])(
    'collapses distinct keys displaying %s after the catalogue loads',
    async (label) => {
      const fixture = await renderAt('/settlements');
      expect(labels(fixture)).toEqual(['settlements.title', 'settlements.list.title']);
      translations = { 'settlements.title': label, 'settlements.list.title': label };
      catalogueVersion.update((version) => version + 1);
      fixture.detectChanges();
      expect(labels(fixture)).toEqual(['settlements.list.title']);
      expect(fixture.componentInstance.crumbs()[0]).toEqual({
        label: 'settlements.list.title',
        path: '/settlements',
        active: true,
      });
      expect(fixture.nativeElement.querySelectorAll('.breadcrumb-item')).toHaveLength(2);
    },
  );

  it('keeps a child whose label differs from its parent', async () => {
    const fixture = await renderAt('/orders/new');

    expect(labels(fixture)).toEqual(['orders.title', 'orders.form.createTitle']);
  });

  /**
   * A route without its own `breadcrumb` inherits its parent's, because Angular
   * merges parent `data` into a child — so it collapses rather than repeating.
   * This is why the renderer does not fall back to `title`: the fallback would
   * never be reached for such a route, and pretending otherwise misleads.
   */
  it('collapses a route that declares no breadcrumb of its own', async () => {
    const fixture = await renderAt('/orders/12');

    expect(labels(fixture)).toEqual(['orders.title']);
    expect(fixture.componentInstance.crumbs()[0]?.path).toBe('/orders/12');
  });

  it('shows an editor under its feature', async () => {
    const fixture = await renderAt('/orders/12/edit');

    expect(labels(fixture)).toEqual(['orders.title', 'orders.form.editTitle']);
  });

  it('marks only the deepest crumb active, and titles the page with it', async () => {
    const fixture = await renderAt('/orders/new');
    const crumbs = fixture.componentInstance.crumbs();

    expect(crumbs.map((crumb) => crumb.active)).toEqual([false, true]);
    expect(fixture.componentInstance.title()).toBe('orders.form.createTitle');
  });

  describe('landmarks', () => {
    it('renders the route title as the single page heading', async () => {
      const fixture = await renderAt('/orders/new');
      const host = fixture.nativeElement as HTMLElement;
      const heading = host.querySelector('h1');

      expect(heading).not.toBeNull();
      expect(heading?.textContent?.trim()).toBe('orders.form.createTitle');
      expect(host.querySelectorAll('h1')).toHaveLength(1);
    });

    it('wraps the trail in a labelled nav and marks the current page', async () => {
      const fixture = await renderAt('/orders/new');
      const host = fixture.nativeElement as HTMLElement;
      const nav = host.querySelector('nav');

      expect(nav?.getAttribute('aria-label')).toBe('nav.breadcrumb');
      expect(nav?.querySelector('ol.breadcrumb')).not.toBeNull();

      const current = Array.from(host.querySelectorAll('li.breadcrumb-item')).map((item) =>
        item.getAttribute('aria-current'),
      );
      expect(current).toEqual([null, null, 'page']);
    });
  });
});
