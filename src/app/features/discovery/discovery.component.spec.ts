import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of, Subject } from 'rxjs';
import { I18nService } from '@core/i18n/i18n.service';
import { DiscoveryApiService, PublicationCatalog } from './discovery-api.service';
import { DiscoveryComponent } from './discovery.component';

describe('Discovery offer selection intent', () => {
  it('clears an earlier choice when searching again and ignores an older search response', async () => {
    const results: Subject<PublicationCatalog>[] = [];
    const api = {
      workspace: vi.fn(() =>
        of({ store: null, offers: [], pagination: { current_page: 1, last_page: 1, total: 1, per_page: 20, from: 1, to: 1 } }),
      ),
      catalog: vi.fn(() => {
        const response = new Subject<PublicationCatalog>();
        results.push(response);
        return response;
      }),
    };
    await TestBed.configureTestingModule({
      providers: [
        { provide: I18nService, useValue: { language: signal('en') } },
        { provide: DiscoveryApiService, useValue: api },
      ],
    })
      .overrideComponent(DiscoveryComponent, { set: { template: '', imports: [] } })
      .compileComponents();
    const component = TestBed.createComponent(DiscoveryComponent).componentInstance;
    component.product = 17;
    component.search = 'new choice';
    component.find();
    expect(component.product).toBeNull();
    expect(component.catalog()).toBeNull();
    results[1]!.next({
      items: [{ id: 29, name: { en: 'Current match' } }],
      pagination: { current_page: 1, last_page: 1, total: 1, per_page: 20, from: 1, to: 1 },
    });
    results[0]!.next({
      items: [{ id: 17, name: { en: 'Former match' } }],
      pagination: { current_page: 1, last_page: 1, total: 1, per_page: 20, from: 1, to: 1 },
    });
    expect(component.catalog()?.items.map((row) => row.id)).toEqual([29]);
    expect(component.product).toBeNull();
  });
});
