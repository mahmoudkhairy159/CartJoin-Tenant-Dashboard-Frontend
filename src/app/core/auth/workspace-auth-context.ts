import { HttpContext, HttpContextToken } from '@angular/common/http';

export const AUTH_WORKSPACE = new HttpContextToken<string>(() => '');
export const WORKSPACE_CODE_PATTERN = /^[a-z\d][a-z\d_-]{0,62}$/i;

export function workspaceAuthOptions(workspace = ''): { context: HttpContext } | undefined {
  const code = workspace.trim().toLowerCase();
  return code ? { context: new HttpContext().set(AUTH_WORKSPACE, code) } : undefined;
}
