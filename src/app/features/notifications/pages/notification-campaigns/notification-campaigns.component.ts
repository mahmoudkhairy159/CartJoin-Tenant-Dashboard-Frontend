import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { TranslatePipe } from '@ngx-translate/core';
import { EMPTY, Observable, Subscription, defer, finalize } from 'rxjs';

import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { I18nService } from '@core/i18n/i18n.service';
import { ApiError } from '@core/models/api-error.model';
import { Paginated } from '@core/models/paginated.model';
import { ToastService } from '@core/notifications/toast.service';
import { NotificationUserType } from '@domain/enums/notification-user-type';
import {
  scheduleInputValue,
  scheduleInstant,
} from '@features/flash-sales/pages/flash-sale-form/flash-sale-schedule';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { focusFirstInvalidControl } from '@shared/forms/focus-first-invalid';
import {
  PaginatorComponent,
  PaginatorPageEvent,
} from '@shared/components/paginator/paginator.component';
import { NOTIFICATION_CAMPAIGN_PERMISSIONS } from '../../notification-campaigns.permissions';
import {
  CampaignAudience,
  CampaignDraft,
  CampaignPreview,
  CampaignSegment,
  CampaignSegmentCriteria,
  NotificationCampaign,
  NotificationCampaignsApiService,
} from './notification-campaigns-api.service';

const RELATED_PATH = /^\/(?!\/)[a-zA-Z0-9/_?=&.%#-]*$/;
const LOCALES = ['en', 'ar'] as const;
const PAGE_SIZES = [15, 30, 50];

@Component({
  selector: 'app-notification-campaigns',
  imports: [
    ReactiveFormsModule,
    MatButtonModule,
    TranslatePipe,
    ActionButtonComponent,
    AlertComponent,
    EmptyStateComponent,
    EntityCardComponent,
    LoadingBlockComponent,
    PaginatorComponent,
  ],
  templateUrl: './notification-campaigns.component.html',
  styleUrl: './notification-campaigns.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NotificationCampaignsComponent {
  private readonly api = inject(NotificationCampaignsApiService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly toast = inject(ToastService);
  private readonly confirm = createConfirmAction();
  private readonly forms = inject(NonNullableFormBuilder);
  private readonly host: ElementRef<HTMLElement> = inject(ElementRef);
  private listRequest?: Subscription;
  private segmentRequest?: Subscription;
  private draftRequest: { payload: string; key: string } | null = null;

  readonly locales = LOCALES;
  readonly language = inject(I18nService).language;
  readonly pageSizes = PAGE_SIZES;
  readonly page = signal<Paginated<NotificationCampaign> | null>(null);
  readonly pageStatus = signal<'loading' | 'ready' | 'unavailable' | 'error'>('loading');
  readonly selected = signal<NotificationCampaign | null>(null);
  readonly scheduleTimezone = computed(() => this.selected()?.schedule_timezone ?? 'UTC');
  readonly preview = signal<CampaignPreview | null>(null);
  readonly segments = signal<CampaignSegment[]>([]);
  readonly segmentsError = signal(false);
  readonly error = signal('');
  readonly formAttempted = signal(false);
  readonly segmentAttempted = signal(false);
  readonly busy = signal(false);
  readonly canManage = computed(() =>
    this.permissions.has(
      this.session.tenantAdmin()?.role,
      NOTIFICATION_CAMPAIGN_PERMISSIONS.manage,
    ),
  );
  readonly canSend = computed(() =>
    this.permissions.has(this.session.tenantAdmin()?.role, NOTIFICATION_CAMPAIGN_PERMISSIONS.send),
  );
  readonly emailUnavailable = computed(
    () => this.selected()?.channel_availability?.email === false,
  );
  readonly canCancel = computed(() =>
    this.permissions.has(
      this.session.tenantAdmin()?.role,
      NOTIFICATION_CAMPAIGN_PERMISSIONS.cancel,
    ),
  );
  readonly deliveryCounts = computed(() =>
    Object.entries(this.selected()?.delivery_counts?.['email'] ?? {}),
  );

  readonly editor = this.forms.group({
    audience: this.forms.control<CampaignAudience>('all'),
    customerIds: '',
    segmentId: this.forms.control<number | null>(null),
    translations: this.forms.group({
      en: this.copyFields(),
      ar: this.copyFields(),
    }),
    actionUrl: ['', [Validators.maxLength(512), Validators.pattern(RELATED_PATH)]],
  });
  readonly scheduledAt = this.forms.control('');
  readonly segmentForm = this.forms.group({
    name: ['', [Validators.required, Validators.maxLength(100)]],
    language: this.forms.control<'' | 'en' | 'ar'>(''),
    purchasedLastDays: this.forms.control<number | null>(null, [
      Validators.min(1),
      Validators.max(365),
    ]),
  });

  constructor() {
    this.load();
    this.editor.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.preview.set(null);
      this.error.set('');
    });
    this.segmentForm.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.error.set('');
    });
    this.scheduledAt.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      if (this.error() === 'notificationCampaigns.futureDate') {
        this.error.set('');
      }
    });
  }

  load(event?: PaginatorPageEvent): void {
    const pagination = this.page()?.pagination;
    this.listRequest?.unsubscribe();
    this.pageStatus.set('loading');
    this.listRequest = this.api
      .list(
        event?.page ?? pagination?.current_page ?? 1,
        event?.per_page ?? pagination?.per_page ?? 15,
      )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (page) => {
          this.page.set(page ?? null);
          this.pageStatus.set('ready');
          this.loadSegments();
        },
        error: (error: ApiError) => {
          this.pageStatus.set(error.statusCode === 404 ? 'unavailable' : 'error');
          if (error.statusCode === 404) {
            this.page.set(null);
            this.selected.set(null);
          }
        },
      });
  }

  refresh(): void {
    this.load();
    const selected = this.selected();
    if (selected && !this.editor.dirty) this.select(selected);
  }

  formatDate(value: string | null): string {
    return value
      ? new Intl.DateTimeFormat(this.language(), {
          dateStyle: 'medium',
          timeStyle: 'short',
        }).format(new Date(value))
      : '—';
  }

  loadSegments(): void {
    this.segmentRequest?.unsubscribe();
    this.segmentsError.set(false);
    this.segmentRequest = this.api
      .segments()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => this.segments.set(response?.items ?? []),
        error: () => this.segmentsError.set(true),
      });
  }

  select(row: NotificationCampaign): void {
    this.run(this.api.get(row.id), (record) => {
      if (record) this.useRecord(record);
    });
  }

  startDraft(): void {
    this.useRecord(null);
  }

  save(): void {
    if (!this.canManage()) return;
    const draft = this.payload();
    if (!draft) return;
    const current = this.selected();
    const payload = JSON.stringify(draft);
    if (this.draftRequest?.payload !== payload)
      this.draftRequest = { payload, key: crypto.randomUUID() };
    const request = current
      ? this.api.update(current.id, draft)
      : this.api.create(draft, this.draftRequest.key);
    this.run(request, (record) => {
      if (!record) return;
      this.useRecord(record);
      this.load();
      this.toast.success('notificationCampaigns.saved');
    });
  }

  previewDraft(): void {
    if (!this.canManage()) return;
    const draft = this.payload();
    if (!draft) return;
    this.run(this.api.preview(draft), (preview) => this.preview.set(preview ?? null));
  }

  testDraft(): void {
    if (!this.canSend()) return;
    const draft = this.payload();
    if (!draft) return;
    this.run(this.api.test(draft), (result) => {
      if (result?.queued) this.toast.success('notificationCampaigns.testQueued');
    });
  }

  execute(action: 'send' | 'schedule' | 'cancel'): void {
    const record = this.selected();
    if (!record || this.busy()) return;
    if (
      action === 'cancel' &&
      (!this.canCancel() || !['draft', 'scheduled', 'processing'].includes(record.status))
    )
      return;
    if (
      action !== 'cancel' &&
      (!this.canSend() ||
        this.emailUnavailable() ||
        this.editor.dirty ||
        !['draft', 'scheduled'].includes(record.status))
    )
      return;

    const schedule =
      action === 'schedule'
        ? scheduleInstant(this.scheduledAt.value, this.scheduleTimezone(), record.scheduled_at)
        : null;
    if (action === 'schedule' && (!schedule || Date.parse(schedule) <= Date.now())) {
      this.error.set('notificationCampaigns.futureDate');
      this.host.nativeElement.querySelector<HTMLElement>('#campaign-schedule-time')?.focus();
      return;
    }
    this.confirm.run(
      {
        title: `notificationCampaigns.confirm.${action}.title`,
        body: `notificationCampaigns.confirm.${action}.body`,
        destructive: action === 'cancel',
      },
      () =>
        defer(() => {
          if (this.busy() || this.selected()?.id !== record.id) return EMPTY;
          this.busy.set(true);
          this.error.set('');
          const request =
            action === 'cancel'
              ? this.api.cancel(record.id)
              : schedule
                ? this.api.schedule(record.id, schedule)
                : this.api.send(record.id);
          return request.pipe(finalize(() => this.busy.set(false)));
        }),
      {
        success: `notificationCampaigns.confirm.${action}.success`,
        onSuccess: (result) => {
          if (result) this.useRecord(result);
          this.load();
        },
        onError: (error) => this.handleError(error),
      },
    );
  }

  saveSegment(): void {
    if (!this.canManage()) return;
    const { name, language, purchasedLastDays } = this.segmentForm.getRawValue();
    const trimmedName = name.trim();
    if (!trimmedName) this.segmentForm.controls.name.setErrors({ required: true });
    const criteria: CampaignSegmentCriteria = {
      ...(language ? { language } : {}),
      ...(purchasedLastDays !== null ? { purchased_last_days: purchasedLastDays } : {}),
    };
    if (
      this.segmentForm.invalid ||
      !trimmedName ||
      (purchasedLastDays !== null && !Number.isInteger(purchasedLastDays)) ||
      Object.keys(criteria).length === 0
    ) {
      this.segmentAttempted.set(true);
      this.segmentForm.markAllAsTouched();
      this.error.set('notificationCampaigns.segmentValidation');
      focusFirstInvalidControl(this.segmentForm, this.host.nativeElement);
      if (Object.keys(criteria).length === 0) {
        this.host.nativeElement.querySelector<HTMLElement>('#campaign-segment-language')?.focus();
      }
      return;
    }
    if (
      this.segments().some((segment) => segment.name.toLowerCase() === trimmedName.toLowerCase())
    ) {
      this.error.set('notificationCampaigns.segmentNameUsed');
      return;
    }
    this.run(this.api.saveSegment(trimmedName, criteria), (segment) => {
      if (!segment) return;
      this.segments.update((segments) => [...segments, segment]);
      this.editor.patchValue({ audience: 'segment', segmentId: segment.id });
      this.editor.markAsDirty();
      this.segmentForm.reset();
      this.segmentAttempted.set(false);
      this.toast.success('notificationCampaigns.segmentSaved');
    });
  }

  private useRecord(record: NotificationCampaign | null): void {
    const snapshot = record?.segment;
    const segment =
      snapshot &&
      this.segments().find(
        ({ criteria }) =>
          criteria.language === snapshot.language &&
          criteria.purchased_last_days === snapshot.purchased_last_days,
      );
    const blank = { title: '', message: '' };
    this.selected.set(record);
    this.editor.reset(
      {
        audience: record?.audience_mode ?? 'all',
        customerIds: record?.user_ids?.join(', ') ?? '',
        segmentId: segment ? segment.id : null,
        translations: {
          en: record?.translations.en ?? blank,
          ar: record?.translations.ar ?? blank,
        },
        actionUrl: record?.action_url ?? '',
      },
      { emitEvent: false },
    );
    this.scheduledAt.reset(
      scheduleInputValue(record?.scheduled_at ?? null, this.scheduleTimezone()),
      { emitEvent: false },
    );
    this.preview.set(null);
    this.draftRequest = null;
    this.error.set('');
    this.formAttempted.set(false);
  }

  private payload(): CampaignDraft | null {
    this.formAttempted.set(true);
    const draft = this.editor.getRawValue();
    const translations = {
      en: {
        title: draft.translations.en.title.trim(),
        message: draft.translations.en.message.trim(),
      },
      ar: {
        title: draft.translations.ar.title.trim(),
        message: draft.translations.ar.message.trim(),
      },
    };
    if (
      this.editor.invalid ||
      this.locales.some((locale) => !translations[locale].title || !translations[locale].message)
    ) {
      this.editor.markAllAsTouched();
      this.error.set('notificationCampaigns.copyValidation');
      focusFirstInvalidControl(this.editor, this.host.nativeElement);
      return null;
    }
    const audience = draft.audience;
    const inputIds = draft.customerIds
      .trim()
      .split(/[\s,،]+/)
      .filter(Boolean);
    const ids = [...new Set(inputIds.map(Number))];
    if (
      audience === 'selected' &&
      (!ids.length ||
        ids.length > 500 ||
        inputIds.some((id) => !/^[1-9]\d*$/.test(id)) ||
        ids.some((id) => !Number.isSafeInteger(id)))
    ) {
      this.error.set('notificationCampaigns.idsValidation');
      this.host.nativeElement.querySelector<HTMLElement>('#campaign-customer-ids')?.focus();
      return null;
    }
    if (audience === 'segment' && !draft.segmentId) {
      this.error.set('notificationCampaigns.segmentRequired');
      this.host.nativeElement.querySelector<HTMLElement>('#campaign-segment')?.focus();
      return null;
    }
    return {
      purpose: 'offers',
      user_type: NotificationUserType.CUSTOMER,
      channels: ['email'],
      audience_mode: audience,
      ...(audience === 'selected' ? { user_ids: ids } : {}),
      ...(audience === 'segment' && draft.segmentId ? { segment_id: draft.segmentId } : {}),
      translations,
      ...(draft.actionUrl.trim() ? { data: { url: draft.actionUrl.trim() } } : {}),
    };
  }

  private copyFields() {
    return this.forms.group({
      title: ['', [Validators.required, Validators.pattern(/\S/u), Validators.maxLength(255)]],
      message: ['', [Validators.required, Validators.pattern(/\S/u), Validators.maxLength(5000)]],
    });
  }

  private run<T>(source: Observable<T>, next: (value: T) => void): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    source
      .pipe(
        finalize(() => this.busy.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({ next, error: (error: ApiError) => this.handleError(error) });
  }

  private handleError(error: ApiError): boolean {
    if (error.statusCode === 404) {
      this.error.set('notificationCampaigns.recordUnavailable');
      this.load();
    } else {
      this.error.set(
        Object.values(error.errors ?? {})[0]?.[0] || error.message || 'errors.generic',
      );
    }
    return true;
  }
}
