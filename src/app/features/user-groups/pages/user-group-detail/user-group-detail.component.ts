import { RowActionComponent } from '@shared/components/row-action/row-action.component';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatMenuModule } from '@angular/material/menu';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { catchError, finalize, of, tap } from 'rxjs';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { UserGroup, UserGroupMember } from '@domain/models/price-list.model';
import { USER_GROUP_PERMISSIONS } from '@features/price-lists/price-lists.permissions';
import { PriceListsApiService } from '@features/price-lists/services/price-lists-api.service';
import { defaultGroupLabels } from '@features/price-lists/pages/price-list-views';
import { UsersApiService } from '@features/users/services/users-api.service';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import {
  DataTableColumn,
  DataTableComponent,
} from '@shared/components/data-table/data-table.component';
import {
  DetailTabDescriptor,
  DetailTabsComponent,
  DetailTabContentDirective,
} from '@shared/components/detail-tabs/detail-tabs.component';
import { DetailHeaderComponent } from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';
import { EntitySelectComponent } from '@shared/components/entity-select/entity-select.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';

const MEMBERS_PAGE_SIZE = 25;

/**
 * A customer group and who is in it.
 *
 * Unlike price-list items, **membership is not a sync**: `addMembers` adds and
 * `removeMember` removes one, so the editor is a picker plus a list rather than
 * a form that replaces the set.
 *
 * The member rows are a paginated list of three columns — id, name, email —
 * because that is exactly what the endpoint selects. The name links to the
 * customer's own page, which `app-entity-link` degrades to plain text for a
 * role that cannot open it.
 */
@Component({
  selector: 'app-user-group-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RowActionComponent,
    ReactiveFormsModule,
    RouterLink,
    TranslatePipe,
    MatButtonModule,
    MatMenuModule,
    ActionButtonComponent,
    DataTableCellDirective,
    DataTableComponent,
    DetailHeaderComponent,
    DetailPageComponent,
    DetailTabsComponent,
    DetailTabContentDirective,
    EntitySelectComponent,
    ErrorStateComponent,
    HasPermissionDirective,
    LoadingBlockComponent,
    StatusChipComponent,
  ],
  templateUrl: './user-group-detail.component.html',
  styleUrl: './user-group-detail.component.scss',
})
export class UserGroupDetailComponent {
  private readonly api = inject(PriceListsApiService);
  private readonly users = inject(UsersApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly confirm = createConfirmAction();

  readonly permissionsMap = USER_GROUP_PERMISSIONS;

  readonly detailTabs = computed<readonly DetailTabDescriptor[]>(() => [
    { id: 'summary', labelKey: 'userGroups.detail.summary', icon: 'ri-information-line' },
    {
      id: 'members',
      labelKey: 'userGroups.columns.members',
      icon: 'ri-group-line',
      count: this.membersTotal(),
    },
  ]);

  readonly status = signal<PageStatus>('loading');
  /** A re-read of a group already on screen dims the body; it never replaces it. */
  readonly refreshing = signal(false);
  readonly loadError = signal('errors.generic');
  readonly group = signal<UserGroup | null>(null);
  readonly groupId = signal<number | null>(null);

  readonly membersStatus = signal<PageStatus>('loading');
  readonly members = signal<readonly UserGroupMember[]>([]);
  readonly membersPage = signal(1);
  readonly membersTotal = signal(0);
  readonly adding = signal(false);
  readonly canEditGroup = computed(() => this.group()?.id === this.groupId() && !this.group()?.archived_at);
  private groupRead?: import('rxjs').Subscription;
  private membersRead?: import('rxjs').Subscription;

  /** The customer about to be added. Cleared after each successful add. */
  readonly customerControl = new FormControl<number | null>(null);

  readonly defaultLabels = translatedComputed(() => defaultGroupLabels(this.i18n));

  /**
   * Exactly the three fields `GET /user-groups/{id}/members` selects. The name
   * carries the reference so the table wraps it in the anchor — a role without
   * `users.show` still reads the name, just without a link.
   */
  readonly memberColumns = translatedComputed<readonly DataTableColumn<UserGroupMember>[]>(() => [
    {
      key: 'id',
      header: this.i18n.instant('table.columns.id'),
      align: 'end',
    },
    {
      key: 'name',
      header: this.i18n.instant('userGroups.members.columns.name'),
      reference: (row) => ({ type: 'user' as const, id: row.id }),
    },
    { key: 'email', header: this.i18n.instant('userGroups.members.columns.email') },
    { key: 'eligible', header: this.i18n.instant('userGroups.eligibility.title') },
    { key: 'source', header: this.i18n.instant('userGroups.assignment.title') },
    {
      key: 'actions',
      header: this.i18n.instant('table.columns.actions'),
      align: 'end',
    },
  ]);

  readonly hasMorePages = computed(
    () => this.membersPage() * MEMBERS_PAGE_SIZE < this.membersTotal(),
  );

  /**
   * The customers feature owns this endpoint. `listDropdown` carries no
   * `tenantPermission`, so this picker works for a role that can manage members
   * without being able to open the customer list.
   */
  readonly customerSource = this.users.pickerSource;

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const id = numericRouteId(params.get('id'));
      this.groupRead?.unsubscribe();
      this.membersRead?.unsubscribe();
      this.customerControl.reset();
      this.members.set([]);
      this.membersTotal.set(0);
      this.membersPage.set(1);
      this.adding.set(false);
      this.groupId.set(id);
      if (id === null) {
        this.status.set('not-found');
        this.refreshing.set(false);
        this.group.set(null);
        return;
      }
      this.load(id);
      this.loadMembers(id, 1);
    });
  }

  reload(): void {
    const id = this.groupId();
    if (id !== null) {
      this.load(id);
      this.loadMembers(id, this.membersPage());
    }
  }

  backToList(): void {
    void this.router.navigate(['/user-groups']);
  }

  editLink(): (string | number)[] {
    return ['/user-groups', this.groupId() ?? 0, 'edit'];
  }

  nextPage(): void {
    const id = this.groupId();
    if (id !== null && this.hasMorePages()) {
      this.loadMembers(id, this.membersPage() + 1);
    }
  }

  previousPage(): void {
    const id = this.groupId();
    if (id !== null && this.membersPage() > 1) {
      this.loadMembers(id, this.membersPage() - 1);
    }
  }

  /** Adds one customer. The endpoint takes an array, so this sends one of them. */
  addMember(): void {
    const id = this.groupId();
    const userId = this.customerControl.value;
    if (id === null || userId === null || this.adding() || !this.canEditGroup()) {
      return;
    }

    this.adding.set(true);
    this.api
      .addUserGroupMembers(id, [userId])
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          if (this.groupId() !== id) return;
          this.adding.set(false);
          this.customerControl.setValue(null);
          this.toast.success('userGroups.members.added');
          // Back to the first page: a new member may be anywhere in the order,
          // and the first page is where an operator will look for it.
          this.loadMembers(id, 1);
          this.load(id);
        },
        error: (error: ApiError) => {
          if (this.groupId() !== id) return;
          this.adding.set(false);
          this.toast.error(error.message || 'errors.generic');
        },
      });
  }

  confirmRemove(member: UserGroupMember): void {
    const id = this.groupId();
    if (id === null || !this.canEditGroup() || !this.members().some((row) => row.id === member.id)) {
      return;
    }

    this.confirm.run(
      {
        title: 'userGroups.members.remove.title',
        body: 'userGroups.members.remove.prompt',
        bodyParams: { name: member.name },
        confirmLabel: 'userGroups.members.remove.confirm',
        destructive: true,
      },
      () => this.api.removeUserGroupMember(id, member.id),
      {
        success: 'userGroups.members.remove.success',
        onSuccess: () => {
          if (this.groupId() !== id) return;
          this.loadMembers(id, this.membersPage());
          this.load(id);
        },
      },
    );
  }

  confirmArchive(): void {
    const id = this.groupId();
    if (id === null || !this.canEditGroup()) return;
    this.confirm.run(
      {
        title: 'userGroups.archive.title',
        body: 'userGroups.archive.prompt',
        confirmLabel: 'userGroups.archive.action',
        destructive: true,
      },
      () => this.api.archiveUserGroup(id),
      {
        success: 'userGroups.archive.success',
        onSuccess: () => {
          if (this.groupId() === id) this.reload();
        },
      },
    );
  }

  /**
   * A first read replaces the page with the loading block; a re-read of the
   * group already on screen — after a member is added or removed — only dims
   * it, so the operator keeps the record they were looking at.
   */
  private load(id: number): void {
    this.groupRead?.unsubscribe();
    const isRefresh = this.group()?.id === id;
    if (isRefresh) {
      this.refreshing.set(true);
    } else {
      this.group.set(null);
      this.status.set('loading');
    }

    this.groupRead = this.api
      .showUserGroup(id)
      .pipe(
        tap((group) => {
          if (!group) {
            this.status.set('not-found');
            this.group.set(null);
            return;
          }
          this.group.set(group);
          this.status.set('ready');
        }),
        catchError((error: ApiError) => {
          if (error.statusCode === 404) {
            this.status.set('not-found');
            this.group.set(null);
            return of(undefined);
          }
          this.loadError.set(error.message || 'errors.generic');
          this.status.set('error');
          return of(undefined);
        }),
        finalize(() => this.refreshing.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }

  private loadMembers(id: number, page: number): void {
    this.membersRead?.unsubscribe();
    this.membersStatus.set('loading');

    this.membersRead = this.api
      .userGroupMembers(id, { page, per_page: MEMBERS_PAGE_SIZE })
      .pipe(
        tap((result) => {
          this.members.set(result?.items ?? []);
          this.membersTotal.set(result?.pagination.total ?? 0);
          this.membersPage.set(page);
          this.membersStatus.set('ready');
        }),
        catchError(() => {
          this.membersStatus.set('error');
          return of(undefined);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }
}
