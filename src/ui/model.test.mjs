import test from 'node:test';
import assert from 'node:assert/strict';
import { analyze, cyclicEdgeIds } from '../core.mjs';
import { sampleEdges, sampleNodes } from '../sample.mjs';
import {
  buildCandidateOptions,
  buildResultSummary,
  buildTaskMap,
  buildEdgeMap,
  buildWitnessSteps,
  classifyEdges,
  computeGraphMetrics,
  formatRelationshipSentence,
  formatWitnessChainText,
  getCandidateKey,
  inspectNodeConnections,
  normalizeProtectedIds,
  resolveCandidate,
  sortEdgesForDisplay,
} from './model.ts';

function makePracticeSnapshot(overrides = {}) {
  return {
    source: 'practice',
    rootKey: 'A',
    revision: 1,
    nodes: sampleNodes,
    edges: sampleEdges,
    gaps: [],
    ...overrides,
  };
}

test('practice flow: no locks -> lock AB -> lock BC & CA produces expected copy and states', () => {
  const snapshot = makePracticeSnapshot();
  const nodeMap = buildTaskMap(snapshot.nodes);
  const edgeMap = buildEdgeMap(snapshot.edges);

  // 1. No locks
  const initialResult = analyze(snapshot.nodes, snapshot.edges, []);
  const initialCyclic = cyclicEdgeIds(snapshot.nodes, snapshot.edges, []);
  const originalMetrics = computeGraphMetrics(snapshot.nodes, snapshot.edges, initialCyclic, []);
  assert.equal(originalMetrics.cyclicLinkCount, 5);
  assert.equal(originalMetrics.loopTaskCount, 4);
  assert.equal(originalMetrics.readyTaskCount, 0);

  assert.equal(initialResult.status, 'solved');
  assert.deepEqual(initialResult.solutions[0].removed, ['AB']);
  const initialSummary = buildResultSummary(
    snapshot,
    initialResult,
    [],
    edgeMap,
    null,
    originalMetrics,
  );
  assert.equal(initialSummary.headline, '1 dependency to revisit');
  assert.match(initialSummary.detail, /5 circular links involve 4 of 5 tasks/);
  assert.equal(initialSummary.tone, 'brand');

  // Simulation removes all cyclic links and unblocks B
  const options = buildCandidateOptions(
    snapshot.nodes,
    snapshot.edges,
    initialResult.solutions,
    edgeMap,
    nodeMap,
    cyclicEdgeIds,
  );
  assert.equal(options[0].afterMetrics.cyclicLinkCount, 0);
  assert.equal(options[0].afterMetrics.loopTaskCount, 0);
  assert.deepEqual(options[0].afterMetrics.readyTaskIds, ['B']);

  // 2. Lock AB
  const lockedAb = normalizeProtectedIds(snapshot.edges, ['AB', 'AB', 'NON_EXISTENT']);
  assert.deepEqual(lockedAb, ['AB']);
  const twoChangeResult = analyze(snapshot.nodes, snapshot.edges, lockedAb);
  assert.equal(twoChangeResult.status, 'solved');
  assert.equal(twoChangeResult.solutions[0].removed.length, 2);
  const twoSummary = buildResultSummary(snapshot, twoChangeResult, lockedAb, edgeMap, {
    edgeId: 'AB',
    action: 'protected',
    previousMinimum: 1,
    previousStatus: 'solved',
  });
  assert.equal(twoSummary.headline, '2 dependencies to revisit');
  assert.match(twoSummary.detail, /Protecting A → B changed the minimum from 1 to 2/);

  // 3. Lock AB, BC, CA -> impossible
  const lockedTriangle = normalizeProtectedIds(snapshot.edges, ['AB', 'BC', 'CA']);
  const impossibleResult = analyze(snapshot.nodes, snapshot.edges, lockedTriangle);
  assert.equal(impossibleResult.status, 'impossible');
  const impossibleSummary = buildResultSummary(
    snapshot,
    impossibleResult,
    lockedTriangle,
    edgeMap,
    {
      edgeId: 'CA',
      action: 'protected',
      previousMinimum: 2,
      previousStatus: 'solved',
    },
  );
  assert.equal(impossibleSummary.headline, 'These protected links form a loop');
  assert.equal(impossibleSummary.tone, 'danger');

  const witnessSteps = buildWitnessSteps(
    impossibleResult.cycle,
    edgeMap,
    nodeMap,
    new Set(lockedTriangle),
  );
  assert.equal(witnessSteps.length, 3);
  assert.equal(formatWitnessChainText(witnessSteps), 'A → B → C → A');
  assert.ok(witnessSteps.every((step) => step.isProtected));
});

test('candidate identity uses sorted removed edge IDs and never retains stale index', () => {
  const result = analyze(sampleNodes, sampleEdges, ['AB']);
  const edgeMap = buildEdgeMap(sampleEdges);
  const nodeMap = buildTaskMap(sampleNodes);
  const options = buildCandidateOptions(
    sampleNodes,
    sampleEdges,
    result.solutions,
    edgeMap,
    nodeMap,
    cyclicEdgeIds,
  );

  assert.ok(options.length >= 2);
  const secondKey = getCandidateKey([...options[1].solution.removed].reverse());
  const resolved = resolveCandidate(result.solutions, secondKey);
  assert.deepEqual(resolved, options[1].solution);

  const fallback = resolveCandidate(result.solutions, 'STALE_ID');
  assert.deepEqual(fallback, result.solutions[0]);
});

test('classifyEdges uses activeCyclicIds across original and simulated states', () => {
  const nodes = [
    { id: 'T1', label: 'Task 1' },
    { id: 'T2', label: 'Task 2' },
  ];
  const edges = [
    { id: 'e1', from: 'T1', to: 'T2' },
    { id: 'e1b', from: 'T1', to: 'T2' },
    { id: 'e2', from: 'T2', to: 'T1' },
    { id: 'e3', from: 'T1', to: 'T1' },
  ];
  const result = analyze(nodes, edges, ['e1']);
  const activeOriginal = cyclicEdgeIds(nodes, edges, []);
  const metaOriginal = classifyEdges(edges, result, activeOriginal, ['e1'], ['e2']);

  assert.equal(metaOriginal.get('e1')?.isReciprocal, true);
  assert.equal(metaOriginal.get('e1')?.parallelCount, 2);
  assert.equal(metaOriginal.get('e1b')?.parallelIndex, 1);
  assert.equal(metaOriginal.get('e1')?.isProtected, true);
  assert.equal(metaOriginal.get('e1')?.inCycle, true);
  assert.equal(metaOriginal.get('e2')?.isProposedRemoval, true);
  assert.equal(metaOriginal.get('e3')?.isSelfLoop, true);

  // Removing e2 and e3 resolves all cycles
  const activeAfter = cyclicEdgeIds(nodes, edges, ['e2', 'e3']);
  const metaAfter = classifyEdges(edges, result, activeAfter, ['e1'], ['e2', 'e3']);
  assert.equal(metaAfter.get('e1')?.inCycle, false);

  const nodeMap = buildTaskMap(nodes);
  assert.equal(formatRelationshipSentence(edges[3], nodeMap), 'Task 1 (T1) blocks itself');
  assert.equal(formatRelationshipSentence(edges[0], nodeMap), 'Task 1 blocks Task 2');

  const inspection = inspectNodeConnections('T1', edges, nodeMap, metaOriginal);
  assert.equal(inspection?.incoming.length, 2);
  assert.equal(inspection?.outgoing.length, 3);
});

test('acyclic, limit, zero-links, and jira gap states produce accurate scoped copy', () => {
  const edgeMap = buildEdgeMap(sampleEdges);

  const acyclicEdges = sampleEdges.filter((e) => e.id !== 'AB');
  const acyclicSnapshot = makePracticeSnapshot({
    source: 'jira',
    rootKey: 'PROJ-1',
    edges: acyclicEdges,
    gaps: ['One or more linked issues could not be read.'],
  });
  const acyclicResult = analyze(acyclicSnapshot.nodes, acyclicSnapshot.edges);
  assert.equal(acyclicResult.status, 'acyclic');
  const acyclicSummary = buildResultSummary(acyclicSnapshot, acyclicResult, [], edgeMap, null);
  assert.equal(acyclicSummary.headline, 'No loop found in visible links');
  assert.equal(acyclicSummary.scopeBadge, 'Visible Blocks links only');
  assert.match(acyclicSummary.detail, /coverage gaps/);

  const selfLinks = sampleNodes.slice(0, 4).map(({ id }) => ({ id, from: id, to: id }));
  const limitSnapshot = makePracticeSnapshot({ edges: selfLinks });
  const limitResult = analyze(limitSnapshot.nodes, limitSnapshot.edges);
  assert.equal(limitResult.status, 'limit');
  const limitSummary = buildResultSummary(
    limitSnapshot,
    limitResult,
    [],
    buildEdgeMap(selfLinks),
    null,
  );
  assert.equal(limitSummary.headline, 'Search limit reached');

  const emptySnapshot = makePracticeSnapshot({ source: 'jira', rootKey: 'PROJ-9', edges: [] });
  const emptyResult = analyze(emptySnapshot.nodes, emptySnapshot.edges);
  const emptySummary = buildResultSummary(emptySnapshot, emptyResult, [], new Map(), null);
  assert.equal(emptySummary.headline, 'No loop found in visible links');
  assert.match(emptySummary.detail, /Try example/);

  const meta = classifyEdges(
    sampleEdges,
    analyze(sampleNodes, sampleEdges),
    cyclicEdgeIds(sampleNodes, sampleEdges),
    ['CE'],
    ['AB'],
  );
  const sorted = sortEdgesForDisplay(sampleEdges, meta);
  assert.equal(sorted[0].id, 'AB');
});
