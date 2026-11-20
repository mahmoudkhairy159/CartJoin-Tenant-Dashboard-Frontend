import {
  ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal, viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { EMPTY, Observable, Subscription, finalize, forkJoin } from 'rxjs';
import { SessionStore } from '@core/auth/session.store';
import { PermissionKey } from '@core/authorization/permission-keys';
import { PermissionService } from '@core/authorization/permission.service';
import { CanLeaveWithUnsavedChanges } from '@core/guards/unsaved-changes.guard';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { PriceList, PriceListAudience } from '@domain/models/price-list.model';
import { scheduleInputValue, scheduleInstant } from '@features/flash-sales/pages/flash-sale-form/flash-sale-schedule';
import { ReferenceApiService } from '@features/reference/services/reference-api.service';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
import { DateFieldComponent } from '@shared/components/date-field/date-field.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { EntitySelectComponent } from '@shared/components/entity-select/entity-select.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { PaginatorComponent, PaginatorPageEvent } from '@shared/components/paginator/paginator.component';
import { numericRouteId } from '@shared/utils/route-params';
import { isValidTimezone } from '@shared/utils/timezone.util';
import { PriceListVersion, PriceListVersions } from '../../models/price-list-versions.model';
import { PRICE_LIST_PERMISSIONS } from '../../price-lists.permissions';
import { PriceListVersionsApiService } from '../../services/price-list-versions-api.service';
import { PriceListsApiService } from '../../services/price-lists-api.service';
import { PriceListDraftCsvComponent } from './price-list-draft-csv.component';
import { PriceListDraftTiersComponent } from './price-list-draft-tiers.component';
import { PriceListPreviewComponent } from './price-list-preview.component';
import { ContractCatalog, PricingContractsApi } from '../../services/pricing-contracts-api.service';
import { VendorAgreementEditorComponent } from './vendor-agreement-editor.component';

@Component({
  selector: 'app-price-list-versions',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink, TranslatePipe, ReactiveFormsModule, MatCheckboxModule, ActionButtonComponent,
    AlertComponent, DateFieldComponent, EntityCardComponent, EntitySelectComponent,
    LoadingBlockComponent, PaginatorComponent, PriceListDraftTiersComponent, PriceListPreviewComponent,
    PriceListDraftCsvComponent, VendorAgreementEditorComponent,
  ],
  templateUrl: './price-list-versions.component.html',
})
export class PriceListVersionsComponent implements CanLeaveWithUnsavedChanges {
  private readonly api = inject(PriceListVersionsApiService);
  private readonly contractsApi = inject(PricingContractsApi);
  private readonly listsApi = inject(PriceListsApiService);
  private readonly reference = inject(ReferenceApiService);
  private readonly session = inject(SessionStore);
  private readonly permissions = inject(PermissionService);
  private readonly route = inject(ActivatedRoute);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  private readonly toast = inject(ToastService);
  private readonly confirm = createConfirmAction();
  private readonly tiers = viewChild(PriceListDraftTiersComponent);
  private readonly csv = viewChild(PriceListDraftCsvComponent);
  private loadRequest?: Subscription;
  private historyRequest?: Subscription;

  readonly permission = PRICE_LIST_PERMISSIONS;
  readonly audience = PriceListAudience;
  readonly listId = signal<number | null>(null);
  readonly list = signal<PriceList | null>(null);
  readonly data = signal<PriceListVersions | null>(null);
  readonly historyPage = computed(() => {
    const data = this.data();
    return data ? { data: data.versions, items: data.versions, pagination: data.pagination } : null;
  });
  readonly historyLoading = signal(false);
  readonly contracts = signal<ContractCatalog | null>(null);
  readonly draft = computed(() => this.data()?.draft ?? null);
  readonly timezone = computed(() => {
    const zone = this.data()?.tenant_timezone ?? 'UTC';
    return isValidTimezone(zone) ? zone : 'UTC';
  });
  readonly loading = signal(false);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  readonly loadFailed = signal(false);
  readonly scheduledAt = this.fb.control('');

  readonly currencySource = (query: { search?: string; per_page: number }) =>
    this.reference.currencyOptions({ search: query.search, per_page: query.per_page }) as never;
  readonly groupSource = (query: { search?: string; per_page: number }) =>
    this.listsApi.userGroupOptionsSource({ search: query.search, per_page: query.per_page }) as never;

  readonly form = this.fb.group({
    name: ['', [Validators.required, Validators.maxLength(255)]],
    currency_id: this.fb.control<number | null>(null, Validators.required),
    audience_type: this.fb.control<PriceListAudience | null>(null, Validators.required),
    user_group_id: this.fb.control<number | null>(null),
    company_id: this.fb.control<number | null>(null),
    location_id: this.fb.control<number | null>(null),
    channel_id: this.fb.control<number | null>(null),
    priority: [0, [
      Validators.required, Validators.pattern(/^-?\d+$/),
      Validators.min(-2147483648), Validators.max(2147483647),
    ]],
    is_active: [false],
    valid_from: [''],
    valid_to: [''],
    percentage_adjustment: ['', Validators.pattern(/^-?\d{1,3}(\.\d{1,2})?$/)],
  });

  constructor() {
    this.contractsApi.catalog().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (catalog) => this.contracts.set(catalog ?? null),
      error: () => this.contracts.set(null),
    });
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      this.loadRequest?.unsubscribe();
      this.historyRequest?.unsubscribe();
      this.listId.set(numericRouteId(params.get('id')));
      this.list.set(null);
      this.data.set(null);
      this.scheduledAt.reset();
      this.reload();
    });
  }

  can(key: PermissionKey): boolean {
    return this.permissions.has(this.session.tenantAdmin()?.role, key);
  }

  assignmentName(kind: 'companies' | 'locations' | 'channels', id: number): string {
    return this.contracts()?.[kind].find((option) => option.id === id)?.name ?? `#${id}`;
  }

  hasUnsavedChanges(): boolean {
    return this.form.dirty || (this.tiers()?.hasUnsavedChanges() ?? false);
  }

  operationPending(): boolean {
    return this.busy() || this.loading() || this.loadFailed() || !!this.tiers()?.busy() || !!this.csv()?.applying();
  }

  tierEditingBlocked(): boolean {
    return this.form.dirty || this.busy() || this.loading() || this.loadFailed() || !!this.csv()?.applying();
  }

  canPublish(): boolean {
    return this.can(this.permission.publish) && !this.operationPending() && !this.hasUnsavedChanges() &&
      (!this.draft() || this.tiers()?.snapshotReady() === true);
  }

  reload(discardEdits = false): void {
    const id = this.listId();
    if (id === null) {
      this.error.set('priceLists.detail.notFound.title');
      this.loadFailed.set(true);
      return;
    }
    if (discardEdits) this.tiers()?.cancelEdit();
    this.loadRequest?.unsubscribe();
    this.historyRequest?.unsubscribe();
    this.loading.set(true);
    this.loadFailed.set(false);
    this.error.set(null);
    this.loadRequest = forkJoin({ list: this.listsApi.showPriceList(id), data: this.api.versions(id) })
      .pipe(finalize(() => this.loading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ list, data }) => {
          if (!list || !data) {
            this.error.set('errors.generic');
            this.loadFailed.set(true);
            return;
          }
          this.list.set(list);
          this.data.set(data);
          this.patchForm(data.draft);
        },
        error: (error: ApiError) => {
          this.error.set(error.message || 'errors.generic');
          this.loadFailed.set(true);
        },
      });
  }

  changeHistoryPage(event: PaginatorPageEvent): void {
    const id = this.listId();
    if (id === null || this.loading()) return;

    this.historyRequest?.unsubscribe();
    this.historyLoading.set(true);
    this.error.set(null);
    this.historyRequest = this.api.versions(id, event.page, event.per_page)
      .pipe(finalize(() => this.historyLoading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (page) => {
          if (page) {
            this.data.update((current) => current && {
              ...current, versions: page.versions, pagination: page.pagination,
              active_version_id: page.active_version_id,
            });
          }
        },
        error: (error: ApiError) => this.error.set(error.message || 'errors.generic'),
      });
  }

  openDraft(): void {
    const data = this.data();
    const id = this.listId();
    if (!data || id === null || !this.can(this.permission.update) || this.operationPending()) return;
    this.mutate(this.api.openDraft(id, data.list_revision), 'priceLists.versions.draftOpened');
  }

  saveDraft(): void {
    const draft = this.draft();
    const id = this.listId();
    if (
      !draft || id === null || !this.can(this.permission.update) ||
      this.operationPending() || this.tiers()?.hasUnsavedChanges()
    ) return;
    const raw = this.form.getRawValue();
    if (
      this.form.invalid || raw.audience_type === null || raw.currency_id === null ||
      (raw.audience_type === this.audience.CustomerGroup && raw.user_group_id === null)
    ) {
      this.form.markAllAsTouched();
      this.error.set('validation.summary');
      return;
    }
    if (raw.valid_from && raw.valid_to && raw.valid_from > raw.valid_to) {
      this.error.set('priceLists.form.errors.endBeforeStart');
      return;
    }
    if (Math.abs(Number(raw.percentage_adjustment)) > 100) {
      this.error.set('priceLists.versions.percentageHint');
      return;
    }
    this.mutate(this.api.updateDraft(id, {
      expected_revision: draft.revision,
      name: raw.name,
      ...(this.form.controls.currency_id.enabled ? { currency_id: raw.currency_id } : {}),
      audience_type: raw.audience_type,
      user_group_id: raw.audience_type === this.audience.CustomerGroup ? raw.user_group_id : null,
      is_active: raw.is_active,
      priority: raw.priority,
      valid_from: raw.valid_from || null,
      valid_to: raw.valid_to || null,
      percentage_adjustment: raw.percentage_adjustment || null,
      ...(this.contracts()?.enabled && this.can(this.permission.manageContracts) ? {
        company_id: raw.company_id, location_id: raw.location_id, channel_id: raw.channel_id,
      } : {}),
    }), 'priceLists.versions.draftSaved');
  }

  advanceDraftRevision(revision: number): void {
    const draft = this.draft();
    if (draft && revision > draft.revision) this.reload();
  }

  publish(schedule: boolean): void {
    const id = this.listId();
    const draft = this.draft();
    if (id === null || !draft || !this.canPublish()) return;
    const instant = schedule ? scheduleInstant(this.scheduledAt.value, this.timezone()) : undefined;
    if (schedule && !instant) {
      this.error.set('priceLists.versions.invalidTime');
      return;
    }
    this.confirmPublication(
      schedule ? 'priceLists.versions.scheduleConfirm' : 'priceLists.versions.publishConfirm',
      () => this.draft()?.revision === draft.revision
        ? this.api.publish(id, draft.revision, instant ?? undefined)
        : EMPTY,
      schedule ? 'priceLists.versions.scheduled' : 'priceLists.versions.published',
    );
  }

  rollback(version: PriceListVersion): void {
    const id = this.listId();
    const data = this.data();
    if (id === null || !data || !this.canPublish()) return;
    this.confirmPublication(
      'priceLists.versions.rollbackConfirm',
      () => this.api.rollback(id, version.id, data.list_revision),
      'priceLists.versions.rolledBack',
    );
  }

  cancelSchedule(version: PriceListVersion): void {
    const id = this.listId();
    const data = this.data();
    if (id === null || !data || !this.canPublish() || !this.isUpcoming(version)) return;
    this.confirmPublication(
      'priceLists.versions.cancelScheduleConfirm',
      () => this.api.cancelSchedule(id, version.id, data.list_revision),
      'priceLists.versions.scheduleCancelled',
    );
  }

  isUpcoming(version: PriceListVersion): boolean {
    return !!version.activates_at && !version.cancelled_at &&
      Date.parse(version.activates_at) > Date.now();
  }

  historyState(version: PriceListVersion, activeVersionId: number | null): string {
    if (
      activeVersionId !== null && activeVersionId !== version.id && version.activates_at &&
      !version.cancelled_at && !this.isUpcoming(version)
    ) {
      return 'superseded';
    }
    return version.effective_state ?? 'published';
  }

  activationLabel(instant: string | null): string {
    return instant ? scheduleInputValue(instant, this.timezone()).replace('T', ' ') : '—';
  }

  private confirmPublication(
    body: string,
    action: () => Observable<PriceListVersion | undefined>,
    success: string,
  ): void {
    const listId = this.listId();
    this.confirm.run(
      { title: 'priceLists.versions.title', body, confirmLabel: 'actions.confirm' },
      () => {
        if (!this.canPublish() || listId !== this.listId()) return EMPTY;
        this.busy.set(true);
        this.error.set(null);
        return action().pipe(finalize(() => this.busy.set(false)));
      },
      {
        success,
        onSuccess: () => {
          this.scheduledAt.reset();
          this.reload();
        },
        onError: (error) => {
          this.showError(error);
          return true;
        },
      },
    );
  }

  private mutate(request: Observable<unknown>, success: string): void {
    this.busy.set(true);
    this.error.set(null);
    request
      .pipe(finalize(() => this.busy.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.form.markAsPristine();
          this.toast.success(success);
          this.reload();
        },
        error: (error: ApiError) => this.showError(error),
      });
  }

  private showError(error: ApiError): void {
    this.error.set(error.statusCode === 409
      ? 'priceLists.versions.conflict'
      : (Object.values(error.errors ?? {}).find((messages) => messages.length)?.[0] ||
          error.message || 'errors.generic'));
  }

  private patchForm(draft: PriceListVersion | null): void {
    const currency = this.form.controls.currency_id;
    if (draft && (draft.items_count ?? 0) > 0) currency.disable({ emitEvent: false });
    else currency.enable({ emitEvent: false });
    if (!draft) {
      this.form.reset();
      return;
    }
    this.form.reset({
      name: draft.name,
      currency_id: draft.currency_id,
      audience_type: draft.audience_type,
      user_group_id: draft.user_group_id,
      company_id: draft.company_id ?? null,
      location_id: draft.location_id ?? null,
      channel_id: draft.channel_id ?? null,
      priority: draft.priority,
      is_active: draft.is_active,
      valid_from: draft.valid_from?.slice(0, 10) ?? '',
      valid_to: draft.valid_to?.slice(0, 10) ?? '',
      percentage_adjustment: draft.percentage_adjustment ?? '',
    });
  }
}
