/** Tenant operators manage a private store relationship, never global credentials. */
export interface UserCreatePayload {
  name: string;
  phone: string;
  is_active: 0 | 1;
  blocked: 0 | 1;
  username?: string | null;
  email?: string | null;
  image?: File;
}

export interface UserUpdatePayload {
  is_active: 0 | 1;
  blocked: 0 | 1;
}
