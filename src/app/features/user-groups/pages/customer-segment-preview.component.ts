import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { finalize } from 'rxjs';
import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { CustomerSegmentCriteria, CustomerSegmentPreview, CustomerSegmentVersion } from '@domain/models/price-list.model';
import { USER_GROUP_PERMISSIONS } from '@features/price-lists/price-lists.permissions';
import { PriceListsApiService } from '@features/price-lists/services/price-lists-api.service';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';

@Component({
  selector: 'app-customer-segment-preview',
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    HasPermissionDirective,
    ActionButtonComponent,
    AlertComponent,
    EntityCardComponent,
    LoadingBlockComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-entity-card [title]="'userGroups.segment.title' | translate">
      <div entityCardActions class="d-flex">
        <app-action-button routerLink=".." variant="secondary">
          {{ (groupId ? 'userGroups.detail.title' : 'userGroups.list.title') | translate }}
        </app-action-button>
      </div>
      <p class="app-field-hint">{{ 'userGroups.segment.description' | translate }}</p>
      @if (groupId) {
        <div class="segment-preview__revision">
          @if (current(); as version) {
            <strong>{{ 'userGroups.segment.revision' | translate: { revision: version.revision } }}</strong>
            @if (version.match_count !== null) {
              <p>{{ 'userGroups.segment.matches' | translate: { count: version.match_count } }}</p>
            }
            @if (version.evaluation_failed_at) {
              <app-alert tone="danger" [autofocus]="false">
                {{ 'userGroups.segment.evaluationFailed' | translate }}
              </app-alert>
            } @else if (!version.evaluated_at) {
              <p role="status">{{ 'userGroups.segment.pending' | translate }}</p>
            }
            <app-action-button *appHasPermission="permissions.update" variant="secondary"
              [disabled]="busy()" (clicked)="requestRefresh()">
              {{ 'userGroups.segment.retry' | translate }}
            </app-action-button>
          }
          <app-action-button variant="secondary" [disabled]="busy()" (clicked)="loadVersion()">
            {{ 'userGroups.segment.checkStatus' | translate }}
          </app-action-button>
        </div>
      }
      <div class="segment-preview__presets">
        <app-action-button variant="secondary" [disabled]="busy()" (clicked)="preset(30, 1)">
          {{ 'userGroups.segment.recent' | translate }}
        </app-action-button>
        <app-action-button variant="secondary" [disabled]="busy()" (clicked)="preset(90, 2)">
          {{ 'userGroups.segment.repeat' | translate }}
        </app-action-button>
      </div>
      <form [formGroup]="form" (ngSubmit)="preview()" [attr.aria-busy]="busy()">
        <div class="segment-preview__fields">
          <div class="tagus-form-group">
            <label for="segment-days">{{ 'userGroups.segment.days' | translate }}</label>
            <input id="segment-days" class="input-control" type="number" dir="ltr"
              formControlName="days" min="1" max="365" />
          </div>
          <div class="tagus-form-group">
            <label for="segment-orders">{{ 'userGroups.segment.minimumOrders' | translate }}</label>
            <input id="segment-orders" class="input-control" type="number" dir="ltr"
              formControlName="minimumOrders" min="1" max="10000" />
          </div>
          <div class="tagus-form-group">
            <label for="segment-spend">{{ 'userGroups.segment.minimumSpend' | translate }}</label>
            <input id="segment-spend" class="input-control" inputmode="decimal" dir="ltr"
              formControlName="minimumSpend" maxlength="13" pattern="[0-9]{1,10}([.][0-9]{1,2})?" />
          </div>
        </div>
        <div class="app-form-actions">
          <app-action-button type="submit" variant="primary" [disabled]="busy() || form.invalid">
            {{ 'userGroups.segment.calculate' | translate }}
          </app-action-button>
        </div>
      </form>
      @if (busy()) {
        <app-loading-block [label]="'loading.skeleton' | translate" [repeat]="2" />
      }
      @if (failed()) {
        <app-alert tone="danger" [autofocus]="false">{{ 'errors.generic' | translate }}</app-alert>
      }
      @if (result(); as preview) {
        <div class="segment-preview__result">
          <p role="status">{{ 'userGroups.segment.matches' | translate: { count: preview.count } }}
            @if (preview.currency_code) { <bdi>({{ preview.currency_code }})</bdi> }
          </p>
          @if (groupId && versionLoaded()) {
            <app-action-button *appHasPermission="permissions.update" variant="primary"
              [disabled]="busy()" (clicked)="publish()">{{ 'userGroups.segment.publish' | translate }}</app-action-button>
          }
        </div>
      }
    </app-entity-card>
  `,
  styles: `
    .segment-preview__revision,
    .segment-preview__result,
    .segment-preview__presets {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--appSpace3);
      margin-block: var(--appSpace4);
    }

    .segment-preview__revision,
    .segment-preview__result {
      padding: var(--appSpace3);
      border-radius: var(--appRadiusCard);
      background: var(--appMutedSurfaceColor);
    }

    .segment-preview__revision p,
    .segment-preview__result p {
      margin: 0;
    }

    .segment-preview__fields {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 13rem), 1fr));
      align-items: end;
      gap: var(--appSpace3);
    }
  `,
})
export class CustomerSegmentPreviewComponent {
  private readonly api = inject(PriceListsApiService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(NonNullableFormBuilder);
  readonly groupId = Number(inject(ActivatedRoute).snapshot.paramMap.get('id'));
  readonly permissions = USER_GROUP_PERMISSIONS;
  readonly current = signal<CustomerSegmentVersion | null>(null);
  readonly versionLoaded = signal(false);
  readonly busy = signal(false);
  readonly failed = signal(false);
  readonly result = signal<CustomerSegmentPreview | null>(null);
  readonly form = this.fb.group({
    days: [30, [Validators.required, Validators.min(1), Validators.max(365)]],
    minimumOrders: [1, [Validators.required, Validators.min(1), Validators.max(10000)]],
    minimumSpend: ['', Validators.pattern(/^[0-9]{1,10}([.][0-9]{1,2})?$/)],
  });

  constructor() {
    this.form.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.result.set(null));
    if (this.groupId) this.loadVersion(true);
  }

  preset(days: number, minimumOrders: number): void {
    this.form.setValue({ days, minimumOrders, minimumSpend: '' });
    this.preview();
  }

  preview(): void {
    if (this.form.invalid || this.busy()) return;
    this.busy.set(true);
    this.failed.set(false);
    this.result.set(null);
    this.form.disable({ emitEvent: false });
    this.api.previewCustomerSegment(this.criteria()).pipe(finalize(() => {
      this.form.enable({ emitEvent: false });
      this.busy.set(false);
    }), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (result) => this.result.set(result ?? null),
      error: () => this.failed.set(true),
    });
  }

  loadVersion(prefill = false): void {
    if (!this.groupId || this.busy()) return;
    this.busy.set(true);
    this.failed.set(false);
    this.api.showCustomerSegment(this.groupId).pipe(
      finalize(() => this.busy.set(false)), takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: (version) => {
        this.current.set(version ?? null);
        this.versionLoaded.set(true);
        if (prefill && version) {
          this.form.setValue({ days: version.days, minimumOrders: version.minimum_orders, minimumSpend: version.minimum_net_spend ?? '' });
        }
      },
      error: () => this.failed.set(true),
    });
  }

  publish(): void {
    if (!this.groupId || !this.result() || !this.versionLoaded() || this.busy()) return;
    this.busy.set(true);
    this.failed.set(false);
    this.api.publishCustomerSegment(this.groupId, this.criteria(), this.current()?.revision ?? 0)
      .pipe(finalize(() => this.busy.set(false)), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (version) => {
        this.current.set(version ?? null);
        this.result.set(null);
      },
      error: () => this.failed.set(true),
    });
  }

  requestRefresh(): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.failed.set(false);
    this.api.refreshCustomerSegment(this.groupId).pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.loadVersion();
        },
        error: () => {
          this.busy.set(false);
          this.failed.set(true);
        },
      });
  }

  private criteria(): CustomerSegmentCriteria {
    const { days, minimumOrders, minimumSpend } = this.form.getRawValue();
    return { days, minimum_orders: minimumOrders, minimum_net_spend: minimumSpend || null };
  }
}
