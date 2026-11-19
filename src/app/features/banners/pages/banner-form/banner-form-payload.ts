import {
  BannerCreatePayload,
  BannerDestinationType,
  BannerUpdatePayload,
} from '@domain/models/banner.model';
import { BannerPlacement } from '@domain/enums/banner-placement';
import { toBackendDateTime, toDateTimeInputValue } from '@shared/forms/date-time-input';
import { normalizeOptionalText } from '@shared/utils/text';

// Re-exported so this feature's existing imports keep working; the conversions
// themselves are shared, because every scheduled resource needs them.
export { toBackendDateTime, toDateTimeInputValue };

/** Shape of `bannerForm.getRawValue()`. Datetimes are `yyyy-MM-ddTHH:mm`. */
export interface BannerFormValue {
  en: { title: string; subtitle: string; description: string };
  ar: { title: string; subtitle: string; description: string };
  link_url: string;
  destination_type: BannerDestinationType | null;
  destination_id: number | null;
  link_target: '_self' | '_blank';
  placement: BannerPlacement;
  sort_order: number | null;
  is_active: boolean;
  starts_at: string;
  ends_at: string;
}

export type BannerScheduleFields = Pick<BannerFormValue, 'starts_at' | 'ends_at'>;
export type BannerDestinationFields = Pick<BannerFormValue, 'destination_type' | 'destination_id'>;

export function toBannerCreatePayload(
  value: BannerFormValue,
  files: { image: File | null; mobile_image: File | null },
): BannerCreatePayload {
  const payload: BannerCreatePayload = {
    draft: 1,
    en: toLocalePayload(value.en),
    ar: toLocalePayload(value.ar),
    placement: value.placement,
    link_url: value.destination_type ? null : normalizeOptionalText(value.link_url),
    destination_type: value.destination_type,
    destination_id: value.destination_type ? value.destination_id : null,
    link_target: value.link_target,
    sort_order: value.sort_order,
    is_active: value.is_active ? 1 : 0,
    starts_at: toBackendDateTime(value.starts_at),
    ends_at: toBackendDateTime(value.ends_at),
  };
  appendFiles(payload, files);
  return payload;
}

/** `tenant_id` never travels on update — not in `UpdateBannerRequest`. */
export function toBannerUpdatePayload(
  value: BannerFormValue,
  files: { image: File | null; mobile_image: File | null },
  initialSchedule: BannerScheduleFields | undefined,
  initialDestination?: BannerDestinationFields,
): BannerUpdatePayload {
  const payload: BannerUpdatePayload = {
    draft: 1,
    en: toLocalePayload(value.en),
    ar: toLocalePayload(value.ar),
    placement: value.placement,
    link_target: value.link_target,
    sort_order: value.sort_order,
    is_active: value.is_active ? 1 : 0,
  };
  if (!value.destination_type) {
    payload.link_url = normalizeOptionalText(value.link_url);
  }
  if (
    value.destination_type !== initialDestination?.destination_type ||
    value.destination_id !== initialDestination?.destination_id
  ) {
    payload.destination_type = value.destination_type;
    payload.destination_id = value.destination_type ? value.destination_id : null;
  }
  // Preserve the full persisted timestamp when a minute-precision picker did not change.
  if (value.starts_at !== initialSchedule?.starts_at) {
    payload.starts_at = toBackendDateTime(value.starts_at);
  }
  if (value.ends_at !== initialSchedule?.ends_at) {
    payload.ends_at = toBackendDateTime(value.ends_at);
  }
  appendFiles(payload, files);
  return payload;
}

function appendFiles(
  payload: BannerCreatePayload | BannerUpdatePayload,
  files: { image: File | null; mobile_image: File | null },
): void {
  if (files.image) {
    payload.image = files.image;
  }
  if (files.mobile_image) {
    payload.mobile_image = files.mobile_image;
  }
}

function toLocalePayload(value: { title: string; subtitle: string; description: string }) {
  return {
    title: value.title.trim(),
    subtitle: normalizeOptionalText(value.subtitle),
    description: normalizeOptionalText(value.description),
  };
}
