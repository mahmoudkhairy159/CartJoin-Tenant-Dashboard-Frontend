import { Signal, signal } from '@angular/core';
import { FormGroup } from '@angular/forms';

import { ApiError } from '@core/models/api-error.model';
import { Cooldown, createCooldown } from '@shared/utils/cooldown';
import { LaravelValidationErrors, clearApiErrors, mapLaravelErrorsToForm } from './form-errors';

export interface AsyncFormSubmit {
  readonly busy: Signal<boolean>;
  readonly formError: Signal<string | null>;
  readonly cooldownRemaining: Signal<number>;
  begin(form?: FormGroup): boolean;
  beginRequest(): boolean;
  finish(): void;
  /**
   * Start the retry countdown without a 429. A successful resend of a one-time
   * code should wait out the same window the server would impose, so the
   * button shows the countdown instead of inviting an immediate second send.
   */
  startCooldown(seconds: number): void;
  setFormError(message: string | null): void;
  fail(error: ApiError, options?: AsyncFormFailureOptions): AsyncFormFailureResult;
}

export interface AsyncFormFailureOptions {
  form?: FormGroup;
  validationAliases?: Readonly<Record<string, string>>;
  validationFallback?: string;
  validationSummary?: string;
  throttledMessage?: string;
  defaultMessage?: string;
  statusMessages?: Readonly<Record<number, string>>;
}

export interface AsyncFormFailureResult {
  statusCode: number;
  mappedFieldErrors: readonly string[];
  unmappedErrors: readonly string[];
  summary: string | null;
}

export function createAsyncFormSubmit(cooldown: Cooldown = createCooldown()): AsyncFormSubmit {
  const busy = signal(false);
  const formError = signal<string | null>(null);

  const clear = (form?: FormGroup): void => {
    formError.set(null);
    if (form) {
      clearApiErrors(form);
    }
  };

  const canStart = (): boolean => !busy() && cooldown.remaining() <= 0;

  const beginRequest = (): boolean => {
    formError.set(null);
    if (!canStart()) {
      return false;
    }
    busy.set(true);
    return true;
  };

  return {
    busy: busy.asReadonly(),
    formError: formError.asReadonly(),
    cooldownRemaining: cooldown.remaining,
    begin: (form?: FormGroup) => {
      clear(form);

      if (form?.invalid || !canStart()) {
        form?.markAllAsTouched();
        if (form?.invalid) {
          // Say *something* at the top of the form. Without this a submit that
          // fails client-side produced no summary at all, and the only sign
          // was an error beside a field that could be below the fold or inside
          // an unselected tab — the reader saw a button that did nothing.
          formError.set('validation.summary');
        }
        return false;
      }

      busy.set(true);
      return true;
    },
    beginRequest,
    finish: () => busy.set(false),
    startCooldown: (seconds) => cooldown.start(seconds),
    setFormError: (message) => formError.set(message),
    fail: (error, options = {}) => {
      busy.set(false);
      const result = resolveFailure(error, options, cooldown);
      formError.set(result.summary);
      return result;
    },
  };
}

function resolveFailure(
  error: ApiError,
  options: AsyncFormFailureOptions,
  cooldown: Cooldown,
): AsyncFormFailureResult {
  const defaultMessage = options.defaultMessage ?? 'errors.generic';

  if (error.statusCode === 422 && options.form && error.errors) {
    const mapped = mapLaravelErrorsToForm(options.form, error.errors as LaravelValidationErrors, {
      aliases: options.validationAliases,
      fallbackMessage: options.validationFallback,
    });
    // `validationSummary` wins over the raw backend text whenever something is
    // left unmapped. Recovery flows rely on this: `resend-otp-code` validates
    // `exists:admins,email`, so echoing Laravel's message would disclose whether
    // an account exists (FR-020) — the caller substitutes neutral copy instead.
    const summary = options.validationSummary
      ? mapped.unmapped.length || !mapped.mapped.length
        ? options.validationSummary
        : null
      : (mapped.unmapped[0] ?? (mapped.mapped.length ? null : undefined));
    return {
      statusCode: error.statusCode,
      mappedFieldErrors: mapped.mapped,
      unmappedErrors: mapped.unmapped,
      summary: summary ?? null,
    };
  }

  if (error.statusCode === 429) {
    cooldown.start(error.retryAfter ?? 60);
    const summary = options.throttledMessage ?? 'errors.throttled';
    return emptyResult(error.statusCode, summary);
  }

  const summary =
    options.statusMessages?.[error.statusCode] ??
    (error.statusCode === 0
      ? 'errors.offline'
      : error.statusCode >= 500
        ? 'errors.server'
        : error.message || defaultMessage);

  return emptyResult(error.statusCode, summary);
}

function emptyResult(statusCode: number, summary: string): AsyncFormFailureResult {
  return {
    statusCode,
    mappedFieldErrors: [],
    unmappedErrors: [],
    summary,
  };
}
