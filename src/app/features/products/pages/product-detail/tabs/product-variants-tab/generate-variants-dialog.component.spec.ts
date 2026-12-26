import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { provideTranslateService } from '@ngx-translate/core';
import { of, throwError } from 'rxjs';

import { I18nService } from '@core/i18n/i18n.service';
import { AttributesApiService } from '@features/attributes/services/attributes-api.service';
import { ProductsApiService } from '../../../../services/products-api.service';
import { GenerateVariantsDialogComponent } from './generate-variants-dialog.component';

describe('GenerateVariantsDialogComponent', () => {
  const generateVariants = vi.fn(() => of([]));
  const listAttributes = vi.fn();

  beforeEach(() => {
    generateVariants.mockClear();
    listAttributes.mockReset().mockReturnValue(
      of({
        items: [{ id: 1, name: 'Color' }],
        pagination: { current_page: 1, last_page: 1 },
      }),
    );
    TestBed.configureTestingModule({
      imports: [GenerateVariantsDialogComponent],
      providers: [
        provideTranslateService(),
        { provide: MAT_DIALOG_DATA, useValue: { productId: 42 } },
        { provide: MatDialogRef, useValue: { close: vi.fn() } },
        { provide: ProductsApiService, useValue: { generateVariants } },
        { provide: AttributesApiService, useValue: { listAttributes } },
        {
          provide: I18nService,
          useValue: {
            catalogueVersion: () => 1,
            instant: (key: string, params: Record<string, string>) => key + ' ' + params['limit'],
          },
        },
      ],
    });
  });

  it('loads every page and submits values selected on different pages', () => {
    listAttributes
      .mockReturnValueOnce(of({
        items: [{ id: 1, name: 'Color', values: [{ id: 8, label: 'Blue' }] }],
        pagination: { current_page: 1, last_page: 2 },
      }))
      .mockReturnValueOnce(of({
        items: [{ id: 101, name: 'Material', values: [{ id: 900, label: 'Cotton' }] }],
        pagination: { current_page: 2, last_page: 2 },
      }));
    const fixture = TestBed.createComponent(GenerateVariantsDialogComponent);
    fixture.detectChanges();
    expect(listAttributes).toHaveBeenCalledTimes(2);
    expect(listAttributes).toHaveBeenNthCalledWith(1, expect.objectContaining({ page: 1, per_page: 100 }));
    expect(listAttributes).toHaveBeenNthCalledWith(2, expect.objectContaining({ page: 2, per_page: 100 }));
    const host: HTMLElement = fixture.nativeElement;
    const choices = host.querySelectorAll<HTMLInputElement>('input[type="checkbox"]');
    expect(choices).toHaveLength(2);
    choices.forEach((choice) => choice.click());
    fixture.componentInstance.submit();
    expect(generateVariants).toHaveBeenCalledExactlyOnceWith(42, { matrix: [[8], [900]] });
  });

  it('keeps a failed later page out of the picker and retries from the beginning', () => {
    listAttributes
      .mockReturnValueOnce(of({
        items: [{ id: 1, name: 'Color' }],
        pagination: { current_page: 1, last_page: 2 },
      }))
      .mockReturnValueOnce(throwError(() => ({ message: 'errors.generic' })));
    const dialog = TestBed.createComponent(GenerateVariantsDialogComponent).componentInstance;
    expect(dialog.status()).toBe('error');
    expect(dialog.attributes()).toEqual([]);
    dialog.load();
    expect(listAttributes).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1 }));
    expect(dialog.status()).toBe('ready');
    expect(dialog.attributes()).toHaveLength(1);
  });

  it('bounds the total selected values even when there are only 500 combinations', () => {
    const dialog = TestBed.createComponent(GenerateVariantsDialogComponent).componentInstance;
    for (let value = 1; value <= 500; value++) {
      dialog.toggle(1, value);
    }
    expect(dialog.canSubmit()).toBe(true);
    dialog.toggle(2, 501);
    expect(dialog.previewCount()).toBe(500);
    expect(dialog.canSubmit()).toBe(false);
    dialog.submit();
    expect(generateVariants).not.toHaveBeenCalled();
    dialog.toggle(1, 500);
    expect(dialog.canSubmit()).toBe(true);
  });

  it('blocks an oversized selection and allows exactly 500 combinations after reducing it', () => {
    const fixture = TestBed.createComponent(GenerateVariantsDialogComponent);
    const dialog = fixture.componentInstance;
    const host: HTMLElement = fixture.nativeElement;
    const rows = [
      Array.from({ length: 10 }, (_, i) => i + 1),
      Array.from({ length: 10 }, (_, i) => i + 11),
      Array.from({ length: 5 }, (_, i) => i + 21),
    ];
    rows.forEach((values, index) => values.forEach((id) => dialog.toggle(index + 1, id)));
    dialog.toggle(3, 26);
    fixture.detectChanges();
    const submit = host.querySelector<HTMLButtonElement>('[data-testid="generate-variants-submit"]')!;
    expect(dialog.previewCount()).toBe(600);
    expect(submit.disabled).toBe(true);
    expect(host.querySelector('[role="alert"]')?.textContent).toContain(
      'products.variants.generate.batchLimit 500',
    );
    dialog.submit();
    expect(generateVariants).not.toHaveBeenCalled();

    dialog.toggle(3, 26);
    fixture.detectChanges();
    expect(host.querySelector('[role="alert"]')).toBeNull();
    expect(dialog.previewCount()).toBe(500);
    expect(submit.disabled).toBe(false);
    submit.click();
    expect(generateVariants).toHaveBeenCalledExactlyOnceWith(42, { matrix: rows });
  });

  it('removes deselected values and never submits an empty matrix', () => {
    const dialog = TestBed.createComponent(GenerateVariantsDialogComponent).componentInstance;
    dialog.toggle(1, 8);
    dialog.toggle(1, 8);
    expect(dialog.previewCount()).toBe(0);
    dialog.submit();
    expect(generateVariants).not.toHaveBeenCalled();
  });
});
