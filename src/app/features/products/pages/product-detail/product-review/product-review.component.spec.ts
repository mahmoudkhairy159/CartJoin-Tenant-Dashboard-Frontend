import { TenantFeatureAccessStore } from '@core/authorization/tenant-feature-access.store';
import { TestBed, ComponentFixture } from '@angular/core/testing';
import { of, Subject, throwError } from 'rxjs';
import { ProductStatus } from '@domain/enums/product-status';
import {
  ProductReviewCommand,
  ProductReviewDecision,
  ProductReviewState,
} from '../../../models/product-review.model';
import { ProductsApiService } from '../../../services/products-api.service';
import { ProductReviewComponent } from './product-review.component';
import { ProductReviewDraftStore } from '../../../services/product-review-draft.store';

function review(productId = 27, revision = 7): ProductReviewState {
  return {
    product_id: productId,
    status: ProductStatus.UNDER_REVIEW,
    revision,
    content_fingerprint: 'a'.repeat(64),
    current_content: { sku: 'SYNTHETIC-OFFER' },
    submitted_content: { sku: 'SYNTHETIC-OFFER' },
    latest_event: null,
    can_approve: true,
    can_reject: true,
    can_submit: false,
    publication_errors: {},
    events: [],
    history_before_id: null,
  };
}

describe('Publication review interaction safeguards', () => {
  let fixture: ComponentFixture<ProductReviewComponent>;
  let component: ProductReviewComponent;
  let api: {
    reviewState: ReturnType<typeof vi.fn>;
    reviewCommand: ReturnType<typeof vi.fn>;
    reviewEvents: ReturnType<typeof vi.fn>;
  };
  const sent = (index = 0) =>
    api.reviewCommand.mock.calls[index] as [number, ProductReviewDecision, ProductReviewCommand];
  beforeEach(() => {
    api = {
      reviewState: vi.fn().mockReturnValue(of(review())),
      reviewCommand: vi.fn().mockReturnValue(of(review())),
      reviewEvents: vi.fn(),
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: TenantFeatureAccessStore, useValue: { reason: () => null, refresh: vi.fn() } },
        ProductReviewDraftStore,
        { provide: ProductsApiService, useValue: api },
      ],
    });
    TestBed.overrideComponent(ProductReviewComponent, { set: { template: '' } });
    fixture = TestBed.createComponent(ProductReviewComponent);
    fixture.componentRef.setInput('productId', 27);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('blocks publication when the current plan excludes it', () => {
    const access = TestBed.inject(TenantFeatureAccessStore);
    vi.spyOn(access, 'reason').mockReturnValue('planAccess.notIncluded');
    component.reason.setValue('Reviewed and ready for publication.');
    component.decide('publish');
    expect(access.reason).toHaveBeenCalledWith('tenant.catalog.publish');
    expect(api.reviewCommand).not.toHaveBeenCalled();
  });

  it('requires a useful explanation before sending a review', () => {
    component.reason.setValue('          ');
    component.decide('publish');
    expect(api.reviewCommand).not.toHaveBeenCalled();
    expect(component.reason.invalid).toBe(true);
  });

  it('refreshes the parent product only after an explicit successful review refresh', () => {
    const changed = vi.spyOn(component.changed, 'emit');
    const explanation = 'Keep this explanation while refreshing the product status.';
    component.reason.setValue(explanation);
    component.saved.set(true);
    component.validation.set(['old validation']);
    component.refresh(true);
    expect(changed).toHaveBeenCalledTimes(1);
    expect(component.saved()).toBe(false);
    expect(component.validation()).toEqual([]);
    expect(component.reason.value).toBe(explanation);
    component.refresh();
    expect(changed).toHaveBeenCalledTimes(1);
    api.reviewState.mockReturnValue(
      throwError(() => ({ statusCode: 500, message: 'Unavailable' })),
    );
    component.refresh(true);
    expect(changed).toHaveBeenCalledTimes(1);
  });

  it('binds a decision to inspected content without caller-selected ownership', () => {
    component.reason.setValue('Inspected the current synthetic catalog offer.');
    component.decide('reject');
    const [id, action, command] = sent();
    expect(id).toBe(27);
    expect(action).toBe('reject');
    expect(command.expected_revision).toBe(7);
    expect(command.content_fingerprint).toBe('a'.repeat(64));
    expect(Object.keys(command).sort()).toEqual([
      'content_fingerprint',
      'expected_revision',
      'idempotency_key',
      'message',
    ]);
  });

  it('keeps the same receipt key after an interrupted response', () => {
    api.reviewCommand.mockReturnValue(
      throwError(() => ({ statusCode: 0, message: 'Connection interrupted' })),
    );
    component.reason.setValue('Inspected the current synthetic catalog offer.');
    component.decide('publish');
    component.decide('publish');
    expect(sent()[2]).toEqual(sent(1)[2]);
  });

  it('retains the explanation and requires fresh inspection after a conflict', () => {
    api.reviewCommand.mockReturnValue(
      throwError(() => ({ statusCode: 409, message: 'Content changed' })),
    );
    const explanation = 'Inspected the earlier version of this catalog content.';
    component.reason.setValue(explanation);
    component.decide('publish');
    const first = sent()[2];
    component.decide('publish');
    expect(api.reviewCommand).toHaveBeenCalledTimes(1);
    expect(component.reason.value).toBe(explanation);
    api.reviewState.mockReturnValue(of(review(27, 8)));
    component.refresh();
    component.decide('publish');
    expect(sent(1)[2].expected_revision).toBe(8);
    expect(sent(1)[2].idempotency_key).not.toBe(first.idempotency_key);
  });

  it('blocks publication for missing requirements while permitting a correction decision', () => {
    component.state.set({
      ...review(),
      publication_errors: { status: ['Synthetic evidence is incomplete'] },
    });
    component.reason.setValue('Please correct the incomplete synthetic catalog evidence.');
    component.decide('publish');
    expect(api.reviewCommand).not.toHaveBeenCalled();
    component.decide('reject');
    expect(sent()[1]).toBe('reject');
  });

  it('honors capabilities returned for the current reader', () => {
    component.state.set({ ...review(), can_approve: false, can_reject: false });
    component.reason.setValue('This explanation must not grant publisher authority.');
    component.decide('publish');
    component.decide('reject');
    expect(api.reviewCommand).not.toHaveBeenCalled();
  });

  it('does not copy a decision draft or late response into another product', () => {
    const earlier = new Subject<ProductReviewState>();
    api.reviewState.mockReturnValueOnce(earlier);
    component.refresh();
    component.reason.setValue('An explanation only for the earlier synthetic product.');
    api.reviewState.mockReturnValue(of(review(28, 1)));
    fixture.componentRef.setInput('productId', 28);
    fixture.detectChanges();
    earlier.next(review(27, 9));
    expect(component.state()?.product_id).toBe(28);
    expect(component.reason.value).toBe('');
  });

  it('loads older receipts without replacing current content or the explanation', () => {
    component.state.set({ ...review(), history_before_id: 15 });
    api.reviewEvents.mockReturnValue(of({ items: [], next_before_id: null }));
    component.reason.setValue('Keep this pending decision explanation while reading history.');
    component.older();
    expect(api.reviewEvents).toHaveBeenCalledWith(27, 15);
    expect(component.state()?.revision).toBe(7);
    expect(component.reason.value).toContain('Keep this pending');
  });

  it('retains an explanation when the tab is recreated and clears it after a recorded decision', () => {
    const explanation = 'Keep my explanation while I inspect the current product images.';
    component.reason.setValue(explanation);
    fixture.destroy();
    fixture = TestBed.createComponent(ProductReviewComponent);
    fixture.componentRef.setInput('productId', 27);
    fixture.detectChanges();
    component = fixture.componentInstance;
    expect(component.reason.value).toBe(explanation);
    expect(TestBed.inject(ProductReviewDraftStore).hasDraft()).toBe(true);
    component.decide('reject');
    expect(TestBed.inject(ProductReviewDraftStore).hasDraft()).toBe(false);
  });

  it('reloads the review after a product status action without losing an explanation', () => {
    component.reason.setValue(
      'Keep this explanation while an authorized publisher withdraws the offer.',
    );
    api.reviewState.mockReturnValue(of({ ...review(27, 8), status: ProductStatus.INACTIVE }));
    fixture.componentRef.setInput('productStatus', ProductStatus.INACTIVE);
    fixture.detectChanges();
    expect(component.state()?.revision).toBe(8);
    expect(component.state()?.status).toBe(ProductStatus.INACTIVE);
    expect(component.reason.value).toContain('Keep this explanation');
  });
});
