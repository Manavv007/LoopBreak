import test from 'node:test';
import assert from 'node:assert/strict';
import { analyze } from '../src/core.mjs';
import { sampleNodes as nodes, sampleEdges as edges } from '../src/sample.mjs';

test('one shared edge breaks both cycles', () => {
  const result = analyze(nodes, edges);
  assert.equal(result.status, 'solved');
  assert.deepEqual(result.solutions.map(({ removed }) => removed), [['AB']]);
});

test('protecting the shared edge yields valid two-change solutions', () => {
  const result = analyze(nodes, edges, ['AB']);
  assert.equal(result.status, 'solved');
  for (const { removed, order } of result.solutions) {
    assert.equal(removed.length, 2);
    assert.ok(!removed.includes('AB'));
    for (const { id, from, to } of edges) {
      if (!removed.includes(id)) assert.ok(order.indexOf(from) < order.indexOf(to));
    }
  }
});

test('a mandatory cycle cannot be broken', () => {
  assert.equal(analyze(nodes, edges, ['AB', 'BC', 'CA']).status, 'impossible');
});

test('an acyclic graph needs no removals', () => {
  assert.equal(analyze(nodes, edges.filter(({ id }) => id !== 'AB')).status, 'acyclic');
});

test('a four-change minimum exceeds the supported search depth', () => {
  const selfLinks = nodes.slice(0, 4).map(({ id }) => ({ id, from: id, to: id }));
  assert.equal(analyze(nodes, selfLinks).status, 'limit');
});
