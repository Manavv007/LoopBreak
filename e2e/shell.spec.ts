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

test('each preview shows a scoped, copyable plan and preserves the narrow layout', async ({page}) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', {
    value: {writeText: async () => {throw new Error('clipboard blocked');}},
  }));
  await page.goto('/');
  await page.getByRole('button',{name:'Preview simulation'}).click();
  const rounds = page.getByRole('list',{name:'One possible dependency schedule'});
  await expect(rounds.getByRole('listitem')).toHaveText(['ReadyB','Group 2CD','Group 3AE']);
  await page.getByRole('button',{name:'Copy summary'}).click();
  const manual = page.getByRole('textbox',{name:'Resolution summary'});
  await expect(manual).toHaveValue(/Practice example[\s\S]*A → B[\s\S]*B → C \+ D → A \+ E/);
  for (const width of [320,480,768,840,1024,1440]) {
    await page.setViewportSize({width,height:800});
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
  await page.setViewportSize({width:768,height:900});
  const audit = await new AxeBuilder({page}).analyze();
  expect(audit.violations.map(v => v.id)).toEqual([]);
  await page.getByRole('button',{name:'Restore original view'}).click();
  await expect(manual).toHaveCount(0);
});
