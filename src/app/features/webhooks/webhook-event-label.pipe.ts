import { Pipe, PipeTransform, inject } from '@angular/core';
import { I18nService } from '@core/i18n/i18n.service';

/** Translate display names while preserving unknown event identifiers. */
@Pipe({ name: 'webhookEventLabel', standalone: true, pure: false })
export class WebhookEventLabelPipe implements PipeTransform {
  private readonly i18n = inject(I18nService);

  transform(event: string | null | undefined): string {
    return webhookEventLabel(this.i18n, event);
  }
}

export function webhookEventLabel(i18n: I18nService, event: string | null | undefined): string {
  if (!event) return '';
  const key = `webhooks.eventNames.${event}`;
  const label = i18n.instant(key);
  return label === key ? event : label;
}
