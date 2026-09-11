import { BannerCreatePayload, BannerUpdatePayload } from '@domain/models/banner.model';
import { BannerPlacement } from '@domain/enums/banner-placement';
import { normalizeOptionalText } from '@shared/utils/text';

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

/** `datetime-local` input value (`yyyy-MM-ddTHH:mm`) → ISO-8601 UTC, or null. */
export function toBackendDateTime(local: string): string | null {
  if (!local) {
    return null;
  }
  const date = new Date(local);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

/** ISO-8601 from the API → a `datetime-local` input value. */
export function toDateTimeInputValue(iso: string | null): string {
  if (!iso) {
    return '';
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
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

