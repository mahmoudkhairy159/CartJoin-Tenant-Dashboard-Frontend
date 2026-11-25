import { MoneyPipe } from '@shared/pipes/money.pipe';
import { RowActionComponent } from '@shared/components/row-action/row-action.component';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  LOCALE_ID,
  computed,
  inject,
  signal,
} from '@angular/core';
import { toSignal, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize, map, of } from 'rxjs';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDividerModule } from '@angular/material/divider';
import { MatMenuModule } from '@angular/material/menu';
import { MatSelectModule } from '@angular/material/select';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { SessionStore } from '@core/auth/session.store';
import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PermissionService } from '@core/authorization/permission.service';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { ShipmentStatus } from '@domain/enums/shipment-status';
import { Shipment, ShipmentDeliveryExceptionAction, isTerminalShipmentStatus } from '@domain/models/shipping.model';
import {
  SHIPMENT_LABEL_EXTENSIONS,
  ShipmentLabel,
  ShipmentLabelProvider,
} from '@domain/models/shipping-provider.model';
import { DateTimeFieldComponent } from '@shared/components/date-time-field/date-time-field.component';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
import { DetailHeaderComponent } from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';
import {
  DetailTabContentDirective,
  DetailTabsComponent,
} from '@shared/components/detail-tabs/detail-tabs.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import {
  EntitySelectComponent,
  EntitySelectSource,
} from '@shared/components/entity-select/entity-select.component';
import { InfoCardComponent } from '@shared/components/info-card/info-card.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { SHIPMENT_LABEL_PERMISSIONS } from '../../../shipping-providers/shipping-providers.permissions';
import { ShippingProvidersApiService } from '../../../shipping-providers/services/shipping-providers-api.service';
import { ShippingApiService, ShipmentCosts } from '../../services/shipping-api.service';
import { SHIPMENT_PERMISSIONS } from '../../shipping.permissions';
import { shipmentStatusLabels, shipmentStatusVariant } from '../shipping-views';
import { DhlTrackingComponent } from './dhl-tracking.component';

/**
 * One parcel: where it is, what carrier has it, and what happened to it.
 *
 * **Three permissions, three routes, three controls.** `shipments.update`
 * changes the status, `shipments.tracking` records the carrier reference and
 * `shipments.events` appends to the timeline — a role may hold any one without
 * the others, so each is offered independently rather than folded into one
 * "edit shipment" form.
 *
 */
@Component({
  selector: 'app-shipment-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MoneyPipe,
    BostaBookingComponent,
    DhlTrackingComponent,
    RowActionComponent,
    DateTimeFieldComponent,
    ReactiveFormsModule,
    TranslatePipe,
    MatButtonModule,
    MatDividerModule,
    MatMenuModule,
    MatSelectModule,
    ActionButtonComponent,
    DetailHeaderComponent,
    DetailPageComponent,
    DetailTabContentDirective,
    DetailTabsComponent,
    EntityLinkComponent,
    EntitySelectComponent,
    HasPermissionDirective,
    InfoCardComponent,
    StatusChipComponent,
  ],
  templateUrl: './shipment-detail.component.html',
  styleUrl: './shipment-detail.component.scss',
})
export class ShipmentDetailComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(ShippingApiService);
  private readonly providers = inject(ShippingProvidersApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);
  private readonly toast = inject(ToastService);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly destroyRef = inject(DestroyRef);
  private readonly confirm = createConfirmAction();

  readonly shipmentPermissions = SHIPMENT_PERMISSIONS;
  readonly labelPermissions = SHIPMENT_LABEL_PERMISSIONS;
  readonly labelAccept = SHIPMENT_LABEL_EXTENSIONS.map((extension) => `.${extension}`).join(',');

  readonly status = signal<PageStatus>('loading');
  readonly errorMessage = signal('errors.generic');
  readonly shipment = signal<Shipment | null>(null);
  /**
   * A refetch of a shipment already on screen — after a status change or a
   * tracking edit. Kept apart from `status`, which would swap the whole page
   * for a loading block and throw the operator back to the top.
   */
  readonly refreshing = signal(false);
  readonly shippingCosts = signal<ShipmentCosts | null>(null);
  readonly shipmentId = signal<number | null>(null);

  readonly savingTracking = signal(false);
  readonly trackingError = signal<string | null>(null);
  readonly savingEvent = signal(false);
  readonly eventError = signal<string | null>(null);

  readonly labelProviderChoices = signal<ShipmentLabelProvider[]>([]);
  readonly labels = signal<readonly ShipmentLabel[]>([]);
  readonly labelsLoaded = signal(false);
  readonly labelError = signal<string | null>(null);
  readonly uploadingLabel = signal(false);
  readonly selectedLabelFile = signal<File | null>(null);
  readonly labelDragging = signal(false);

  readonly statusLabels = translatedComputed(() => shipmentStatusLabels(this.i18n));
  readonly dash = translatedComputed(() => this.i18n.instant('shipping.emptyValue'));
  readonly statusVariant = shipmentStatusVariant;

  readonly isTerminal = computed(() => isTerminalShipmentStatus(this.shipment()?.status ?? null));

  readonly availableStatuses = computed(() => this.shipment()?.manual_status_options ?? []);
  readonly eventStatuses = computed(() => {
    const current = this.shipment();
    return current && !current.is_voided
      ? [...new Set([current.status, ...this.availableStatuses()])].filter((status) => status !== null)
      : [];
  });
  readonly exceptionReason = this.fb.control('', [Validators.required, Validators.minLength(10), Validators.maxLength(1000)]);
  readonly exceptionFollowUp = this.fb.control('');
  readonly needsFollowUp = (action: ShipmentDeliveryExceptionAction) => action === 'record_retry' || action === 'assign_review';
  readonly exceptionBusy = signal(false);
  readonly exceptionError = signal<string | null>(null);
  private exceptionRequest?: { fingerprint: string; key: string };

  readonly tabs = computed(() => [
    { id: 'overview', labelKey: 'relationships.overview', icon: 'ri-information-line' },
    {
      id: 'timeline',
      labelKey: 'shipments.detail.timeline',
      icon: 'ri-time-line',
      count: this.shipment()?.events?.length ?? null,
    },
    {
      id: 'labels',
      labelKey: 'shipmentLabels.title',
      icon: 'ri-price-tag-3-line',
      permission: this.labelPermissions.show,
    },
  ]);

  readonly trackingForm = this.fb.group({
    carrier: this.fb.control<string>('', Validators.maxLength(255)),
    tracking_number: this.fb.control<string>('', Validators.maxLength(255)),
    tracking_url: this.fb.control<string>('', Validators.maxLength(255)),
  });

  readonly eventForm = this.fb.group({
    status: this.fb.control<ShipmentStatus>(ShipmentStatus.IN_TRANSIT, Validators.required),
    description: this.fb.control<string>(''),
    location: this.fb.control<string>('', Validators.maxLength(255)),
    occurred_at: this.fb.control<string>(''),
  });

  readonly providerSource: EntitySelectSource = (query) => {
    const id = this.shipmentId();
    if (id === null) return of(undefined);
    return this.providers.labelProviders(id).pipe(
      map((providers) => {
        this.labelProviderChoices.set(providers ?? []);
        const items = (providers ?? []).filter((provider) =>
          provider.name.toLowerCase().includes((query.search ?? '').toLowerCase()),
        );
        return {
          items,
          pagination: {
            total: items.length,
            per_page: items.length || 15,
            current_page: 1,
            last_page: 1,
            from: items.length ? 1 : null,
            to: items.length || null,
          },
        };
      }),
    );
  };

  readonly labelForm = this.fb.group({
    provider_id: this.fb.control<number | null>(null, Validators.required),
    tracking_number: this.fb.control<string>('', Validators.maxLength(255)),
  });

  private readonly selectedLabelProviderId = toSignal(
    this.labelForm.controls.provider_id.valueChanges,
    { initialValue: null },
  );
  readonly selectedLabelProvider = computed(() =>
    this.labelProviderChoices().find((provider) => provider.id === this.selectedLabelProviderId()),
  );
  readonly generatesLabel = computed(() =>
    ['test', 'carrier'].includes(this.selectedLabelProvider()?.label_mode ?? 'manual'),
  );

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const id = numericRouteId(params.get('id'));
      this.shipmentId.set(id);
      this.shippingCosts.set(null);
      if (id === null) {
        this.status.set('not-found');
        return;
      }
      this.load(id);
    });
  }

  reload(): void {
    const id = this.shipmentId();
    if (id !== null) {
      this.load(id);
    }
  }

  backToList(): void {
    void this.router.navigate(['/shipments']);
  }

  statusText(status: ShipmentStatus): string {
    return this.statusLabels()[status] ?? String(status);
  }

  formatDate(value: string | null): string {
    return formatBackendUtcDateTime(value, this.locale, 'medium', this.dash());
  }

  /** Only an absolute http(s) URL is rendered as a link. */
  trackingHref(value: string | null): string | null {
    return value && /^https?:\/\//i.test(value) ? value : null;
  }

  // ------------------------------------------------------------------
  // Status
  // ------------------------------------------------------------------

  changeStatus(target: ShipmentStatus): void {
    const id = this.shipmentId();
    if (id === null || !this.availableStatuses().includes(target)) {
      return;
    }

    this.confirm.run(
      {
        title: 'shipments.statusChange.title',
        body: 'shipments.statusChange.prompt',
        bodyParams: { status: this.statusText(target) },
        confirmLabel: 'shipments.statusChange.confirm',
        destructive: false,
      },
      () => this.api.updateShipment(id, { status: target }, formWriteOptions()),
      {
        success: 'shipments.statusChange.success',
        onSuccess: () => this.load(id),
        onError: (error) => this.handleMutationNotFound(error),
      },
    );
  }

  // ------------------------------------------------------------------
  // Tracking — its own route and its own permission
  // ------------------------------------------------------------------

  saveTracking(): void {
    const id = this.shipmentId();
    if (id === null || this.savingTracking()) {
      return;
    }

    this.trackingForm.markAllAsTouched();
    if (this.trackingForm.invalid) {
      this.trackingError.set('errors.generic');
      return;
    }

    this.trackingError.set(null);
    this.savingTracking.set(true);

    const raw = this.trackingForm.getRawValue();
    this.api
      .addTracking(
        id,
        {
          // Every field is nullable: a cleared box means "remove it", which is
          // `null`, not an empty string.
          carrier: blankToNull(raw.carrier),
          tracking_number: blankToNull(raw.tracking_number),
          tracking_url: blankToNull(raw.tracking_url),
        },
        formWriteOptions(),
      )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.savingTracking.set(false);
          this.toast.success('shipments.tracking.saved');
          // The route answers a message, not the shipment, so it is re-read.
          this.load(id);
        },
        error: (error: ApiError) => {
          this.savingTracking.set(false);
          this.trackingError.set(error.message || 'errors.generic');
        },
      });
  }

  // ------------------------------------------------------------------
  // Timeline
  // ------------------------------------------------------------------

  addEvent(): void {
    const id = this.shipmentId();
    if (id === null || this.savingEvent()) {
      return;
    }

    this.eventForm.markAllAsTouched();
    if (this.eventForm.invalid || !this.eventStatuses().includes(this.eventForm.controls.status.value)) {
      this.eventError.set(
        this.eventForm.controls.status.invalid ? 'shipments.events.errors.statusRequired' : null,
      );
      return;
    }

    this.eventError.set(null);
    this.savingEvent.set(true);

    const raw = this.eventForm.getRawValue();
    this.api
      .addEvent(
        id,
        {
          status: raw.status,
          description: blankToNull(raw.description),
          location: blankToNull(raw.location),
          occurred_at: blankToNull(raw.occurred_at),
        },
        formWriteOptions(),
      )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.savingEvent.set(false);
          this.eventForm.reset({
            status: this.shipment()?.status ?? ShipmentStatus.PENDING,
            description: '',
            location: '',
            occurred_at: '',
          });
          this.toast.success('shipments.events.added');
          // The route answers with the event; the shipment is re-read so the
          // timeline and the shipment's own status stay in step.
          this.load(id);
        },
        error: (error: ApiError) => {
          this.savingEvent.set(false);
          this.eventError.set(error.message || 'errors.generic');
        },
      });
  }

  // ------------------------------------------------------------------
  // Labels — a different module, nested under this shipment
  // ------------------------------------------------------------------

  pickLabelFile(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.selectedLabelFile.set(input.files?.[0] ?? null);
    // Allow re-picking the same file after clear.
    input.value = '';
  }

  onLabelDragOver(event: DragEvent): void {
    event.preventDefault();
    this.labelDragging.set(true);
  }

  onLabelDragLeave(event: DragEvent): void {
    event.preventDefault();
    this.labelDragging.set(false);
  }

  onLabelDrop(event: DragEvent): void {
    event.preventDefault();
    this.labelDragging.set(false);
    this.selectedLabelFile.set(event.dataTransfer?.files?.[0] ?? null);
  }

  clearLabelFile(): void {
    this.selectedLabelFile.set(null);
  }

  readableLabelSize(bytes: number): string {
    const kb = bytes / 1024;
    return kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${Math.round(kb)} KB`;
  }

  uploadLabel(): void {
    const id = this.shipmentId();
    const file = this.selectedLabelFile();
    if (id === null || this.uploadingLabel()) {
      return;
    }
    if (!file && !this.generatesLabel()) {
      this.labelError.set('shipmentLabels.errors.fileRequired');
      return;
    }

    this.labelForm.markAllAsTouched();
    if (this.labelForm.invalid) {
      this.labelError.set('shipmentLabels.errors.providerRequired');
      return;
    }

    this.labelError.set(null);
    this.uploadingLabel.set(true);

    const raw = this.labelForm.getRawValue();
    this.providers
      .createLabel(
        id,
        {
          label: this.generatesLabel() ? undefined : (file ?? undefined),
          provider_id: raw.provider_id as number,
          tracking_number: blankToNull(raw.tracking_number),
        },
        formWriteOptions(),
      )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.uploadingLabel.set(false);
          this.selectedLabelFile.set(null);
          this.labelForm.reset({ provider_id: null, tracking_number: '' });
          this.toast.success('shipmentLabels.uploaded');
          this.load(id);
        },
        error: (error: ApiError) => {
          this.uploadingLabel.set(false);
          this.labelError.set(error.message || 'errors.generic');
        },
      });
  }

  confirmDeleteLabel(label: ShipmentLabel): void {
    const id = this.shipmentId();
    if (id === null) {
      return;
    }

    this.confirm.run(
      {
        title: 'shipmentLabels.delete.title',
        body: 'shipmentLabels.delete.prompt',
        confirmLabel: 'shipmentLabels.actions.delete',
        destructive: true,
      },
      () => this.providers.destroyLabel(id, label.id),
      {
        success: 'shipmentLabels.delete.success',
        onSuccess: () => this.refreshLabels(id),
      },
    );
  }

  private refreshLabels(id: number): void {
    this.labelError.set(null);
    this.providers
      .listLabels(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          this.labels.set(result ?? []);
          this.labelsLoaded.set(true);
        },
        error: (error: ApiError) => {
          this.labelsLoaded.set(true);
          this.labelError.set(error.message || 'errors.generic');
        },
      });
  }

  readonly recordException = (action: ShipmentDeliveryExceptionAction): void => {
    const shipment = this.shipment();
    if (!shipment?.delivery_exception_actions?.includes(action) || this.exceptionBusy()) return;
    this.exceptionReason.markAsTouched();
    const reason = this.exceptionReason.value.trim();
    if (this.exceptionReason.invalid || reason.length < 10) return;
    const exceptionId = action === 'report_attempt' ? undefined : shipment.delivery_exception?.id;
    let followUpAt: string | undefined;
    if (this.needsFollowUp(action)) {
      const followUp = new Date(this.exceptionFollowUp.value);
      if (!Number.isFinite(followUp.getTime()) || followUp.getTime() <= Date.now()) {
        this.exceptionError.set('deliveryOperations.followUpRequired');
        return;
      }
      followUpAt = followUp.toISOString();
    }
    const fingerprint = JSON.stringify([shipment.id, action, reason, exceptionId, followUpAt]);
    if (this.exceptionRequest?.fingerprint !== fingerprint) {
      this.exceptionRequest = { fingerprint, key: crypto.randomUUID() };
    }
    this.exceptionBusy.set(true);
    this.exceptionError.set(null);
    this.api.recordDeliveryException(shipment.id, {
      action, reason, exception_id: exceptionId, follow_up_at: followUpAt, idempotency_key: this.exceptionRequest.key,
    }, formWriteOptions()).pipe(
      finalize(() => this.exceptionBusy.set(false)),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: () => {
        this.exceptionRequest = undefined;
        this.exceptionReason.reset();
        this.exceptionFollowUp.reset();
        this.load(shipment.id);
      },
      error: (error: ApiError) => this.exceptionError.set(error.message || 'errors.generic'),
    });
  };

  private load(id: number): void {
    // First paint blanks to the loading block; a refetch of a record already
    // on screen only dims it, so the page does not jump.
    if (this.shipment() !== null) {
      this.refreshing.set(true);
    } else {
      this.status.set('loading');
    }

    this.api
      .showShipment(id)
      .pipe(
        finalize(() => this.refreshing.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (shipment) => {
          if (!shipment) {
            this.status.set('not-found');
            this.shipment.set(null);
            return;
          }
          this.shipment.set(shipment);
          this.eventForm.controls.status.setValue(shipment.status ?? ShipmentStatus.PENDING);
          this.trackingForm.reset({
            carrier: shipment.carrier ?? '',
            tracking_number: shipment.tracking_number ?? '',
            tracking_url: shipment.tracking_url ?? '',
          });
          this.status.set('ready');
          if (this.permissions.has(this.session.tenantAdmin()?.role, 'shipping-rate-quotes.show')) {
            this.api.shipmentCosts(id, formWriteOptions()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
              next: (costs) => {
                if (id === this.shipmentId()) this.shippingCosts.set(costs ?? null);
              },
              error: () => {
                if (id === this.shipmentId()) this.shippingCosts.set(null);
              },
            });
          }
          // A second request, but only for a role that may read labels — the
          // tab's content is lazy while its data is not, and `matTabContent`
          // gives no hook to fetch on first open.
          if (this.permissions.has(this.session.tenantAdmin()?.role, this.labelPermissions.show)) {
            this.refreshLabels(id);
          }
        },
        error: (error: ApiError) => {
          if (error.statusCode === 404) {
            this.status.set('not-found');
            this.shipment.set(null);
            return;
          }
          this.errorMessage.set(error.message || 'errors.generic');
          this.status.set('error');
        },
      });
  }

  private handleMutationNotFound(error: ApiError): boolean {
    if (error.statusCode === 404) {
      this.status.set('not-found');
      this.shipment.set(null);
      return true;
    }
    return false;
  }
}

/** A cleared box means "remove this", which the API spells `null`. */
function blankToNull(value: string): string | null {
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}
import { BostaBookingComponent } from './bosta-booking.component';
