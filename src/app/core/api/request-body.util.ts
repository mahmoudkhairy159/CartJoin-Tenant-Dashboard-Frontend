/**
 * Turns a write payload into the body `ApiClient` should send.
 *
 * Every tenant-api write is JSON *unless* it carries a file, in which case the
 * whole payload has to go as `multipart/form-data`. Both branches live here so
 * a feature service never re-derives the rule — and so the multipart branch's
 * two easy mistakes (dropping `undefined` vs `null`, and stringifying a nested
 * locale bag to `"[object Object]"`) are fixed in one place.
 */
export function toRequestBody<TPayload extends object>(payload: TPayload): TPayload | FormData {
  if (!hasFile(payload)) {
    const {
      image: _image,
      images: _images,
      logo: _logo,
      icon: _icon,
      mobile_image: _mobileImage,
      ...jsonPayload
    } = payload as TPayload & {
      image?: File;
      images?: File[];
      logo?: File;
      icon?: File;
      mobile_image?: File;
    };
    return jsonPayload as TPayload;
  }

  const formData = new FormData();
  Object.entries(payload).forEach(([key, value]) => {
    appendFormValue(formData, key, value);
  });
  return formData;
}

export function isFormData(value: unknown): value is FormData {
  return value instanceof FormData;
}

/**
 * `undefined` means "not submitted" and is omitted; `null` means "clear this
 * field" and is sent as the empty string Laravel's `ConvertEmptyStringsToNull`
 * turns back into `null`. Nested objects flatten to Laravel's bracket keys
 * (`en[name]`, `ar[name]`) — a plain `String(value)` would 422 on the
 * translatable payloads.
 */
function appendFormValue(formData: FormData, key: string, value: unknown): void {
  if (value === undefined) {
    return;
  }

  if (value === null) {
    formData.append(key, '');
    return;
  }

  if (value instanceof File) {
    formData.append(key, value);
    return;
  }

  // Laravel array inputs: `images[]` appends one entry per file so the
  // request validates as `images` (array) + `images.*` (image).
  if (Array.isArray(value)) {
    value.forEach((entry) => {
      if (entry instanceof File) {
        formData.append(`${key}[]`, entry);
      }
    });
    return;
  }

  if (typeof value === 'object' && !Array.isArray(value)) {
    Object.entries(value as Record<string, unknown>).forEach(([childKey, childValue]) => {
      appendFormValue(formData, `${key}[${childKey}]`, childValue);
    });
    return;
  }

  formData.append(key, String(value));
}

/** Only direct upload fields are multipart here; presigned uploads send s3 keys. */
function hasFile(payload: object): payload is {
  image?: File;
  images?: File[];
  logo?: File;
  icon?: File;
  mobile_image?: File;
} {
  const candidate = payload as {
    image?: unknown;
    images?: unknown;
    logo?: unknown;
    icon?: unknown;
    mobile_image?: unknown;
  };
  return (
    candidate.image instanceof File ||
    (Array.isArray(candidate.images) && candidate.images.some((f) => f instanceof File)) ||
    candidate.logo instanceof File ||
    candidate.icon instanceof File ||
    candidate.mobile_image instanceof File
  );
}
