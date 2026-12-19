import { test, expect } from '@playwright/test';
import { createServer, type ViteDevServer } from 'vite';
import { resolve } from 'node:path';

let server: ViteDevServer;
let origin: string;
test.beforeAll(async () => {
  server = await createServer({
    resolve: {alias: {'@forge/bridge': resolve('e2e/bridge.fixture.mjs')}},
    optimizeDeps: {include: ['lucide-react','@xyflow/react','@dagrejs/dagre']},
    server: {host:'127.0.0.1',port:4317},
  });
  await server.listen();
  origin = server.resolvedUrls!.local[0];
});
test.afterAll(async () => { await server?.close(); });

const pairs = [[1,2],[2,3],[3,1],[2,4],[4,1],[3,5]];
function issue(id: number) {
  const issuelinks = pairs.filter(pair => pair.includes(id)).map(([a,b]) => ({
    id: String(10*a + b),
    type: {outward:'blocks', inward:'is blocked by'},
    [a === id ? 'outwardIssue' : 'inwardIssue']: {key:'LB-' + (a === id ? b : a)},
  }));
  return {key:'LB-' + id, fields:{summary:'Synthetic task ' + id, issuelinks}};
}

test('embedded scan reads five issues once and computes previews locally', async ({page}) => {
  const reads: string[] = [];
  await page.route('**/rest/api/3/issue/**', route => {
    const request = route.request();
    const key = new URL(request.url()).pathname.split('/').pop()!;
    reads.push(request.method() + ' ' + key);
    return route.fulfill({json:issue(Number(key.slice(3)))});
  });
  await page.setContent('<iframe width="800" height="750" src="' + origin + '"></iframe>');
  const panel = page.frameLocator('iframe');
  await expect(panel.getByText(/5 issues · 6 links · Visible/)).toBeVisible();
  const expected = [1,2,3,4,5].map(n => 'GET LB-' + n);
  expect(reads.sort()).toEqual(expected);
  const headline = panel.locator('.lb-summary-headline');
  await panel.getByText("See two loops that share this dependency").click();
  await expect(panel.locator(".lb-proof li")).toHaveText(["LB-1 → LB-2 → LB-3 → LB-1","LB-1 → LB-2 → LB-4 → LB-1"]);
  await expect(headline).toHaveText('1 dependency to revisit');
  await expect(panel.locator(".lb-graph-edge.is-cycle")).not.toHaveCount(0);
  await panel.getByRole("button",{name:"Preview simulation"}).click();
  await expect(panel.getByText("Simulation resolved",{exact:true})).toBeVisible();
  await expect(panel.locator(".lb-graph-edge.is-cycle")).toHaveCount(0);
  await panel.getByRole("button",{name:"Restore original view"}).click();
  const protection = panel.getByRole("button", {name:/Protect relationships/});
  await expect(protection).toHaveAttribute("aria-expanded", "false");
  await protection.click();
  const lock = (from: number, to: number) => panel.getByRole('checkbox', {name: new RegExp('LB-' + from + '.*LB-' + to)});
  await lock(1, 2).check();
  await expect(headline).toHaveText('2 dependencies to revisit');
  await lock(2, 3).check();
  await lock(3, 1).check();
  await expect(headline).toHaveText('These protected links form a loop');
  expect(reads.sort()).toEqual(expected);
  await panel.getByRole('button',{name:'Try example'}).click();
  await expect(panel.getByText('Practice',{exact:true})).toBeVisible();
  await panel.getByRole('button',{name:'Scan Jira'}).click();
  await expect(panel.getByText(/5 issues · 6 links · Visible/)).toBeVisible();
  expect(reads.sort()).toEqual([...expected,...expected].sort());
});

test('switching to practice discards a delayed Jira response', async ({page}) => {
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  let calls = 0;
  await page.route('**/rest/api/3/issue/**', async route => {
    calls++;
    await gate;
    await route.fulfill({json:issue(1)});
  });
  await page.setContent('<iframe src="' + origin + '"></iframe>');
  const panel = page.frameLocator('iframe');
  await expect.poll(() => calls).toBe(1);
  await panel.getByRole('button',{name:'Try example'}).click();
  const done = page.waitForResponse('**/rest/api/3/issue/**');
  release();
  await (await done).finished();
  await expect(panel.getByText(/Sample data/)).toBeVisible();
  expect(calls).toBe(1);
});

test('restricted root offers a safe retry and partial neighbors display coverage', async ({page}) => {
  let restricted = true;
  await page.route('**/rest/api/3/issue/**', route => {
    const key = new URL(route.request().url()).pathname.split('/').pop()!;
    if (restricted || key === 'LB-3') return route.fulfill({status:403, body:'Hidden information'});
    return route.fulfill({json:issue(Number(key.slice(3)))});
  });
  await page.setContent('<iframe width="800" height="750" src="' + origin + '"></iframe>');
  const panel = page.frameLocator('iframe');
  await expect(panel.getByRole('alert')).toContainText('unavailable');
  restricted = false;
  await panel.getByRole('button',{name:'Refresh Jira'}).click();
  await expect(panel.getByText(/3 issues · 3 links · Visible/)).toBeVisible();
  await expect(panel.getByText('One or more linked issues could not be read.')).toBeVisible();
  await expect(panel.locator('body')).not.toContainText('Hidden information');
});

test('a stalled Forge context can be retried without stale reads', async ({page}) => {
  await page.clock.install();
  let resume!: () => void;
  const gate = new Promise<void>(resolve => { resume = resolve; });
  let pending = false;
  let reads = 0;
  await page.route('**/bridge.fixture.mjs*', async route => {
    pending = true;
    await gate;
    await route.continue();
  });
  await page.route('**/rest/api/3/issue/**', route => {
    reads++;
    return route.fulfill({json:{key:'LB-1',fields:{summary:'Solo',issuelinks:[]}}});
  });
  await page.setContent('<iframe src="' + origin + '"></iframe>', {waitUntil:'domcontentloaded'});
  const panel = page.frameLocator('iframe');
  await expect.poll(() => pending).toBe(true);
  await page.clock.fastForward(16000);
  await expect(panel.getByRole('alert')).toContainText('too long');
  resume();
  await panel.getByRole('button',{name:'Refresh Jira'}).click();
  await expect(panel.getByText(/1 issue · 0 links/)).toBeVisible();
  expect(reads).toBe(1);
});

test('Jira preview copies only the selected plan and makes no extra requests',async ({page}) => {
  let reads = 0;
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', {
    value:{writeText: async (text: string) => { document.body.dataset.copied = text; }},
  }));
  await page.route('**/rest/api/3/issue/**', route => {
    reads++;
    const key = new URL(route.request().url()).pathname.split('/').pop()!;
    return route.fulfill({json:issue(Number(key.slice(3)))});
  });
  await page.setContent('<iframe width="800" height="750" src="' + origin + '"></iframe>');
  const panel = page.frameLocator('iframe');
  const graph = panel.locator('.lb-workspace-diagram');
  const locks = panel.getByRole('button',{name:/Protect relationships/});
  await expect(locks).toBeVisible();
  expect((await graph.boundingBox())!.y).toBeLessThan((await locks.boundingBox())!.y);
  await locks.click();
  await panel.getByRole('checkbox',{name:/LB-1.*LB-2/}).check();
  await panel.getByRole('radio',{name:/Option 2/}).check();
  await panel.getByRole('button',{name:'Preview simulation'}).click();
  await panel.getByRole('button',{name:'Copy summary'}).click();
  await expect(panel.getByRole('status').filter({hasText:'Copied without task titles'})).toBeVisible();
  const text = await panel.locator('body').getAttribute('data-copied');
  expect(text).toContain('Keep protected · LB-1 → LB-2');
  expect(text).not.toContain('Synthetic task');
  expect(text).toContain('Jira · LB-1');
  expect(reads).toBe(5);
});
