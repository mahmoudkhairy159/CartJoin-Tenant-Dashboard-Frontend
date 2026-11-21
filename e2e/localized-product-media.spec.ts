import { expect, test } from '@playwright/test';

test('updates localized product data in place and opens image previews separately from navigation', async ({ page }) => {
  const english = 'Canvas tote';
  const arabic = 'حقيبة قماشية';
  const imageUrl = '/localized-product-preview.svg';
  await page.addInitScript((guard) => {
    localStorage.setItem(
      `${guard}.auth.credential`,
      JSON.stringify({ token: 'demo', expiresAt: Date.now() + 900_000 }),
    );
  }, 'tenant');
  await page.route('**' + imageUrl, (route) =>
    route.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="420"><rect width="640" height="420" fill="#a57948"/></svg>',
    }),
  );

  const pagination = { total: 1, current_page: 1, per_page: 15, last_page: 1, from: 1, to: 1 };
  const actor = { id: 7, tenant_id: 1, vendor_id: 1, name: 'Demo', is_owner: 1, role: { id: 1, permission_type: 1, permissions: null } };
  await page.route('**/api/**', async (route) => {
    const { pathname: path } = new URL(route.request().url());
    const requestedLanguage = route.request().headers()['accept-language'];
    const product = {
      id: 1,
      sku: 'SKU-1',
      name: requestedLanguage === 'ar' ? arabic : english,
      type: 1,
      status: 1,
      image_url: imageUrl,
      description: requestedLanguage === 'ar' ? 'وصف من الخادم' : 'Description from the server',
      images: [{ id: 11, url: imageUrl, alt_text: null, is_primary: true, sort_order: 0 }],
      variants: [],
      translations: {},
    };
    let data: unknown = { data: [], pagination: { ...pagination, total: 0, from: null, to: null } };
    if (path.endsWith('/auth/get-info')) {
      data = actor;
    } else if (path.endsWith('/tenant-workspaces')) {
      data = { data: [{ tenant: { id: 1, name: 'Demo store' } }], pagination, selected_workspace: null };
    } else if (path.endsWith('/feature-access')) {
      data = { actions: [], quotas: {} };
    } else if (path.endsWith('/product/products/1')) {
      data = product;
    } else if (path.endsWith('/product/products')) {
      data = { data: [product], pagination };
    }
    await route.fulfill({ json: { success: true, statusCode: 200, data } });
  });

  await page.goto('/products?search=Canvas');
  const englishPreview = page.getByRole('button', { name: `Preview image of ${english}` });
  await expect(englishPreview).toBeVisible();
  await englishPreview.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Close' })).toBeVisible();
  await expect(dialog.getByRole('img', { name: english })).toHaveAttribute('src', imageUrl);
  await expect.poll(() => dialog.getByRole('img', { name: english }).evaluate(
    (element) => (element as HTMLImageElement).naturalWidth,
  )).toBe(640);
  await expect(page).toHaveURL(/\/products\?search=Canvas$/);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(englishPreview).toBeFocused();

  const switchLanguage = async (language: 'en' | 'ar') => {
    const toggle = page.getByTestId('language-toggle');
    await toggle.click();
    await expect(page.locator('html')).toHaveAttribute('lang', language);
    await expect(toggle).not.toHaveAttribute('aria-busy', 'true');
  };
  const initialDocument = await page.evaluate(() => performance.timeOrigin);
  await switchLanguage('ar');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  const productLink = page.getByRole('link', { name: arabic, exact: true });
  await expect(productLink).toBeVisible();
  await expect(page).toHaveURL(/\/products\?search=Canvas$/);
  await productLink.click();
  const title = page.locator('app-detail-header').getByRole('heading', { name: arabic });
  await expect(title).toBeVisible();

  const overviewPreview = page.locator('.entity-detail__media button.app-image-preview').first();
  await overviewPreview.click();
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('img', { name: arabic })).toHaveAttribute('src', imageUrl);
  await dialog.getByRole('button', { name: 'إغلاق', exact: true }).click();

  await switchLanguage('en');
  await expect(page.locator('app-detail-header').getByRole('heading', { name: english })).toBeVisible();
  await expect(page).toHaveURL(/\/products\/1(?:\?.*)?$/);
  expect(await page.evaluate(() => performance.timeOrigin)).toBe(initialDocument);
});
