import assert from 'node:assert/strict';
import { scanJira } from '../src/jira.mjs';

// One root with 19 children, 25 ms of synthetic latency per GET.
const times = [];
for (let trial = 1; trial <= 5; trial++) {
  let active = 0;
  let peak = 0;
  let reads = 0;
  const start = performance.now();
  const graph = await scanJira(async path => {
    reads++;
    peak = Math.max(peak, ++active);
    await new Promise(resolve => setTimeout(resolve, 25));
    active--;
    const key = path.split('/').at(-1).split('?')[0];
    const issuelinks = key === 'A' ? Array.from({length:19}, (_, i) => ({
      id: String(i),
      type: {outward:'blocks', inward:'is blocked by'},
      outwardIssue: {key:'B'+i},
    })) : [];
    return Response.json({key, fields:{summary:key, issuelinks}});
  }, 'A');
  const elapsed = Math.round(performance.now() - start);
  assert.equal(graph.nodes.length, 20);
  assert.equal(graph.edges.length, 19);
  assert.equal(reads, 20);
  assert.ok(peak <= 3);
  times.push(elapsed);
  console.log({trial, reads, peak, elapsed});
}
console.log('Median ms', times.sort((a,b) => a-b)[2]);
