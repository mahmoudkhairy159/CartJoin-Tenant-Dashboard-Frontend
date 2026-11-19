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
import { MatCheckboxModule } from '@angular/material/checkbox';
import { TranslatePipe } from '@ngx-translate/core';
import { Subscription, finalize } from 'rxjs';

import { TenantFeatureAccessStore } from '@core/authorization/tenant-feature-access.store';
import { CanLeaveWithUnsavedChanges } from '@core/guards/unsaved-changes.guard';
import { I18nService } from '@core/i18n/i18n.service';
import { ApiError } from '@core/models/api-error.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';

import { FeaturePolicyApiService } from './feature-policy-api.service';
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
    MatCheckboxModule,
    TranslatePipe,
    ActionButtonComponent,
    AlertComponent,
    EntityCardComponent,
    ErrorStateComponent,
    LoadingBlockComponent,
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
        next: (items) => {
          const preserveDraft = this.dirty();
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

  select(policy: FeaturePolicy): void {
    if (this.busy() || this.dirty()) return;
    this.selectedKey.set(policy.key);
    this.resetDraft();
    this.resetMessages();
    this.search = '';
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
    if (!policy?.granted || !this.dirty() || this.busy()) return;
    this.resetMessages();
    this.saving.set(true);
    this.api
      .update(policy.key, this.defaults())
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.saving.set(false)),
      )
      .subscribe({
        next: (item) => {
          if (!item) {
            this.writeError.set('featurePolicies.saveFailed');
            return;
          }
          this.features.update((items) =>
            items.map((feature) => (feature.key === item.key ? item : feature)),
          );
          this.resetDraft();
          this.feedback.set('featurePolicies.savedDefaults');
          this.access.refresh();
          this.loadSubjects();
        },
        error: (error: ApiError) => this.writeError.set(this.readError(error)),
      });
  }

  loadSubjects(): void {
    this.subjectRequest?.unsubscribe();
    this.subjects.set([]);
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
        next: (items) => this.subjects.set(items ?? []),
        error: (error: ApiError) => this.subjectError.set(this.readError(error)),
      });
  }

  setSubject(subject: FeaturePolicySubject, enabled: boolean | null): void {
    const policy = this.policy();
    if (!policy || this.dirty() || this.busy() || enabled === subject.enabled) return;
    if (enabled === true && !policy.granted) return;
    this.resetMessages();
    this.savingSubject.set(subject.id);
    this.api
      .updateSubject(policy.key, subject.id, enabled)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.savingSubject.set(null)),
      )
      .subscribe({
        next: (item) => {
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
          this.writeError.set(this.readError(error));
          if (error.statusCode === 404) this.loadSubjects();
        },
      });
  }

  private readError(error: ApiError): string {
    return Object.values(error.errors ?? {}).flat()[0] ?? (error.message || 'errors.generic');
  }

  private resetMessages(): void {
    this.writeError.set('');
    this.feedback.set('');
  }
}
