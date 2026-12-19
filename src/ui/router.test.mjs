import test from 'node:test';
import assert from 'node:assert/strict';
import { sampleEdges, sampleNodes } from '../sample.mjs';
import { computeGraphLayout, NODE_HEIGHT, NODE_WIDTH } from './layout.ts';
import { findUnrelatedNodeIntersections, routeGraphEdges } from './router.ts';

function toRects(nodes, positions) {
  return nodes.map((node) => ({
    id: node.id,
    x: positions[node.id].x,
    y: positions[node.id].y,
    width: NODE_WIDTH,
    height: NODE_HEIGHT,
  }));
}

test('practice graph routes every edge around unrelated nodes in both TB and LR', () => {
  for (const dir of ['TB', 'LR']) {
    const layout = computeGraphLayout(sampleNodes, sampleEdges, dir);
    const rects = toRects(sampleNodes, layout.positions);
    const routed = routeGraphEdges(rects, sampleEdges, dir);
    assert.equal(routed.size, sampleEdges.length);

    const hits = findUnrelatedNodeIntersections(rects, routed.values(), 1);
    assert.deepEqual(hits, [], `Expected 0 node intersections in ${dir}, got ${JSON.stringify(hits)}`);

    // Specifically verify C -> A avoids node D (Integration test plan)
    const ca = routed.get('CA');
    assert.ok(ca);
    assert.ok(ca.path.startsWith('M '));
  }
});

test('parallel, reciprocal, and self-loop edges route cleanly without node hits', () => {
  const nodes = [
    { id: 'T1', label: 'API Gateway' },
    { id: 'T2', label: 'Billing webhook' },
    { id: 'T3', label: 'Audit log' },
  ];
  const edges = [
    { id: 'p1', from: 'T1', to: 'T2' },
    { id: 'p2', from: 'T1', to: 'T2' },
    { id: 'r1', from: 'T2', to: 'T1' },
    { id: 'f1', from: 'T2', to: 'T3' },
    { id: 'b1', from: 'T3', to: 'T1' },
    { id: 's1', from: 'T1', to: 'T1' },
  ];
  for (const dir of ['TB', 'LR']) {
    const layout = computeGraphLayout(nodes, edges, dir);
    const rects = toRects(nodes, layout.positions);
    const routed = routeGraphEdges(rects, edges, dir);
    assert.equal(routed.size, edges.length);
    assert.deepEqual(findUnrelatedNodeIntersections(rects, routed.values(), 1), []);
    assert.equal(routed.get('s1')?.isSelfLoop, true);
  }
});

test('dense 20-task ring with cross-links avoids all unrelated node rectangles', () => {
  const nodes = Array.from({ length: 20 }, (_, i) => ({
    id: `LB-${i + 1}`,
    label: `Task ${i + 1} with realistic Jira summary text`,
  }));
  const edges = nodes.map((n, i) => ({
    id: `ring-${i}`,
    from: n.id,
    to: nodes[(i + 1) % nodes.length].id,
  }));
  edges.push(
    { id: 'cross-1', from: 'LB-3', to: 'LB-12' },
    { id: 'cross-2', from: 'LB-15', to: 'LB-4' },
    { id: 'cross-3', from: 'LB-18', to: 'LB-1' },
  );

  for (const dir of ['TB', 'LR']) {
    const layout = computeGraphLayout(nodes, edges, dir);
    const rects = toRects(nodes, layout.positions);
    const routed = routeGraphEdges(rects, edges, dir);
    assert.equal(routed.size, edges.length);
    const hits = findUnrelatedNodeIntersections(rects, routed.values(), 1);
    assert.deepEqual(hits, [], `Dense 20-node ${dir} hits: ${JSON.stringify(hits)}`);
  }
});

test('single-task graph produces empty routes cleanly', () => {
  const nodes = [{ id: 'SOLO-1', label: 'Standalone task' }];
  const layout = computeGraphLayout(nodes, [], 'TB');
  const rects = toRects(nodes, layout.positions);
  const routed = routeGraphEdges(rects, [], 'TB');
  assert.equal(routed.size, 0);
});
