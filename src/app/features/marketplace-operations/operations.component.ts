import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  TemplateRef,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatTabsModule } from '@angular/material/tabs';
import { TranslatePipe } from '@ngx-translate/core';
import { Observable, finalize } from 'rxjs';
import { SessionStore } from '@core/auth/session.store';
import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PermissionService } from '@core/authorization/permission.service';
import { ApiError } from '@core/models/api-error.model';
import { I18nService } from '@core/i18n/i18n.service';
import { MoneyPipe } from '@shared/pipes/money.pipe';
import { LocalDateTimePipe } from '@shared/pipes/local-date-time.pipe';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { DateTimeFieldComponent } from '@shared/components/date-time-field/date-time-field.component';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { PaginatorComponent } from '@shared/components/paginator/paginator.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { toBackendDateTime, toDateTimeInputValue } from '@shared/forms/date-time-input';
import {
  ServiceCaseKind,
  ServiceCaseStatus,
  VendorDocumentTypeValues,
} from '@domain/enums';
import { OperationsApiService } from './operations-api.service';
import { OperationsCaseListComponent } from './operations-case-list.component';
import { OperationsSummaryComponent } from './operations-summary.component';
import { ReconciliationDetailComponent } from './reconciliation-detail.component';
import {
  RECONCILIATION_QUEUES,
  ReconciliationSelection,
  isReconciliationQueue,
} from './reconciliation.models';
import { RECONCILIATION_PERMISSIONS } from './reconciliation.permissions';
import { productReviewActionLabel } from '@features/products/models/product-review.model';
import {
  CaseOpening,
  OperationsPage,
  OperationsSummary,
  PolicyDraft,
  QueueItem,
  QueueKey,
  ServiceCase,
  ServicePolicy,
} from './operations.models';

@Component({
  selector: 'app-marketplace-operations',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MoneyPipe,
    FormsModule,
    RouterLink,
    MatAutocompleteModule,
    MatButtonModule,
    MatCardModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatCheckboxModule,
    MatTabsModule,
    TranslatePipe,
    HasPermissionDirective,
    LocalDateTimePipe,
    EntityLinkComponent,
    DateTimeFieldComponent,
    OperationsCaseListComponent,
    OperationsSummaryComponent,
    ReconciliationDetailComponent,
    ActionButtonComponent,
    AlertComponent,
    EmptyStateComponent,
    LoadingBlockComponent,
    PaginatorComponent,
    StatusChipComponent,
  ],
  templateUrl: './operations.component.html',
  styleUrl: './operations.component.scss',
})
export class OperationsComponent {
  private readonly api = inject(OperationsApiService);
  private readonly destroy = inject(DestroyRef);
  private readonly session = inject(SessionStore);
  private readonly permissions = inject(PermissionService);
  private readonly dialog = inject(MatDialog);
  private readonly caseComposer = viewChild<TemplateRef<unknown>>('caseComposer');
  private caseDialog: MatDialogRef<unknown, boolean> | null = null;
  readonly i18n = inject(I18nService);
  readonly summary = signal<OperationsSummary | null>(null);
  readonly summarySettled = signal(false);
  readonly cases = signal<OperationsPage<ServiceCase> | null>(null);
  readonly caseFiltersApplied = signal(false);
  readonly selected = signal<ServiceCase | null>(null);
  readonly policies = signal<ServicePolicy[]>([]);
  readonly queue = signal<OperationsPage<QueueItem> | null>(null);
  readonly participants = signal<{ id: number; name: string }[]>([]);
  readonly participantLast = signal(1);
  readonly participantLoading = signal(false);
  readonly reviewers = signal<{ id: number; name: string }[]>([]);
  readonly loading = signal(false);
  readonly detailLoading = signal(false);
  readonly showCaseDetails = computed(() =>
    Boolean(this.cases()?.items.length || this.selected() || this.detailLoading()),
  );
  readonly showCaseFilters = computed(() =>
    Boolean(this.cases()?.pagination.total || this.caseFiltersApplied()),
  );
  readonly busy = signal(false);
  readonly error = signal('');
  readonly validation = signal<string[]>([]);
  readonly conflict = signal(false);
  readonly saved = signal(false);
  readonly tab = signal<'cases' | 'queues' | 'policies'>('cases');
  readonly sections = ['cases', 'queues', 'policies'] as const;
  readonly locales = ['en', 'ar'] as const;
  readonly sourceLocked = signal(false);
  readonly composing = signal(false);
  readonly publishing = signal(false);
  readonly status = ServiceCaseStatus;
  readonly kind = ServiceCaseKind;
  readonly documentTypes = VendorDocumentTypeValues;
  readonly reviewOutcomes = [
    ServiceCaseStatus.WARNING,
    ServiceCaseStatus.RESOLVED,
    ServiceCaseStatus.DISMISSED,
  ];
  private readonly standardQueueKeys: readonly QueueKey[] = [
    'late-dispatch',
    'fulfillment-attention',
    'delivery-attention',
    'settlement-review',
    'return-refund-attention',
    'cod-reconciliation',
    'document-expiry',
    'required-evidence',
    'participation',
    'offers-under-review',
    'publication-corrections',
    'open-returns',
    'payout-exceptions',
  ];
  readonly queueKeys = computed<readonly QueueKey[]>(() => [
    ...this.standardQueueKeys,
    ...RECONCILIATION_QUEUES.filter((key) =>
      this.permissions.has(this.session.tenantAdmin()?.role, RECONCILIATION_PERMISSIONS[key].show),
    ),
  ]);
  readonly isReconciliationQueue = isReconciliationQueue;
  readonly reconciliation = signal<ReconciliationSelection | null>(null);
  private readonly workspace = computed(() => {
    const actor = this.session.tenantAdmin();
    return actor
      ? `${actor.tenant_id}:${actor.id}:${this.session.credential()?.sessionId ?? ''}`
      : null;
  });
  page = 1;
  queuePage = 1;
  queueKey: QueueKey = 'late-dispatch';
  readonly publicationLabel = productReviewActionLabel;
  filterStatus: ServiceCaseStatus | undefined;
  search = '';
  participantValue = '';
  participantPage = 1;
  message = '';
  outcome: ServiceCaseStatus | null = null;
  ownerId: number | null = null;
  dueDate = '';
  dueChanged = false;
  draft = this.newDraft();
  policyDraft = this.newPolicy();
  private listVersion = 0;
  private detailVersion = 0;
  private queueScope?: { key: QueueKey; workspace: string | null };
  private queueVersion = 0;
  private participantSearch = '';
  private participantVersion = 0;
  private participantSearchTimer: ReturnType<typeof setTimeout> | undefined;
  private policyVersion = 0;
  private readonly keys = new Map<string, { body: string; key: string }>();

  constructor() {
    this.destroy.onDestroy(() => {
      clearTimeout(this.participantSearchTimer);
      this.caseDialog?.close(false);
    });
    this.loadCases();
    this.loadSummary();
    effect(() => {
      this.workspace();
      this.queueKeys();
      untracked(() => {
        if (!isReconciliationQueue(this.queueKey)) return;
        this.reconciliation.set(null);
        if (!this.queueKeys().includes(this.queueKey)) this.queueKey = 'late-dispatch';
        this.loadQueue();
      });
    });
  }

  loadSummary(): void {
    this.api
      .summary()
      .pipe(finalize(() => this.summarySettled.set(true)), takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (data) => this.summary.set(data ?? null),
        error: (error: ApiError) => this.fail(error),
      });
  }

  refresh(): void {
    if (this.tab() === 'queues') this.loadQueue(this.queuePage);
    else this.loadCases();
    this.loadSummary();
  }
  loadCases(page = this.page): void {
    this.page = page;
    const version = ++this.listVersion;
    const { filterStatus, search } = this;
    this.loading.set(true);
    this.api
      .cases(page, filterStatus, search)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (data) => {
          if (version !== this.listVersion) return;
          this.cases.set(data ?? null);
          this.caseFiltersApplied.set(Boolean(filterStatus || search.trim()));
          this.loading.set(false);
        },
        error: (error: ApiError) => {
          if (version !== this.listVersion) return;
          this.loading.set(false);
          this.fail(error);
        },
      });
  }
  clearCaseFilters(): void {
    this.search = '';
    this.filterStatus = undefined;
    this.loadCases(1);
  }
  selectTab(tab: 'cases' | 'queues' | 'policies'): void {
    if (this.busy()) return;
    this.tab.set(tab);
    this.reconciliation.set(null);
    this.clearFeedback();
    if (tab === 'queues') this.loadQueue(1);
    if (tab === 'policies') {
      const version = ++this.policyVersion;
      this.api
        .policies()
        .pipe(takeUntilDestroyed(this.destroy))
        .subscribe({
          next: (data) => {
            if (version === this.policyVersion) this.policies.set(data ?? []);
          },
          error: (error: ApiError) => {
            if (version === this.policyVersion) this.fail(error);
          },
        });
    }
  }
  hasUnsavedChanges(): boolean {
    return (
      this.busy() ||
      !!this.message.trim() ||
      this.dueChanged ||
      (!!this.selected() && this.ownerId !== (this.selected()?.owner_id ?? null)) ||
      (this.composing() && this.hasCaseDraft()) ||
      (this.publishing() &&
        (!!this.policyDraft.en.title.trim() ||
          !!this.policyDraft.en.body.trim() ||
          !!this.policyDraft.ar.title.trim() ||
          !!this.policyDraft.ar.body.trim() ||
          this.policyDraft.dispatch_hours !== null ||
          this.policyDraft.required_document_types.length > 0))
    );
  }
  discardReview(): void {
    if (this.busy()) return;
    this.message = '';
    this.outcome = null;
    this.ownerId = this.selected()?.owner_id ?? null;
    this.dueDate = toDateTimeInputValue(this.selected()?.due_at ?? null);
    this.dueChanged = false;
  }
  selectCase(id: number, preserveDraft = false): void {
    if (this.busy() || (!preserveDraft && this.message.trim())) return;
    const message = preserveDraft ? this.message : '';
    const version = ++this.detailVersion;
    this.detailLoading.set(true);
    if (!preserveDraft) this.selected.set(null);
    this.clearFeedback();
    this.api
      .detail(id)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (data) => {
          if (version !== this.detailVersion) return;
          this.selected.set(data ?? null);
          this.detailLoading.set(false);
          this.message = message;
          this.outcome = null;
          this.ownerId = data?.owner_id ?? null;
          this.dueDate = toDateTimeInputValue(data?.due_at ?? null);
          this.dueChanged = false;
        },
        error: (error: ApiError) => {
          if (version !== this.detailVersion) return;
          this.detailLoading.set(false);
          this.fail(error);
        },
      });
  }
  olderEvents(): void {
    const current = this.selected();
    if (!current?.history_before_id || this.busy()) return;
    this.perform(
      this.api.events(current.id, current.history_before_id),
      (data) => {
        if (this.selected()?.id !== current.id) return;
        this.selected.set({
          ...current,
          events: [...data.items].reverse().concat(current.events ?? []),
          history_before_id: data.next_before_id,
        });
      },
      false,
    );
  }
  review(): void {
    if (this.busy() || this.detailLoading()) return;
    const current = this.selected();
    if (!current || !this.outcome || this.message.trim().length < 10) return;
    const command = {
      expected_revision: current.revision,
      outcome: this.outcome,
      message: this.message.trim(),
    };
    this.perform(
      this.api.review(current.id, {
        ...command,
        idempotency_key: this.requestKey(`review-${current.id}`, command),
      }),
      (data) => this.afterCase(data),
    );
  }
  loadReviewers(): void {
    this.api
      .reviewers()
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (data) => this.reviewers.set(data ?? []),
        error: (error: ApiError) => this.fail(error),
      });
  }
  assign(): void {
    if (this.busy() || this.detailLoading()) return;
    const current = this.selected();
    if (!current || !this.ownerId || this.message.trim().length < 10) return;
    const command = {
      expected_revision: current.revision,
      owner_id: this.ownerId,
      ...(this.dueChanged ? { due_at: toBackendDateTime(this.dueDate) } : {}),
      message: this.message.trim(),
    };
    this.perform(
      this.api.assign(current.id, {
        ...command,
        idempotency_key: this.requestKey(`assign-${current.id}`, command),
      }),
      (data) => this.afterCase(data),
    );
  }
  beginCase(item?: QueueItem): void {
    if (this.busy() || this.composing() || this.message.trim() || (item && this.loading())) return;
    if (item?.vendor_id === null || (item && isReconciliationQueue(this.queueKey))) return;
    this.clearFeedback();
    this.draft = this.newDraft();
    this.participantSearch = '';
    this.participantValue = '';
    this.participantPage = 1;
    this.participantLast.set(1);
    this.participants.set([]);
    this.sourceLocked.set(Boolean(item));
    if (item) {
      this.draft.vendor_id = item.vendor_id;
      this.participants.set([{ id: item.vendor_id, name: item.vendor_name ?? '' }]);
      this.participantValue = item.vendor_name ?? '';
      if (this.queueKey === 'late-dispatch') {
        this.draft.kind = ServiceCaseKind.LATE_DISPATCH;
        this.draft.source_id = item.source_id;
      }
      if (this.queueKey === 'document-expiry') {
        this.draft.kind = ServiceCaseKind.DOCUMENT;
        this.draft.source_id = item.source_id;
      }
    } else {
      this.loadParticipants();
    }
    this.composing.set(true);
    const template = this.caseComposer();
    if (!template) return;

    const dialog = this.dialog.open<unknown, unknown, boolean>(template, {
      panelClass: 'app-dialog-panel',
      role: 'dialog',
      ariaLabelledBy: 'operations-case-dialog-title',
      ariaDescribedBy: 'operations-case-dialog-kind',
      width: 'calc(var(--appSpace5) * 25)',
      maxWidth: 'calc(100vw - var(--appSpace4) * 2)',
      direction: this.i18n.direction(),
      autoFocus: 'dialog',
      closePredicate: (result) =>
        this.destroy.destroyed || (!this.busy() && (result !== undefined || !this.hasCaseDraft())),
    });
    this.caseDialog = dialog;
    dialog
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: () => {
          if (this.caseDialog !== dialog) return;
          this.caseDialog = null;
          if (this.composing()) this.finishCaseComposer();
        },
        error: (error: ApiError) => this.fail(error),
      });
  }

  cancelCaseComposer(): void {
    if (this.busy()) return;
    this.caseDialog?.close(false);
    this.finishCaseComposer();
    this.clearFeedback();
  }

  searchParticipants(search: string): void {
    this.participantSearch = search;
    this.participantValue = search;
    this.draft.vendor_id = 0;
    this.participants.set([]);
    this.participantLast.set(1);
    this.participantPage = 1;
    this.participantLoading.set(true);
    ++this.participantVersion;
    clearTimeout(this.participantSearchTimer);
    this.participantSearchTimer = setTimeout(() => this.loadParticipants(), 250);
  }

  readonly participantName = (vendor: { name: string } | null): string => vendor?.name ?? '';

  selectParticipant(vendor: { id: number; name: string }): void {
    this.draft.vendor_id = vendor.id;
    this.participantValue = vendor.name;
  }

  loadParticipants(page = 1): void {
    if (this.sourceLocked()) return;
    this.participantPage = page;
    const version = ++this.participantVersion;
    this.participantLoading.set(true);
    this.api
      .participants(this.participantSearch, page)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (data) => {
          if (version !== this.participantVersion) return;
          this.participants.set(data?.items ?? []);
          this.participantLast.set(data?.pagination.last_page ?? 1);
          this.participantLoading.set(false);
        },
        error: (error: ApiError) => {
          if (version !== this.participantVersion) return;
          this.participantLoading.set(false);
          this.fail(error);
        },
      });
  }
  openCase(): void {
    if (this.busy()) return;
    if (
      !this.draft.vendor_id ||
      this.draft.title.trim().length < 5 ||
      this.draft.message.trim().length < 10
    )
      return;
    const command = {
      ...this.draft,
      idempotency_key: this.requestKey('open', { ...this.draft, idempotency_key: undefined }),
    };
    this.perform(this.api.open(command), (data) => {
      this.caseDialog?.close(true);
      this.finishCaseComposer();
      this.tab.set('cases');
      this.afterCase(data);
      this.keys.delete('open');
    });
  }
  private finishCaseComposer(): void {
    ++this.participantVersion;
    clearTimeout(this.participantSearchTimer);
    this.participantLoading.set(false);
    this.composing.set(false);
  }

  private hasCaseDraft(): boolean {
    return Boolean(this.draft.title.trim() || this.draft.message.trim() || this.draft.vendor_id);
  }
  selectQueue(key: QueueKey): void {
    if (!this.queueKeys().includes(key)) return;
    this.queueKey = key;
    this.reconciliation.set(null);
    this.clearFeedback();
    this.loadQueue();
  }

  openReconciliation(row: QueueItem): void {
    const queue = this.queueKey;
    if (
      !isReconciliationQueue(queue) ||
      this.loading() ||
      !this.queueKeys().includes(queue) ||
      !row.case_id ||
      row.tenant_id !== this.session.tenantAdmin()?.tenant_id
    )
      return;
    this.reconciliation.set({ queue, id: row.case_id, tenantId: row.tenant_id });
  }

  loadQueue(page = 1): void {
    const key = this.queueKey;
    if (!this.queueKeys().includes(key)) return;
    const workspace = this.workspace();
    if (this.queueScope?.key !== key || this.queueScope.workspace !== workspace) {
      this.queue.set(null);
    }
    this.queueScope = { key, workspace };
    this.queuePage = page;
    const version = ++this.queueVersion;
    this.loading.set(true);
    this.api
      .queue(key, page)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (data) => {
          if (
            version !== this.queueVersion ||
            (isReconciliationQueue(key) && workspace !== this.workspace())
          )
            return;
          this.queue.set(data ?? null);
          this.loading.set(false);
        },
        error: (error: ApiError) => {
          if (
            version !== this.queueVersion ||
            (isReconciliationQueue(key) && workspace !== this.workspace())
          )
            return;
          this.loading.set(false);
          this.fail(error);
        },
      });
  }
  toggleDocument(type: number, required: boolean, expiry = false): void {
    const field = expiry ? 'required_expiry_types' : 'required_document_types';
    this.policyDraft[field] = required
      ? [...new Set([...this.policyDraft[field], type])]
      : this.policyDraft[field].filter((item) => item !== type);
    if (!expiry && !required)
      this.policyDraft.required_expiry_types = this.policyDraft.required_expiry_types.filter(
        (item) => item !== type,
      );
  }
  publish(): void {
    if (this.busy()) return;
    const command = {
      ...this.policyDraft,
      idempotency_key: this.requestKey('publish', {
        ...this.policyDraft,
        idempotency_key: undefined,
      }),
    };
    this.perform(this.api.publish(command), (data) => {
      ++this.policyVersion;
      this.policies.update((items) => [data, ...items.filter((item) => item.id !== data.id)]);
      this.publishing.set(false);
      this.policyDraft = this.newPolicy();
      this.keys.delete('publish');
    });
  }
  private afterCase(data: ServiceCase): void {
    this.selected.set(data);
    this.message = '';
    this.outcome = null;
    this.ownerId = data.owner_id ?? null;
    this.dueDate = toDateTimeInputValue(data.due_at);
    this.dueChanged = false;
    this.loadCases();
    this.loadSummary();
  }
  private perform<T>(
    request: Observable<T | undefined>,
    apply: (data: T) => void,
    saved = true,
  ): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.clearFeedback();
    request.pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: (data) => {
        this.busy.set(false);
        if (!data) {
          this.error.set('operations.error');
          return;
        }
        apply(data);
        this.saved.set(saved);
      },
      error: (error: ApiError) => {
        this.busy.set(false);
        this.fail(error);
      },
    });
  }
  private requestKey(action: string, body: unknown): string {
    const signature = JSON.stringify(body);
    const previous = this.keys.get(action);
    if (previous?.body === signature) return previous.key;
    const key = crypto.randomUUID();
    this.keys.set(action, { body: signature, key });
    return key;
  }
  private clearFeedback(): void {
    this.error.set('');
    this.validation.set([]);
    this.conflict.set(false);
    this.saved.set(false);
  }
  private fail(error: ApiError): void {
    this.error.set(error.message || 'operations.error');
    this.conflict.set(error.statusCode === 409);
    this.validation.set(
      Object.entries(error.errors ?? {})
        .filter(([field]) => field !== 'code')
        .flatMap(([, values]) => values)
        .filter((item): item is string => typeof item === 'string'),
    );
  }
  private newDraft(): CaseOpening {
    return {
      vendor_id: 0,
      kind: ServiceCaseKind.GENERAL,
      title: '',
      message: '',
      idempotency_key: '',
    };
  }
  private newPolicy(): PolicyDraft {
    return {
      idempotency_key: '',
      en: { title: '', body: '' },
      ar: { title: '', body: '' },
      dispatch_hours: null,
      required_document_types: [],
      required_expiry_types: [],
    };
  }
}
