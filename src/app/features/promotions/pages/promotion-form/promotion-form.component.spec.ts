import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { NEVER, of, throwError } from 'rxjs';

import { PromotionStatus } from '@domain/enums/promotion-status';
import { Promotion } from '@domain/models/promotion.model';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { PromotionsApiService } from '../../services/promotions-api.service';
import { PromotionFormComponent } from './promotion-form.component';

const storedPromotion: Promotion = {
  id: 1,
  tenant_id: 8,
  name: 'Basket promotion',
  type: 'automatic',
  status: PromotionStatus.DRAFT,
  starts_at: null,
  ends_at: null,
  priority: 0,
  is_stackable: false,
  rules: [
    {
      id: 10,
      condition_type: 'cart_total_above',
      payload_json: {
        amount: '1000.00',
        currency: 'EGP',
        criteria: { enabled: true, exclusions: [12, null] },
      },
    },
    { id: 11, condition_type: 'legacy_rule', payload_json: [] },
  ],
  rewards: [{ id: 20, reward_type: 'free_shipping', payload_json: null }],
  created_by_id: null,
  created_by_type: null,
  created_at: null,
  updated_at: null,
};

describe('PromotionFormComponent', () => {
  let fixture: ComponentFixture<PromotionFormComponent>;
  const updateRecord = vi.fn<PromotionsApiService['updateRecord']>();

  beforeEach(() => {
    updateRecord.mockReset().mockReturnValue(NEVER);
    TestBed.configureTestingModule({
      imports: [PromotionFormComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideTranslateStub(),
        {
          provide: ActivatedRoute,
          useValue: { paramMap: of(convertToParamMap({ id: '1' })) },
        },
        {
          provide: PromotionsApiService,
          useValue: { showRecord: () => of(storedPromotion), updateRecord },
        },
      ],
    });
    fixture = TestBed.createComponent(PromotionFormComponent);
    fixture.detectChanges();
  });

  it('edits a saved decimal string and keeps nested values and legacy payloads', () => {
    const page = fixture.componentInstance;
    const root: HTMLElement = fixture.nativeElement;
    const settings = root.querySelector('[data-testid="rule-payload-0"]');
    const textControls =
      settings?.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input, textarea') ?? [];
    const amount = Array.from(textControls).find((input) => input.value === '1000.00');

    expect(amount).toBeDefined();
    amount!.value = '1250.00';
    amount!.dispatchEvent(new Event('input', { bubbles: true }));
    expect(page.hasUnsavedChanges()).toBe(true);
    page.submit();

    expect(updateRecord).toHaveBeenCalledWith(
      1,
      expect.objectContaining({
        rules: [
          {
            condition_type: 'cart_total_above',
            payload_json: {
              amount: '1250.00',
              currency: 'EGP',
              criteria: { enabled: true, exclusions: [12, null] },
            },
          },
          { condition_type: 'legacy_rule', payload_json: [] },
        ],
        rewards: [{ reward_type: 'free_shipping', payload_json: null }],
      }),
      expect.anything(),
    );
  });

  it('shows backend rule and reward errors beside the matching fields', () => {
    const root: HTMLElement = fixture.nativeElement;
    updateRecord.mockReturnValueOnce(
      throwError(() => ({
        statusCode: 422,
        message: 'Invalid promotion',
        errors: {
          'rules.0.payload_json': ['Enter a valid cart total.'],
          'rewards.0.reward_type': ['Enter a supported reward type.'],
        },
      })),
    );

    fixture.componentInstance.submit();
    fixture.detectChanges();

    expect(root.querySelector('#rule-payload-error-0')?.textContent).toContain(
      'Enter a valid cart total.',
    );
    expect(root.querySelector('#reward-kind-error-0')?.textContent).toContain(
      'Enter a supported reward type.',
    );
  });
});
