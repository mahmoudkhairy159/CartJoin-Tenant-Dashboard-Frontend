import { ApiError } from '@core/models/api-error.model';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
import { UsersApiService } from './services/users-api.service';

export interface UserActionTarget {
  id: number;
  name: string;
}

export interface UserActionOutcome {
  onSuccess: () => void;
  onError?: (error: ApiError) => boolean | void;
}

/**
 * Shared confirmations for list and detail surfaces.
 *
 * `toggle-is-active` flips `1 ⇄ 0` and is not idempotent, so it is offered as
 * one explicit "toggle active" action behind a confirmation — never as a
 * labelled deactivate control a double-click would silently reverse.
 */
export function createUserActions(usersApi: UsersApiService) {
  const confirm = createConfirmAction();

  return {
    confirmToggleActive(user: UserActionTarget, outcome: UserActionOutcome): void {
      confirm.run(
        {
          title: 'users.lifecycle.toggleTitle',
          body: 'users.lifecycle.togglePrompt',
          bodyParams: { name: user.name },
          confirmLabel: 'users.actions.toggleActive',
        },
        () => usersApi.toggleActive(user.id),
        { success: 'users.lifecycle.toggleSuccess', ...outcome },
      );
    },

    confirmInvite(user: UserActionTarget): void {
      confirm.run(
        {
          title: 'users.lifecycle.inviteTitle',
          body: 'users.lifecycle.invitePrompt',
          bodyParams: { name: user.name },
          confirmLabel: 'users.actions.invite',
        },
        () => usersApi.invite(user.id),
        { success: 'users.lifecycle.inviteAccepted' },
      );
    },

    confirmDelete(user: UserActionTarget, outcome: UserActionOutcome): void {
      confirm.run(
        {
          title: 'users.delete.title',
          body: 'users.delete.prompt',
          bodyParams: { name: user.name },
          confirmLabel: 'users.actions.delete',
          destructive: true,
        },
        () => usersApi.destroy(user.id),
        { success: 'users.delete.success', ...outcome },
      );
    },
  };
}

export type UserActions = ReturnType<typeof createUserActions>;
