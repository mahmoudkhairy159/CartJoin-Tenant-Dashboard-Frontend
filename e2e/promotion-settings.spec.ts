import { expect, test, type Page } from '@playwright/test';

const promotion = {
  id: 1,
  tenant_id: 1,
  name: 'Basket promotion',
  type: 'automatic',
  status: 1,
  priority: 0,
  starts_at: null,
  ends_at: null,
  is_stackable: false,
  rules: [
    {
      id: 10,
      condition_type: 'cart_total_above',
      payload_json: { amount: '1000.00', currency: 'EGP' },
    },
  ],
  rewards: [
    {
      id: 20,
      reward_type: 'fixed',
      payload_json: { amount: '50.00', currency: 'EGP' },
    },
  ],
};

async function mockPromotions(page: Page, language: 'en' | 'ar' = 'en'): Promise<unknown[]> {
  await page.addInitScript((lang) => {
    localStorage.setItem(
      'tenant.auth.credential',
      JSON.stringify({ token: 'promotion-fixture', expiresAt: Date.now() + 900_000 }),
    );
    localStorage.setItem('ui.language', JSON.stringify(lang));
    localStorage.setItem(
      'ui.theme',
      JSON.stringify({ appearance: lang === 'ar' ? 'dark' : 'light' }),
    );
  }, language);

  let stored = structuredClone(promotion);
  const updates: unknown[] = [];
  await page.route('**/api/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    let data: unknown = [];

    if (path.endsWith('/auth/get-info')) {
      data = {
        id: 7,
        tenant_id: 1,
        name: 'Demo',
        is_owner: 1,
        role: { id: 1, permission_type: 1, permissions: null },
      };
    } else if (path.endsWith('/tenant-workspaces')) {
      data = [{ tenant: { id: 1, name: 'Demo store' } }];
    } else if (path.endsWith('/promotions/1')) {
      if (request.method() === 'PUT') {
        const update = request.postDataJSON();
        updates.push(update);
        stored = { ...stored, ...update };
      }
      data = stored;
    } else if (path.endsWith('/promotions')) {
      data = {
        data: [stored],
        pagination: { total: 1, current_page: 1, per_page: 15, last_page: 1, from: 1, to: 1 },
      };
    }

    await route.fulfill({ json: { success: true, statusCode: 200, data } });
  });
  return updates;
}

test('validates edits and saves and reloads typed promotion rule and reward settings', async ({
  page,
}) => {
  const updates = await mockPromotions(page);
  await page.goto('/promotions/1/edit');

  const rule = page.getByTestId('rule-payload-0');
  const reward = page.getByTestId('reward-payload-0');
  const save = page.getByTestId('save-promotion');
  const ruleAmount = rule.getByRole('textbox', { name: 'Value', exact: true }).first();
  const rewardAmount = reward.getByRole('textbox', { name: 'Value', exact: true }).first();
  await expect(ruleAmount).toHaveValue('1000.00');
  await expect(rewardAmount).toHaveValue('50.00');

  await rule.getByRole('button', { name: 'Add setting' }).click();
  await rule.locator('.editor-key').last().fill('currency');
  await expect(rule.getByText('This key is already in use.')).toHaveCount(2);
  await save.click();
  expect(updates).toHaveLength(0);
  await rule.getByRole('button', { name: 'Remove row: currency', exact: true }).last().click();

  await ruleAmount.fill('1250.00');
  await rewardAmount.fill('75.00');
  await reward.getByRole('button', { name: 'Add setting' }).click();
  const newSetting = reward.locator(':scope > .collection > .editor-row').last();
  await newSetting.locator('.editor-key').fill('product_ids');
  await newSetting.getByRole('combobox').selectOption('list');
  await newSetting.getByRole('button', { name: 'Add item' }).click();
  const nestedRow = newSetting.locator('.editor-row');
  await nestedRow.getByRole('combobox').selectOption('number');
  await nestedRow.getByRole('textbox', { name: 'Value', exact: true }).fill('12');

  await save.click();
  await expect(page).toHaveURL(/\/promotions$/);
  expect(updates).toEqual([
    expect.objectContaining({
      rules: [
        {
          condition_type: 'cart_total_above',
          payload_json: { amount: '1250.00', currency: 'EGP' },
        },
      ],
      rewards: [
        {
          reward_type: 'fixed',
          payload_json: { amount: '75.00', currency: 'EGP', product_ids: [12] },
        },
      ],
    }),
  ]);

  await page.goto('/promotions/1/edit');
  await expect(ruleAmount).toHaveValue('1250.00');
  await expect(rewardAmount).toHaveValue('75.00');
  await reward.getByRole('button', { name: 'List (1)' }).click();
  const restoredItem = reward.locator('.children .editor-row');
  await expect(restoredItem.getByRole('combobox')).toHaveValue('number');
  await expect(restoredItem.getByRole('textbox', { name: 'Value', exact: true })).toHaveValue('12');
});

test('fits mobile width and localizes both promotion editors in dark Arabic mode', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockPromotions(page, 'ar');
  await page.goto('/promotions/1/edit');

  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.locator('body')).toHaveClass(/dark-theme/);
  for (const name of ['rule-payload-0', 'reward-payload-0']) {
    const editor = page.getByTestId(name);
    await expect(editor.getByRole('button', { name: 'إضافة إعداد' })).toBeVisible();
    const overflow = await editor.evaluate((element) => element.scrollWidth - element.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);
  }
});
