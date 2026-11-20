import { ShipmentStatus } from '@domain/enums/shipment-status';
import { FULFILLMENT_COPY } from './fulfillment-copy';
import { packingReadinessMessages, packingBlockedMessage } from './packing.model';
import { ORDER_PERMISSIONS } from '@features/orders/orders.permissions';
import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { I18nService } from '@core/i18n/i18n.service';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  HostListener,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatDialog } from '@angular/material/dialog';
import { TranslatePipe } from '@ngx-translate/core';
import { ApiError } from '@core/models/api-error.model';
import { DetailHeaderComponent } from '@shared/components/detail-header/detail-header.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import {
  ConfirmDialogComponent,
  ConfirmDialogData,
} from '@shared/components/confirm-dialog/confirm-dialog.component';
import { PackingManifestState } from '@domain/enums/packing-manifest-state';
import { PackingManifestAction } from '@domain/enums/packing-manifest-action';
import { FulfillmentActorType } from '@domain/enums/fulfillment-actor-type';
import { PackingApiService } from './packing-api.service';
import {
  PackingAction,
  PackingAllocation,
  PackingCommand,
  PackingEvent,
  PackingState,
  allocationProblem,
} from './packing.model';

@Component({
  selector: 'app-packing-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    RouterLink,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    TranslatePipe,
    DetailHeaderComponent,
    EntityCardComponent,
    HasPermissionDirective,
    ActionButtonComponent,
    AlertComponent,
    LoadingBlockComponent,
  ],
  templateUrl: './packing-page.component.html',
  styleUrl: './packing-page.component.scss',
})
export class PackingPageComponent {
  private readonly api = inject(PackingApiService);
  private readonly i18n = inject(I18nService);
  private readonly destroy = inject(DestroyRef);
  private readonly dialog = inject(MatDialog);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  orderId = Number(this.route.snapshot.paramMap.get('id'));
  readonly state = signal<PackingState | null>(null);
  readonly rows = signal<PackingAllocation[]>([]);
  readonly busy = signal(false);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly validation = signal<string[]>([]);
  readonly conflict = signal(false);
  readonly saved = signal(false);
  readonly history = signal<PackingEvent[]>([]);
  readonly historyBefore = signal<number | null>(null);
  readonly historyBusy = signal(false);
  readonly creationUncertain = signal(false);
  private readonly pendingParcelKeys = new Map<number, string>();
  readonly reason = signal('');
  readonly physicalCopy = computed(() => FULFILLMENT_COPY[this.i18n.language()]);
  readonly physicalParcel = signal(0);
  readonly ShipmentStatus = ShipmentStatus;
  readonly physicalStatus = signal<ShipmentStatus>(ShipmentStatus.DISPATCHED);
  readonly canConfirmCarrierReturn = computed(() => this.activeParcels()
    .some((parcel) => parcel.id === this.physicalParcel() && parcel.has_handoff_evidence));
  readonly physicalTime = signal('');
  readonly physicalMode = signal('');
  readonly readinessMessages = packingReadinessMessages;
  readonly blockedMessage = packingBlockedMessage;
  readonly manifestState = PackingManifestState;
  readonly orderPermissions = ORDER_PERMISSIONS;
  readonly problem = computed(() =>
    this.state() ? allocationProblem(this.state()!, this.rows()) : null,
  );
  readonly dirty = computed(
    () => JSON.stringify(this.rows()) !== JSON.stringify(this.state()?.allocations ?? []),
  );
  readonly activeParcels = computed(
    () => this.state()?.parcels.filter((parcel) => !parcel.voided_at) ?? [],
  );
  private pending: { action: PackingAction; body: PackingCommand; signature: string } | null = null;
  private loadSequence = 0;

  constructor() {
    this.load();
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroy)).subscribe((params) => {
      const id = Number(params.get('id'));
      if (id === this.orderId) return;
      const previous = this.orderId;
      const restore = () =>
        void this.router.navigate(['/fulfillment/orders', previous], { replaceUrl: true });
      const switchOrder = () => {
        this.orderId = id;
        this.state.set(null);
        this.rows.set([]);
        this.reason.set('');
        this.history.set([]);
        this.pending = null;
        this.saved.set(false);
        this.load();
      };
      if (this.busy()) {
        restore();
        return;
      }
      if (!this.hasUnsavedChanges()) {
        switchOrder();
        return;
      }
      this.dialog
        .open<ConfirmDialogComponent, ConfirmDialogData, boolean>(ConfirmDialogComponent, {
          data: {
            title: 'dialog.unsavedChanges.title',
            body: 'dialog.unsavedChanges.body',
            confirmLabel: 'dialog.unsavedChanges.discard',
            cancelLabel: 'dialog.unsavedChanges.stay',
            destructive: true,
          },
        })
        .afterClosed()
        .pipe(takeUntilDestroyed(this.destroy))
        .subscribe((ok) => {
          if (ok) switchOrder();
          else restore();
        });
    });
  }

  hasUnsavedChanges() {
    return this.busy() || this.dirty() || !!this.reason().trim() || !!this.physicalTime();
  }
  @HostListener('window:beforeunload', ['$event'])
  beforeUnload(event: BeforeUnloadEvent) {
    if (this.hasUnsavedChanges()) {
      event.preventDefault();
      event.returnValue = '';
    }
  }

  refresh() {
    if (this.busy() || this.loading() || this.historyBusy()) return;
    if (!this.dirty()) {
      this.load();
      return;
    }
    this.dialog
      .open<ConfirmDialogComponent, ConfirmDialogData, boolean>(ConfirmDialogComponent, {
        data: {
          title: 'packing.refreshTitle',
          body: 'packing.refreshBody',
          confirmLabel: 'packing.refresh',
          destructive: true,
        },
      })
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe((ok) => {
        if (ok) this.load();
      });
  }

  private load() {
    if (!Number.isSafeInteger(this.orderId) || this.orderId < 1) {
      this.error.set('packing.notFound');
      return;
    }
    const sequence = ++this.loadSequence;
    this.loading.set(true);
    this.api
      .show(this.orderId)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (state) => {
          if (sequence !== this.loadSequence) return;
          this.loading.set(false);
          if (!state) {
            this.error.set('packing.loadError');
            return;
          }
          this.accept(state);
        },
        error: (error: ApiError) => {
          if (sequence !== this.loadSequence) return;
          this.loading.set(false);
          this.error.set(error.statusCode === 404 ? 'packing.notFound' : 'packing.loadError');
        },
      });
  }

  private accept(state: PackingState) {
    this.state.set(state);
    this.rows.set(state.allocations.map((row) => ({ ...row })));
    this.history.set(state.events);
    this.historyBefore.set(state.history_before_id);
    this.conflict.set(false);
    this.error.set('');
    this.validation.set([]);
    this.pending = null;
    this.creationUncertain.set(this.pendingParcelKeys.has(this.orderId));
  }

  addRow() {
    const parcel = this.activeParcels()[0];
    const item = this.state()?.items[0];
    if (!this.editable() || !parcel || !item) return;
    this.rows.update((rows) => [
      ...rows,
      { shipment_id: parcel.id, order_item_id: item.id, quantity: 1 },
    ]);
    this.saved.set(false);
  }
  changeRow(index: number, field: keyof PackingAllocation, value: number) {
    if (!this.editable()) return;
    this.rows.update((rows) =>
      rows.map((row, i) => (i === index ? { ...row, [field]: value } : row)),
    );
    this.saved.set(false);
  }
  removeRow(index: number) {
    if (this.editable()) {
      this.rows.update((rows) => rows.filter((_, i) => i !== index));
      this.saved.set(false);
    }
  }
  editable() {
    return !!this.state()?.can_save && !this.busy() && !this.loading() && !this.conflict();
  }
  assigned(item: number) {
    return this.rows()
      .filter((row) => row.order_item_id === item)
      .reduce((sum, row) => sum + (Number(row.quantity) || 0), 0);
  }

  command(action: PackingAction, shipmentId?: number) {
    const state = this.state();
    if (!state || this.busy() || this.loading() || this.conflict()) return;
    const allowed =
      action === 'confirm-physical' ? state.can_confirm_physical
      : action === 'retry-fulfillment' ? state.can_retry_fulfillment
      : action === 'save'
        ? state.can_save
        : action === 'seal'
          ? state.can_seal
          : action === 'reopen'
            ? state.can_reopen
            : state.can_void;
    if (!allowed || (action !== 'save' && this.dirty())) return;
    if (action === 'save' && this.problem()) {
      this.error.set(this.problem()!);
      return;
    }
    const message = this.reason().trim();
    if (message.length < 10 || message.length > 4000) {
      this.error.set('packing.reasonError');
      return;
    }
    let physical: { shipment_id: number; physical_status: number; occurred_at: string; is_test: boolean } | undefined;
    if (action === 'confirm-physical') {
      const time = new Date(this.physicalTime());
      if (!this.physicalParcel() || !Number.isFinite(time.getTime()) || !['live', 'test'].includes(this.physicalMode())
        || (this.physicalStatus() === ShipmentStatus.RETURNED && (this.physicalMode() !== 'live' || !this.canConfirmCarrierReturn()))) {
        this.error.set(this.physicalCopy().inputError);
        return;
      }
      physical = { shipment_id: this.physicalParcel(), physical_status: this.physicalStatus(),
        occurred_at: time.toISOString().slice(0, 19) + '+00:00', is_test: this.physicalMode() === 'test' };
    }
    const content = {
      expected_revision: state.revision,
      content_fingerprint: state.content_fingerprint,
      message,
      ...physical,
      ...(action === 'save' ? { allocations: this.rows().map((row) => ({ ...row })) } : {}),
      ...(action === 'void-parcel' ? { shipment_id: shipmentId } : {}),
    };
    const signature = JSON.stringify({ action, ...content });
    // An interrupted request reuses its exact UUID and body; an edited command gets a new UUID.
    if (this.pending?.signature !== signature) {
      this.pending = {
        action,
        body: { ...content, idempotency_key: crypto.randomUUID() },
        signature,
      };
    }
    this.busy.set(true);
    this.error.set('');
    this.validation.set([]);
    this.saved.set(false);
    this.api
      .command(this.orderId, action, this.pending.body)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (result) => {
          this.busy.set(false);
          if (!result) {
            this.error.set('packing.writeError');
            return;
          }
          this.accept(result);
          this.reason.set('');
          this.physicalTime.set('');
          this.physicalMode.set('');
          this.saved.set(true);
        },
        error: (error: ApiError) => {
          this.busy.set(false);
          this.conflict.set(error.statusCode === 409);
          this.error.set(
            error.statusCode === 409
              ? 'packing.conflict'
              : error.statusCode === 404
                ? 'packing.notFound'
                : 'packing.writeError',
          );
          this.validation.set(Object.values(error.errors ?? {}).flat());
        },
      });
  }

  voidParcel(id: number) {
    if (this.dirty() || this.busy() || this.conflict()) return;
    this.dialog
      .open<ConfirmDialogComponent, ConfirmDialogData, boolean>(ConfirmDialogComponent, {
        data: {
          title: 'packing.voidTitle',
          body: 'packing.voidBody',
          confirmLabel: 'packing.void',
          destructive: true,
        },
      })
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe((ok) => {
        if (ok) this.command('void-parcel', id);
      });
  }

  createParcel() {
    if (
      !this.state()?.can_create_parcel ||
      this.dirty() ||
      this.busy() ||
      this.loading() ||
      this.conflict()
    )
      return;
    if (this.pendingParcelKeys.has(this.orderId)) {
      this.submitParcel();
      return;
    }
    this.dialog
      .open<ConfirmDialogComponent, ConfirmDialogData, boolean>(ConfirmDialogComponent, {
        data: {
          title: 'packing.createParcelTitle',
          body: 'packing.createParcelBody',
          confirmLabel: 'packing.createParcel',
        },
      })
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe((ok) => {
        if (!ok || this.busy() || this.loading() || this.dirty()) return;
        this.submitParcel();
      });
  }

  private submitParcel() {
    const orderId = this.orderId;
    const key = this.pendingParcelKeys.get(orderId) ?? crypto.randomUUID();
    this.pendingParcelKeys.set(orderId, key);
    this.busy.set(true);
    this.saved.set(false);
    this.api.createParcel(orderId, key).pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: (result) => {
        this.busy.set(false);
        if (!result) {
          this.creationUncertain.set(true);
          this.error.set('packing.createUncertain');
          return;
        }
        this.pendingParcelKeys.delete(orderId);
        this.creationUncertain.set(false);
        this.load();
      },
      error: (error: ApiError) => {
        this.busy.set(false);
        const uncertain = !error.statusCode || error.statusCode >= 500 || error.statusCode === 408;
        if (!uncertain) this.pendingParcelKeys.delete(orderId);
        this.creationUncertain.set(uncertain);
        this.error.set(uncertain ? 'packing.createUncertain' : error.message || 'errors.generic');
        this.validation.set(Object.values(error.errors ?? {}).flat());
      },
    });
  }

  moreHistory() {
    const before = this.historyBefore();
    if (!before || this.historyBusy() || this.loading() || this.busy()) return;
    const revision = this.state()?.revision;
    const sequence = this.loadSequence;
    this.historyBusy.set(true);
    this.api
      .events(this.orderId, before)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (page) => {
          this.historyBusy.set(false);
          if (this.loadSequence !== sequence || this.state()?.revision !== revision || !page)
            return;
          this.history.update((events) =>
            [...page.items]
              .reverse()
              .filter((event) => !events.some((existing) => existing.id === event.id))
              .concat(events),
          );
          this.historyBefore.set(page.next_before_id);
        },
        error: () => {
          this.historyBusy.set(false);
          this.error.set('packing.historyError');
        },
      });
  }
  physicalBlockers(): string[] {
    const progress = this.state()?.physical_progress;
    return [...new Set([...(progress?.blockers ?? []), ...(progress?.projection?.blockers ?? [])])];
  }
  physicalBlockerMessage(code: string): string {
    const copy = this.physicalCopy();
    if (['packing_not_sealed', 'packing_changed', 'allocation_incomplete'].includes(code)) return copy.packingBlock;
    if (['invalid_evidence_time', 'contradictory_evidence'].includes(code)) return copy.timeBlock;
    if (code === 'order_not_ready') return copy.paymentBlock;
    if (code === 'awaiting_physical_evidence') return copy.awaitingBlock;
    return copy.proofBlock;
  }

  eventTime(value: string) {
    return formatBackendUtcDateTime(value, this.i18n.language());
  }

  actionKey(action: PackingManifestAction) {
    return (
      {
        [PackingManifestAction.SAVED]: 'packing.eventSaved',
        [PackingManifestAction.SEALED]: 'packing.eventSealed',
        [PackingManifestAction.REOPENED]: 'packing.eventReopened',
        [PackingManifestAction.PARCEL_VOIDED]: 'packing.eventVoided',
      }[action] ?? 'packing.eventUnknown'
    );
  }
  actorKey(actor: FulfillmentActorType) {
    return (
      {
        [FulfillmentActorType.PLATFORM]: 'packing.actorPlatform',
        [FulfillmentActorType.TENANT]: 'packing.actorTenant',
        [FulfillmentActorType.VENDOR]: 'packing.actorVendor',
        [FulfillmentActorType.SYSTEM]: 'packing.actorSystem',
        [FulfillmentActorType.UNKNOWN]: 'packing.actorUnknown',
      }[actor] ?? 'packing.actorUnknown'
    );
  }
}
