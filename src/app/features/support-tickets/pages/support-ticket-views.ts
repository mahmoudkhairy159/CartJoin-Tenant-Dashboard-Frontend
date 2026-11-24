import { I18nService } from '@core/i18n/i18n.service';
import { SupportTicketPriority } from '@domain/enums/support-ticket-priority';
import { SupportTicketStatus } from '@domain/enums/support-ticket-status';
import { SupportTicketTopic } from '@domain/enums/support-ticket-topic';
import { SupportTicketCreator } from '@domain/models/support-ticket.model';
import { StatusChipVariant } from '@shared/components/status-chip/status-chip.component';
import { EntityType } from '@shared/utils/entity-destinations';
import { morphActorKind } from '@shared/utils/morph-actor';
import { statusTone } from '@shared/utils/status-tone';

/**
 * Labels and chip variants for the ticket queue.
 *
 * `status_label` and `priority_label` do arrive translated on the wire — both
 * `label()` methods resolve real keys against `Accept-Language` — but the
 * wording and the colour stay under frontend control, so the generated enum
 * plus these maps are authoritative and the `_label` fields are a fallback.
 */
export function supportTicketStatusLabels(i18n: I18nService): Record<number, string> {
  return {
    [SupportTicketStatus.SUBMITTED]: i18n.instant('supportTickets.statuses.submitted'),
    [SupportTicketStatus.REVIEWING]: i18n.instant('supportTickets.statuses.reviewing'),
    [SupportTicketStatus.RESOLVED]: i18n.instant('supportTickets.statuses.resolved'),
    [SupportTicketStatus.REJECTED]: i18n.instant('supportTickets.statuses.rejected'),
    [SupportTicketStatus.WAITING_ON_CUSTOMER]: i18n.instant('supportTickets.workflow.waiting'),
    [SupportTicketStatus.CLOSED]: i18n.instant('supportTickets.workflow.closed'),
  };
}

export function supportTicketPriorityLabels(i18n: I18nService): Record<number, string> {
  return {
    [SupportTicketPriority.LOW]: i18n.instant('supportTickets.priorities.low'),
    [SupportTicketPriority.NORMAL]: i18n.instant('supportTickets.priorities.normal'),
    [SupportTicketPriority.HIGH]: i18n.instant('supportTickets.priorities.high'),
    [SupportTicketPriority.URGENT]: i18n.instant('supportTickets.priorities.urgent'),
  };
}

/** Resolved is settled-good, rejected is a hard stop, the rest are in flight. */
/** `submitted` still needs triage, so it prompts like any new queue item. */
export function supportTicketStatusVariant(
  status: SupportTicketStatus | null | undefined,
): StatusChipVariant {
  return statusTone(status, {
    positive: [SupportTicketStatus.RESOLVED, SupportTicketStatus.CLOSED],
    negative: [SupportTicketStatus.REJECTED],
    pending: [SupportTicketStatus.SUBMITTED, SupportTicketStatus.REVIEWING, SupportTicketStatus.WAITING_ON_CUSTOMER],
  });
}

/** Urgent reads as an alarm; the rest stay neutral so the queue is not all red. */
export function supportTicketPriorityVariant(
  priority: SupportTicketPriority | null | undefined,
): StatusChipVariant {
  return priority === SupportTicketPriority.URGENT ? 'danger' : 'neutral';
}

/**
 * A label for the creator without ever echoing the stored class name.
 *
 * This guard serialises only `{id, type}` — a bare `class_basename`, never a
 * customer's name — so the best that can be shown is a translated kind and the
 * id. An unrecognised morph reads as "unknown" rather than leaking the
 * backend's namespace layout.
 */
export function supportTicketCreatorLabel(
  creator: SupportTicketCreator | null | undefined,
  i18n: I18nService,
): string {
  if (!creator || creator.id === null) {
    return i18n.instant('supportTickets.creator.none');
  }

  const kind = morphActorKind(creator.type);
  const kindLabel = kind
    ? i18n.instant(`supportTickets.actors.${kind}`)
    : i18n.instant('supportTickets.actors.unknown');

  return `${kindLabel} #${creator.id}`;
}

/**
 * `'user'` when the creator is a customer, and `null` for everyone else.
 *
 * A customer is the **only** creator kind with a page on this surface: a
 * platform admin, tenant admin or vendor admin is a real actor here but has no
 * tenant-side destination, and `entity-destinations` deliberately declares
 * none. Returning `null` keeps those rendered as readable text instead of a
 * link to nowhere.
 */
export function supportTicketCreatorLink(
  creator: SupportTicketCreator | null | undefined,
): EntityType | null {
  return creator && morphActorKind(creator.type) === 'user' ? 'user' : null;
}
export function supportTicketTopicLabel(topic: SupportTicketTopic, i18n: I18nService): string {
  const label = Object.keys(SupportTicketTopic).find(
    (key) => SupportTicketTopic[key as keyof typeof SupportTicketTopic] === topic,
  )?.toLowerCase();
  return i18n.instant(`supportTickets.workflow.topics.${label ?? 'general'}`);
}
