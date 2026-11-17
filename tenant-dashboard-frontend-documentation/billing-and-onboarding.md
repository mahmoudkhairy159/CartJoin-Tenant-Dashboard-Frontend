# Subscription and setup

Implemented against backend master 5562b3bc (Modules/Subscription tenant routes, controllers, requests/resources and tenant ACL). /subscription is available through System -> Subscription & setup with subscriptions.show; writes require subscriptions.manage.

The service accepts no caller-selected tenant identifier. Context comes from authenticated tenant middleware. It shows current package/version, usage, read-only setup readiness and separate platform service invoices. Changes require a reviewed server quote and a stable confirmation key. Lower capacity and Marketplace exits are scheduled; a scheduled change can be cancelled. End-of-period cancellation can be revoked. Simulation controls appear only when the protected overview reports test payments available and the invoice is test-marked.

Paginated invoice responses use ApiClient-normalized items, not raw backend data. Focused contract tests include populated rows. A test invoice was confirmed and simulated as paid in the local preview; English and Arabic state/period/invoice labels were checked. No real charge or deployment occurred.

Validation: five API contract tests passed, development and production builds passed. This project does not declare an ESLint command/dependency; TypeScript/template compilation and focused tests were used. Billing restrictions preserve authorized servicing of existing purchases.
