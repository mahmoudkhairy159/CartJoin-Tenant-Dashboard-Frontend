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
import { MatCardModule } from '@angular/material/card';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { Observable, catchError, of, tap } from 'rxjs';

import { CanLeaveWithUnsavedChanges } from '@core/guards/unsaved-changes.guard';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { UserGroup, UserGroupPayload } from '@domain/models/price-list.model';
import { USER_GROUP_PERMISSIONS } from '@features/price-lists/price-lists.permissions';
import { PriceListsApiService } from '@features/price-lists/services/price-lists-api.service';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { fieldError } from '@shared/forms/form-errors';
import { focusFirstInvalidControl } from '@shared/forms/focus-first-invalid';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';

/**
 * A customer group's name and description. **Members are managed on the detail
 * page**, behind `user_groups.manage_members` — a different key from this form's.
 *
 * ⚠️ **Create returns a message, not the new record**, so there is no id to
 * navigate to and a successful create goes back to the list.
 *
 * `is_default` is offered as a plain checkbox because that is all the backend
 * models it as: nothing clears the flag on other groups, so the form does not
 * promise exclusivity it cannot deliver.
 */
@Component({
  selector: 'app-user-group-form',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    MatButtonModule,
    MatCardModule,
    MatCheckboxModule,
    MatFormFieldModule,
    MatInputModule,
    ActionButtonComponent,
    AlertComponent,
    ErrorStateComponent,
    LoadingBlockComponent,
  ],
  templateUrl: './user-group-form.component.html',
  styleUrl: './user-group-form.component.scss',
})
export class UserGroupFormComponent implements CanLeaveWithUnsavedChanges {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(PriceListsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly submitState = createAsyncFormSubmit();

  readonly permissionsMap = USER_GROUP_PERMISSIONS;

  readonly status = signal<PageStatus>('ready');
  readonly loadError = signal('errors.generic');
  readonly groupId = signal<number | null>(null);
  readonly busy = this.submitState.busy;
  readonly formError = this.submitState.formError;

  readonly isCreateMode = computed(() => this.groupId() === null);
  readonly titleKey = computed(() =>
    this.isCreateMode() ? 'userGroups.form.createTitle' : 'userGroups.form.editTitle',
  );

  readonly form = this.fb.group({
    name: ['', [Validators.required, Validators.maxLength(255)]],
    description: this.fb.control<string>(''),
    is_default: this.fb.control(false),
  });

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const id = numericRouteId(params.get('id'));
      this.groupId.set(id);
      if (id === null) {
        this.status.set('ready');
        return;
      }
      this.load(id);
    });
  }

  hasUnsavedChanges(): boolean {
    return this.form.dirty;
  }

  reload(): void {
    const id = this.groupId();
    if (id !== null) {
      this.load(id);
    }
  }

  backToList(): void {
    void this.router.navigate(['/user-groups']);
  }

  submit(): void {
    if (!this.submitState.begin(this.form)) {
      focusFirstInvalidControl(this.form, this.host.nativeElement);
      return;
    }

    const raw = this.form.getRawValue();
    const payload: UserGroupPayload = {
      name: raw.name,
      description: raw.description || null,
      is_default: raw.is_default,
    };

    const id = this.groupId();
    // Create answers with a message and update with the record, so the two
    // branches have different element types. Only completion matters here.
    const request: Observable<unknown> =
      id === null
        ? this.api.createUserGroup(payload, formWriteOptions())
        : this.api.updateUserGroup(id, payload, formWriteOptions());

    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.submitState.finish();
        this.form.markAsPristine();
        this.toast.success(id === null ? 'userGroups.form.created' : 'userGroups.form.updated');
        this.backToList();
      },
      error: (error: ApiError) => {
        if (error.statusCode === 404) {
          this.status.set('not-found');
          this.submitState.finish();
          return;
        }
        this.submitState.fail(error, { form: this.form, defaultMessage: 'errors.generic' });
      },
    });
  }

  /**
   * The message for one control — a local rule, or the 422 line
   * `submitState.fail` wrote onto it. `name`, `description` and `is_default`
   * are the three keys `Store`/`UpdateUserGroupRequest` validate.
   */
  controlError(path: 'name' | 'description' | 'is_default'): string | null {
    const control = this.form.get(path);
    return control ? fieldError(control) : null;
  }

  private load(id: number): void {
    this.status.set('loading');

    this.api
      .showUserGroup(id)
      .pipe(
        tap((group) => {
          if (!group) {
            this.status.set('not-found');
            return;
          }
          this.patch(group);
          this.status.set('ready');
        }),
        catchError((error: ApiError) => {
          if (error.statusCode === 404) {
            this.status.set('not-found');
            return of(undefined);
          }
          this.loadError.set(error.message || 'errors.generic');
          this.status.set('error');
          return of(undefined);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }

  private patch(group: UserGroup): void {
    this.form.patchValue({
      name: group.name,
      description: group.description ?? '',
      is_default: group.is_default,
    });
    this.form.markAsPristine();
  }
}
