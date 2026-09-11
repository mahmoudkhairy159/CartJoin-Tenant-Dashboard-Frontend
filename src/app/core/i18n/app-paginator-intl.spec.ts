import { EventEmitter } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatPaginatorIntl } from '@angular/material/paginator';
import { TranslateService } from '@ngx-translate/core';
import { of } from 'rxjs';

import { AppPaginatorIntl } from './app-paginator-intl';

/**
 * In-memory catalogue double: resolves `get()` synchronously and interpolates
 * `{{param}}` placeholders the way ngx-translate does, so range-label
 * composition can be asserted without the HTTP loader.
 */
class TranslateCatalogueDouble {
  readonly onLangChange = new EventEmitter<{ lang: string }>();
  private translations: Record<string, string> = {};

  load(translations: Record<string, string>): void {
    this.translations = translations;
    this.onLangChange.emit({ lang: 'stub' });
  }

  get(key: string) {
    return of(this.instant(key));
  }

  instant(key: string, params?: Record<string, unknown>): string {
    let value = this.translations[key] ?? key;
    for (const [name, param] of Object.entries(params ?? {})) {
      value = value.replaceAll(`{{${name}}}`, String(param));
    }
    return value;
  }
}

describe('AppPaginatorIntl', () => {
  let translate: TranslateCatalogueDouble;
  let intl: AppPaginatorIntl;
  let changeCount: number;

  beforeEach(() => {
    translate = new TranslateCatalogueDouble();
    changeCount = 0;

    TestBed.configureTestingModule({
      providers: [
        { provide: TranslateService, useValue: translate },
        { provide: MatPaginatorIntl, useClass: AppPaginatorIntl },
      ],
    });

    intl = TestBed.inject(MatPaginatorIntl) as AppPaginatorIntl;
    intl.changes.subscribe(() => (changeCount += 1));
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('takes its labels from the translations', () => {
    translate.load(ENGLISH);

    expect(intl.itemsPerPageLabel).toBe('Items per page:');
    expect(intl.nextPageLabel).toBe('Next page');
    expect(intl.previousPageLabel).toBe('Previous page');
    expect(intl.firstPageLabel).toBe('First page');
    expect(intl.lastPageLabel).toBe('Last page');
  });

  it('re-translates and re-emits changes when the language switches', () => {
    translate.load(ENGLISH);
    const changesAfterEnglish = changeCount;

    translate.load(ARABIC);

    expect(changeCount).toBeGreaterThan(changesAfterEnglish);
    expect(intl.itemsPerPageLabel).toBe('عدد العناصر في كل صفحة:');
    expect(intl.nextPageLabel).toBe('الصفحة التالية');
    expect(intl.previousPageLabel).toBe('الصفحة السابقة');
    expect(intl.firstPageLabel).toBe('الصفحة الأولى');
    expect(intl.lastPageLabel).toBe('الصفحة الأخيرة');
  });

  it('composes the range label with the translated joiner and real bounds', () => {
    translate.load(ENGLISH);
    expect(intl.getRangeLabel(0, 10, 25)).toBe('1 – 10 of 25');
    expect(intl.getRangeLabel(2, 10, 25)).toBe('21 – 25 of 25');

    translate.load(ARABIC);
    expect(intl.getRangeLabel(0, 10, 25)).toBe('1 – 10 من 25');
    expect(intl.getRangeLabel(2, 10, 25)).toBe('21 – 25 من 25');
  });

  it('renders a zero range rather than dividing by zero', () => {
    translate.load(ARABIC);

    expect(intl.getRangeLabel(0, 0, 0)).toBe('0 – 0 من 0');
    expect(intl.getRangeLabel(0, 10, 0)).toBe('0 – 0 من 0');
  });
});

const ENGLISH: Record<string, string> = {
  'paginator.itemsPerPage': 'Items per page:',
  'paginator.nextPage': 'Next page',
  'paginator.previousPage': 'Previous page',
  'paginator.firstPage': 'First page',
  'paginator.lastPage': 'Last page',
  'paginator.range': '{{start}} – {{end}} of {{total}}',
};

const ARABIC: Record<string, string> = {
  'paginator.itemsPerPage': 'عدد العناصر في كل صفحة:',
  'paginator.nextPage': 'الصفحة التالية',
  'paginator.previousPage': 'الصفحة السابقة',
  'paginator.firstPage': 'الصفحة الأولى',
  'paginator.lastPage': 'الصفحة الأخيرة',
  'paginator.range': '{{start}} – {{end}} من {{total}}',
};
