import { PlanActionStatusComponent, TenantFeatureAccessStore, planErrorKey } from '@core/authorization/tenant-feature-access.store';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { TranslatePipe } from '@ngx-translate/core';
import { ApiError } from '@core/models/api-error.model';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { LocalDateTimePipe } from '@shared/pipes/local-date-time.pipe';
import { catchError, forkJoin, of } from 'rxjs';
import { CategoriesApiService } from '@features/categories/services/categories-api.service';
import { ProductReviewAction } from '@domain/enums/product-review-action';
import { ProductReviewActorType } from '@domain/enums/product-review-actor-type';
import { ProductsApiService } from '../../../services/products-api.service';
import { ProductReviewDraftStore } from '../../../services/product-review-draft.store';
import {
  ProductReviewCommand,
  ProductReviewDecision,
  ProductReviewState,
  ReviewContent,
} from '../../../models/product-review.model';

@Component({
  selector: 'app-product-review',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    PlanActionStatusComponent,
    ReactiveFormsModule,
    MatFormFieldModule,
    MatInputModule,
    TranslatePipe,
    EntityCardComponent,
    ActionButtonComponent,
    AlertComponent,
    LoadingBlockComponent,
    StatusChipComponent,
    LocalDateTimePipe,
  ],
  templateUrl: './product-review.component.html',
  styleUrl: './product-review.component.scss',
})
export class ProductReviewComponent {
  readonly access = inject(TenantFeatureAccessStore);
  readonly productId = input.required<number>();
  readonly productStatus = input<number | null>(null);
  readonly vendor = input(false);
  readonly changed = output<void>();
  private readonly api = inject(ProductsApiService);
  private readonly categoriesApi = inject(CategoriesApiService);
  private readonly drafts = inject(ProductReviewDraftStore);
  private readonly destroyRef = inject(DestroyRef);
  readonly state = signal<ProductReviewState | null>(null);
  readonly categoryNames = signal<ReadonlyMap<number, string>>(new Map());
  readonly busy = signal(false);
  readonly error = signal('');
  readonly validation = signal<string[]>([]);
  readonly conflict = signal(false);
  readonly saved = signal(false);
  readonly reason = new FormControl('', {
    nonNullable: true,
    validators: [Validators.required, Validators.minLength(10), Validators.maxLength(4000)],
  });
  private pending: { decision: ProductReviewDecision; command: ProductReviewCommand } | null = null;
  private loadedId: number | null = null;
  private loadRevision = 0;
  readonly readiness = computed(() => Object.values(this.state()?.publication_errors ?? {}).flat());
  readonly compared = computed(() =>
    this.comparison(this.state()?.submitted_content, this.state()?.current_content),
  );

  constructor() {
    this.reason.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((message) => this.drafts.write(this.productId(), message));
    effect(() => {
      const id = this.productId();
      this.productStatus();
      if (id !== this.loadedId) {
        this.loadedId = id;
        this.state.set(null);
        this.reason.reset(this.drafts.read(id), { emitEvent: false });
        this.pending = null;
        this.saved.set(false);
        this.validation.set([]);
      }
      this.refresh();
    });
  }

  refresh(refreshProduct = false): void {
    this.busy.set(true);
    this.error.set('');
    this.validation.set([]);
    this.saved.set(false);
    const id = this.productId();
    const revision = ++this.loadRevision;
    this.api
      .reviewState(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (state) => {
          if (revision !== this.loadRevision || id !== this.productId()) return;
          this.state.set(state ?? null);
          this.loadCategoryNames(state);
          this.busy.set(false);
          this.conflict.set(false);
          this.pending = null;
          if (refreshProduct) this.changed.emit();
        },
        error: (error: ApiError) => {
          if (revision === this.loadRevision && id === this.productId()) this.failed(error);
        },
      });
  }

  decide(decision: ProductReviewDecision): void {
    const state = this.state();
    if (!state || this.busy() || this.conflict()) return;
    const allowed =
      decision === 'publish'
        ? state.can_approve
        : decision === 'reject'
          ? state.can_reject
          : state.can_submit;
    if (!allowed) return;
    if (decision === 'publish' && (this.readiness().length || this.access.reason('tenant.catalog.publish'))) return;
    const message = this.reason.value.trim();
    this.reason.setValue(message);
    this.reason.markAsTouched();
    if (this.reason.invalid) return;
    if (
      !this.pending ||
      this.pending.decision !== decision ||
      this.pending.command.message !== message
    ) {
      this.pending = {
        decision,
        command: {
          idempotency_key: crypto.randomUUID(),
          expected_revision: state.revision,
          content_fingerprint: state.content_fingerprint,
          message,
        },
      };
    }
    this.busy.set(true);
    this.error.set('');
    this.validation.set([]);
    this.saved.set(false);
    const id = this.productId();
    this.api
      .reviewCommand(id, decision, this.pending.command)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (state) => {
          if (id !== this.productId()) return;
          if (state) this.state.set(state);
          this.busy.set(false);
          this.saved.set(true);
          this.pending = null;
          this.reason.reset();
          this.changed.emit();
        },
        error: (error: ApiError) => {
          if (id === this.productId()) this.failed({ ...error, message: planErrorKey(error) ?? error.message });
        },
      });
  }

  older(): void {
    const before = this.state()?.history_before_id;
    if (!before || this.busy()) return;
    this.busy.set(true);
    const id = this.productId();
    this.api
      .reviewEvents(id, before)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (page) => {
          if (id !== this.productId()) return;
          if (page)
            this.state.update((state) =>
              state
                ? {
                    ...state,
                    events: [...page.items].reverse().concat(state.events),
                    history_before_id: page.next_before_id,
                  }
                : state,
            );
          this.busy.set(false);
        },
        error: (error: ApiError) => {
          if (id === this.productId()) this.failed(error);
        },
      });
  }

  actionKey(action: ProductReviewAction): string {
    return {
      [ProductReviewAction.SUBMITTED]: 'productReview.submitted',
      [ProductReviewAction.APPROVED]: 'productReview.approved',
      [ProductReviewAction.REJECTED]: 'productReview.rejected',
      [ProductReviewAction.INVALIDATED]: 'productReview.invalidated',
    }[action];
  }
  actorKey(type: ProductReviewActorType): string {
    return {
      [ProductReviewActorType.PLATFORM]: 'productReview.platform',
      [ProductReviewActorType.TENANT]: 'productReview.store',
      [ProductReviewActorType.VENDOR]: 'productReview.seller',
      [ProductReviewActorType.SYSTEM]: 'productReview.system',
      [ProductReviewActorType.UNKNOWN]: 'productReview.unknown',
    }[type];
  }

  private failed(error: ApiError): void {
    this.busy.set(false);
    this.error.set(error.message || 'errors.generic');
    this.validation.set(error.statusCode === 409 ? [] : Object.values(error.errors ?? {}).flat());
    if (error.statusCode === 409) this.conflict.set(true);
  }

  private loadCategoryNames(state: ProductReviewState | undefined | null): void {
    const ids = [...new Set([
      ...(state?.submitted_content?.categories ?? []),
      ...(state?.current_content.categories ?? []),
    ].map((category) => category.category_id))];
    this.categoryNames.set(new Map());
    if (!ids.length) return;
    forkJoin(ids.map((id) => this.categoriesApi.show(id).pipe(catchError(() => of(undefined)))))
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (categories) => {
          if (state !== this.state()) return;
          this.categoryNames.set(new Map(categories.flatMap((category) =>
            category?.name ? [[category.id, category.name] as const] : [],
          )));
        },
        error: () => this.categoryNames.set(new Map()),
      });
  }

  private comparison(
    submitted?: ReviewContent | null,
    current?: ReviewContent,
  ): { key: string; before: string; after: string; changed: boolean }[] {
    if (!current) return [];
    const fields: {
      key: string;
      value: (content: ReviewContent) => string;
      raw?: (content: ReviewContent) => unknown;
    }[] = [
      { key: 'productReview.sku', value: (c) => c.sku ?? '—' },
      ...['en', 'ar'].map((locale) => ({
        key: `productReview.name${locale.toUpperCase()}`,
        value: (c: ReviewContent) => c.translations?.find((t) => t.locale === locale)?.name ?? '—',
      })),
      {
        key: 'productReview.variants',
        value: (c) => (c.variants ?? []).map((v) => v.sku || `#${v.id}`).join(', ') || '—',
        raw: (c) => c.variants,
      },
      {
        key: 'productReview.categories',
        value: (c) => (c.categories ?? []).map((v) =>
          this.categoryNames().get(v.category_id) ?? `#${v.category_id}`,
        ).join(', ') || '—',
        raw: (c) => c.categories,
      },
      {
        key: 'productReview.images',
        value: (c) => String(c.images?.length ?? 0),
        raw: (c) => c.images,
      },
    ];
    return fields.map((field) => ({
      key: field.key,
      before: submitted ? field.value(submitted) : '—',
      after: field.value(current),
      changed:
        !!submitted &&
        JSON.stringify(field.raw ? field.raw(submitted) : field.value(submitted)) !==
          JSON.stringify(field.raw ? field.raw(current) : field.value(current)),
    }));
  }
}
