import { TestBed } from '@angular/core/testing';
import { ApiClient } from '@core/api/api-client.service';
import { of } from 'rxjs';
import { BostaBookingComponent } from './bosta-booking.component';

describe('Outbound Bosta review', () => {
  it('keeps retained evidence readable and skips recovery while transport is paused', async () => {
    const saved = {
      available: false,
      status: 'review',
      tracking_number: '00042',
      carrier_state: 3,
      waybill_available: true,
    };
    const api = { get: vi.fn(() => of(saved)), post: vi.fn(() => of(saved)) };
    await TestBed.configureTestingModule({
      imports: [BostaBookingComponent],
      providers: [{ provide: ApiClient, useValue: api }],
    })
      .overrideComponent(BostaBookingComponent, { set: { template: '', imports: [] } })
      .compileComponents();
    const fixture = TestBed.createComponent(BostaBookingComponent);
    fixture.componentRef.setInput('shipmentId', 7);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    expect(component.booking()).toEqual(saved);
    component.tracking = '00042';
    component.recover();
    expect(api.post).not.toHaveBeenCalled();

    component.booking.set({ ...saved, status: 'review', available: true });
    component.recover();
    expect(api.post).toHaveBeenCalledWith('shipments/7/bosta-booking/recover', {
      tracking_number: '00042',
    });
  });
});
