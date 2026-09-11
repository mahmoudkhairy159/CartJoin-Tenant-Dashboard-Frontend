import { RelatedListTab } from '@shared/utils/related-list';
import { Component, computed, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject } from 'rxjs';

import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { FilterSpec, positiveIntegerQueryValue } from '@shared/utils/list-query';
import { provideTranslateStub } from '../../../../testing/translate.stub';
import {
  DetailTabContentDirective,
  DetailTabDescriptor,
  DetailTabsComponent,
} from './detail-tabs.component';

const TABS: readonly DetailTabDescriptor[] = [
  { id: 'overview', labelKey: 'tabs.overview', icon: 'ri-information-line' },
  {
    id: 'tenantAdmins',
    labelKey: 'tabs.tenantAdmins',
    icon: 'ri-team-line',
    permission: 'tenant-admins.show',
    count: 3,
  },
];

@Component({
  standalone: true,
  imports: [DetailTabsComponent, DetailTabContentDirective],
  template: `
    <app-detail-tabs
      [relatedTabs]="relatedTabs()"
      [tabs]="tabs"
      [filterSpecs]="filterSpecs"
      testId="detail-tabs-test"
    >
      <ng-template appDetailTabContent="overview">
        <div data-testid="overview-body">Overview</div>
      </ng-template>
      <ng-template appDetailTabContent="tenantAdmins">
        <div data-testid="tenant-admins-body">Admins</div>
      </ng-template>
    </app-detail-tabs>
  `,
})
class DetailTabsHostComponent {
  readonly tabs = TABS;
  readonly relatedTabs = signal<readonly RelatedListTab[]>([]);
  readonly filterSpecs: readonly FilterSpec<object>[] = [{ categoryId: positiveIntegerQueryValue }];
}

describe('DetailTabsComponent', () => {
  let fixture: ComponentFixture<DetailTabsHostComponent>;
  let queryParamMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let actorRole: ReturnType<typeof signal<{ permissions: readonly string[] } | null>>;

  beforeEach(async () => {
    queryParamMap$ = new BehaviorSubject(convertToParamMap({ tab: 'tenantAdmins' }));
    actorRole = signal<{ permissions: readonly string[] } | null>(null);

    await TestBed.configureTestingModule({
      imports: [DetailTabsHostComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideTranslateStub(),
        {
          provide: ActivatedRoute,
          useValue: { queryParamMap: queryParamMap$.asObservable() },
        },
        {
          provide: SessionStore,
          useValue: { tenantAdmin: computed(() => (actorRole() ? { role: actorRole() } : null)) },
        },
        {
          provide: PermissionService,
          useValue: {
            has: (role: { permissions: readonly string[] } | null, permission: string) =>
              role?.permissions.includes(permission) ?? false,
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(DetailTabsHostComponent);
  });

  it('loads a related component only after its permitted tab is selected', async () => {
    const load = vi.fn(async () => RelatedStubComponent);
    fixture.componentInstance.relatedTabs.set([
      {
        id: 'related',
        labelKey: 'Related',
        icon: 'ri-list-check',
        permission: 'tenant-admins.show',
        scope: { roleId: 7 },
        filters: {},
        load,
      },
    ]);
    queryParamMap$.next(convertToParamMap({ tab: 'related' }));
    fixture.detectChanges();
    await fixture.whenStable();
    expect(load).not.toHaveBeenCalled();
    expect(tabs().selectedTabId()).toBe('overview');
    actorRole.set({ permissions: ['tenant-admins.show'] });
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(load).toHaveBeenCalledOnce();
    expect(query('[data-testid="related-body"]')).not.toBeNull();
  });

  it('resolves a deep link when its permission arrives asynchronously', () => {
    fixture.detectChanges();
    expect(
      tabs()
        .visibleTabs()
        .map((tab) => tab.id),
    ).toEqual(['overview']);
    expect(tabs().selectedTabId()).toBe('overview');

    actorRole.set({ permissions: ['tenant-admins.show'] });
    fixture.detectChanges();
    fixture.detectChanges();

    expect(
      tabs()
        .visibleTabs()
        .map((tab) => tab.id),
    ).toEqual(['overview', 'tenantAdmins']);
    expect(tabs().selectedTabId()).toBe('tenantAdmins');
    expect(tabs().selectedTabIndex()).toBe(1);
    expect(query('[data-testid="tenant-admins-body"]')).not.toBeNull();
    expect(text()).toContain('3');
  });

  it('writes the stable id and clears generic plus caller filter query params', () => {
    actorRole.set({ permissions: ['tenant-admins.show'] });
    queryParamMap$.next(convertToParamMap({}));
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture.detectChanges();

    tabs().selectTab(1);

    expect(navigate).toHaveBeenCalledWith([], {
      relativeTo: TestBed.inject(ActivatedRoute),
      queryParams: {
        page: null,
        per_page: null,
        search: null,
        sortBy: null,
        sortDirection: null,
        categoryId: null,
        tab: 'tenantAdmins',
      },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  });

  it('falls back to the first visible id for unknown or unauthorized values', () => {
    fixture.detectChanges();
    expect(tabs().selectedTabId()).toBe('overview');

    queryParamMap$.next(convertToParamMap({ tab: 'unknown' }));
    expect(tabs().selectedTabId()).toBe('overview');
  });

  function tabs(): DetailTabsComponent {
    return fixture.debugElement.query(By.directive(DetailTabsComponent)).componentInstance;
  }

  function query(selector: string): HTMLElement | null {
    return fixture.nativeElement.querySelector(selector) as HTMLElement | null;
  }

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }
});

@Component({ template: '<div data-testid="related-body">Related rows</div>' })
class RelatedStubComponent {}
