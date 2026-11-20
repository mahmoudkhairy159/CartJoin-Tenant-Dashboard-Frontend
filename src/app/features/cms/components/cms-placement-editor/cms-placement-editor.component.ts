import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { Observable, catchError, finalize, forkJoin, map, of, switchMap } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { ApiError } from '@core/models/api-error.model';
import { CmsBlockPlacement, CmsPage, ContentBlock } from '@domain/models/cms.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { ContentBlocksApiService } from '../../services/cms-api.service';
import { CmsLivePreviewComponent } from '../cms-live-preview/cms-live-preview.component';
import { CmsPreviewBlock, CmsPreviewDraft } from '../cms-live-preview/cms-live-preview.model';

type PlacedPreview = CmsPreviewBlock & { id: number };

@Component({
  selector: 'app-cms-placement-editor',
  imports: [ActionButtonComponent, AlertComponent, CmsLivePreviewComponent, TranslatePipe],
  templateUrl: './cms-placement-editor.component.html',
  styleUrl: './cms-placement-editor.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CmsPlacementEditorComponent {
  private readonly api = inject(ApiClient);
  private readonly blocksService = inject(ContentBlocksApiService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(TranslateService);
  readonly page = input<CmsPage>();
  readonly updated = output<void>();
  readonly working = signal(false);
  readonly error = signal('');
  readonly options = signal<readonly ContentBlock[]>([]);
  readonly placements = signal<readonly CmsBlockPlacement[] | null>(null);

  private readonly previewSelection = computed(() => this.page()
    ? (this.placements() ?? []).map(({ block_id }) => block_id).sort((a, b) => a - b).join(',')
    : '');

  private readonly previews = toSignal(toObservable(this.previewSelection).pipe(switchMap((key) => {
    if (!key) return of({ en: [] as PlacedPreview[], ar: [] as PlacedPreview[] });
    const ids = key.split(',').map(Number);
    const load = (locale: 'en' | 'ar') => this.api
      .get<PlacedPreview[]>('cms/content-blocks/preview-list', { params: { 'ids[]': ids, locale } })
      .pipe(map((response) => response ?? []), catchError(() => of([])));
    return forkJoin({ en: load('en'), ar: load('ar') });
  })), { initialValue: { en: [], ar: [] } });

  readonly liveDraft = computed<CmsPreviewDraft>(() => {
    const page = this.page();
    const placements = this.placements() ?? [];
    const variant = (locale: 'en' | 'ar') => {
      const translation = page?.translations?.[locale];
      const fallback = page?.translations?.['en'];
      const blocksById = new Map(this.previews()[locale].map((block) => [block.id, block]));
      return {
        title: translation?.title || fallback?.title || page?.title || '',
        html: translation?.content || fallback?.content || '',
        blocks: placements.flatMap(({ block_id }) => {
          const block = blocksById.get(block_id);
          return block ? [block] : [];
        }),
      };
    };
    return { en: variant('en'), ar: variant('ar') };
  });

  search(query: string): void {
    this.run(this.blocksService.listRecords({ per_page: 100, isActive: 1, search: query.trim() }), (result) => {
      this.options.set(result?.items ?? []);
    });
  }

  open(): void {
    const page = this.page();
    if (this.placements()) {
      this.placements.set(null);
      return;
    }
    const current = page
      ? of({ blocks: page.block_placements ?? [] })
      : this.api.get<{ blocks: CmsBlockPlacement[] }>('cms/content-block-placements/journal');

    this.run(forkJoin({ current, options: this.blocksService.listRecords({ per_page: 100, isActive: 1 }) }), (data) => {
      this.options.set(data.options?.items ?? []);
      this.placements.set(data.current?.blocks ?? []);
    });
  }

  add(id: string): void {
    const blockId = Number(id);
    const selected = this.placements() ?? [];
    if (blockId > 0 && selected.length < 12 && !selected.some((row) => row.block_id === blockId)) {
      this.setOrder([...selected, { block_id: blockId, sort_order: selected.length }]);
    }
  }

  remove(index: number): void {
    this.setOrder((this.placements() ?? []).filter((_, position) => position !== index));
  }

  move(index: number, delta: number): void {
    const items = [...(this.placements() ?? [])];
    const destination = index + delta;
    if (destination < 0 || destination >= items.length) return;
    const [row] = items.splice(index, 1);
    if (!row) return;
    items.splice(destination, 0, row);
    this.setOrder(items);
  }

  save(): void {
    const page = this.page();
    const blocks = this.placements() ?? [];
    const request = page
      ? this.api.put('cms/pages/' + page.id, { revision: page.revision ?? 0, blocks })
      : this.api.put('cms/content-block-placements/journal', { blocks });
    this.run(request, () => {
      this.placements.set(null);
      this.updated.emit();
    });
  }

  label(blockId: number): string {
    return this.options().find((block) => block.id === blockId)?.key ?? '#' + blockId;
  }

  private setOrder(items: readonly CmsBlockPlacement[]): void {
    this.placements.set(items.map(({ block_id }, sort_order) => ({ block_id, sort_order })));
  }

  private run<T>(request: Observable<T>, received: (result: T) => void): void {
    if (this.working()) return;
    this.error.set('');
    this.working.set(true);
    request.pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.working.set(false))).subscribe({
      next: received,
      error: (error: ApiError) => this.error.set(error.message || this.i18n.instant('errors.generic')),
    });
  }
}
