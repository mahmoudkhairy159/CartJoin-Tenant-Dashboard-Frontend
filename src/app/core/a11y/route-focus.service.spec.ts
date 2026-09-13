import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { MAIN_CONTENT_ID, RouteFocusService } from './route-focus.service';

@Component({ standalone: true, template: '' })
class BlankComponent {}

describe('RouteFocusService', () => {
  let router: Router;
  let service: RouteFocusService;
  let main: HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'dashboard', component: BlankComponent },
          { path: 'orders', component: BlankComponent },
        ]),
      ],
    });
    router = TestBed.inject(Router);
    service = TestBed.inject(RouteFocusService);

    main = document.createElement('main');
    main.id = MAIN_CONTENT_ID;
    main.tabIndex = -1;
    document.body.appendChild(main);
    document.title = 'Dashboard · CartJoin';

    service.start();
  });

  afterEach(() => {
    main.remove();
  });

  it('leaves focus alone on the very first navigation', async () => {
    await router.navigateByUrl('/dashboard');

    expect(document.activeElement).not.toBe(main);
    expect(service.announcement()).toBe('');
  });

  it('focuses the main landmark and announces the title on a route change', async () => {
    await router.navigateByUrl('/dashboard');
    document.title = 'Orders · CartJoin';

    await router.navigateByUrl('/orders');

    expect(document.activeElement).toBe(main);
    expect(service.announcement()).toBe('Orders · CartJoin');
  });

  it('does not steal focus when only the query string changes', async () => {
    await router.navigateByUrl('/orders');
    const filter = document.createElement('input');
    document.body.appendChild(filter);
    filter.focus();

    await router.navigateByUrl('/orders?search=abc&page=2');

    expect(document.activeElement).toBe(filter);
    expect(service.announcement()).toBe('');
    filter.remove();
  });

  it('starts only once', async () => {
    service.start();
    await router.navigateByUrl('/dashboard');
    await router.navigateByUrl('/orders');

    expect(document.activeElement).toBe(main);
  });
});
