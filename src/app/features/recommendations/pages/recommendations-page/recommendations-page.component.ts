import { RowActionComponent } from '@shared/components/row-action/row-action.component';
import { BidiTranslateComponent } from '@shared/components/bidi-translate/bidi-translate.component';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, Subscription, of, switchMap } from 'rxjs';
import {
  FormControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { MatSelectModule } from '@angular/material/select';
import { TranslatePipe } from '@ngx-translate/core';

import { SessionStore } from '@core/auth/session.store';
import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PermissionService } from '@core/authorization/permission.service';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { Paginated } from '@core/models/paginated.model';
import { ToastService } from '@core/notifications/toast.service';
import {
  RecommendationExclusionScope,
  RecommendationExclusionScopeValues,
} from '@domain/enums/recommendation-exclusion-scope';
import {
  RecommendationPlacement,
  RecommendationPlacementValues,
} from '@domain/enums/recommendation-placement';
import { RecommendationRail, RecommendationRailValues } from '@domain/enums/recommendation-rail';
import {
  RecommendationExclusion,
  RecommendationMetricRow,
  RecommendationPin,
  clickThroughRate,
  totalMetrics,
} from '@domain/models/recommendation.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import { DataTableComponent } from '@shared/components/data-table/data-table.component';
import {
  DetailTabContentDirective,
  DetailTabsComponent,
} from '@shared/components/detail-tabs/detail-tabs.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import {
  EntitySelectComponent,
  EntitySelectSource,
} from '@shared/components/entity-select/entity-select.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { PageStatus } from '@shared/utils/page-status';
import { ProductsApiService } from '../../../products/services/products-api.service';
import { RecommendationsApiService } from '../../services/recommendations-api.service';
import { RECOMMENDATION_PERMISSIONS } from '../../recommendations.permissions';
import {
  RECOMMENDATION_WINDOWS,
  exclusionColumns,
  metricColumns,
  pinColumns,
  placementLabels,
  railLabels,
  scopeLabels,
} from '../recommendation-views';

/**
 * Recommendation curation: what to keep out of the rails, what to force into
 * them, and how they performed.
 */
@Component({
  selector: 'app-recommendations-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RowActionComponent,
    BidiTranslateComponent,
    ReactiveFormsModule,
    TranslatePipe,
    MatSelectModule,
    ActionButtonComponent,
    AlertComponent,
    DataTableCellDirective,
    DataTableComponent,
    DetailTabContentDirective,
    DetailTabsComponent,
    EmptyStateComponent,
    EntitySelectComponent,
    ErrorStateComponent,
    HasPermissionDirective,
    EntityCardComponent,
    LoadingBlockComponent,
  ],
  templateUrl: './recommendations-page.component.html',
  styleUrl: './recommendations-page.component.scss',
})
export class RecommendationsPageComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(RecommendationsApiService);
  private readonly productsApi = inject(ProductsApiService);
  private readonly i18n = inject(I18nService);
  private readonly toast = inject(ToastService);
  private readonly permissionService = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly destroyRef = inject(DestroyRef);
  private readonly confirm = createConfirmAction();

  readonly permissions = RECOMMENDATION_PERMISSIONS;
  readonly scopes = RecommendationExclusionScopeValues;
  readonly placements = RecommendationPlacementValues;
  readonly rails = RecommendationRailValues;
  readonly windows = RECOMMENDATION_WINDOWS;

  readonly exclusionStatus = signal<PageStatus>('loading');
  readonly exclusionError = signal('errors.generic');
  readonly exclusionPage = signal<Paginated<RecommendationExclusion> | null>(null);
  private exclusionRequest?: Subscription;
  readonly excluding = signal(false);
  readonly excludeError = signal<string | null>(null);

  readonly pinBusy = signal(false);
  readonly pinError = signal<string | null>(null);
  readonly pinPage = signal<Paginated<RecommendationPin> | null>(null);
  readonly pinListStatus = signal<PageStatus>('loading');
  readonly pinListError = signal('errors.generic');
  private pinRequest?: Subscription;

  readonly performanceStatus = signal<PageStatus>('loading');
  readonly performanceError = signal('errors.generic');
  readonly metrics = signal<readonly RecommendationMetricRow[]>([]);
  readonly railFilter = new FormControl<RecommendationRail | null>(null);
  readonly windowFilter = new FormControl<number>(30, { nonNullable: true });

  readonly exclusionColumnDefs = translatedComputed(() => exclusionColumns(this.i18n));
  readonly metricColumnDefs = translatedComputed(() => metricColumns(this.i18n));
  readonly pinColumnDefs = translatedComputed(() => pinColumns(this.i18n));
  readonly scopeLabelMap = translatedComputed(() => scopeLabels(this.i18n));
  readonly placementLabelMap = translatedComputed(() => placementLabels(this.i18n));
  readonly railLabelMap = translatedComputed(() => railLabels(this.i18n));
  readonly dash = translatedComputed(() => this.i18n.instant('recommendations.emptyValue'));

  readonly tabs = computed(() => [
    {
      id: 'exclusions',
      labelKey: 'recommendations.exclusions.title',
      icon: 'ri-eye-off-line',
      count: this.exclusionPage()?.pagination.total ?? 0,
    },
    {
      id: 'pins',
      labelKey: 'recommendations.pins.title',
      icon: 'ri-pushpin-line',
      count: this.pinPage()?.pagination.total ?? 0,
    },
    {
      id: 'performance',
      labelKey: 'recommendations.performance.title',
      icon: 'ri-line-chart-line',
    },
  ]);

  readonly totals = computed(() => totalMetrics(this.metrics()));

  readonly totalCtr = computed(() => {
    const { impressions, clicks } = this.totals();
    return clickThroughRate({ rail: null, day: '', impressions, clicks });
  });

  readonly productSource: EntitySelectSource = this.productsApi.pickerSource;

  readonly excludeForm = this.fb.group({
    product_id: this.fb.control<number | null>(null, Validators.required),
    scope: this.fb.control<RecommendationExclusionScope>(RecommendationExclusionScope.ALL),
  });

  readonly pinForm = this.fb.group({
    product_id: this.fb.control<number | null>(null, Validators.required),
    related_product_id: this.fb.control<number | null>(null, Validators.required),
    placement: this.fb.control<RecommendationPlacement | null>(null),
    sort_order: this.fb.control<number | null>(null, Validators.min(0)),
  });

  constructor() {
    if (this.canRead()) {
      this.loadExclusions();
      this.loadPins();
      this.loadPerformance();
    }
  }

  private canRead(): boolean {
    return this.permissionService.has(this.session.tenantAdmin()?.role, this.permissions.show);
  }

  // ------------------------------------------------------------------
  // Exclusions
  // ------------------------------------------------------------------

  retryExclusions(): void {
    this.loadExclusions();
  }

  addExclusion(): void {
    if (this.excluding()) {
      return;
    }

    this.excludeForm.markAllAsTouched();
    if (this.excludeForm.invalid) {
      this.excludeError.set('recommendations.exclusions.errors.productRequired');
      return;
    }

    this.excludeError.set(null);
    this.excluding.set(true);

    const raw = this.excludeForm.getRawValue();
    this.api
      .createExclusion(
        { product_id: raw.product_id as number, scope: raw.scope },
        formWriteOptions(),
      )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.excluding.set(false);
          this.excludeForm.reset({
            product_id: null,
            scope: RecommendationExclusionScope.ALL,
          });
          this.toast.success('recommendations.exclusions.added');
          this.loadExclusions();
        },
        error: (error: ApiError) => {
          this.excluding.set(false);
          this.excludeError.set(error.message || 'errors.generic');
        },
      });
  }

  /** The composite key, not the row's id — that is what the route takes. */
  confirmRemoveExclusion(exclusion: RecommendationExclusion): void {
    if (exclusion.scope === null) {
      return;
    }

    this.confirm.run(
      {
        title: 'recommendations.exclusions.remove.title',
        body: 'recommendations.exclusions.remove.prompt',
        bodyParams: { product: `#${exclusion.product_id}` },
        confirmLabel: 'recommendations.exclusions.actions.remove',
        destructive: true,
      },
      () =>
        this.api.destroyExclusion({
          product_id: exclusion.product_id,
          scope: exclusion.scope as RecommendationExclusionScope,
        }),
      {
        success: 'recommendations.exclusions.remove.success',
        onSuccess: () => this.loadExclusions(),
      },
    );
  }

  loadExclusions(page = this.exclusionPage()?.pagination.current_page ?? 1,
    perPage = this.exclusionPage()?.pagination.per_page ?? 15): void {
    this.exclusionRequest?.unsubscribe();
    this.exclusionStatus.set('loading');
    this.exclusionRequest = this.api
      .listExclusions(page, perPage)
      .pipe(
        switchMap((result) => page > result.pagination.last_page
          ? this.api.listExclusions(result.pagination.last_page, perPage)
          : of(result)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (result) => {
          this.exclusionPage.set(result);
          this.exclusionStatus.set('ready');
        },
        error: (error: ApiError) => {
          this.exclusionError.set(error.message || 'errors.generic');
          this.exclusionStatus.set('error');
        },
      });
  }

  // ------------------------------------------------------------------
  // Pins
  // ------------------------------------------------------------------

  loadPins(
    page = this.pinPage()?.pagination.current_page ?? 1,
    perPage = this.pinPage()?.pagination.per_page ?? 15,
  ): void {
    this.pinRequest?.unsubscribe();
    this.pinListStatus.set('loading');
    this.pinRequest = this.api.listPins(page, perPage).pipe(
      switchMap((result) => page > result.pagination.last_page
        ? this.api.listPins(result.pagination.last_page, perPage)
        : of(result)),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: (result) => {
        this.pinPage.set(result);
        this.pinListStatus.set('ready');
      },
      error: (error: ApiError) => {
        this.pinListError.set(error.message || 'errors.generic');
        this.pinListStatus.set('error');
      },
    });
  }

  confirmRemovePin(row: RecommendationPin): void {
    this.confirm.run(
      {
        title: 'recommendations.pins.actions.unpin',
        body: 'recommendations.pins.removePrompt',
        confirmLabel: 'recommendations.pins.actions.unpin',
        destructive: true,
      },
      () => this.api.destroyPin({
        product_id: row.product_id,
        related_product_id: row.related_product_id,
        placement: row.placement,
      }),
      {
        success: 'recommendations.pins.removed',
        onSuccess: () => this.loadPins(),
      },
    );
  }

  addPin(): void {
    this.submitPin('create');
  }

  removePin(): void {
    this.submitPin('destroy');
  }

  /**
   * Both pin routes take the same composite key, so one method drives both —
   * only the verb and the success message differ.
   */
  private submitPin(action: 'create' | 'destroy'): void {
    if (this.pinBusy()) {
      return;
    }

    this.pinForm.markAllAsTouched();
    if (this.pinForm.invalid) {
      this.pinError.set('recommendations.pins.errors.bothRequired');
      return;
    }

    const raw = this.pinForm.getRawValue();
    // `different:product_id` server-side; saying so here avoids the round trip.
    if (raw.product_id === raw.related_product_id) {
      this.pinError.set('recommendations.pins.errors.sameProduct');
      return;
    }

    this.pinError.set(null);
    this.pinBusy.set(true);

    const key = {
      product_id: raw.product_id as number,
      related_product_id: raw.related_product_id as number,
      placement: raw.placement,
    };

    // Annotated, because a union of two differently-typed observables is not
    // pipeable — the create answers with the pin, the delete with a message.
    const request: Observable<unknown> =
      action === 'create'
        ? this.api.createPin({ ...key, sort_order: raw.sort_order }, formWriteOptions())
        : this.api.destroyPin(key, formWriteOptions());

    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.pinBusy.set(false);
        this.toast.success(
          action === 'create' ? 'recommendations.pins.added' : 'recommendations.pins.removed',
        );
        this.loadPins();
      },
      error: (error: ApiError) => {
        this.pinBusy.set(false);
        this.pinError.set(error.message || 'errors.generic');
      },
    });
  }

  // ------------------------------------------------------------------
  // Performance
  // ------------------------------------------------------------------

  applyPerformanceFilters(): void {
    this.loadPerformance();
  }

  retryPerformance(): void {
    this.loadPerformance();
  }

  ctrText(row: RecommendationMetricRow): string {
    const rate = clickThroughRate(row);
    return rate === null ? this.dash() : `${rate}%`;
  }

  railText(rail: RecommendationRail | null): string {
    return rail === null ? this.dash() : (this.railLabelMap()[rail] ?? String(rail));
  }

  private loadPerformance(): void {
    this.performanceStatus.set('loading');
    this.api
      .performance({
        rail: this.railFilter.value ?? undefined,
        days: this.windowFilter.value,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (report) => {
          this.metrics.set(report?.rows ?? []);
          this.performanceStatus.set('ready');
        },
        error: (error: ApiError) => {
          this.performanceError.set(error.message || 'errors.generic');
          this.performanceStatus.set('error');
        },
      });
  }
}
