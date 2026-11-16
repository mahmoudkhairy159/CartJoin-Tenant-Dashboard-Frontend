import { RelatedListTab } from '@shared/utils/related-list';
import { RelatedListComponent } from '@shared/components/related-list/related-list.component';
import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  Directive,
  TemplateRef,
  computed,
  contentChildren,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatTabsModule } from '@angular/material/tabs';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { PermissionKey } from '@core/authorization/permission-keys';
import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { FilterSpec } from '@shared/utils/list-query';
import { createListQueryResetPatch } from '@shared/utils/list-query-reset';

export interface DetailTabDescriptor {
  id: string;
  labelKey: string;
  icon: string;
  permission?: PermissionKey;
  count?: number | null;
}

export interface DetailTabGroup {
  id: string;
  labelKey: string;
  tabIds: readonly string[];
}

/** Associates one projected lazy template with a stable tab id. */
@Directive({
  selector: 'ng-template[appDetailTabContent]',
  standalone: true,
})
export class DetailTabContentDirective {
  readonly id = input.required<string>({ alias: 'appDetailTabContent' });
  readonly template = inject(TemplateRef<unknown>);
}

/**
 * Data-driven Tagus tab card with permission filtering and stable-id URL
 * state. The requested id is resolved as a computed over visible tabs so a
 * cold-start deep link updates when the asynchronous session restore lands.
 */
@Component({
  selector: 'app-detail-tabs',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgTemplateOutlet, MatTabsModule, TranslatePipe, RelatedListComponent],
  template: `
    <section class="mb-25 app-detail-tabs">
      @if (effectiveGroups().length) {
        <mat-tab-group
          class="app-detail-tabs__groups"
          [class.app-detail-tabs--single]="visibleTabs().length < 2"
          mat-stretch-tabs="false"
          mat-align-tabs="start"
          [attr.data-testid]="testId()"
          [selectedIndex]="selectedGroupIndex()"
          (selectedIndexChange)="selectGroup($event)"
        >
          @for (group of visibleGroups(); track group.id) {
            <mat-tab [label]="group.labelKey | translate">
              <ng-template matTabContent>
                @if (group.tabs.length > 1 || group.id !== 'overview') {
                  <nav
                    mat-tab-nav-bar
                    [tabPanel]="groupPanel"
                    class="app-detail-tabs__subnav"
                    [attr.aria-label]="group.labelKey | translate"
                    mat-stretch-tabs="false"
                  >
                    @for (tab of group.tabs; track tab.id) {
                      <a
                        mat-tab-link
                        tabindex="0"
                        [active]="tab.id === selectedTabId()"
                        (click)="selectId(tab.id)"
                        (keydown.enter)="selectId(tab.id)"
                        (keydown.space)="$event.preventDefault(); selectId(tab.id)"
                      >
                        {{ tab.labelKey | translate }}
                        @if (tab.count !== null && tab.count !== undefined) {
                          <span class="app-detail-tabs__count">{{ tab.count }}</span>
                        }
                      </a>
                    }
                  </nav>
                  <select
                    class="app-detail-tabs__mobile-select"
                    [attr.aria-label]="group.labelKey | translate"
                    [value]="selectedTabId()"
                    (change)="selectId($any($event.target).value)"
                  >
                    @for (tab of group.tabs; track tab.id) {
                      <option [value]="tab.id">{{ tab.labelKey | translate }}</option>
                    }
                  </select>
                }
                <mat-tab-nav-panel #groupPanel>
                  @for (tab of group.tabs; track tab.id) {
                    @if (tab.id === selectedTabId()) {
                      @if (templateFor(tab.id); as template) {
                        <ng-container [ngTemplateOutlet]="template" />
                      } @else if (relatedFor(tab.id); as related) {
                        <app-related-list [tab]="related" />
                      }
                    }
                  }
                </mat-tab-nav-panel>
              </ng-template>
            </mat-tab>
          }
        </mat-tab-group>
      } @else {
        <mat-tab-group
          [class.app-detail-tabs--single]="visibleTabs().length < 2"
          mat-stretch-tabs="false"
          mat-align-tabs="start"
          [attr.data-testid]="testId()"
          [selectedIndex]="selectedTabIndex()"
          (selectedIndexChange)="selectTab($event)"
        >
          @for (tab of visibleTabs(); track tab.id) {
            <mat-tab>
              <ng-template mat-tab-label>
                <i [class]="tab.icon + ' app-detail-tabs__icon'" aria-hidden="true"></i>
                {{ tab.labelKey | translate }}
                @if (tab.count !== null && tab.count !== undefined) {
                  <span class="app-detail-tabs__count">{{ tab.count }}</span>
                }
              </ng-template>

              <ng-template matTabContent>
                @if (templateFor(tab.id); as template) {
                  <ng-container [ngTemplateOutlet]="template" />
                } @else if (relatedFor(tab.id); as related) {
                  <app-related-list [tab]="related" />
                }
              </ng-template>
            </mat-tab>
          }
        </mat-tab-group>
      }
    </section>
  `,
})
export class DetailTabsComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly tabParam = signal<string | null>(null);
  private readonly contentTemplates = contentChildren(DetailTabContentDirective);

  readonly tabs = input.required<readonly DetailTabDescriptor[]>();
  /** Opt in for dense relationship catalogues; stable URL ids never change. */
  readonly groups = input<readonly DetailTabGroup[]>([]);
  readonly effectiveGroups = computed<readonly DetailTabGroup[]>(() =>
    this.groups().length
      ? this.groups()
      : this.allTabs().length > 6
        ? [
            { id: 'overview', labelKey: 'relationships.overview', tabIds: ['overview'] },
            {
              id: 'activity',
              labelKey: 'relationships.groups.activity',
              tabIds: [
                'orders',
                'payments',
                'refunds',
                'returns',
                'shipments',
                'invoices',
                'history',
                'activity',
                'audit-logs',
              ],
            },
            {
              id: 'catalogue',
              labelKey: 'relationships.groups.catalogue',
              tabIds: [
                'products',
                'variants',
                'categories',
                'brands',
                'prices',
                'price-lists',
                'inventory',
                'reviews',
                'questions',
              ],
            },
          ]
        : [],
  );
  readonly relatedTabs = input<readonly RelatedListTab[]>([]);
  readonly allTabs = computed<readonly DetailTabDescriptor[]>(() => [
    ...this.tabs(),
    ...this.relatedTabs().filter((tab) => !this.tabs().some((existing) => existing.id === tab.id)),
  ]);
  readonly filterSpecs = input<readonly FilterSpec<object>[]>([]);
  readonly testId = input<string | null>(null);

  readonly visibleTabs = computed(() =>
    this.allTabs().filter(
      (tab) =>
        !tab.permission || this.permissions.has(this.session.tenantAdmin()?.role, tab.permission),
    ),
  );

  readonly selectedTabId = computed(() => {
    const visible = this.visibleTabs();
    const fallback = visible[0]?.id ?? null;
    const requested = this.allTabs().find((tab) => tab.id === this.tabParam())?.id ?? fallback;
    return visible.some((tab) => tab.id === requested) ? requested : fallback;
  });

  readonly selectedTabIndex = computed(() => {
    const index = this.visibleTabs().findIndex((tab) => tab.id === this.selectedTabId());
    return Math.max(index, 0);
  });

  readonly visibleGroups = computed(() => {
    const tabs = this.visibleTabs();
    const groups = this.effectiveGroups()
      .map((group) => ({
        ...group,
        tabs: tabs.filter((tab) => group.tabIds.includes(tab.id)),
      }))
      .filter((group) => group.tabs.length > 0);
    // Future tabs remain reachable even before their group is configured.
    const other = tabs.filter((tab) => !groups.some((group) => group.tabIds.includes(tab.id)));
    return other.length
      ? [
          ...groups,
          {
            id: 'other',
            labelKey: 'relationships.groups.other',
            tabIds: other.map((tab) => tab.id),
            tabs: other,
          },
        ]
      : groups;
  });
  readonly selectedGroupIndex = computed(() =>
    Math.max(
      0,
      this.visibleGroups().findIndex((group) =>
        group.tabs.some((tab) => tab.id === this.selectedTabId()),
      ),
    ),
  );

  selectGroup(index: number): void {
    if (index === this.selectedGroupIndex()) return;
    const tab = this.visibleGroups()[index]?.tabs[0];
    if (tab) this.selectId(tab.id);
  }

  selectId(id: string): void {
    const index = this.visibleTabs().findIndex((tab) => tab.id === id);
    if (index >= 0) this.selectTab(index);
  }

  constructor() {
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      this.tabParam.set(params.get('tab'));
    });
  }

  selectTab(index: number): void {
    const visible = this.visibleTabs();
    const tab = visible[index] ?? visible[0];
    if (!tab || tab.id === this.selectedTabId()) {
      return;
    }

    const defaultTabId = visible[0]?.id ?? null;
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        ...createListQueryResetPatch(
          ...this.filterSpecs(),
          ...this.relatedTabs().map((tab) => tab.filters),
        ),
        tab: tab.id === defaultTabId ? null : tab.id,
      },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  relatedFor(id: string): RelatedListTab | null {
    return this.relatedTabs().find((tab) => tab.id === id) ?? null;
  }

  templateFor(id: string): TemplateRef<unknown> | null {
    return this.contentTemplates().find((content) => content.id() === id)?.template ?? null;
  }
}
