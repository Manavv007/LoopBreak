import test from 'node:test';
import assert from 'node:assert/strict';
import { analyze, cyclicEdgeIds } from '../src/core.mjs';
import { sampleNodes as nodes, sampleEdges as edges } from '../src/sample.mjs';

test('both overlapping loops are highlighted while reporting stays outside', () => {
  assert.deepEqual(cyclicEdgeIds(nodes, edges), ['AB','BC','CA','BD','DA']);
  assert.deepEqual(cyclicEdgeIds(nodes, edges, ['CA']), ['AB','BD','DA']);
  assert.deepEqual(cyclicEdgeIds(nodes, edges, ['AB']), []);
});

test('parallel edges, separate loops and a one-way bridge retain distinct identities', () => {
  const links = ['AB','AB','BA','BC','CD','DC','EE'].map(([from,to], i) => ({from,to,id:String(i)}));
  assert.deepEqual(cyclicEdgeIds(nodes, links), ['0','1','2','4','5','6']);
  assert.deepEqual(cyclicEdgeIds(nodes, links, ['0','4']), ['1','2','6']);
});

test('every proposed preview removes all loops and preserves the snapshot', () => {
  const tasks = Object.freeze(nodes.map(n => Object.freeze({...n})));
  const links = Object.freeze(edges.map(e => Object.freeze({...e})));
  const locks = Object.freeze(['AB']);
  const result = analyze(tasks, links, locks);
  assert.equal(result.solutions.length, 3);
  for (const solution of result.solutions) {
    assert.deepEqual(cyclicEdgeIds(tasks, links, solution.removed), []);
    assert.ok(!solution.removed.includes('AB'));
  }
});

test('invalid graph inputs are rejected', () => {
  assert.throws(() => analyze(nodes, [...edges, edges[0]]), /unique/);
  assert.throws(() => analyze(nodes.slice(0,4), edges), /existing nodes/);
  assert.throws(() => cyclicEdgeIds(nodes.slice(0,4), edges), /endpoints/);
});
