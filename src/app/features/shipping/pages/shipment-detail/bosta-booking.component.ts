import { ChangeDetectionStrategy, Component, DestroyRef, effect, inject, input, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';
import { finalize, Observable, Subscription } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { downloadBlob } from '@shared/utils/download-blob';

interface BostaBooking {
  available: boolean;
  can_book?: boolean;
  booking_blocker?: { code: string; message: string } | null;
  status: 'queued' | 'submitting' | 'review' | 'booked' | 'failed' | 'closed' | null;
  tracking_number?: string;
  cod_due?: string;
  cod_collected?: string | null;
  cod_reported?: string | null;
  carrier_state?: number | null;
  exception_code?: number | null;
  waybill_available?: boolean;
  waybill_needs_review?: boolean;
}

@Component({
  selector: 'app-bosta-booking',
  standalone: true,
  imports: [ActionButtonComponent, AlertComponent, FormsModule, TranslatePipe, HasPermissionDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (booking(); as value) {
      @if (value.available || value.status) {
        <section class="card mt-3">
          <div class="card-body">
            <div class="d-flex justify-content-between gap-2">
              <h3 class="h5">{{ 'bostaBooking.title' | translate }}</h3>
              <app-action-button icon="ri-refresh-line" (clicked)="reload()">
                {{ 'bostaBooking.refresh' | translate }}
              </app-action-button>
            </div>
            @if (!value.available) {
              <p>{{ 'bostaBooking.disabled' | translate }}</p>
            }
            @if (value.available && value.can_book === false && value.booking_blocker) {
              <p role="status">{{ value.booking_blocker.message }}</p>
            }
            @if (value.status) {
              <p>{{ 'bostaBooking.status.' + value.status | translate }}</p>
            }
            @if (value.tracking_number) {
              <p>{{ 'bostaBooking.tracking' | translate }} <bdi>{{ value.tracking_number }}</bdi></p>
            }
            @if (value.carrier_state) {
              <p>{{ 'bostaBooking.carrier-state' | translate }} <bdi>{{ value.carrier_state }}</bdi>
                @if (value.exception_code) { <bdi>({{ value.exception_code }})</bdi> }
              </p>
            }
            @if (value.cod_due && value.cod_due !== '0.00') {
              <dl>
                <dt>{{ 'bostaBooking.cod-due' | translate }}</dt><dd><bdi>{{ value.cod_due }} EGP</bdi></dd>
                <dt>{{ 'bostaBooking.cod-collected' | translate }}</dt><dd><bdi>{{ value.cod_collected ?? '—' }}</bdi></dd>
              </dl>
              @if (value.cod_reported !== null && value.cod_reported !== undefined && value.cod_due !== value.cod_collected) {
                <app-alert tone="warning">{{ 'bostaBooking.cod-mismatch' | translate }}</app-alert>
              }
            }
            @if (value.waybill_available) {
              <app-action-button icon="ri-download-2-line" [disabled]="busy()" (clicked)="download()">
                {{ 'bostaBooking.waybill' | translate }}
              </app-action-button>
            } @else if (value.waybill_needs_review) {
              <p>{{ 'bostaBooking.waybill-review' | translate }}</p>
            }
            <ng-container *appHasPermission="'shipping-labels.create'">
              @if (value.available && value.can_book !== false && (!value.status || value.status === 'failed')) {
                <form class="row g-2 align-items-end" (ngSubmit)="request()">
                  <div class="col-sm">
                    <label class="d-block" for="bosta-district">{{ 'bostaBooking.district' | translate }}</label>
                    <input id="bosta-district" class="form-control" name="district" [(ngModel)]="district" dir="ltr" required
                      aria-describedby="bosta-district-hint" />
                    <p class="app-field-hint" id="bosta-district-hint">{{ 'bostaBooking.districtHint' | translate }}</p>
                  </div>
                  <div class="col-sm">
                    <label class="d-block" for="bosta-size">{{ 'bostaBooking.size' | translate }}</label>
                    <select id="bosta-size" class="form-select" name="size" [(ngModel)]="size">
                      @for (sizeOption of sizes; track sizeOption) {
                        <option [value]="sizeOption">{{ 'bostaBooking.sizes.' + sizeOption | translate }}</option>
                      }
                    </select>
                  </div>
                  <div class="col-sm-auto">
                    <app-action-button variant="primary" type="submit" [disabled]="!district.trim()" [loading]="busy()">
                      {{ 'bostaBooking.book' | translate }}
                    </app-action-button>
                  </div>
                </form>
              } @else if (value.status === 'queued') {
                <app-action-button variant="danger" [disabled]="busy()" (clicked)="withdraw()">
                  {{ 'bostaBooking.withdraw' | translate }}
                </app-action-button>
              } @else if (value.available && value.status === 'review') {
                <form class="row g-2 align-items-end" (ngSubmit)="recover()">
                  <label class="col-sm">{{ 'bostaBooking.tracking' | translate }}
                    <input #trackingInput="ngModel" class="form-control" name="tracking" [(ngModel)]="tracking"
                      dir="ltr" maxlength="90" pattern="[A-Za-z0-9_\\-]{1,90}" required />
                  </label>
                  <div class="col-sm-auto">
                    <app-action-button variant="primary" type="submit" [disabled]="!!trackingInput.invalid" [loading]="busy()">
                      {{ 'bostaBooking.recover' | translate }}
                    </app-action-button>
                  </div>
                </form>
              }
            </ng-container>
            @if (error()) {
              <p role="alert" class="text-danger mt-2">{{ 'bostaBooking.failed' | translate }}</p>
            }
          </div>
        </section>
      }
    }
  `,
})
export class BostaBookingComponent {
  private readonly api = inject(ApiClient);
  private readonly destroy = inject(DestroyRef);
  readonly shipmentId = input.required<number>();
  readonly booking = signal<BostaBooking | null>(null);
  readonly busy = signal(false);
  readonly error = signal(false);
  readonly sizes = ['SMALL', 'MEDIUM', 'LARGE'] as const;
  district = '';
  size: (typeof this.sizes)[number] = 'MEDIUM';
  tracking = '';
  private requestSubscription?: Subscription;

  constructor() {
    effect(() => {
      const id = this.shipmentId();
      untracked(() => {
        this.requestSubscription?.unsubscribe();
        this.booking.set(null);
        this.observe(this.api.get<BostaBooking>(this.path(id)));
      });
    });
  }

  reload(): void {
    if (!this.busy()) this.observe(this.api.get<BostaBooking>(this.path()));
  }

  request(): void {
    const booking = this.booking();
    const district = this.district.trim();
    if (!this.busy() && booking?.available && booking.can_book !== false && (booking.status === null || booking.status === 'failed') && district) {
      this.observe(this.api.post<BostaBooking>(this.path(), { district_id: district, size: this.size }));
    }
  }

  recover(): void {
    const booking = this.booking();
    const tracking = this.tracking.trim();
    if (!this.busy() && booking?.available && booking.status === 'review' && /^[A-Za-z0-9_-]{1,90}$/.test(tracking)) {
      this.observe(this.api.post<BostaBooking>(this.path() + '/recover', { tracking_number: tracking }));
    }
  }

  withdraw(): void {
    if (!this.busy()) this.observe(this.api.post<BostaBooking>(this.path() + '/withdraw'));
  }

  download(): void {
    if (this.busy()) return;
    const id = this.shipmentId();
    this.busy.set(true);
    this.error.set(false);
    this.requestSubscription = this.api.getBlob(this.path(id) + '/waybill').pipe(
      takeUntilDestroyed(this.destroy),
      finalize(() => this.busy.set(false)),
    ).subscribe({
      next: (pdf) => downloadBlob(pdf, `bosta-waybill-${id}.pdf`),
      error: () => this.error.set(true),
    });
  }

  private observe(request: Observable<BostaBooking | undefined>): void {
    this.busy.set(true);
    this.error.set(false);
    this.requestSubscription = request.pipe(
      takeUntilDestroyed(this.destroy),
      finalize(() => this.busy.set(false)),
    ).subscribe({
      next: (data) => this.booking.set(data ?? null),
      error: () => this.error.set(true),
    });
  }

  private path(id = this.shipmentId()): string {
    return `shipments/${id}/bosta-booking`;
  }
}
