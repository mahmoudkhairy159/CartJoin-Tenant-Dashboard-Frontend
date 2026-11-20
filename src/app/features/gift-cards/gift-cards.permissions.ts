import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * `Modules/GiftCard/config/tenant_acl.php` — nine keys across two groups,
 * built through `array_map` over an action list (the generator's shape B).
 *
 * Three things worth stating:
 *
 * - **Suspend, cancel and adjust each have their own key**, and none of them
 *   is `update` — there is no `gift-cards.update` at all, because a card's
 *   fields are never edited. Only its lifecycle and its balance move.
 * - **`gift-cards.liability-report` is hyphenated mid-segment**, which no
 *   other key on this surface is. Another reminder that permission keys are
 *   opaque and are never parsed (hard rule 7).
 * - **Policies are a separate group** with their own show/update pair, so a
 *   role can configure how cards are sold without being able to see the cards
 *   themselves.
 */
export const GIFT_CARD_PERMISSIONS = {
  show: 'gift-cards.show',
  /** Issuing a compensatory card — the only kind this surface can create. */
  create: 'gift-cards.create',
  suspend: 'gift-cards.suspend',
  resume: 'gift-cards.resume',
  review: 'gift-cards.approve',
  delivery: 'gift-cards.delivery-manage',
  cancel: 'gift-cards.cancel',
  /** Moving the balance up or down, with a reason. */
  adjust: 'gift-cards.adjust',
  export: 'gift-cards.export',
  liability: 'gift-cards.liability-report',
} as const satisfies Record<string, PermissionKey>;

export const GIFT_CARD_POLICY_PERMISSIONS = {
  show: 'gift-card-policies.show',
  update: 'gift-card-policies.update',
} as const satisfies Record<string, PermissionKey>;
