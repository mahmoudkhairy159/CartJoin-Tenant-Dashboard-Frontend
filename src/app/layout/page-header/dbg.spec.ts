import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, ActivatedRouteSnapshot, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

@Component({ standalone: true, template: '' })
class BlankComponent {}

it('dumps the chain', async () => {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([
        {
          path: 'orders',
          data: { title: 'orders.title', breadcrumb: 'orders.title' },
          children: [
            {
              path: '',
              component: BlankComponent,
              data: { title: 'orders.list.title', breadcrumb: 'orders.title' },
            },
            { path: ':id', component: BlankComponent, data: { title: 'orders.detail.title' } },
          ],
        },
      ]),
    ],
  });
  const harness = await RouterTestingHarness.create();
  await harness.navigateByUrl('/orders/12');
  const route = TestBed.inject(ActivatedRoute);
  let node: ActivatedRouteSnapshot | null = route.root.snapshot;
  const chain: unknown[] = [];
  while (node) {
    chain.push({ url: node.url.map((s) => s.path), data: node.data });
    node = node.firstChild;
  }
  console.log(JSON.stringify(chain, null, 1));
  expect(true).toBe(true);
});
