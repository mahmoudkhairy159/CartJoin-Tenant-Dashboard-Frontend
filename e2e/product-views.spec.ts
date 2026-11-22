import { join } from 'node:path';
import { expect, test } from '@playwright/test';

test('a product view restores its filters after navigation and a language switch', async ({
  page,
}) => {
  await page.addInitScript(() =>
    localStorage.setItem(
      'tenant.auth.credential',
      JSON.stringify({ token: 'demo', expiresAt: Date.now() + 900_000 }),
    ),
  );
  const publications: unknown[] = [];
  const exportedIds: string[][] = [];
  let currencyReads = 0;
  await page.route('**/api/**', async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const arabic = route.request().headers()['accept-language']?.startsWith('ar');
    if (path.endsWith('/product/products/export')) {
      exportedIds.push(url.searchParams.getAll('product_ids[]'));
      await route.fulfill({
        contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        body: Buffer.from([0x50, 0x4b, 0x03, 0x04]),
      });
      return;
    }
    let data: unknown = [];
    if (path.endsWith('/auth/get-info')) {
      data = {
        id: 7,
        tenant_id: 1,
        vendor_id: 1,
        name: 'Demo',
        is_owner: 1,
        role: { id: 1, permission_type: 1, permissions: null },
      };
    } else if (path.endsWith('/feature-access')) {
      data = { actions: [], quotas: {} };
    } else if (
      path.endsWith('/brands') ||
      path.endsWith('/list-dropdown') ||
      path.endsWith('/notifications')
    ) {
      data = {
        data: [],
        pagination: { total: 0, current_page: 1, per_page: 20, last_page: 1, from: null, to: null },
      };
    } else if (path.endsWith('/tenant-workspaces')) {
      data = [{ tenant: { id: 1, name: 'Demo store' } }];
    } else if (path.endsWith('/review')) {
      const eligible = path.endsWith('/1/review');
      data = {
        product_id: eligible ? 1 : 2,
        revision: 3,
        content_fingerprint: 'demo-content',
        current_content: { sku: 'SKU-1', translations: [{ locale: 'en', name: 'Sample' }] },
        can_approve: eligible,
        publication_errors: eligible
          ? {}
          : { docs: [arabic ? 'مستند البائع المطلوب غير متاح' : 'Missing vendor document'] },
      };
    } else if (path.endsWith('/publish')) {
      publications.push({ path, ...route.request().postDataJSON() });
      data = { receipt: { id: 9 } };
    } else if (path.endsWith('/currencies')) {
      currencyReads++;
      data = {
        data: [],
        pagination: { total: 0, current_page: 1, per_page: 20, last_page: 1, from: null, to: null },
      };
    } else if (path.endsWith('/orders')) {
      data = {
        data: [
          {
            id: 42,
            order_number: 'CJ-DEMO-0042',
            status: 'pending',
            payment_status: 'paid',
            shipping_status: 'pending',
            grand_total: '250.00',
            currency_id: 1,
            currency: { id: 1, code: 'EGP' },
          },
        ],
        pagination: { total: 1, current_page: 1, per_page: 15, last_page: 1, from: 1, to: 1 },
      };
    } else if (path.endsWith('/orders/42/buyer-change-requests')) {
      data = {
        items: [],
        pagination: { current_page: 1, last_page: 1, per_page: 15, total: 0, from: null, to: null },
      };
    } else if (path.endsWith('/orders/42')) {
      data = {
        id: 42,
        order_number: 'CJ-DEMO-0042',
        status: 'pending',
        payment_status: 'paid',
        shipping_status: 'pending',
        settlement_review_at: '2026-11-18T09:30:00Z',
        items: [],
        grand_total: '250.00',
        subtotal: '250.00',
        currency_code: 'EGP',
        status_history: [],
      };
    } else if (path.endsWith('/product/products')) {
      data = {
        data: [
          { id: 1, name: 'Sample', sku: 'SKU-1', type: 1, status: 1, status_label: 'Draft' },
          {
            id: 2,
            name: 'Sample pending evidence',
            sku: 'SKU-2',
            type: 1,
            status: 1,
            status_label: 'Draft',
          },
        ],
        pagination: { total: 2, current_page: 1, per_page: 15, last_page: 1, from: 1, to: 2 },
      };
    }
    await route.fulfill({ json: { success: true, statusCode: 200, data } });
  });
  await page.goto('/products?search=Sample');
  const views = page.locator('cj-saved-views');
  await views.locator('summary').click();
  await views.getByRole('textbox').fill('Catalog shortlist');
  await views.getByRole('button', { name: 'Save current view' }).click();
  await page.goto('/products');
  await views.locator('summary').click();
  await views.getByRole('button', { name: 'Catalog shortlist', exact: true }).click();
  await expect(page).toHaveURL(/search=Sample/);
  const row = page.getByRole('checkbox', { name: 'Select product Sample', exact: true });
  await row.check();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export selected (1)' }).click();
  expect((await download).suggestedFilename()).toBe('selected-products.xlsx');
  expect(exportedIds).toEqual([['1']]);
  const imageDir = process.env['CJ_SCREENSHOT_DIR'];
  if (imageDir) {
    if ((await views.locator('details').getAttribute('open')) === null)
      await views.locator('summary').click();
    await page.screenshot({ path: join(imageDir, 'tenant-product-views-en.jpg') });
  }
  await page.getByLabel('Select this page').check();
  await page.getByRole('button', { name: 'Review selected products' }).click();
  const dialog = page.locator('app-bulk-publish-dialog');
  await expect(dialog.getByText('Missing vendor document')).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Publish eligible (1)' })).toBeDisabled();
  await dialog.getByRole('textbox').fill('Reviewed the current catalog content.');
  if (imageDir) await page.screenshot({ path: join(imageDir, 'tenant-product-publish-en.jpg') });
  await dialog.getByRole('button', { name: 'Publish eligible (1)' }).click();
  await expect(dialog.getByText('Published', { exact: true })).toBeVisible();
  expect(publications).toHaveLength(1);
  expect(publications[0]).toMatchObject({
    path: expect.stringMatching(/products\/1\/publish$/),
    expected_revision: 3,
    content_fingerprint: 'demo-content',
    idempotency_key: expect.any(String),
  });
  await dialog.getByRole('button', { name: 'Close' }).click();
  const documentId = await page.evaluate(() => performance.timeOrigin);
  await page.getByTestId('language-toggle').click();
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(views).toContainText('طرق العرض المحفوظة');
  expect(await page.evaluate(() => performance.timeOrigin)).toBe(documentId);
  if (imageDir) {
    await page.getByRole('checkbox').last().check();
    await page.screenshot({ path: join(imageDir, 'tenant-product-views-ar.jpg') });
    await page.getByRole('checkbox').first().check();
    await page.getByRole('button', { name: 'مراجعة المنتجات المحددة' }).click();
    await expect(dialog.getByText('مستند البائع المطلوب غير متاح')).toBeVisible();
    await dialog.getByRole('textbox').fill('تمت مراجعة محتوى الكتالوج الحالي.');
    await page.screenshot({ path: join(imageDir, 'tenant-product-publish-ar.jpg') });
    await page.keyboard.press('Escape');
  }
  await page.goto('/orders/42');
  const badge = page
    .locator('app-status-chip')
    .filter({ hasText: 'تسوية الدفع بحاجة إلى مراجعة' })
    .first();
  await expect(badge).toBeVisible();
  await expect(page.locator('[data-testid^="order-transition-"]')).toHaveCount(0);
  if (imageDir) await page.screenshot({ path: join(imageDir, 'tenant-order-settlement-ar.jpg') });
  await page.getByTestId('language-toggle').click();
  await expect(page.getByText('Payment settlement needs review')).toBeVisible();
  if (imageDir) await page.screenshot({ path: join(imageDir, 'tenant-order-settlement-en.jpg') });
  const readsBeforeOrders = currencyReads;
  await page.goto('/orders');
  const orders = page.getByRole('table', { name: 'Orders' });
  await expect(orders.getByRole('cell', { name: '250.00 EGP', exact: true })).toBeVisible();
  expect(currencyReads).toBe(readsBeforeOrders);
});
