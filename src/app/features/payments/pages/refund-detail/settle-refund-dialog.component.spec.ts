import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { of, throwError } from 'rxjs';

import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { RefundStatus } from '@domain/enums/refund-status';
import { Refund } from '@domain/models/payment.model';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { PaymentsApiService } from '../../services/payments-api.service';
import {
  SettleRefundDialogComponent,
  SettleRefundDialogData,
} from './settle-refund-dialog.component';

describe('SettleRefundDialogComponent', () => {
  let close: ReturnType<typeof vi.fn>;
  let settleRefund: ReturnType<typeof vi.fn>;
  let toastSuccess: ReturnType<typeof vi.fn>;
  let toastError: ReturnType<typeof vi.fn>;

  function refund(): Refund {
    return {
      id: 77,
      tenant_id: 1,
      order_id: 4,
      payment_id: 9,
      amount: '120.00',
      currency_id: 1,
      status: RefundStatus.MANUAL_PENDING,
      status_label: null,
      destination: 1,
      destination_label: null,
      reason: null,
      provider_refund_id: null,
      initiated_by: null,
      settled_at: null,
      settled_by: null,
      failure_reason: null,
      withdrawn_at: null,
      withdrawn_by: null,
      created_at: null,
      updated_at: null,
    };
  }

  function setUp(): void {
    close = vi.fn();
    settleRefund = vi.fn(() => of(refund()));
    toastSuccess = vi.fn();
    toastError = vi.fn();
    TestBed.configureTestingModule({
      imports: [SettleRefundDialogComponent],
      providers: [
        provideTranslateStub(),
        {
          provide: MAT_DIALOG_DATA,
          useValue: { refund: refund() } satisfies SettleRefundDialogData,
        },
        { provide: MatDialogRef, useValue: { close } },
        { provide: PaymentsApiService, useValue: { settleRefund } },
        { provide: ToastService, useValue: { success: toastSuccess, error: toastError } },
      ],
    });
  }

  beforeEach(setUp);

  function render(): SettleRefundDialogComponent {
    const fixture = TestBed.createComponent(SettleRefundDialogComponent);
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  function makeError(statusCode: number, message: string): ApiError {
    return { statusCode, message } as ApiError;
  }

  it('refuses to submit without a settlement reference', () => {
    const component = render();
    component.submit();

    expect(settleRefund).not.toHaveBeenCalled();
    expect(component.reference.getError('required')).toBeTruthy();
    expect(close).not.toHaveBeenCalled();
  });

  it('rejects a reference longer than 255 characters before any request', () => {
    const component = render();
    component.reference.setValue('x'.repeat(256));
    component.submit();

    expect(settleRefund).not.toHaveBeenCalled();
    expect(component.reference.getError('maxlength')).toBeTruthy();
  });

  it('validates the proof file type and size client-side', () => {
    const component = render();
    component.reference.setValue('TRX-1');

    const wrongType = { type: 'text/plain', size: 10 } as File;
    component.onProofSelected({ target: { files: [wrongType], value: '' } } as unknown as Event);
    expect(component.proof()).toBeNull();
    expect(component.proofError()).toBe('refunds.settle.errors.proofType');

    const tooBig = { type: 'application/pdf', size: 5 * 1024 * 1024 + 1 } as File;
    component.onProofSelected({ target: { files: [tooBig], value: '' } } as unknown as Event);
    expect(component.proof()).toBeNull();
    expect(component.proofError()).toBe('refunds.settle.errors.proofSize');

    const fine = { type: 'application/pdf', size: 1024 } as File;
    component.onProofSelected({ target: { files: [fine], value: '' } } as unknown as Event);
    expect(component.proof()).toBe(fine);
    expect(component.proofError()).toBeNull();
  });

  it('submits the reference (and multipart proof when attached) and closes on success', () => {
    const component = render();
    component.reference.setValue('  TRX-2026-01  ');
    component.submit();

    expect(settleRefund).toHaveBeenCalledWith(
      77,
      expect.objectContaining({ settlement_reference: 'TRX-2026-01', proof: null }),
      expect.anything(),
    );
    expect(toastSuccess).toHaveBeenCalledWith('refunds.settle.success');
    expect(close).toHaveBeenCalledWith(true);
  });

  it('keeps the dialog open on 403 and shows the four-eyes message from the API', () => {
    settleRefund.mockReturnValueOnce(
      throwError(() => makeError(403, 'You initiated this refund, so you cannot settle it')),
    );
    const component = render();
    component.reference.setValue('TRX-1');
    component.submit();

    expect(close).not.toHaveBeenCalled();
    expect(component.error()).toBe('You initiated this refund, so you cannot settle it');
    expect(component.submitting()).toBe(false);
  });

  it('closes on 422 so the parent reloads the moved leg', () => {
    settleRefund.mockReturnValueOnce(throwError(() => makeError(422, 'no longer manual_pending')));
    const component = render();
    component.reference.setValue('TRX-1');
    component.submit();

    expect(toastError).toHaveBeenCalledWith('no longer manual_pending');
    expect(close).toHaveBeenCalledWith(true);
  });
});
