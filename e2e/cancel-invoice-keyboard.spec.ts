import { expect, test, type Locator, type Page } from '@playwright/test';
import { FREELANCER, installMoneyFlowStubs } from './support/money-flow-fixture';

// A service worker (PWA or MSW) would answer requests before `page.route` sees them.
test.use({ serviceWorkers: 'block' });
test.slow();

/** Tabs forward until `target` is focused, as a keyboard user would. */
async function tabTo(page: Page, target: Locator) {
  for (let presses = 0; presses < 80; presses++) {
    if (await target.evaluate((element) => element === document.activeElement)) return;
    await page.keyboard.press('Tab');
  }
  await expect(target).toBeFocused();
}

test('cancel invoice dialog works with the keyboard only', async ({ page }) => {
  await installMoneyFlowStubs(page, {
    wallet: FREELANCER,
    invoice: { id: 7n, status: 'Pending', amount: 10_000_000n },
  });
  await page.goto('/i/7');

  const trigger = page.getByRole('button', { name: /cancel invoice/i });
  await expect(trigger).toBeVisible();
  await tabTo(page, trigger);
  await page.keyboard.press('Enter');

  const dialog = page.getByRole('dialog', { name: /cancel invoice/i });
  const goBack = dialog.getByRole('button', { name: 'Go back' });
  const confirm = dialog.getByRole('button', { name: 'Confirm Cancel' });
  await expect(goBack).toBeFocused();

  // Focus cycles inside the dialog in both directions.
  await page.keyboard.press('Tab');
  await expect(confirm).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(goBack).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(confirm).toBeFocused();

  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
});
