import { RowActionComponent } from '@shared/components/row-action/row-action.component';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  LOCALE_ID,
  OnInit,
  Signal,
  afterNextRender,
  computed,
  inject,
  linkedSignal,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatDividerModule } from '@angular/material/divider';
import { MatMenuModule } from '@angular/material/menu';
import { MatSelectModule } from '@angular/material/select';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { finalize } from 'rxjs';

import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { SeoRedirectType, SeoRedirectTypeValues } from '@domain/enums/seo-redirect-type';
import {
  SEO_PATH_MAX_LENGTH,
  SeoRedirect,
  SeoRedirectBulkAction,
  isSelfRedirect,
} from '@domain/models/seo.model';
import { PRODUCT_PERMISSIONS } from '@features/products/products.permissions';
import { ProductsApiService } from '@features/products/services/products-api.service';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import {
  DataTableColumn,
  DataTableComponent,
} from '@shared/components/data-table/data-table.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { EntitySelectComponent } from '@shared/components/entity-select/entity-select.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import {
  FilterBarComponent,
  FilterBarQuery,
  FilterDefinition,
} from '@shared/components/filter-bar/filter-bar.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { PathCellComponent } from '@shared/components/path-cell/path-cell.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { fieldError } from '@shared/forms/form-errors';
import { focusFirstInvalidControl } from '@shared/forms/focus-first-invalid';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { ListPageController } from '@shared/utils/list-page';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import {
  SEO_PAGE_SIZE_OPTIONS,
  SEO_REDIRECT_FILTER_SPEC,
  SeoRedirectFilters,
} from '../../models/seo-filters.model';
import { SeoApiService } from '../../services/seo-api.service';
import { SEO_PERMISSIONS } from '../../seo.permissions';
import { SeoRedirectToolsComponent } from './seo-redirect-tools.component';

/**
 * The redirect fields, named exactly as `StoreSeoRedirectRequest` and
 * `UpdateSeoRedirectRequest` validate them — so a 422 keyed by one of these
 * reaches the control it belongs to.
 */
type SeoRedirectField = 'from_path' | 'to_path' | 'target_product_id' | 'type' | 'is_active';
type RedirectDestination = 'path' | 'product';

/**
 * URL redirects, edited in place.
 *
 * **One key covers reading and writing.** `seo.redirects.manage` is applied to
 * the whole controller, so a role that can see this list can also change it —
 * there is nothing here to gate a second time.
 *
 * **The server collapses chains and refuses loops on every write**, so a
 * rejected save is a domain refusal with its own message rather than a
 * field-level slip. The one loop the client can see first is a redirect to
 * itself, which it refuses without a round trip.
 *
 * `hit_count` is read-only: it is how often the redirect actually fired, which
 * is the number that says whether it is still earning its place.
 */
@Component({
  selector: 'app-seo-redirect-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RowActionComponent,
    ReactiveFormsModule,
    TranslatePipe,
    MatButtonModule,
    MatCheckboxModule,
    MatDividerModule,
    MatMenuModule,
    MatSelectModule,
    ActionButtonComponent,
    AlertComponent,
    DataTableCellDirective,
    DataTableComponent,
    EmptyStateComponent,
    EntityCardComponent,
    EntityLinkComponent,
    EntitySelectComponent,
    ErrorStateComponent,
    FilterBarComponent,
    LoadingBlockComponent,
    PathCellComponent,
    SeoRedirectToolsComponent,
    StatusChipComponent,
  ],
  templateUrl: './seo-redirect-list.component.html',
  styleUrl: './seo-redirect-list.component.scss',
})
export class SeoRedirectListComponent implements OnInit {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(SeoApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
  private readonly permission = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly locale = inject(LOCALE_ID);
  private readonly toast = inject(ToastService);
  private readonly confirm = createConfirmAction();
  private readonly submitState = createAsyncFormSubmit();
  private readonly injector = inject(Injector);
  private readonly editorHost = viewChild<ElementRef<HTMLElement>>('editorHost');

  readonly permissions = SEO_PERMISSIONS;
  readonly pageSizeOptions = SEO_PAGE_SIZE_OPTIONS;
  readonly redirectTypes = SeoRedirectTypeValues;
  readonly pathMaxLength = SEO_PATH_MAX_LENGTH;
  readonly productSource = inject(ProductsApiService).pickerSource;
  readonly canPickProduct = computed(() =>
    this.permission.hasAny(this.session.tenantAdmin()?.role ?? null, PRODUCT_PERMISSIONS.show),
  );
  readonly destination = signal<RedirectDestination>('path');
  readonly busy = this.submitState.busy;
  readonly formError = this.submitState.formError;
  readonly bulkBusy = signal(false);
  readonly selected = linkedSignal<ReadonlySet<number>>(() => {
    this.page();
    return new Set();
  });

  private list!: ListPageController<SeoRedirect, SeoRedirectFilters>;

  get status() {
    return this.list.status;
  }
  get page() {
    return this.list.page;
  }
  get errorMessage(): Signal<string> {
    return this.list.errorMessage;
  }
  get isFiltered() {
    return this.list.isFiltered;
  }
  get filterQuery(): Signal<FilterBarQuery> {
    return this.list.filterQuery;
  }

  /** The redirect being edited, or `'new'` while creating one. */
  readonly editing = signal<SeoRedirect | 'new' | null>(null);

  readonly typeLabels = translatedComputed<Record<string | number, string>>(() =>
    Object.fromEntries(
      SeoRedirectTypeValues.map((value) => [
        value,
        this.i18n.instant(`seo.redirectTypes.${value}`),
      ]),
    ),
  );

  readonly statusLabels = translatedComputed<Record<string | number, string>>(() => ({
    0: this.i18n.instant('status.inactive'),
    1: this.i18n.instant('status.active'),
  }));

  readonly columns = translatedComputed<readonly DataTableColumn<SeoRedirect>[]>(() => {
    const dash = this.i18n.instant('seo.emptyValue');

    return [
      { key: 'id', header: this.i18n.instant('table.columns.id'), align: 'end' },
      { key: 'select', header: this.i18n.instant('seo.redirects.bulk.select') },
      { key: 'from_path', header: this.i18n.instant('seo.redirects.columns.from') },
      { key: 'to_path', header: this.i18n.instant('seo.redirects.columns.to') },
      { key: 'type', header: this.i18n.instant('seo.redirects.columns.type') },
      {
        // How often it fired: the number that says whether it still earns its place.
        key: 'hit_count',
        header: this.i18n.instant('seo.redirects.columns.hits'),
        cell: (row) => row.hit_count ?? dash,
        align: 'end',
      },
      { key: 'is_active', header: this.i18n.instant('seo.redirects.columns.status') },
      {
        key: 'created_at',
        header: this.i18n.instant('seo.redirects.columns.createdAt'),
        cell: (row) => formatBackendUtcDateTime(row.created_at, this.locale, 'medium', dash),
      },
      { key: 'actions', header: this.i18n.instant('table.columns.actions'), align: 'end' },
    ];
  });

  readonly filterDefinitions = translatedComputed<readonly FilterDefinition[]>(() => [
    {
      key: 'type',
      label: this.i18n.instant('seo.redirects.filters.type'),
      options: SeoRedirectTypeValues.map((value) => ({
        label: this.i18n.instant(`seo.redirectTypes.${value}`),
        value,
      })),
    },
    {
      key: 'isActive',
      label: this.i18n.instant('seo.redirects.filters.status'),
      options: [
        { label: this.i18n.instant('status.active'), value: 1 },
        { label: this.i18n.instant('status.inactive'), value: 0 },
      ],
    },
  ]);

  readonly form = this.fb.group({
    from_path: ['', [Validators.required, Validators.maxLength(SEO_PATH_MAX_LENGTH)]],
    to_path: ['', [Validators.required, Validators.maxLength(SEO_PATH_MAX_LENGTH)]],
    target_product_id: this.fb.control<number | null>({ value: null, disabled: true }, [
      Validators.required,
      Validators.min(1),
      Validators.pattern(/^\d+$/u),
    ]),
    type: this.fb.control<SeoRedirectType>(SeoRedirectType.MOVED_PERMANENTLY, Validators.required),
    is_active: this.fb.control(true),
  });

  ngOnInit(): void {
    this.list = new ListPageController<SeoRedirect, SeoRedirectFilters>(
      {
        filters: SEO_REDIRECT_FILTER_SPEC,
        fetch: (query) => this.api.listRedirects(query),
      },
      { route: this.route, router: this.router, destroyRef: this.destroyRef },
    );
  }

  applyFilters(query: FilterBarQuery): void {
    this.list.applyFilters(query);
  }

  applyPage(event: { page: number; per_page: number }): void {
    this.list.applyPage(event);
  }

  clearFilters(): void {
    this.list.clearFilters();
  }

  retry(): void {
    this.list.retry();
  }

  isActive(row: SeoRedirect): boolean {
    // The resource casts to a real boolean; the tinyint is accepted too.
    return row.is_active === true || row.is_active === 1;
  }

  startCreate(): void {
    this.editing.set('new');
    this.setDestination('path');
    this.form.reset({
      from_path: '',
      to_path: '',
      target_product_id: null,
      type: SeoRedirectType.MOVED_PERMANENTLY,
      is_active: true,
    });
    this.submitState.setFormError(null);
    afterNextRender(() => this.revealEditor(), { injector: this.injector });
  }

  startEdit(row: SeoRedirect): void {
    this.editing.set(row);
    this.setDestination(row.target_product_id ? 'product' : 'path');
    this.form.reset({
      from_path: row.from_path,
      to_path: row.target_product_id ? '' : (row.authored_to_path ?? row.to_path ?? ''),
      target_product_id: row.target_product_id ?? null,
      type: (row.type as SeoRedirectType) ?? SeoRedirectType.MOVED_PERMANENTLY,
      is_active: this.isActive(row),
    });
    this.submitState.setFormError(null);
    afterNextRender(() => this.revealEditor(), { injector: this.injector });
  }

  private revealEditor(): void {
    const host = this.editorHost()?.nativeElement;
    if (!host) return;
    host.scrollIntoView?.({ block: 'center' });
    host.querySelector<HTMLElement>('#redirect-from')?.focus({ preventScroll: true });
  }

  private focusInvalidField(): void {
    const host = this.editorHost()?.nativeElement;
    if (host) focusFirstInvalidControl(this.form, host);
  }

  setDestination(destination: RedirectDestination): void {
    this.destination.set(destination);
    const { to_path, target_product_id } = this.form.controls;
    if (destination === 'product') {
      to_path.disable();
      target_product_id.enable();
    } else {
      target_product_id.disable();
      to_path.enable();
    }
  }

  cancelEdit(): void {
    this.editing.set(null);
    this.submitState.setFormError(null);
  }

  submit(): void {
    const target = this.editing();
    if (!target) {
      return;
    }
    if (!this.submitState.begin(this.form)) {
      this.focusInvalidField();
      return;
    }

    const raw = this.form.getRawValue();
    const from = raw.from_path.trim();
    const to = raw.to_path.trim();

    // The server refuses loops; this is the one it can see without asking.
    if (this.destination() === 'path' && isSelfRedirect(from, to)) {
      // `begin` already flipped `busy`; without releasing it the save button
      // stays disabled and the form looks dead.
      this.submitState.finish();
      this.submitState.setFormError('seo.redirects.errors.selfRedirect');
      return;
    }

    const payload = {
      from_path: from,
      ...(this.destination() === 'product'
        ? { to_path: null, target_product_id: raw.target_product_id }
        : { to_path: to, ...(target === 'new' ? {} : { target_product_id: null }) }),
      type: raw.type,
      // A real boolean here, not the `0 | 1` tinyint used elsewhere.
      is_active: raw.is_active,
    };

    const request =
      target === 'new'
        ? this.api.createRedirect(payload, formWriteOptions())
        : this.api.updateRedirect(target.id, payload, formWriteOptions());

    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.submitState.finish();
        this.toast.success(target === 'new' ? 'seo.redirects.created' : 'seo.redirects.updated');
        this.cancelEdit();
        this.list.retry();
      },
      error: (error: ApiError) => {
        // A chain collapse or loop refusal arrives with the server's message.
        this.submitState.fail(error, { form: this.form, defaultMessage: 'errors.generic' });
        afterNextRender(() => this.focusInvalidField(), { injector: this.injector });
      },
    });
  }

  /**
   * The message for one control — a local rule, or the 422 line
   * `submitState.fail` wrote onto it.
   */
  controlError(path: SeoRedirectField): string | null {
    const control = this.form.get(path);
    return control ? fieldError(control) : null;
  }

  confirmDelete(row: SeoRedirect): void {
    this.confirm.run(
      {
        title: 'seo.redirects.delete.title',
        body: 'seo.redirects.delete.prompt',
        bodyParams: { path: row.from_path },
        confirmLabel: 'seo.redirects.delete.confirm',
        destructive: true,
      },
      () => this.api.deleteRedirect(row.id),
      { success: 'seo.redirects.delete.success', onSuccess: () => this.list.retry() },
    );
  }

  toggleSelection(id: number, checked: boolean): void {
    this.selected.update((current) => {
      const selected = new Set(current);
      if (checked) selected.add(id);
      else selected.delete(id);
      return selected;
    });
  }

  selectPage(): void {
    this.selected.set(new Set(this.page()?.items.map((row) => row.id)));
  }

  clearSelection(): void {
    this.selected.set(new Set());
  }

  confirmBulk(action: SeoRedirectBulkAction): void {
    const ids = [...this.selected()];
    if (!ids.length || this.bulkBusy()) return;

    const key = `seo.redirects.bulk.${action}`;
    this.confirm.run(
      {
        title: `${key}.title`,
        body: `${key}.prompt`,
        bodyParams: { count: ids.length },
        confirmLabel: `${key}.title`,
        destructive: action === 'delete',
      },
      () => {
        this.bulkBusy.set(true);
        return this.api
          .bulkRedirects(ids, action, formWriteOptions())
          .pipe(finalize(() => this.bulkBusy.set(false)));
      },
      {
        success: `${key}.success`,
        onSuccess: () => {
          this.clearSelection();
          this.retry();
        },
      },
    );
  }
}
