import test from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { analyze } from '../src/core.mjs';

function permutations(ids) {
  if (!ids.length) return [''];
  return ids.flatMap(id => permutations(ids.filter(x => x !== id)).map(tail => id + tail));
}

function check(ids, orders, edges, locks) {
  const result = analyze(ids.map(id => ({id,label:id})), edges, locks);
  let min = Infinity;
  for (const order of orders) {
    let cost = 0;
    for (const {from,to,id} of edges) {
      if (order.indexOf(from) >= order.indexOf(to)) cost += locks.includes(id) ? Infinity : 1;
    }
    min = Math.min(min, cost);
  }
  assert.equal(result.status, min === Infinity ? 'impossible' : min > 3 ? 'limit' : min ? 'solved' : 'acyclic');
  assert.equal(result.solutions.length > 0, min <= 3);
  for (const {removed, order} of result.solutions) {
    assert.equal(new Set(removed).size, min);
    assert.equal(removed.length, min);
    assert.ok(orders.includes(order.join('')));
    for (const {from,to,id} of edges) {
      if (removed.includes(id)) assert.ok(!locks.includes(id));
      else assert.ok(order.indexOf(from) < order.indexOf(to));
    }
  }
}

for (const name of ['ABC', 'ABCD']) {
  const ids = [...name];
  const radix = ids.length === 3 ? 3 : 2;
  const orders = permutations(ids);
  const pairs = ids.flatMap(from => ids.map(to => ({from,to,id:from+to})))
    .filter(edge => radix === 3 || edge.from !== edge.to);
  const count = radix ** pairs.length;
  test('compare ' + count + ' graphs on ' + name + ' with ordering oracle', () => {
    for (let mask = 0; mask < count; mask++) {
      let digits = mask;
      const edges = [], locks = [];
      for (const edge of pairs) {
        const state = digits % radix;
        digits = Math.floor(digits / radix);
        if (state) edges.push(edge);
        if (state === 2) locks.push(edge.id);
      }
      check(ids, orders, edges, locks);
    }
  });
}

test('seeded graphs with parallel links and protected edges', () => {
  const ids = [...'ABCDEF'];
  const orders = permutations(ids);
  const node = fc.constantFrom(...ids);
  fc.assert(fc.property(fc.array(fc.record({from:node,to:node,locked:fc.boolean()}), {maxLength:12}), data => {
    const edges = data.map(({from,to},i) => ({from,to,id:String(i)}));
    check(ids, orders, edges, edges.filter((_,i) => data[i].locked).map(e => e.id));
  }), {seed: 170126, numRuns: 200});
});
