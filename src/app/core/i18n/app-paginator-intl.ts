import { Injectable, OnDestroy, inject } from '@angular/core';
import { MatPaginatorIntl } from '@angular/material/paginator';
import { TranslateService } from '@ngx-translate/core';
import { Subscription } from 'rxjs';

/**
 * Arabic- and English-aware `MatPaginatorIntl`. Without it every paginator in
 * the app renders Material's hardcoded English ("Items per page:", "1 – 2 of
 * 2"), and in RTL the range label bidi-scrambles into "of 2 2 – 1" because
 * "of" is a strong LTR word inside an RTL run. Translating the joiner to the
 * strong-RTL "من" makes the UBA order the numbers correctly.
 *
 * Provided at the paginator so dialogs and lazy routes share the same translations.
 */
@Injectable()
export class AppPaginatorIntl extends MatPaginatorIntl implements OnDestroy {
  private readonly translate = inject(TranslateService);
  private readonly subscriptions = new Subscription();

  constructor() {
    super();

    this.getRangeLabel = (page: number, pageSize: number, length: number): string => {
      if (pageSize === 0 || length === 0) {
        return this.formatRange(0, 0, length);
      }
      const startIndex = page * pageSize;
      const endIndex =
        startIndex < length ? Math.min(startIndex + pageSize, length) : startIndex + pageSize;
      return this.formatRange(startIndex + 1, endIndex, length);
    };

    this.applyTranslations();

    /*
     * The catalogue may already be loaded by the time the first paginator
     * instantiates (the app initializer kicks the fetch off earlier), in which
     * case onLangChange never fires again for the initial language. `get()`
     * resolves immediately when the language is already available, so the
     * initial labels are covered in both orders.
     */
    this.subscriptions.add(
      this.translate.get('paginator.itemsPerPage').subscribe(() => this.refresh()),
    );
    this.subscriptions.add(this.translate.onLangChange.subscribe(() => this.refresh()));
  }

  ngOnDestroy(): void {
    this.subscriptions.unsubscribe();
  }

  private refresh(): void {
    this.applyTranslations();
    this.changes.next();
  }

  private applyTranslations(): void {
    this.itemsPerPageLabel = this.text('paginator.itemsPerPage');
    this.nextPageLabel = this.text('paginator.nextPage');
    this.previousPageLabel = this.text('paginator.previousPage');
    this.firstPageLabel = this.text('paginator.firstPage');
    this.lastPageLabel = this.text('paginator.lastPage');
  }

  private formatRange(start: number, end: number, total: number): string {
    const translated = this.translate.instant('paginator.range', { start, end, total });
    return typeof translated === 'string' ? translated : `${start} – ${end} of ${total}`;
  }

  private text(key: string): string {
    const translated = this.translate.instant(key);
    return typeof translated === 'string' ? translated : key;
  }
}
