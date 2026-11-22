import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatChipsModule } from '@angular/material/chips';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { catchError, of, startWith, tap } from 'rxjs';

import { PermissionKey } from '@core/authorization/permission-keys';
import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { CanLeaveWithUnsavedChanges } from '@core/guards/unsaved-changes.guard';
import { ApiError } from '@core/models/api-error.model';
import { TenantAdminOption } from '@domain/models/tenant-admin.model';
import { Tenant } from '@domain/models/tenant.model';
import { TenantAdminsApiService } from '@features/tenant-admins/services/tenant-admins-api.service';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { PasswordFieldComponent } from '@shared/components/password-field/password-field.component';
import { PageStatus } from '@shared/utils/page-status';
import { MyStoreApiService } from '../../services/my-store-api.service';
import { OwnershipTransferApi } from '../../services/ownership-transfer-api.service';

type CandidatesStatus = 'loading' | 'ready' | 'empty' | 'forbidden' | 'error';

const TENANT_ADMINS_SHOW = 'tenant-admins.show' satisfies PermissionKey;

/**
 * Who owns the store.
 *
 * `POST /me/update-owners` **replaces the whole owner set** — `owner_ids` is the
 * complete list, not a delta — so an empty selection would leave the store with
 * no owner at all. The backend's `required|array` does not stop that, so the
 * save button is held until at least one owner remains and the reason is spelled
 * out rather than left to a 422.
 *
 * Candidates come from the store's own staff list, which needs
 * `tenant-admins.show`. An operator may hold `my-tenant-management.update-owners`
 * without it; in that case the current owners still render (they arrive embedded
 * in `GET /me`) and only the picker is withheld, so the screen degrades to
 * read-only instead of looking broken.
 */
@Component({
  selector: 'app-my-store-owners',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    PasswordFieldComponent,
    RouterLink,
    TranslatePipe,
    MatAutocompleteModule,
    MatButtonModule,
    MatCardModule,
    MatChipsModule,
    MatFormFieldModule,
    MatInputModule,
    ActionButtonComponent,
    EmptyStateComponent,
    EntityLinkComponent,
    ErrorStateComponent,
    LoadingBlockComponent,
  ],
  template: `
    @if (status() === 'loading') {
      <mat-card class="mb-25 tagus-card">
        <mat-card-content>
          <app-loading-block layout="cards" [label]="'myStore.detail.loading' | translate" />
        </mat-card-content>
      </mat-card>
    } @else if (status() === 'error') {
      <mat-card class="mb-25 tagus-card">
        <mat-card-content>
          <app-error-state
            [title]="'myStore.detail.error.title' | translate"
            [message]="errorMessage() | translate"
            [retryLabel]="'actions.retry' | translate"
            (retry)="reload()"
          />
        </mat-card-content>
      </mat-card>
    } @else if (tenant(); as current) {
      <mat-card class="mb-25 tagus-card">
        <mat-card-header class="border-bottom">
          <h5 class="mb-0">{{ 'myStore.owners.title' | translate }}</h5>
        </mat-card-header>
        <mat-card-content>
          <div class="alert alert-warning mb-25" role="status" data-testid="owners-replace-notice">
            {{ 'myStore.owners.replaceNotice' | translate }}
          </div>

          <p class="muted-color mb-20">
            <bdi dir="auto">{{ current.name }}</bdi>
          </p>

          @if (selected().length === 0) {
            <div class="mb-20" data-testid="owners-none-assigned">
              <app-empty-state
                icon="ri-user-star-line"
                [title]="'myStore.owners.noneAssigned.title' | translate"
                [description]="'myStore.owners.noneAssigned.description' | translate"
              />
            </div>
          } @else {
            <mat-chip-set
              class="mb-20"
              data-testid="owners-selected-chips"
              [attr.aria-label]="'myStore.owners.selectedLabel' | translate"
            >
              @for (owner of selected(); track owner.id) {
                <!--
                  The name links to the staff record; the chip's own remove
                  button is a separate control, and app-entity-link stops the
                  click from travelling any further.
                -->
                <mat-chip (removed)="removeOwner(owner.id)">
                  <app-entity-link type="tenant-admin" [id]="owner.id"
                    ><bdi dir="auto">{{ owner.name }}</bdi></app-entity-link
                  >
                  — {{ owner.email }}
                  <button
                    matChipRemove
                    type="button"
                    [attr.aria-label]="
                      'myStore.owners.removeOwner' | translate: { name: owner.name }
                    "
                  >
                    <i class="ri-close-line" aria-hidden="true"></i>
                  </button>
                </mat-chip>
              }
            </mat-chip-set>
          }

          @if (candidatesStatus() === 'loading') {
            <app-loading-block layout="cards" [label]="'myStore.detail.loading' | translate" />
          } @else if (candidatesStatus() === 'forbidden') {
            <div data-testid="owners-cannot-view">
              <app-empty-state
                icon="ri-lock-line"
                [title]="'myStore.owners.cannotViewStaff' | translate"
              />
            </div>
          } @else if (candidatesStatus() === 'empty') {
            <div data-testid="owners-no-staff">
              <app-empty-state
                icon="ri-user-unfollow-line"
                [title]="'myStore.owners.noStaff' | translate"
              />
            </div>
          } @else if (candidatesStatus() === 'error') {
            <app-error-state
              [title]="'myStore.detail.error.title' | translate"
              [message]="candidatesError() | translate"
              [retryLabel]="'actions.retry' | translate"
              (retry)="reloadCandidates()"
            />
          } @else {
            <div class="tagus-form-group without-icon mb-20">
              <mat-form-field appearance="fill" subscriptSizing="dynamic" class="w-100">
                <mat-label>{{ 'myStore.owners.placeholder' | translate }}</mat-label>
                <input
                  matInput
                  type="text"
                  data-testid="owners-search"
                  [formControl]="searchControl"
                  [matAutocomplete]="auto"
                />
                <mat-autocomplete
                  #auto="matAutocomplete"
                  (optionSelected)="selectOwner($event.option.value)"
                >
                  @for (candidate of filteredCandidates(); track candidate.id) {
                    <mat-option [value]="candidate">
                      <bdi dir="auto">{{ candidate.name }}</bdi> — {{ candidate.email }}
                    </mat-option>
                  }
                </mat-autocomplete>
              </mat-form-field>
            </div>
          }

          @if (ownersChanged() && selected().length === 0) {
            <div
              class="alert alert-warning mb-20"
              role="alert"
              data-testid="owners-last-owner-blocked"
            >
              {{ 'myStore.owners.lastOwnerRequired' | translate }}
            </div>
          }

          @if (isCurrentOwner() && ownersChanged() && selected().length === 1) {
            <div class="mb-20">
              <label class="d-block" for="ownership-transfer-reason">{{ 'myStore.owners.transferReason' | translate }}</label>
              <textarea #note id="ownership-transfer-reason" class="input-control" rows="2" maxlength="500" required
                (input)="reason.set(note.value.trim())"></textarea>
              <app-password-field [formControl]="currentPassword" [label]="'myStore.owners.currentPassword' | translate"
                autocomplete="current-password" [required]="true" appearance="fill" />
            </div>
          }
          <div class="d-flex flex-wrap gap-2">
            <app-action-button
              variant="primary"
              icon="ri-save-line"
              testId="save-owners"
              [disabled]="!canSave()"
              (clicked)="confirmSave()"
            >
              {{ 'myStore.owners.actions.save' | translate }}
            </app-action-button>
            <a mat-button routerLink="/my-store">
              {{ 'myStore.owners.actions.cancel' | translate }}
            </a>
          </div>
        </mat-card-content>
      </mat-card>
    }
  `,
  styles: `
    .w-100 {
      width: 100%;
    }
  `,
})
export class MyStoreOwnersComponent implements CanLeaveWithUnsavedChanges {
  private readonly api = inject(MyStoreApiService);
  private readonly staffApi = inject(TenantAdminsApiService);
  private readonly router = inject(Router);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly transferApi = inject(OwnershipTransferApi);
  private readonly destroyRef = inject(DestroyRef);
  private readonly confirm = createConfirmAction();
  private saved = false;

  readonly status = signal<PageStatus>('loading');
  readonly candidatesStatus = signal<CandidatesStatus>('loading');
  readonly errorMessage = signal('errors.generic');
  readonly candidatesError = signal('errors.generic');
  readonly tenant = signal<Tenant | null>(null);
  readonly candidates = signal<readonly TenantAdminOption[]>([]);
  readonly selected = signal<readonly TenantAdminOption[]>([]);
  private readonly initialOwnerIds = signal<readonly number[]>([]);

  readonly searchControl = new FormControl('', { nonNullable: true });
  readonly currentPassword = new FormControl('', { nonNullable: true });
  readonly password = signal('');
  readonly searchTerm = signal('');
  readonly reason = signal('');
  readonly isCurrentOwner = computed(() => Boolean(this.session.tenantAdmin()?.is_owner));

  readonly ownersChanged = computed(
    () => ownerIdKey(this.selected()) !== ownerIdKey(this.initialOwnerIds()),
  );

  readonly canSave = computed(() => this.isCurrentOwner() && this.ownersChanged()
    && this.selected().length === 1 && Boolean(this.reason() && this.password()));

  readonly filteredCandidates = computed(() => {
    const term = this.searchTerm().trim().toLowerCase();
    const selectedIds = new Set(this.selected().map((owner) => owner.id));
    return this.candidates().filter((candidate) => {
      if (selectedIds.has(candidate.id)) {
        return false;
      }
      if (!term) {
        return true;
      }
      return (
        candidate.name.toLowerCase().includes(term) || candidate.email.toLowerCase().includes(term)
      );
    });
  });

  constructor() {
    this.currentPassword.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((value) => this.password.set(value));
    this.searchControl.valueChanges
      .pipe(startWith(''), takeUntilDestroyed(this.destroyRef))
      .subscribe((value) => this.searchTerm.set(value));

    this.load();
  }

  hasUnsavedChanges(): boolean {
    return this.saved ? false : this.ownersChanged();
  }

  reload(): void {
    this.load();
  }

  reloadCandidates(): void {
    if (!this.isCurrentOwner() || !this.permissions.has(this.session.tenantAdmin()?.role, TENANT_ADMINS_SHOW)) {
      this.candidatesStatus.set('forbidden');
      this.candidates.set([]);
      return;
    }

    this.candidatesStatus.set('loading');
    this.staffApi
      .list({ page: 1, per_page: 100 })
      .pipe(
        tap((page) => {
          const items = page?.items ?? [];
          this.candidates.set(items);
          this.candidatesStatus.set(items.length === 0 ? 'empty' : 'ready');
        }),
        catchError((error: ApiError) => {
          // The list is gated separately; a denial is a smaller screen, not a
          // broken one.
          if (error.statusCode === 403) {
            this.candidatesStatus.set('forbidden');
            return of(undefined);
          }
          this.candidatesError.set(error.message || 'errors.generic');
          this.candidatesStatus.set('error');
          return of(undefined);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }

  selectOwner(candidate: TenantAdminOption): void {
    if (this.selected().some((owner) => owner.id === candidate.id)) {
      return;
    }
    this.selected.set([candidate]);
    this.searchControl.setValue('');
  }

  removeOwner(id: number): void {
    this.selected.update((owners) => owners.filter((owner) => owner.id !== id));
  }

  confirmSave(): void {
    const owner = this.selected()[0];
    if (!owner || !this.canSave()) {
      return;
    }

    this.confirm.run(
      {
        title: 'myStore.owners.confirmSave.title',
        body: 'myStore.owners.confirmSave.body',
        bodyParams: { count: 1 },
        confirmLabel: 'myStore.owners.actions.save',
      },
      () => this.transferApi.request(owner.id, this.reason(), this.currentPassword.value),
      {
        success: 'myStore.owners.transferRequested',
        onSuccess: () => {
          this.saved = true;
          this.currentPassword.reset();
          void this.router.navigate(['/profile']);
        },
      },
    );
  }

  private load(): void {
    this.status.set('loading');
    this.selected.set([]);
    this.initialOwnerIds.set([]);
    this.saved = false;

    this.api
      .show()
      .pipe(
        tap((tenant) => {
          if (!tenant) {
            this.errorMessage.set('errors.generic');
            this.status.set('error');
            return;
          }
          const owners = (tenant.owners ?? []).map((owner) => ({
            id: owner.id,
            name: owner.name,
            email: owner.email,
            image_url: owner.image_url,
          }));
          this.tenant.set(tenant);
          this.selected.set(owners);
          this.initialOwnerIds.set(owners.map((owner) => owner.id));
          this.status.set('ready');
          this.reloadCandidates();
        }),
        catchError((error: ApiError) => {
          this.errorMessage.set(error.message || 'errors.generic');
          this.status.set('error');
          return of(undefined);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }
}

/** Order-insensitive identity of an owner set, for the dirty check. */
function ownerIdKey(owners: readonly TenantAdminOption[] | readonly number[]): string {
  return owners
    .map((owner) => (typeof owner === 'number' ? owner : owner.id))
    .slice()
    .sort((left, right) => left - right)
    .join(',');
}
