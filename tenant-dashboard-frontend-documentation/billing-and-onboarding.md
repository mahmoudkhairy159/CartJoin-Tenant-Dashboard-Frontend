# Subscription and setup

Implemented against backend master 5562b3bc (Modules/Subscription tenant routes, controllers, requests/resources and tenant ACL). /subscription is available through System -> Subscription & setup with subscriptions.show; writes require subscriptions.manage.

Tenant context comes from authenticated middleware. The subscription screen shows the current package version, cadence, usage, included features, setup checklist, and separate CartJoin service invoices. Each section has its own retry. Billing history stays accessible when the plan list is unavailable.

Review the exact offer and server quote before confirming. The quote shows the due-now amount, renewal price, effective date, and features gained or removed. An expired quote requires a fresh review. If the confirmation result is unknown, retry the same confirmation so the service can recover the result using the original request key. Lower capacity and Marketplace exits take effect at renewal. You can withdraw a scheduled change or revoke an end-of-period cancellation. Payment simulation is available for marked test invoices when the subscription overview enables it.

Paginated invoice responses use ApiClient-normalized items, not raw backend data. Focused contract tests include populated rows. A test invoice was confirmed and simulated as paid in the local preview; English and Arabic state/period/invoice labels were checked. No real charge or deployment occurred.

Validation: five API contract tests passed, development and production builds passed. This project does not declare an ESLint command/dependency; TypeScript/template compilation and focused tests were used. Billing restrictions preserve authorized servicing of existing purchases.
