/**
 * Write payloads for `POST /users` and `PUT /users/{id}`, field for field
 * against the tenant `StoreUserRequest` / `UpdateUserRequest`.
 *
 * **No `tenant_id`.** The update request merges the acting store in itself
 * during `prepareForValidation()`, and every uniqueness rule is already scoped
 * to it, so the client never sends one.
 *
 * - `is_active` and `blocked` are numeric `0|1` — the requests validate
 *   `integer, in:0,1`, never booleans.
 * - `username` is **create-only**. The update request's username rule is
 *   commented out in the backend, so `validated()` drops whatever is sent.
 * - `phone` is `required` on **both** requests, as are `is_active` and
 *   `blocked`, so even a one-field edit has to resend all three.
 * - `password` is required on create and nullable on update; the service omits
 *   both halves when the operator left them blank.
 * - Uniqueness on `username`, `email` and `phone` is **per store**: another
 *   store's customer may hold the same phone number without conflict.
 */
export interface UserCreatePayload {
  name: string;
  phone: string;
  password: string;
  password_confirmation: string;
  is_active: 0 | 1;
  blocked: 0 | 1;
  /** Omitted (not `""`) when blank so the observer generates one server-side. */
  username?: string | null;
  /** Nullable — the backend normalizes a blank string to `null`. */
  email?: string | null;
  image?: File;
}

export type UserUpdatePayload = Omit<UserCreatePayload, 'password' | 'password_confirmation'> & {
  password?: string;
  password_confirmation?: string;
};
