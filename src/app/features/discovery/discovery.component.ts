import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { PaginatorComponent } from '@shared/components/paginator/paginator.component';
import { Component, computed, DestroyRef, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { TranslatePipe } from '@ngx-translate/core';
import { I18nService } from '@core/i18n/i18n.service';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { ApiError } from '@core/models/api-error.model';
import {
  DiscoveryApiService,
  PublicationWorkspace,
  PublicationCatalog,
} from './discovery-api.service';
@Component({
  selector: 'app-discovery',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    LoadingBlockComponent,
    FormsModule,
    PaginatorComponent,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatCheckboxModule,
    ActionButtonComponent,
    AlertComponent,
    EmptyStateComponent,
    TranslatePipe,
  ],
  templateUrl: './discovery.component.html',
  styleUrl: './discovery.component.scss',
})
export class DiscoveryComponent {
  private readonly api = inject(DiscoveryApiService);
  private readonly destroy = inject(DestroyRef);
  readonly i18n = inject(I18nService);
  readonly workspace = signal<PublicationWorkspace | null>(null);
  readonly workspacePage = computed(() => {
    const page = this.workspace();
    return page ? { items: page.offers, pagination: page.pagination } : null;
  });
  readonly catalog = signal<PublicationCatalog | null>(null);
  readonly busy = signal(false);
  readonly loading = signal(false);
  readonly catalogLoading = signal(false);
  readonly error = signal('');
  readonly saved = signal(false);
  optedIn = false;
  url = '';
  search = '';
  product: number | null = null;
  private catalogVersion = 0;
  constructor() {
    this.load();
    this.find();
  }
  /** Localised product name; empty when the record carries none (the template shows a fallback). */
  name(value: Record<string, string>) {
    return value[this.i18n.language()] ?? value['en'] ?? value['ar'] ?? '';
  }
  /** Translation key for a publication status (1 = pending, 2 = approved, otherwise rejected). */
  status(value: number) {
    return value === 1
      ? 'discovery.status.pending'
      : value === 2
        ? 'discovery.status.approved'
        : 'discovery.status.rejected';
  }
  load(page = 1, perPage = this.workspace()?.pagination.per_page) {
    this.loading.set(true);
    this.error.set('');
    this.api
      .workspace(page, perPage)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (r) => {
          if (r) {
            this.workspace.set(r);
            this.optedIn = !!r.store?.opted_in;
            this.url = r.store?.storefront_url ?? '';
          }
          this.loading.set(false);
        },
        error: (e) => {
          this.fail(e);
          this.loading.set(false);
        },
      });
  }
  find(page = 1, perPage = this.catalog()?.pagination.per_page) {
    const version = ++this.catalogVersion;
    this.product = null;
    this.catalogLoading.set(true);
    this.api
      .catalog(this.search.trim(), page, perPage)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (r) => {
          if (version !== this.catalogVersion) return;
          this.catalog.set(r ?? null);
          this.catalogLoading.set(false);
        },
        error: (e) => {
          if (version !== this.catalogVersion) return;
          this.fail(e);
          this.catalogLoading.set(false);
        },
      });
  }
  saveStore() {
    if (this.busy()) return;
    this.busy.set(true);
    this.saved.set(false);
    this.error.set('');
    this.api
      .store(this.optedIn, this.url.trim())
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (r) => {
          this.workspace.set(r ?? null);
          this.busy.set(false);
          this.saved.set(true);
        },
        error: (e) => this.fail(e),
      });
  }
  selectOffer(product: number, optedIn: boolean) {
    if (this.busy()) return;
    this.busy.set(true);
    this.saved.set(false);
    this.error.set('');
    this.api
      .offer(product, optedIn)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (r) => {
          this.workspace.set(r ?? null);
          this.busy.set(false);
          this.saved.set(true);
        },
        error: (e) => this.fail(e),
      });
  }
  private fail(error: ApiError) {
    this.busy.set(false);
    this.error.set(
      Object.values(error.errors ?? {})
        .flat()
        .join(' ') || 'discovery.errors.actionFailed',
    );
  }
}
