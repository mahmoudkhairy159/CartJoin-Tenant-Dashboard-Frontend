import { I18nService } from '@core/i18n/i18n.service';
import { AuditLog, classBasename } from '@domain/models/audit-log.model';
import { StatusChipVariant } from '@shared/components/status-chip/status-chip.component';
import { morphActorKind } from '@shared/utils/morph-actor';

/**
 * An actor cell — the causer, or the subject's owner-ish counterpart.
 *
 * The API resolves neither: both sides are a raw fully-qualified class name
 * plus a bare id, with no name and no eager-loaded relation. A known actor
 * kind is translated (`Store admin #4`); anything else falls back to the class
 * basename, which is the only identifying text available and is still safer on
 * screen than the whole namespace.
 */
export function auditActorLabel(
  type: string | null | undefined,
  id: number | string | null | undefined,
  i18n: I18nService,
): string {
  if (!type && (id === null || id === undefined)) {
    return i18n.instant('auditLogs.actors.system');
  }

  const kind = morphActorKind(type);
  const label = kind ? i18n.instant(`auditLogs.actors.${kind}`) : classBasename(type);

  if (!label) {
    return i18n.instant('auditLogs.actors.unknown');
  }

  return id === null || id === undefined ? label : `${label} #${id}`;
}

/** What changed: the subject's class basename and its id. */
export function auditSubjectLabel(log: AuditLog, i18n: I18nService): string {
  const type = classBasename(log.subject_type);

  if (!type) {
    return i18n.instant('auditLogs.emptyValue');
  }

  return log.subject_id === null || log.subject_id === undefined
    ? type
    : `${type} #${log.subject_id}`;
}

/**
 * `event` is free text in the column — there is no enum — so only the three
 * Spatie writes for a model change are coloured, and anything else stays
 * neutral rather than being guessed at.
 */
export function auditEventVariant(event: string | null | undefined): StatusChipVariant {
  switch (event) {
    case 'created':
      return 'success';
    case 'deleted':
      return 'danger';
    case 'updated':
      return 'neutral';
    default:
      return 'muted';
  }
}

/**
 * The label for an event, falling back to the stored string.
 *
 * A custom log can write any event name, so an unknown one is shown verbatim
 * instead of being replaced by a missing-translation key.
 */
export function auditEventLabel(event: string | null | undefined, i18n: I18nService): string {
  if (!event) {
    return i18n.instant('auditLogs.emptyValue');
  }

  const key = `auditLogs.events.${event}`;
  const translated = i18n.instant(key);
  return translated === key ? event : translated;
}
