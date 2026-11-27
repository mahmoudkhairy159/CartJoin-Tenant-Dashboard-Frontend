import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { TranslatePipe } from '@ngx-translate/core';
import { Subscription, finalize } from 'rxjs';

import { SETTINGS_REVISION } from '@core/api/settings-revision';
import { TenantFeatureAccessStore } from '@core/authorization/tenant-feature-access.store';
import { CanLeaveWithUnsavedChanges } from '@core/guards/unsaved-changes.guard';
import { I18nService } from '@core/i18n/i18n.service';
import { ApiError } from '@core/models/api-error.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { SettingsHistoryComponent } from '@shared/components/settings-history/settings-history.component';

import { FeaturePolicyApiService } from './feature-policy-api.service';
import { StorefrontEarlyAccessComponent } from './storefront-early-access.component';
import {
  FEATURE_POLICY_AUDIENCES,
  FeaturePolicy,
  FeaturePolicyDefaults,
  FeaturePolicySubject,
} from './feature-policy.model';

@Component({
  selector: 'app-feature-policies',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    MatSlideToggleModule,
    TranslatePipe,
    ActionButtonComponent,
    AlertComponent,
    ErrorStateComponent,
    LoadingBlockComponent,
    SettingsHistoryComponent,
    StorefrontEarlyAccessComponent,
  ],
  templateUrl: './feature-policies.component.html',
  styleUrl: './feature-policies.component.scss',
})
export class FeaturePoliciesComponent implements CanLeaveWithUnsavedChanges {
  private readonly api = inject(FeaturePolicyApiService);
  private readonly access = inject(TenantFeatureAccessStore);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
  private featureRequest?: Subscription;
  private subjectRequest?: Subscription;

  readonly audiences = FEATURE_POLICY_AUDIENCES;
  readonly features = signal<FeaturePolicy[]>([]);
  readonly subjects = signal<FeaturePolicySubject[]>([]);
  readonly selectedKey = signal('');
  readonly featurePickerOpen = signal(false);
  readonly policy = computed(() =>
    this.features().find((feature) => feature.key === this.selectedKey()),
  );
  readonly defaults = signal<FeaturePolicyDefaults>({
    master_enabled: true,
    default_enabled: true,
  });
  readonly dirty = computed(() => {
    const current = this.policy();
    const draft = this.defaults();
    return (
      !!current &&
      (current.master_enabled !== draft.master_enabled ||
        current.default_enabled !== draft.default_enabled)
    );
  });
  readonly loading = signal(false);
  readonly loadingSubjects = signal(false);
  readonly saving = signal(false);
  readonly savingSubject = signal<number | null>(null);
  readonly busy = computed(() => this.saving() || this.savingSubject() !== null);
  readonly loadError = signal('');
  readonly subjectError = signal('');
  readonly writeError = signal('');
  readonly feedback = signal('');
  readonly reason = signal('');
  readonly revision = signal<string | null>(null);
  readonly subjectRevision = signal<string | null>(null);
  readonly conflict = signal(false);
  readonly subjectChoices = [
    { key: 'inherit', enabled: null },
    { key: 'allow', enabled: true },
    { key: 'deny', enabled: false },
  ] as const;

  search = '';

  constructor() {
    let lastLanguage = this.i18n.language();
    this.reload();
    effect(() => {
      const language = this.i18n.language();
      if (!this.busy() && language !== lastLanguage) {
        lastLanguage = language;
        this.reload();
      }
    });
  }

  hasUnsavedChanges(): boolean {
    return this.dirty() || this.busy();
  }

  reload(): void {
    this.featureRequest?.unsubscribe();
    this.loading.set(true);
    this.loadError.set('');
    this.featureRequest = this.api
      .list()
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.loading.set(false)),
      )
      .subscribe({
        next: ({ data: items, headers }) => {
          const preserveDraft = this.dirty();
          const revision = headers.get(SETTINGS_REVISION);
          if (preserveDraft && revision !== this.revision()) {
            this.conflict.set(true);
            return;
          }
          this.revision.set(revision);
          this.features.set(items ?? []);
          if (!this.policy() && items?.[0]) {
            this.select(items[0]);
          } else if (!this.policy()) {
            this.selectedKey.set('');
            this.subjectRequest?.unsubscribe();
            this.subjects.set([]);
          } else if (!preserveDraft) {
            this.resetDraft();
            this.loadSubjects();
          }
        },
        error: (error: ApiError) => this.loadError.set(this.readError(error)),
      });
  }

  reloadAfterConflict(): void {
    this.resetDraft();
    this.conflict.set(false);
    this.reload();
  }

  select(policy: FeaturePolicy, picker?: HTMLButtonElement): void {
    if (this.busy() || this.dirty()) return;
    if (this.featurePickerOpen()) picker?.focus();
    this.featurePickerOpen.set(false);
    this.selectedKey.set(policy.key);
    this.resetDraft();
    this.resetMessages();
    this.search = '';
    this.reason.set('');
    this.loadSubjects();
  }

  setDefault(field: keyof FeaturePolicyDefaults, enabled: boolean): void {
    this.defaults.update((current) => ({ ...current, [field]: enabled }));
    this.resetMessages();
  }

  resetDraft(): void {
    const policy = this.policy();
    if (!policy) return;
    this.defaults.set({
      master_enabled: policy.master_enabled,
      default_enabled: policy.default_enabled,
    });
    this.resetMessages();
  }

  saveDefaults(): void {
    const policy = this.policy();
    const revision = this.revision();
    const reason = this.reason().trim();
    if (!policy?.granted || !this.dirty() || this.busy() || !revision || !reason || this.conflict()) return;
    this.resetMessages();
    this.saving.set(true);
    this.api
      .update(policy.key, this.defaults(), revision, reason)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.saving.set(false)),
      )
      .subscribe({
        next: ({ data: item, headers }) => {
          this.revision.set(headers.get(SETTINGS_REVISION));
          if (!item) {
            this.writeError.set('featurePolicies.saveFailed');
            return;
          }
          this.features.update((items) =>
            items.map((feature) => (feature.key === item.key ? item : feature)),
          );
          this.resetDraft();
          this.reason.set('');
          this.feedback.set('featurePolicies.savedDefaults');
          this.access.refresh();
          this.loadSubjects();
        },
        error: (error: ApiError) => this.handleWriteError(error),
      });
  }

  loadSubjects(): void {
    this.subjectRequest?.unsubscribe();
    this.subjects.set([]);
    this.subjectRevision.set(null);
    this.subjectError.set('');
    const policy = this.policy();
    if (!policy || policy.audience === 'tenant') return;
    this.loadingSubjects.set(true);
    this.subjectRequest = this.api
      .subjects(policy.key, this.search.trim())
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.loadingSubjects.set(false)),
      )
      .subscribe({
        next: ({ data: items, headers }) => {
          this.subjects.set(items ?? []);
          this.subjectRevision.set(headers.get(SETTINGS_REVISION));
          if (this.subjectRevision() && this.subjectRevision() !== this.revision()) this.conflict.set(true);
        },
        error: (error: ApiError) => this.subjectError.set(this.readError(error)),
      });
  }

  setSubject(subject: FeaturePolicySubject, enabled: boolean | null): void {
    const policy = this.policy();
    const revision = this.revision();
    const reason = this.reason().trim();
    if (!policy || this.dirty() || this.busy() || enabled === subject.enabled || !revision
      || revision !== this.subjectRevision() || !reason || this.conflict()) return;
    if (enabled === true && !policy.granted) return;
    this.resetMessages();
    this.savingSubject.set(subject.id);
    this.api
      .updateSubject(policy.key, subject.id, enabled, revision, reason)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.savingSubject.set(null)),
      )
      .subscribe({
        next: ({ data: item, headers }) => {
          const savedRevision = headers.get(SETTINGS_REVISION);
          this.revision.set(savedRevision);
          this.subjectRevision.set(savedRevision);
          this.reason.set('');
          this.access.refresh();
          if (item) {
            this.subjects.update((items) =>
              items.map((record) => (record.id === item.id ? item : record)),
            );
            this.feedback.set('featurePolicies.savedSubject');
          } else {
            this.loadSubjects();
          }
        },
        error: (error: ApiError) => {
          this.handleWriteError(error);
          if (error.statusCode === 404) this.loadSubjects();
        },
      });
  }

  private handleWriteError(error: ApiError): void {
    if (error.statusCode === 409) {
      this.conflict.set(true);
      return;
    }
    this.writeError.set(this.readError(error));
  }

  private readError(error: ApiError): string {
    return Object.values(error.errors ?? {}).flat()[0] ?? (error.message || 'errors.generic');
  }

  private resetMessages(): void {
    this.writeError.set('');
    this.feedback.set('');
  }
}
