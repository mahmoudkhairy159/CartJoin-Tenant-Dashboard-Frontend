# Price lists and customer groups

## Contract pricing

Open **Pricing contracts** from the list page to set up companies, locations,
and storefront hostnames. Assign each customer to a location. Set a product
restriction there when catalog access should depend on a company, location,
or channel.

In **Drafts and versions**, choose the draft's company, location, or channel.
Use **Preview as customer** to check the buyer and storefront channel.
For a vendor SKU, save its quantity breaks before requesting approval of
the minimum unit price, promotion stacking, and funding terms. Request a
new approval if the terms change before publication.

## Choose who gets a price

1. Open **Price lists** and create a list. Choose **Everyone, including guests** for a public list or choose **Customer group** and select a group. The dashboard opens an unpublished draft.
2. Set the currency, priority, and optional calendar dates. The end date includes the full day in the store's timezone. Currency is locked while the list has saved prices.
3. When priority selection is enabled for the store, an eligible customer-group price takes precedence over a public price. Within the same audience type, the higher priority wins. If priority matches, the newer list ID wins. While priority selection is disabled, priorities are saved for later use.

An older list with an unconfirmed audience displays **Needs review**. Confirm its intended audience before using its prices. Enabled lists can still show **Scheduled** or **Expired** based on their dates.

In **Customer groups**, open the group and add eligible customers in its **Members** tab. Group membership is manual. The legacy default flag remains visible as metadata. A group referenced by a price list must be reassigned or the list removed before the group can be deleted. Changing an audience to public applies the eligible prices to guests.

## Prepare a wholesale draft

1. Open **Drafts and versions** from the price-list details. Opening a draft copies the effective version or the legacy prices when there is no publication yet. Draft changes have no effect on buyers until a version activates.
2. Under **Quantity breaks**, add a product option and its minimum quantity. Add further rows for the same option at higher thresholds. The highest eligible threshold applies within the winning list. To change a saved option or threshold, delete that break and add the intended one.
3. To apply a percentage adjustment, save the adjustment in the draft settings first. Add a row at quantity one and leave its price blank to include an eligible tenant-owned SKU in that adjustment. A matching fixed price takes precedence.
4. Use **Preview as customer** to compare the current unit price with the draft or a published version. Select a customer, product option, currency and quantity. An optional evaluation time uses the store timezone.
5. Save the draft and choose **Publish now** or **Schedule publication**. The schedule uses the store timezone shown beside the time field. Publication history identifies the current version. Cancel an upcoming publication there, or restore an earlier publication as a fresh version. Publish a disabled draft to stop using the list while retaining its history.

The **Current version prices** tab shows published tiers for reference. Prepare changes in the draft once the list uses versions.

## Import or export draft prices

Import expects the headers `sku,min_quantity,price` and accepts up to 2 MiB and 5,000 data rows. **Validate CSV** checks the file without changing prices and reports row errors. Apply the validated rows separately to the same draft revision. Validate again when the draft changes. Applying changes the draft and preserves any published version.

Use **Prepare CSV export** and wait for the draft snapshot to be ready. **Download CSV** downloads the snapshot through the authenticated dashboard. The filename identifies the draft revision captured for export.

## Edit a legacy list

Open a list and select **Prices**. Use the paginator to reach all saved rows. Enter decimal amounts and whole-number quantity thresholds of at least one. A row's price applies once the buyer reaches its threshold.

Saving sends only new or edited rows. Saved product options are fixed. To change the option, delete the saved row and add the correct option. The delete action takes effect after confirmation. Removing an unsaved row only removes the draft. If an option already exists on another page, edit that existing row.

Save or discard edits before changing pages. If the list details and prices load at different revisions, reload them before editing. If another operator saves first, the page leaves your edits visible for review. Use **Discard edits and reload** to open the latest revision before entering your intended changes.

## Permissions

- `price_lists.show` reads lists and prices.
- `price_lists.create`, `price_lists.update`, and `price_lists.destroy` manage list headers and list deletion.
- `price_lists.manage_items` upserts or deletes individual prices.
- `price_lists.publish` publishes or schedules a draft, cancels a pending publication, and restores a previously effective version.
- `user_groups.manage_members` manages membership from the group's detail page.
