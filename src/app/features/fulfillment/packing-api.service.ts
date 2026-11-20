import { Injectable, inject } from '@angular/core';
import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { PackingAction, PackingCommand, PackingEvent, PackingState } from './packing.model';

@Injectable({ providedIn: 'root' })
export class PackingApiService extends CrudApiService<PackingState> {
  constructor() {
    super(inject(ApiClient), 'shipping/orders');
  }
  override show(order: number) {
    return this.api.get<PackingState>(`shipping/orders/${order}/packing`);
  }
  command(order: number, action: PackingAction, body: PackingCommand) {
    return this.api.post<PackingState>(
      `shipping/orders/${order}/packing/${action}`,
      body,
      formWriteOptions(),
    );
  }
  createParcel(order: number, idempotencyKey: string) {
    return this.api.post<{ id: number }>('shipments', { order_id: order }, {
      ...formWriteOptions(),
      headers: { 'Idempotency-Key': idempotencyKey },
    });
  }
  events(order: number, before: number) {
    return this.api.get<{ items: PackingEvent[]; next_before_id: number | null }>(
      `shipping/orders/${order}/packing/events`,
      { params: { before_id: before } },
    );
  }
}
