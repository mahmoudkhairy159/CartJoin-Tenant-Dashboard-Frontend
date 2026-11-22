import { normalizeOptionalText } from '@shared/utils/text';
import { UserCreatePayload, UserUpdatePayload } from '../../models/user-payload.model';

export interface UserFormValue {
  name: string;
  username: string;
  email: string;
  phone: string;
  is_active: 0 | 1;
  blocked: 0 | 1;
}

/**
 * Create: a blank `username`/`email` is omitted so the observer generates a
 * username and the request normalizes a blank email — an empty string must
 * never be sent expecting server defaults.
 */
export function toUserCreatePayload(value: UserFormValue, image: File | null): UserCreatePayload {
  const payload: UserCreatePayload = {
    name: value.name,
    phone: value.phone,
    is_active: value.is_active,
    blocked: value.blocked,
    username: normalizeOptionalText(value.username),
    email: normalizeOptionalText(value.email),
  };
  if (image) {
    payload.image = image;
  }
  return payload;
}

export function toUserUpdatePayload(value: UserFormValue): UserUpdatePayload {
  return { is_active: value.is_active, blocked: value.blocked };
}
