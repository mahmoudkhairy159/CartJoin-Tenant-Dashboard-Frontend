import { I18nService } from '@core/i18n/i18n.service';
import { InventoryMovementType } from '@domain/enums/inventory-movement-type';
import { InventoryMovement } from '@domain/models/inventory.model';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import { entityCommands } from '@shared/utils/entity-destinations';
import {
  inventoryMovementColumns,
  movementReferenceEntityType,
  referenceLabel,
} from './inventory-list-views';

const i18n = { instant: (key: string) => key } as unknown as I18nService;
const noLocationName = () => null;

function column(key: string): DataTableColumn<InventoryMovement> {
  const found = inventoryMovementColumns(i18n, 'en', noLocationName).find(
    (candidate) => candidate.key === key,
  );
  if (!found) {
    throw new Error(`no ${key} column`);
  }
  return found;
}

function movement(
  referenceType: string | null,
  referenceId: number | null = 7,
): InventoryMovement {
  return {
    id: 31,
    tenant_id: 1,
    variant_id: 2,
    location_id: 3,
    type: { value: InventoryMovementType.IN, label: 'In' },
    quantity: 5,
    reason: null,
    reference_type: referenceType,
    reference_id: referenceId,
    created_at: null,
  };
}

describe('movementReferenceEntityType', () => {
  it('resolves the adjustment morph, class name or fully-qualified', () => {
    expect(
      movementReferenceEntityType('Modules\\Inventory\\App\\Models\\InventoryAdjustment'),
    ).toBe('inventory-adjustment');
    expect(movementReferenceEntityType('InventoryAdjustment')).toBe('inventory-adjustment');
  });

  /** Every other morph is a real reference with no tenant-side detail page. */
  it('resolves to nothing for every other morph', () => {
    expect(
      movementReferenceEntityType('Modules\\Inventory\\App\\Models\\InventoryReservation'),
    ).toBeNull();
    expect(movementReferenceEntityType('Modules\\Order\\App\\Models\\Order')).toBeNull();
    expect(movementReferenceEntityType('something_unheard_of')).toBeNull();
    expect(movementReferenceEntityType(null)).toBeNull();
    expect(movementReferenceEntityType(undefined)).toBeNull();
  });
});

describe('inventoryMovementColumns reference', () => {
  it('links an adjustment reference to its detail route', () => {
    const reference = column('reference').reference?.(
      movement('Modules\\Inventory\\App\\Models\\InventoryAdjustment', 12),
    );

    expect(reference).toEqual({ type: 'inventory-adjustment', id: 12 });
    expect(entityCommands('inventory-adjustment', reference?.id)).toEqual([
      '/inventory/adjustments',
      12,
    ]);
  });

  /** The point of the narrow map: an unmapped morph keeps its label, unlinked. */
  it('leaves an unmapped morph as readable text', () => {
    const row = movement('Modules\\Inventory\\App\\Models\\InventoryReservation', 12);
    const reference = column('reference').reference?.(row);

    expect(reference?.id).toBeNull();
    expect(entityCommands(reference!.type, reference!.id)).toBeNull();
    expect(referenceLabel(row, '—')).toBe('InventoryReservation #12');
  });

  it('leaves an adjustment reference with no id as readable text', () => {
    const row = movement('Modules\\Inventory\\App\\Models\\InventoryAdjustment', null);
    const reference = column('reference').reference?.(row);

    expect(entityCommands(reference!.type, reference!.id)).toBeNull();
    expect(referenceLabel(row, '—')).toBe('InventoryAdjustment');
  });

  it('leaves a movement with no reference at all as the dash', () => {
    const row = movement(null, null);

    expect(entityCommands('inventory-adjustment', column('reference').reference?.(row).id)).toBeNull();
    expect(referenceLabel(row, '—')).toBe('—');
  });
});
