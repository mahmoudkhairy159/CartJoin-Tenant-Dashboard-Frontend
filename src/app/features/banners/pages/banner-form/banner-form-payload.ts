import { BannerCreatePayload, BannerUpdatePayload } from '@domain/models/banner.model';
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
  link_target: '_self' | '_blank';
  placement: BannerPlacement;
  sort_order: number | null;
  is_active: boolean;
  starts_at: string;
  ends_at: string;
}

export function toBannerCreatePayload(
  value: BannerFormValue,
  files: { image: File | null; mobile_image: File | null },
): BannerCreatePayload {
  const payload: BannerCreatePayload = {
    en: toLocalePayload(value.en),
    ar: toLocalePayload(value.ar),
    placement: value.placement,
    link_url: normalizeOptionalText(value.link_url),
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
): BannerUpdatePayload {
  const payload: BannerUpdatePayload = {
    en: toLocalePayload(value.en),
    ar: toLocalePayload(value.ar),
    placement: value.placement,
    link_url: normalizeOptionalText(value.link_url),
    link_target: value.link_target,
    sort_order: value.sort_order,
    is_active: value.is_active ? 1 : 0,
    starts_at: toBackendDateTime(value.starts_at),
    ends_at: toBackendDateTime(value.ends_at),
  };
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
