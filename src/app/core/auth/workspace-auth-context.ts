import { HttpContext, HttpContextToken } from '@angular/common/http';
import { Validators } from '@angular/forms';
import { ParamMap } from '@angular/router';

import { environment } from '../../../environments/environment';

export const AUTH_WORKSPACE = new HttpContextToken<string>(() => '');
export const WORKSPACE_CODE_PATTERN = /^[a-z\d][a-z\d_-]{0,62}$/i;

export function workspaceSelection(query: ParamMap) {
  const required = environment.tenantCode === null;

  return {
    required,
    initialCode: required ? (query.get('workspace') ?? '').trim() : '',
    validators: required ? [Validators.required, Validators.pattern(WORKSPACE_CODE_PATTERN)] : [],
  };
}

export function workspaceAuthOptions(workspace = ''): { context: HttpContext } | undefined {
  const code = workspace.trim().toLowerCase();
  return code ? { context: new HttpContext().set(AUTH_WORKSPACE, code) } : undefined;
}
