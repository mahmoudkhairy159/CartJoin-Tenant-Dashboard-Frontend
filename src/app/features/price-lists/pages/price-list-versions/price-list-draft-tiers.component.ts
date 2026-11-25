import { MoneyPipe } from '@shared/pipes/money.pipe';
import {
  ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, output,
  signal, untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';
import { EMPTY, Subscription, finalize } from 'rxjs';
import { ApiError } from '@core/models/api-error.model';
import { Paginated } from '@core/models/paginated.model';
import { ToastService } from '@core/notifications/toast.service';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { PaginatorComponent, PaginatorPageEvent } from '@shared/components/paginator/paginator.component';
import { VariantPickerComponent } from '@shared/components/variant-picker/variant-picker.component';
import { PriceListTier, PriceListVersion } from '../../models/price-list-versions.model';
import { PriceListVersionsApiService } from '../../services/price-list-versions-api.service';

@Component({
  selector: 'app-price-list-draft-tiers',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MoneyPipe,
    TranslatePipe, ReactiveFormsModule, ActionButtonComponent, AlertComponent, EntityCardComponent,
    EntityLinkComponent, LoadingBlockComponent, PaginatorComponent, VariantPickerComponent,
  ],
  templateUrl: './price-list-draft-tiers.component.html',
})
export class PriceListDraftTiersComponent {
  private readonly api = inject(PriceListVersionsApiService);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  private readonly toast = inject(ToastService);
  private readonly confirm = createConfirmAction();
  private request?: Subscription;
  private draftId: number | null = null;
  private query: PaginatorPageEvent = { page: 1, per_page: 25 };

  readonly draft = input.required<PriceListVersion>();
  readonly editable = input(false);
  readonly blocked = input(false);
  readonly revisionChanged = output<number>();
  readonly reloadDraft = output<void>();
  readonly page = signal<Paginated<PriceListTier> | null>(null);
  readonly revision = signal<number | null>(null);
  readonly busy = signal(false);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly conflict = signal(false);
  readonly editor = signal<'new' | PriceListTier | null>(null);
  readonly pageSizeOptions = [10, 25, 50, 100] as const;
  readonly snapshotReady = computed(() =>
    this.revision() === this.draft().revision && !this.loading() && !this.conflict(),
  );
  readonly canWrite = computed(() =>
    this.editable() && !this.blocked() && !this.busy() && this.snapshotReady(),
  );
  readonly revisionMismatch = computed(() => {
    const revision = this.revision();
    return revision !== null && revision !== this.draft().revision;
  });
  readonly form = this.fb.group({
    variant_id: this.fb.control<number | null>(null, Validators.required),
    min_quantity: [
      1, [Validators.required, Validators.min(1), Validators.max(1000), Validators.pattern(/^\d+$/)],
    ],
    price: ['', Validators.pattern(/^\d{1,8}(\.\d{1,2})?$/)],
  });

  constructor() {
    effect(() => {
      const draft = this.draft();
      untracked(() => {
        if (this.draftId !== draft.id) {
          this.draftId = draft.id;
          this.page.set(null);
          this.revision.set(null);
          this.cancelEdit();
          this.query = { page: 1, per_page: 25 };
        } else if (this.hasUnsavedChanges()) {
          this.conflict.set(true);
          return;
        }
        this.loadPage(draft);
      });
    });
  }

  hasUnsavedChanges(): boolean {
    return this.form.dirty;
  }

  changePage(event: PaginatorPageEvent): void {
    if (this.busy() || this.hasUnsavedChanges()) return;
    this.query = event;
    this.loadPage(this.draft());
  }

  edit(item: 'new' | PriceListTier): void {
    if (!this.canWrite() || this.hasUnsavedChanges()) return;
    this.editor.set(item);
    this.error.set(null);
    this.form.reset(item === 'new' ? undefined : {
      variant_id: item.variant_id,
      min_quantity: item.min_quantity,
      price: item.price ?? '',
    });
  }

  cancelEdit(): void {
    this.editor.set(null);
    this.form.reset();
  }

  reload(): void {
    this.cancelEdit();
    this.reloadDraft.emit();
  }

  save(): void {
    const editing = this.editor();
    const draft = this.draft();
    if (!editing || !this.canWrite()) return;
    const raw = this.form.getRawValue();
    const variantId = editing === 'new' ? raw.variant_id : editing.variant_id;
    const minQuantity = editing === 'new' ? raw.min_quantity : editing.min_quantity;
    if (this.form.invalid || variantId === null) {
      this.form.markAllAsTouched();
      this.error.set('priceLists.items.errors.invalid');
      return;
    }
    if (!raw.price && (draft.percentage_adjustment === null || minQuantity !== 1)) {
      this.error.set('priceLists.versions.tiers.blankPrice');
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    this.api.saveTier(draft.price_list_id, {
      variant_id: variantId,
      min_quantity: minQuantity,
      price: raw.price || null,
      ...(editing === 'new' ? { create_only: true as const } : {}),
    }, draft.revision)
      .pipe(finalize(() => this.busy.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          if (!this.applyRevision(draft, result?.revision)) return;
          this.cancelEdit();
          this.toast.success('priceLists.items.saved');
        },
        error: (error: ApiError) => this.showError(error),
      });
  }

  remove(item: PriceListTier): void {
    const draft = this.draft();
    if (!this.canWrite() || this.hasUnsavedChanges()) return;
    this.confirm.run(
      {
        title: 'priceLists.versions.tiers.delete',
        body: 'priceLists.versions.tiers.deleteConfirm',
        bodyParams: { variant: item.variant_sku || item.variant_name || `#${item.variant_id}`, quantity: item.min_quantity },
        confirmLabel: 'actions.delete',
        destructive: true,
      },
      () => {
        if (!this.canWrite() || !this.sameDraft(draft)) return EMPTY;
        this.busy.set(true);
        this.error.set(null);
        return this.api.removeTier(draft.price_list_id, item.id, draft.revision)
          .pipe(finalize(() => this.busy.set(false)));
      },
      {
        success: 'priceLists.items.delete.success',
        onSuccess: (result) => {
          if (this.applyRevision(draft, result?.revision)) this.cancelEdit();
        },
        onError: (error) => {
          this.showError(error);
          return true;
        },
      },
    );
  }

  private loadPage(draft: PriceListVersion): void {
    this.request?.unsubscribe();
    this.loading.set(true);
    this.error.set(null);
    const { page, per_page } = this.query;
    this.request = this.api.draftItems(draft.price_list_id, page, per_page)
      .pipe(finalize(() => this.loading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (snapshot) => {
          if (!snapshot) {
            this.revision.set(null);
            this.error.set('errors.generic');
            return;
          }
          const lastPage = Math.max(1, snapshot.page.pagination.last_page);
          if (page > lastPage) {
            this.query = { page: lastPage, per_page };
            this.loadPage(draft);
            return;
          }
          this.page.set({ items: snapshot.page.data, pagination: snapshot.page.pagination });
          this.revision.set(snapshot.revision);
          this.conflict.set(false);
        },
        error: (error: ApiError) => {
          this.revision.set(null);
          this.showError(error);
        },
      });
  }

  private applyRevision(draft: PriceListVersion, revision: number | undefined): boolean {
    if (
      !this.sameDraft(draft) || revision === undefined || !Number.isSafeInteger(revision) ||
      revision <= draft.revision
    ) {
      this.conflict.set(true);
      return false;
    }
    this.revisionChanged.emit(revision);
    return true;
  }

  private sameDraft(draft: PriceListVersion): boolean {
    return this.draft().id === draft.id && this.draft().revision === draft.revision;
  }

  private showError(error: ApiError): void {
    if (error.statusCode === 409) this.conflict.set(true);
    this.error.set(error.statusCode === 409
      ? 'priceLists.versions.conflict'
      : (Object.values(error.errors ?? {}).find((messages) => messages.length)?.[0] ||
          error.message || 'errors.generic'));
  }
}
