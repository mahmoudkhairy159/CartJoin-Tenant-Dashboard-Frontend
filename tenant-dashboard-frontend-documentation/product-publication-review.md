# Product publication review and imports

Backend contract: `583f2492`, 18 November 2026.

Product detail → More → **Publication review** compares safe submitted/current
catalog references. Inspect full descriptions, images and variants before
approving or returning for correction. A publisher must supply an explanation;
generic editing and imports cannot approve an external vendor offer. Readiness
requirements can block publication without preventing a correction decision.

Review commands bind to the inspected revision/fingerprint and a retry UUID.
Conflicts preserve the explanation and require explicit refresh. Unsent text
survives detail-tab changes in memory; page departure has an unsaved-change guard.
Refresh updates review data and the parent product status. Staff changes to a
live offer's material public content require publisher authority.

Products → Import opens a file form. A queued response returns a durable import
reference; `/products/imports/:id` shows store-scoped progress, counts and the first
100 row corrections. Missing/blank optional type, status and featured cells
preserve existing values. New rows default to Simple/Draft/not featured. A held
external activation remains a draft with an explicit correction result. A
completed run may contain rows needing attention; retry corrections deliberately
as a new import. Another store's report remains not found.

Product/i18n regression: 39 tests passed; development and production builds passed.
Local browser verification covered rejection, bilingual correction/resubmission,
approval and a real import-worker report with local fake storage. No live cloud
upload, purchase or provider action was performed for that demonstration.
