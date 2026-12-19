import { TenantFeatureAccessStore } from '@core/authorization/tenant-feature-access.store';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { BehaviorSubject, Subject, of, throwError } from 'rxjs';
import { ProductsApiService, ProductImportProgress } from '../../services/products-api.service';
import { ProductImportComponent } from './product-import.component';

const progress = (id = 13): ProductImportProgress => ({
  id,
  status: 'processing',
  total_rows: 2,
  processed_rows: 2,
  error_count: 1,
  errors: [{ row_number: 2, field: 'status', message: 'Saved as a draft for explicit review.' }],
  error_details_limited_to: 100,
});

describe('Product import progress safeguards', () => {
  const params = new BehaviorSubject(convertToParamMap({ id: '13' }));
  const api = { importProgress: vi.fn(), import: vi.fn() };
  const router = { navigate: vi.fn().mockResolvedValue(true) };
  beforeEach(() => {
    params.next(convertToParamMap({ id: '13' }));
    api.importProgress.mockReset().mockReturnValue(of(progress()));
    api.import.mockReset();
    router.navigate.mockClear();
    TestBed.configureTestingModule({
      providers: [
        { provide: TenantFeatureAccessStore, useValue: { reason: () => null, refresh: vi.fn() } },
        { provide: ProductsApiService, useValue: api },
        { provide: ActivatedRoute, useValue: { paramMap: params } },
        { provide: Router, useValue: router },
      ],
    });
    TestBed.overrideComponent(ProductImportComponent, { set: { template: '' } });
  });
  function create() {
    const fixture = TestBed.createComponent(ProductImportComponent);
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  it('refreshes a queued receipt without re-uploading the file', () => {
    const component = create();
    component.refresh();
    expect(api.importProgress).toHaveBeenCalledWith(13);
    expect(api.import).not.toHaveBeenCalled();
    expect(component.progress()?.error_count).toBe(1);
  });
  it('retains a selected file when dispatch fails and does not retry automatically', () => {
    params.next(convertToParamMap({}));
    const component = create();
    const file = new File(['sku,type,status\nSYNTHETIC,1,1\n'], 'synthetic.csv');
    component.file.set(file);
    api.import.mockReturnValue(
      throwError(() => ({ statusCode: 0, message: 'Connection interrupted' })),
    );
    component.start();
    expect(component.file()).toBe(file);
    expect(component.hasUnsavedChanges()).toBe(true);
    expect(api.import).toHaveBeenCalledTimes(1);
    expect(router.navigate).not.toHaveBeenCalled();
  });
  it('opens the durable import reference after dispatch and clears the pending-file guard', () => {
    params.next(convertToParamMap({}));
    const component = create();
    component.file.set(new File(['synthetic'], 'synthetic.csv'));
    api.import.mockReturnValue(of({ import_id: 42 }));
    component.start();
    expect(router.navigate).toHaveBeenCalledWith(['/products/imports', 42]);
    expect(component.hasUnsavedChanges()).toBe(false);
  });
  it('does not show a late receipt from a previously selected import', () => {
    const earlier = new Subject<ProductImportProgress>();
    api.importProgress.mockReturnValueOnce(earlier);
    const component = create();
    api.importProgress.mockReturnValue(of(progress(14)));
    params.next(convertToParamMap({ id: '14' }));
    earlier.next(progress(13));
    expect(component.progress()?.id).toBe(14);
    expect(component.busy()).toBe(false);
  });
  it('treats a foreign or missing receipt as not found without offering a file form', () => {
    api.importProgress.mockReturnValue(
      throwError(() => ({ statusCode: 404, message: 'Not found' })),
    );
    const component = create();
    expect(component.error()).toBe('productImport.notFound');
    expect(component.viewing()).toBe(true);
    params.next(convertToParamMap({ id: 'invalid' }));
    expect(component.viewing()).toBe(true);
    expect(component.id()).toBeNull();
  });
});
