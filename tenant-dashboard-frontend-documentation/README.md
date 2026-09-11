# Tenant dashboard documentation

| Document | What it covers |
|---|---|
| [frontend-implementation-plan.md](frontend-implementation-plan.md) | The master plan: bootstrap strategy, phase breakdown, per-feature mapping to backend modules, reuse tiers, open questions |
| [design-system.md](design-system.md) | Where each piece of the Tagus port lives and which template screen it came from |
| [features/](features/) | One guide per implemented feature, written as the feature lands |
| [backend-patches/](backend-patches/) | Proposed backend changes for gaps this application has had to work around |
| [.i18n-fragments/](.i18n-fragments/) | Per-feature translation fragments awaiting `bun run i18n:merge` |

The working agreement itself — hard rules, backend contract, definition of done — is in
[CLAUDE.md](../CLAUDE.md) at the repository root.

## Adding a feature guide

Write `features/<feature>.md` as part of the feature's definition of done, covering: the backend
module and route file it targets, the endpoints and their permission keys, anything irregular about
the resource shape, the relationships wired into its detail tabs, and any checks you could not run.

## i18n fragments

A feature ships its translation keys as `.i18n-fragments/<feature>.json`, shaped
`{ "en": { … }, "ar": { … } }`, then merges them into `public/i18n/{en,ar}.json`:

```bash
bun run i18n:merge
```

The merge refuses to write if English and Arabic fall out of key parity, or if an Arabic value is
byte-identical to its English twin. Delete the fragment once it is merged.
