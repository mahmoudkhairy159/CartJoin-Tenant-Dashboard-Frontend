import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { TranslatePipe } from '@ngx-translate/core';
import { Observable, finalize } from 'rxjs';

import { SessionStore } from '@core/auth/session.store';
import { ApiError } from '@core/models/api-error.model';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
import { StorefrontDomain, StorefrontDomainsApi } from '../../services/storefront-domains-api.service';

@Component({
  selector: 'app-storefront-domains-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MatDialogModule, MatFormFieldModule, MatInputModule, ReactiveFormsModule, TranslatePipe],
  template: `
    <div class="create-dialog-box app-dialog">
      <h2 mat-dialog-title>{{ 'storefront.domains.title' | translate }}</h2>
      <div mat-dialog-content>
        <p>{{ 'storefront.domains.help' | translate }}</p>
        @if (error(); as message) { <p role="alert">{{ message | translate }}</p> }
        @if (owner()) {
          <form [formGroup]="claimForm" (ngSubmit)="claim()" class="d-flex flex-wrap align-items-center gap-2">
            <mat-form-field appearance="fill">
              <mat-label>{{ 'storefront.domains.hostname' | translate }}</mat-label>
              <input matInput formControlName="hostname" type="text" dir="ltr" autocapitalize="none" spellcheck="false"
                autocomplete="off" placeholder="shop.example.com" />
            </mat-form-field>
            <button mat-flat-button type="submit" [disabled]="busy() || claimForm.invalid">
              {{ 'storefront.domains.add' | translate }}
            </button>
          </form>
        }
        @if (loading()) { <p role="status">{{ 'storefront.settings.loading' | translate }}</p> }
        @for (domain of domains(); track domain.id) {
          <section class="mb-16 border rounded p-3">
            <h3><bdi>{{ domain.hostname }}</bdi></h3>
            <p>{{ ('storefront.domains.' + domain.status) | translate }}
              @if (domain.is_primary) { · {{ 'storefront.domains.primary' | translate }} }
            </p>
            @if (domain.status === 'pending' && domain.txt_name && domain.txt_value) {
              <p>{{ 'storefront.domains.dnsHelp' | translate }}</p>
              <dl>
                <dt>{{ 'storefront.domains.txtName' | translate }}</dt>
                <dd><code dir="ltr">{{ domain.txt_name }}</code></dd>
                <dt>{{ 'storefront.domains.txtValue' | translate }}</dt>
                <dd><code dir="ltr">{{ domain.txt_value }}</code></dd>
              </dl>
            }
            @if (domain.canonical_url) {
              <a [href]="domain.canonical_url" target="_blank" rel="noopener noreferrer"><bdi>{{ domain.canonical_url }}</bdi></a>
            }
            @if (owner() && domain.status !== 'revoked') {
              <div class="d-flex flex-wrap gap-2">
                @if (domain.status === 'pending') {
                  <button mat-button type="button" [disabled]="busy()" (click)="verify(domain.id)">{{ 'storefront.domains.verify' | translate }}</button>
                }
                @if (domain.status === 'verified' && !domain.is_primary) {
                  <button mat-button type="button" [disabled]="busy()" (click)="primary(domain.id)">{{ 'storefront.domains.setPrimary' | translate }}</button>
                }
                <button mat-button type="button" [disabled]="busy()" (click)="revoke(domain)">{{ 'storefront.domains.revoke' | translate }}</button>
              </div>
            }
          </section>
        } @empty {
          @if (!loading() && !error()) { <p>{{ 'storefront.domains.empty' | translate }}</p> }
        }
      </div>
      <mat-dialog-actions align="end">
        <button mat-button type="button" (click)="dialog.close()">{{ 'dialog.close' | translate }}</button>
      </mat-dialog-actions>
    </div>
  `,
})
export class StorefrontDomainsDialogComponent {
  readonly dialog = inject(MatDialogRef<StorefrontDomainsDialogComponent>);
  private readonly api = inject(StorefrontDomainsApi);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly session = inject(SessionStore);
  private readonly destroyRef = inject(DestroyRef);
  private readonly confirm = createConfirmAction();
  readonly owner = computed(() => Boolean(this.session.tenantAdmin()?.is_owner));
  readonly claimForm = this.fb.group({ hostname: ['', [Validators.required, Validators.maxLength(253)]] });
  readonly domains = signal<StorefrontDomain[]>([]);
  readonly loading = signal(false);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);

  constructor() {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.api.list().pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.loading.set(false))).subscribe({
      next: (domains) => this.domains.set(domains ?? []),
      error: (failure: ApiError) => this.error.set(failure.errors?.['hostname']?.[0] ?? (failure.message || 'errors.generic')),
    });
  }

  claim(): void {
    const hostname = this.claimForm.controls.hostname.value.trim();
    if (this.claimForm.valid && hostname) {
      this.write(this.api.claim(hostname), () => this.claimForm.reset());
    }
  }

  verify(id: number): void {
    this.write(this.api.verify(id));
  }

  primary(id: number): void {
    this.write(this.api.primary(id));
  }

  revoke(domain: StorefrontDomain): void {
    if (!this.owner() || this.busy()) return;
    this.confirm.run(
      { title: 'storefront.domains.revoke', body: 'storefront.domains.revokePrompt',
        bodyParams: { hostname: domain.hostname }, confirmLabel: 'storefront.domains.revoke', destructive: true },
      () => this.api.revoke(domain.id),
      { success: 'storefront.domains.revoked', onSuccess: () => this.load() },
    );
  }

  private write(request: Observable<unknown>, onSuccess?: () => void): void {
    if (!this.owner() || this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    request.pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.busy.set(false))).subscribe({
      next: () => {
        onSuccess?.();
        this.load();
      },
      error: (failure: ApiError) => this.error.set(failure.errors?.['hostname']?.[0] ?? (failure.message || 'errors.generic')),
    });
  }
}
