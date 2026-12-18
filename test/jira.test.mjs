import test from 'node:test';
import assert from 'node:assert/strict';
import { scanJira } from '../src/jira.mjs';

const type = { outward: 'blocks', inward: 'is blocked by' };
const link = (id, key, side = 'outwardIssue') => ({ id, type, [side]: { key } });
const issue = (key, issuelinks) => Response.json({ key, fields: { summary: key, issuelinks } });

test('inward and outward observations agree, ignore unrelated links', async () => {
  const graph = await scanJira(path => path.includes('/B?')
    ? issue('B', [link('1','A','inwardIssue'), { type: { outward: 'relates to', inward: 'relates to' } }])
    : issue('A',[link('1','B')]), 'B');
  assert.deepEqual(graph.edges, [{ id: '1', from: 'A', to: 'B' }]);
  assert.deepEqual(graph.gaps, []);
});

test('missing field differs from an empty list', async () => {
  for (const links of [[], undefined]) {
    const graph = await scanJira(() => issue('A',links),'A');
    assert.equal(graph.gaps.length, links ? 0 : 1);
  }
});

test('restricted neighbors leave no dangling edge or hidden name', async () => {
  const graph = await scanJira(path => path.includes('/A?')
    ? issue('A',[link('1','PRIVATE')]) : new Response(null,{status:403}), 'A');
  assert.equal(graph.edges.length, 0);
  assert.equal(graph.gaps.length, 1);
  assert.ok(!JSON.stringify(graph).includes('PRIVATE'));
  await assert.rejects(scanJira(() => new Response(null,{status:404}), 'A'));
});

test('depth and width caps stop requests and expose gaps', async () => {
  let calls = 0;
  const chain = await scanJira(() => issue(String(calls), [link(String(calls+1), String(++calls))]), '0');
  assert.equal(calls, 5);
  assert.equal(chain.gaps.length, 1);
  const wide = await scanJira(path => {
    const key = path.split('/').pop().split('?')[0];
    return issue(key, key === 'A' ? Array.from({length:25}, (_, i) => link(String(i), 'B'+i)) : []);
  }, 'A');
  assert.equal(wide.nodes.length, 20);
  assert.equal(wide.edges.length, 19);
  assert.equal(wide.gaps.length, 1);
});

test('honors short retry delay once, stops on longer rate limit', async () => {
  let calls = 0;
  const graph = await scanJira(() => {
    calls++;
    if (calls === 2) return issue('A',[link('1','B'),link('2','C'),link('3','D'),link('4','E')]);
    return new Response(null,{status:429,headers:{'Retry-After':calls === 1 ? '0':'10'}});
  },'A');
  assert.equal(calls, 5);
  assert.match(graph.gaps[0], /limited/);
});

test('a superseded scan stops scheduling reads', async () => {
  let calls = 0;
  await scanJira(() => { calls++; return issue('A',[link('1','B')]); }, 'A', () => calls === 0);
  assert.equal(calls, 1);
});

test('redirected keys retain their edge', async () => {
  const graph = await scanJira(path => path.includes('/A?') ? issue('A',[link('1','OLD')]) : issue('NEW',[]),'A');
  assert.equal(graph.edges[0].to, 'NEW');
});

test('three concurrent reads preserve breadth-first order and deduplicate a shared child', async () => {
  const started = [];
  let active = 0;
  let peak = 0;
  const graph = await scanJira(async path => {
    const key = path.split('/').pop().split('?')[0];
    started.push(key);
    peak = Math.max(peak, ++active);
    await new Promise(resolve => setTimeout(resolve, key === 'B' ? 15 : 1));
    active--;
    if (key === 'A') return issue(key, [...'BCDE'].map(k => link('A'+k,k)));
    return issue(key, key === 'F' ? [] : [link(key+'F','F')]);
  },'A');
  assert.equal(peak,3);
  assert.deepEqual(started,[...'ABCDEF']);
  assert.deepEqual(graph.nodes.map(node => node.id),started);
  assert.equal(graph.edges.length,8);
});

test('timeout preserves successful siblings and stops later batches', async () => {
  const stalled = new Promise(() => {});
  const graph = await scanJira(path => {
    if (path.includes('/A?')) return issue('A',[...'BCDE'].map(k => link(k,k)));
    if (path.includes('/B?')) return stalled;
    return issue(path.split('/').pop().split('?')[0],[]);
  },'A',()=>true,80);
  assert.deepEqual(graph.nodes.map(n=>n.id),['A','C','D']);
  assert.deepEqual(graph.edges.map(e=>e.to),['C','D']);
  assert.match(graph.gaps.join(' '),/too long/);
  await assert.rejects(scanJira(()=>stalled,'A',()=>true,10),/too long/);
});

test('omit contradictory evidence instead of manufacturing a direction', async () => {
  const graph = await scanJira(path => path.includes('/A?')
    ? issue('A',[link('1','B'),null]) : issue('B',[link('1','A')]), 'A');
  assert.deepEqual(graph.edges,[]);
  assert.ok(graph.gaps.some(reason => reason.includes('Conflicting')));
});

test('rate limits and permission failures have distinct safe messages', async () => {
  for (const [status, message] of [[429,/limited/],[403,/unavailable/]]) {
    await assert.rejects(scanJira(()=>new Response('private',{status}),'A'),message);
  }
});

test('one transient service failure is retried once within the budget', async () => {
  let reads = 0;
  const graph = await scanJira(() => ++reads === 1
    ? new Response(null,{status:503,headers:{'Retry-After':'0'}}) : issue('A',[]),'A');
  assert.equal(reads,2);
  assert.equal(graph.nodes.length,1);
});
