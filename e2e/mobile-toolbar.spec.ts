import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 320, height: 740 }, hasTouch: true });

test('toolbar search and language switching have separate touch targets in both directions', async ({
  page,
}) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      'tenant.auth.credential',
      JSON.stringify({ token: 'demo', expiresAt: Date.now() + 900_000 }),
    );
    localStorage.setItem('ui.language', JSON.stringify('en'));
  });
  await page.route('**/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    const pagination = { total: 0, current_page: 1, per_page: 20, last_page: 1 };
    let data: unknown = { data: [], pagination };
    if (path.endsWith('/auth/get-info')) {
      data = {
        id: 7,
        tenant_id: 1,
        name: 'Demo',
        is_owner: 1,
        role: { id: 1, permission_type: 1, permissions: null },
      };
    } else if (path.endsWith('/feature-access')) {
      data = { actions: [], quotas: {} };
    }
    await route.fulfill({ json: { success: true, statusCode: 200, data } });
  });

  await page.goto('/products');
  const toggle = page.getByTestId('language-toggle');
  const search = page.locator('app-nav-search input');
  for (const language of ['en', 'ar']) {
    await expect(page.locator('html')).toHaveAttribute('lang', language);
    await expect(toggle).toBeVisible();
    await expect(search).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const field = await search.boundingBox();
    const control = await toggle.boundingBox();
    if (!field || !control) throw new Error('Missing header control');
    for (const target of [field, control]) {
      expect(target.width).toBeGreaterThanOrEqual(44);
      expect(target.height).toBeGreaterThanOrEqual(44);
    }
    if (language === 'en') {
      expect(field.x + field.width).toBeLessThanOrEqual(control.x);
    } else {
      expect(control.x + control.width).toBeLessThanOrEqual(field.x);
    }
    await search.tap();
    await expect(search).toBeFocused();
    await expect.poll(async () => (await search.boundingBox())?.width).toBeGreaterThan(field.width);
    await page.keyboard.press('Escape');
    await expect(search).not.toBeFocused();
    await toggle.tap();
  }
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
});
