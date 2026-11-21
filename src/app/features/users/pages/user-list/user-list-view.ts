import { I18nService } from '@core/i18n/i18n.service';
import { User } from '@domain/models/user.model';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { UserStatusLabels } from '../../user-status-labels';

/**
 * `BaseController::indexSortableColumns()` — the base three plus `email`,
 * `phone` and `is_active`, which physically exist on `users`. `blocked` is not
 * in the allowlist.
 */
export const USER_SORTABLE_COLUMNS = [
  'id',
  'created_at',
  'updated_at',
  'email',
  'phone',
  'is_active',
] as const;

/**
 * List and detail rows are field-identical, so the table could show everything,
 * but it stays a thin projection: sign-in history and locale preferences belong
 * to the detail screen.
 *
 * The owning-store column the platform-admin surface carries is gone: the
 * resource still embeds `tenant`, but on this guard it is always the acting
 * store, so the column would repeat one value down the whole table. Verification
 * takes its place, which is the question a store actually asks of a customer
 * list.
 */
export function userColumns(
  i18n: I18nService,
  locale: string,
  activeLabels: UserStatusLabels,
  blockedLabels: UserStatusLabels,
): readonly DataTableColumn<User>[] {
  return [
    { key: 'id', header: i18n.instant('users.list.columns.id'), align: 'end' },
    { key: 'image', header: i18n.instant('imagePreview.column') },
    {
      reference: (row) => ({ type: 'user' as const, id: row.id }),
      cellOwnsReference: true,
      key: 'identity',
      header: i18n.instant('users.list.columns.identity'),
    },
    { key: 'email', header: i18n.instant('users.list.columns.email') },
    { key: 'phone', header: i18n.instant('users.list.columns.phone') },
    {
      key: 'verified_at',
      header: i18n.instant('users.list.columns.verified'),
      cell: (user) =>
        user.verified_at
          ? formatBackendUtcDateTime(user.verified_at, locale)
          : i18n.instant('users.list.unverified'),
    },
    {
      key: 'is_active',
      header: i18n.instant('users.list.columns.active'),
      cell: (user) => activeLabels[user.is_active],
    },
    {
      key: 'blocked',
      header: i18n.instant('users.list.columns.blocked'),
      cell: (user) => blockedLabels[user.blocked],
    },
    {
      key: 'created_at',
      header: i18n.instant('users.list.columns.createdAt'),
      cell: (user) => formatBackendUtcDateTime(user.created_at, locale),
    },
    { key: 'actions', header: i18n.instant('users.list.actions') },
  ];
}
