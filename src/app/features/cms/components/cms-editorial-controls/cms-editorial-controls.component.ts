import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatCardModule } from '@angular/material/card';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { Observable, finalize } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PermissionKey } from '@core/authorization/permission-keys';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { CmsPageStatus } from '@domain/enums/cms-page-status';
import { CmsPage, CmsPageMedia, ContentBlock, NavigationMenu } from '@domain/models/cms.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
import { CmsPlacementEditorComponent } from '../cms-placement-editor/cms-placement-editor.component';

type Resource = 'pages' | 'content-blocks' | 'navigation-menus';

interface Revision {
  id?: number;
  revision: number;
  created_at: string | null;
  actor_id?: number | null;
  created_by_id?: number | null;
  is_published?: boolean;
  event?: string | null;
}

interface PreviewLink {
  url: string;
  expires_at: string;
}

@Component({
  selector: 'app-cms-editorial-controls',
  imports: [ActionButtonComponent, AlertComponent, CmsPlacementEditorComponent, DatePipe, HasPermissionDirective, MatCardModule, TranslatePipe],
  templateUrl: './cms-editorial-controls.component.html',
  styleUrl: './cms-editorial-controls.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CmsEditorialControlsComponent {
  private readonly api = inject(ApiClient);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(TranslateService);
  private readonly toast = inject(ToastService);
  private readonly confirm = createConfirmAction();

  readonly resource = input.required<Resource>();
  readonly record = input.required<CmsPage | ContentBlock | NavigationMenu>();
  readonly editPermission = input.required<PermissionKey>();
  readonly updated = output<void>();

  readonly pageStatus = CmsPageStatus;
  readonly busy = signal(false);
  readonly error = signal('');
  readonly history = signal<readonly Revision[] | null>(null);
  readonly previewLink = signal<PreviewLink | null>(null);

  page(): CmsPage | null {
    return this.resource() === 'pages' ? this.record() as CmsPage : null;
  }

  block(): ContentBlock | null {
    return this.resource() === 'content-blocks' ? this.record() as ContentBlock : null;
  }

  menu(): NavigationMenu | null {
    return this.resource() === 'navigation-menus' ? this.record() as NavigationMenu : null;
  }

  placementsUpdated(): void {
    this.afterMutation();
  }

  historyForRecord(): void {
    this.run(this.api.get<Revision[]>(this.path('revisions')), (rows) => this.history.set(rows ?? []));
  }

  restore(revision: Revision): void {
    this.confirm.run({
      title: 'cmsEditorial.restore',
      body: 'cmsEditorial.restorePrompt',
      confirmLabel: 'cmsEditorial.restore',
    }, () => this.api.post(this.path('revisions/' + (this.page() ? revision.revision : revision.id ?? revision.revision) + '/restore'), {
      revision: this.record().revision ?? 0,
    }), { success: 'cmsEditorial.saved', onSuccess: () => this.afterMutation() });
  }

  preparePreview(): void {
    this.previewLink.set(null);
    this.run(this.api.post<PreviewLink>(this.path('preview-link'), this.expected()), (preview) => {
      if (preview && /^https?:\/\//iu.test(preview.url)) {
        this.previewLink.set(preview);
      } else {
        this.error.set(this.i18n.instant('cmsEditorial.previewUnavailable'));
      }
    });
  }

  schedule(value: string): void {
    if (!value) {
      this.error.set(this.i18n.instant('cmsEditorial.chooseFuture'));
      return;
    }
    this.mutate(this.api.post(this.path('schedule'), {
      ...this.expected(),
      scheduled_local: value,
    }));
  }

  scheduledLabel(value: string): string {
    return new Intl.DateTimeFormat(this.i18n.getCurrentLang() || 'en', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: this.page()?.editor_timezone || 'UTC',
    }).format(new Date(value));
  }

  cancelSchedule(): void {
    this.mutate(this.api.request('DELETE', this.path('schedule'), { body: this.expected() }));
  }

  publishReusable(): void {
    const key = this.block() ? 'cmsEditorial.publishBlock' : 'cmsEditorial.publishMenu';
    this.confirm.run({
      title: key,
      body: key + 'Prompt',
      confirmLabel: key,
    }, () => this.api.post(this.path('publish'), this.expected()), {
      success: 'cmsEditorial.saved',
      onSuccess: () => this.afterMutation(),
    });
  }

  attach(file: File | null | undefined, englishAlt: string, arabicAlt: string, social: boolean): void {
    if (!file) return;
    const body = new FormData();
    body.set('file', file);
    body.set('revision', String(this.record().revision ?? 0));
    body.set('alt_text_en', englishAlt.trim());
    body.set('alt_text_ar', arabicAlt.trim());
    body.set('is_social', social ? '1' : '0');
    this.mutate(this.api.post(this.path('media'), body));
  }

  updateMedia(media: CmsPageMedia, englishAlt: string, arabicAlt: string, order: string): void {
    this.mutate(this.api.patch(this.path('media/' + media.id), {
      ...this.expected(),
      alt_text_en: englishAlt.trim(),
      alt_text_ar: arabicAlt.trim(),
      sort_order: Math.max(0, Number.parseInt(order, 10) || 0),
    }));
  }

  selectSocial(media: CmsPageMedia): void {
    this.mutate(this.api.patch(this.path('media/' + media.id), { ...this.expected(), is_social: 1 }));
  }

  detach(media: CmsPageMedia): void {
    this.confirm.run({
      title: 'cmsEditorial.removeImage',
      body: 'cmsEditorial.removeImagePrompt',
      confirmLabel: 'cmsEditorial.removeImage',
      destructive: true,
    }, () => this.api.request('DELETE', this.path('media/' + media.id), { body: this.expected() }), {
      success: 'cmsEditorial.saved',
      onSuccess: () => this.afterMutation(),
    });
  }

  private path(suffix = ''): string {
    return 'cms/' + this.resource() + '/' + this.record().id + (suffix ? '/' + suffix : '');
  }

  private expected(): { revision: number } {
    return { revision: this.record().revision ?? 0 };
  }

  private afterMutation(): void {
    this.history.set(null);
    this.previewLink.set(null);
    this.updated.emit();
  }

  private mutate(request: Observable<unknown>): void {
    this.run(request, () => {
      this.toast.success('cmsEditorial.saved');
      this.afterMutation();
    });
  }

  private run<T>(request: Observable<T>, success: (value: T) => void): void {
    if (this.busy()) return;
    this.error.set('');
    this.busy.set(true);
    request.pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.busy.set(false))).subscribe({
      next: success,
      error: (error: ApiError) => this.error.set(error.message || this.i18n.instant('errors.generic')),
    });
  }
}
