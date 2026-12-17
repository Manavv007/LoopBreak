import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test('standalone preview stays local and usable on a narrow screen', async ({page}) => {
  await page.setViewportSize({width:320,height:720});
  const requests: string[] = [];
  page.on('request', request => requests.push(request.url()));
  await page.goto('/');
  await expect(page.getByText('Practice',{exact:true})).toBeVisible();
  await expect(page.getByText(/5 issues · 6 links/)).toBeVisible();
  expect(requests.every(url => url.startsWith('http://127.0.0.1:4173/'))).toBeTruthy();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  const audit = await new AxeBuilder({page}).analyze();
  expect(audit.violations.map(v => v.id)).toEqual([]);
});
