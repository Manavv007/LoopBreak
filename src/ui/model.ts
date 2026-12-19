import { compareImpact, explainChanges, type Impact } from './impact.ts';
import type { Link, Result, Snapshot, Solution, Task } from './contracts';

export type EdgeVisualMeta = {
  id: string;
  inCycle: boolean;
  inWitness: boolean;
  isProtected: boolean;
  isProposedRemoval: boolean;
  isSelfLoop: boolean;
  isReciprocal: boolean;
  parallelIndex: number;
  parallelCount: number;
};

export type WitnessStep = {
  edge: Link;
  fromTask: Task;
  toTask: Task;
  isProtected: boolean;
};

export type GraphMetrics = {
  totalTasks: number;
  totalLinks: number;
  retainedLinkCount: number;
  cyclicLinkCount: number;
  loopTaskIds: ReadonlySet<string>;
  loopTaskCount: number;
  readyTaskIds: string[];
  readyTaskCount: number;
};

export type CandidateOption = {
  key: string;
  index: number;
  solution: Solution;
  removedEdges: Link[];
  orderedTasks: Task[];
  afterMetrics: GraphMetrics;
  impact: Impact;
  examples: string[][];
};

export type ResultSummary = {
  headline: string;
  detail: string;
  scopeBadge: string;
  scopeDetail: string;
  tone: 'neutral' | 'brand' | 'warning' | 'danger' | 'success';
};

export type LockDelta = {
  edgeId: string;
  action: 'protected' | 'unprotected';
  previousMinimum: number | null;
  previousStatus: Result['status'];
};

export type ConnectedEdgeDetail = {
  edge: Link;
  otherTask: Task;
  meta: EdgeVisualMeta | undefined;
};

export type NodeInspection = {
  task: Task;
  incoming: ConnectedEdgeDetail[];
  outgoing: ConnectedEdgeDetail[];
};

const KEY_SEPARATOR = '\u0000';

/**
 * Returns a deduplicated, deterministically sorted array of protected edge IDs
 * limited to edges present in the current snapshot.
 */
export function normalizeProtectedIds(edges: readonly Link[], protectedIds: readonly string[]): string[] {
  const validIds = new Set(edges.map((edge) => edge.id));
  const unique = new Set<string>();
  for (const id of protectedIds) {
    if (validIds.has(id)) {
      unique.add(id);
    }
  }
  return [...unique].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

/**
 * Canonical identity for a candidate solution based on its sorted removed edge IDs.
 */
export function getCandidateKey(removedIds: readonly string[]): string {
  return [...removedIds].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)).join(KEY_SEPARATOR);
}

/**
 * Resolves the selected candidate by canonical sorted removed IDs, falling back to the first option.
 */
export function resolveCandidate(
  solutions: readonly Solution[],
  selectedKey: string | null,
): Solution | null {
  if (!solutions.length) return null;
  if (selectedKey !== null) {
    const matched = solutions.find((solution) => getCandidateKey(solution.removed) === selectedKey);
    if (matched) return matched;
  }
  return solutions[0];
}

export function buildTaskMap(nodes: readonly Task[]): Map<string, Task> {
  return new Map(nodes.map((task) => [task.id, task]));
}

export function buildEdgeMap(edges: readonly Link[]): Map<string, Link> {
  return new Map(edges.map((edge) => [edge.id, edge]));
}

export function getTask(nodeMap: ReadonlyMap<string, Task>, id: string): Task {
  return nodeMap.get(id) ?? { id, label: id };
}

/**
 * Formats a concise human-readable dependency statement without raw HTML or truncation.
 */
export function formatRelationshipSentence(link: Link, nodeMap: ReadonlyMap<string, Task>): string {
  const fromTask = getTask(nodeMap, link.from);
  const toTask = getTask(nodeMap, link.to);
  if (link.from === link.to) {
    return `${fromTask.label} (${fromTask.id}) blocks itself`;
  }
  return `${fromTask.label} blocks ${toTask.label}`;
}

export function formatEdgeShortPair(link: Link): string {
  return `${link.from} → ${link.to}`;
}

/**
 * Computes exact mathematical metrics for a graph given its active cyclic edges and removed links.
 */
export function computeGraphMetrics(
  nodes: readonly Task[],
  edges: readonly Link[],
  cyclicIds: readonly string[],
  removedIds: readonly string[] = [],
): GraphMetrics {
  const removedSet = new Set(removedIds);
  const cyclicSet = new Set(cyclicIds);
  const incomingCount = new Map<string, number>(nodes.map((node) => [node.id, 0]));
  const loopTaskIds = new Set<string>();

  let retainedLinkCount = 0;
  for (const edge of edges) {
    if (removedSet.has(edge.id)) continue;
    retainedLinkCount++;
    incomingCount.set(edge.to, (incomingCount.get(edge.to) ?? 0) + 1);
    if (cyclicSet.has(edge.id)) {
      loopTaskIds.add(edge.from);
      loopTaskIds.add(edge.to);
    }
  }

  const readyTaskIds = nodes
    .filter((node) => (incomingCount.get(node.id) ?? 0) === 0)
    .map((node) => node.id);

  return {
    totalTasks: nodes.length,
    totalLinks: edges.length,
    retainedLinkCount,
    cyclicLinkCount: cyclicIds.length,
    loopTaskIds,
    loopTaskCount: loopTaskIds.size,
    readyTaskIds,
    readyTaskCount: readyTaskIds.length,
  };
}

/**
 * Builds an ordered witness cycle chain from the edge IDs returned by the solver.
 */
export function buildWitnessSteps(
  cycleEdgeIds: readonly string[],
  edgeMap: ReadonlyMap<string, Link>,
  nodeMap: ReadonlyMap<string, Task>,
  protectedSet: ReadonlySet<string>,
): WitnessStep[] {
  const steps: WitnessStep[] = [];
  for (const edgeId of cycleEdgeIds) {
    const edge = edgeMap.get(edgeId);
    if (!edge) continue;
    steps.push({
      edge,
      fromTask: getTask(nodeMap, edge.from),
      toTask: getTask(nodeMap, edge.to),
      isProtected: protectedSet.has(edge.id),
    });
  }
  return steps;
}

export function formatWitnessChainText(steps: readonly WitnessStep[]): string {
  if (!steps.length) return '';
  const parts = [steps[0].fromTask.id];
  for (const step of steps) {
    parts.push(step.toTask.id);
  }
  return parts.join(' → ');
}

/**
 * Computes visual classification and parallel/reciprocal lane metadata for every edge.
 * `activeCyclicIds` must reflect the current view (original graph or simulated graph).
 */
export function classifyEdges(
  edges: readonly Link[],
  result: Result,
  activeCyclicIds: readonly string[],
  protectedIds: readonly string[],
  proposedRemovalIds: readonly string[],
): Map<string, EdgeVisualMeta> {
  const cyclicSet = new Set(activeCyclicIds);
  const witnessSet = new Set(result.cycle);
  const protectedSet = new Set(protectedIds);
  const removalSet = new Set(proposedRemovalIds);

  const directedGroups = new Map<string, Link[]>();
  const undirectedGroups = new Map<string, Link[]>();
  for (const edge of edges) {
    if (edge.from === edge.to) continue;
    const dirKey = `${edge.from}${KEY_SEPARATOR}${edge.to}`;
    const dGroup = directedGroups.get(dirKey);
    if (dGroup) {
      dGroup.push(edge);
    } else {
      directedGroups.set(dirKey, [edge]);
    }
    const pairKey =
      edge.from < edge.to
        ? `${edge.from}${KEY_SEPARATOR}${edge.to}`
        : `${edge.to}${KEY_SEPARATOR}${edge.from}`;
    const group = undirectedGroups.get(pairKey);
    if (group) {
      group.push(edge);
    } else {
      undirectedGroups.set(pairKey, [edge]);
    }
  }

  const metaById = new Map<string, EdgeVisualMeta>();
  for (const edge of edges) {
    const isSelfLoop = edge.from === edge.to;
    let parallelIndex = 0;
    let parallelCount = 1;
    let isReciprocal = false;

    if (!isSelfLoop) {
      const dirKey = `${edge.from}${KEY_SEPARATOR}${edge.to}`;
      const dGroup = directedGroups.get(dirKey) ?? [edge];
      const pairKey =
        edge.from < edge.to
          ? `${edge.from}${KEY_SEPARATOR}${edge.to}`
          : `${edge.to}${KEY_SEPARATOR}${edge.from}`;
      const group = undirectedGroups.get(pairKey) ?? [edge];
      parallelCount = dGroup.length;
      parallelIndex = dGroup.findIndex((item) => item.id === edge.id);
      isReciprocal = group.some(
        (item) => item.from === edge.to && item.to === edge.from,
      );
    }

    metaById.set(edge.id, {
      id: edge.id,
      inCycle: cyclicSet.has(edge.id),
      inWitness: witnessSet.has(edge.id),
      isProtected: protectedSet.has(edge.id),
      isProposedRemoval: removalSet.has(edge.id),
      isSelfLoop,
      isReciprocal,
      parallelIndex: Math.max(0, parallelIndex),
      parallelCount,
    });
  }

  return metaById;
}

/**
 * Builds structured candidate options with computed post-relaxation metrics.
 */
export function buildCandidateOptions(
  nodes: readonly Task[],
  edges: readonly Link[],
  solutions: readonly Solution[],
  edgeMap: ReadonlyMap<string, Link>,
  nodeMap: ReadonlyMap<string, Task>,
  computeCyclicIds: (nodes: Task[], edges: Link[], removedIds?: string[]) => string[],
): CandidateOption[] {
  const mutableNodes = [...nodes];
  const mutableEdges = [...edges];
  return solutions.map((solution, index) => {
    const removedEdges = solution.removed
      .map(id => edgeMap.get(id))
      .filter((edge): edge is Link => edge !== undefined);
    const impact = compareImpact(nodes, edges, solution.removed);
    const afterCyclic = computeCyclicIds(mutableNodes, mutableEdges, solution.removed);
    return {
      key: getCandidateKey(solution.removed),
      index,
      solution,
      removedEdges,
      examples: explainChanges(edges, removedEdges).flat(),
      orderedTasks: impact.rounds.flat().map((id) => getTask(nodeMap, id)),
      impact,
      afterMetrics: computeGraphMetrics(nodes, edges, afterCyclic, solution.removed),
    };
  });
}

/**
 * Inspects incoming and outgoing connections for a selected node.
 */
export function inspectNodeConnections(
  nodeId: string,
  edges: readonly Link[],
  nodeMap: ReadonlyMap<string, Task>,
  edgeMetaById: ReadonlyMap<string, EdgeVisualMeta>,
): NodeInspection | null {
  const task = nodeMap.get(nodeId);
  if (!task) return null;

  const incoming: ConnectedEdgeDetail[] = [];
  const outgoing: ConnectedEdgeDetail[] = [];

  for (const edge of edges) {
    const meta = edgeMetaById.get(edge.id);
    if (edge.to === nodeId) {
      incoming.push({
        edge,
        otherTask: getTask(nodeMap, edge.from),
        meta,
      });
    }
    if (edge.from === nodeId) {
      outgoing.push({
        edge,
        otherTask: getTask(nodeMap, edge.to),
        meta,
      });
    }
  }

  return { task, incoming, outgoing };
}

/**
 * Produces deterministic, honest UI summary copy for every solver state and snapshot source.
 */
export function buildResultSummary(
  snapshot: Snapshot,
  result: Result,
  protectedIds: readonly string[],
  edgeMap: ReadonlyMap<string, Link>,
  delta: LockDelta | null,
  originalMetrics?: GraphMetrics,
): ResultSummary {
  const isJira = snapshot.source === 'jira';
  const hasGaps = snapshot.gaps.length > 0;
  const scopeQualifier = isJira || hasGaps ? ' within visible links' : '';
  const scopeBadge = isJira ? 'Visible Blocks links only' : 'Practice example';
  const scopeDetail = isJira
    ? `${snapshot.nodes.length} visible ${snapshot.nodes.length === 1 ? 'issue' : 'issues'}, ${snapshot.edges.length} ${snapshot.edges.length === 1 ? 'link' : 'links'}${snapshot.rootKey ? ` from ${snapshot.rootKey}` : ''}`
    : `${snapshot.nodes.length} tasks, ${snapshot.edges.length} blocking links`;

  if (snapshot.edges.length === 0) {
    return {
      headline: 'No loop found in visible links',
      detail: isJira
        ? 'No standard English “blocks” or “is blocked by” links were found in the visible neighborhood. Use Try example in the header to test the interactive solver.'
        : 'No blocking relationships are defined in this graph.',
      scopeBadge,
      scopeDetail,
      tone: 'neutral',
    };
  }

  let deltaNote = '';
  if (delta) {
    const changedEdge = edgeMap.get(delta.edgeId);
    const pairLabel = changedEdge ? formatEdgeShortPair(changedEdge) : delta.edgeId;
    const verb = delta.action === 'protected' ? 'Protecting' : 'Unlocking';
    if (result.status === 'impossible') {
      deltaNote = `${verb} ${pairLabel} leaves only protected links in the witness cycle.`;
    } else if (result.status === 'solved' && result.solutions.length > 0) {
      const nextMinimum = result.solutions[0].removed.length;
      if (delta.previousMinimum !== null && delta.previousMinimum !== nextMinimum) {
        deltaNote = `${verb} ${pairLabel} changed the minimum from ${delta.previousMinimum} to ${nextMinimum}${scopeQualifier}.`;
      } else {
        deltaNote = `${verb} ${pairLabel} kept the minimum at ${nextMinimum}${scopeQualifier}.`;
      }
    }
  }

  if (result.status === 'acyclic') {
    return {
      headline: 'No loop found in visible links',
      detail: hasGaps
        ? 'No cycle appears in the scanned links, though coverage gaps mean unseen links could exist.'
        : 'Every visible task has a valid ordering without revisiting any dependency.',
      scopeBadge,
      scopeDetail,
      tone: 'success',
    };
  }

  if (result.status === 'impossible') {
    return {
      headline: 'These protected links form a loop',
      detail:
        deltaNote ||
        `All links in the remaining witness cycle are protected (${protectedIds.length} locked). Unlock at least one relationship in the cycle to restore a valid order.`,
      scopeBadge,
      scopeDetail,
      tone: 'danger',
    };
  }

  if (result.status === 'limit') {
    return {
      headline: 'Search limit reached',
      detail:
        'LoopBreak checks up to 3 relaxed links and 4,000 search states. More than 3 changes may be required, so this does not mean the loop is impossible to break—try narrowing the starting scope or locking known constraints.',
      scopeBadge,
      scopeDetail,
      tone: 'warning',
    };
  }

  const minCount = result.solutions[0]?.removed.length ?? 0;
  const countPhrase =
    minCount === 1 ? '1 dependency to revisit' : `${minCount} dependencies to revisit`;
  const loopNote =
    originalMetrics && originalMetrics.cyclicLinkCount > 0
      ? `${originalMetrics.cyclicLinkCount} circular ${originalMetrics.cyclicLinkCount === 1 ? 'link involves' : 'links involve'} ${originalMetrics.loopTaskCount} of ${originalMetrics.totalTasks} tasks${scopeQualifier}.`
      : `Minimum change found${scopeQualifier}.`;

  return {
    headline: countPhrase,
    detail: deltaNote || loopNote,
    scopeBadge,
    scopeDetail,
    tone: 'brand',
  };
}

/**
 * Returns a concise message for the quiet aria-live polite region after user actions.
 */
export function buildLiveAnnouncement(
  summary: ResultSummary,
  isPreviewing: boolean,
  activeOption: CandidateOption | null,
): string {
  if (isPreviewing && activeOption) {
    const relaxed = activeOption.removedEdges.map(formatEdgeShortPair).join(', ');
    return `Simulation preview active. Relaxing ${relaxed}. ${activeOption.afterMetrics.cyclicLinkCount} circular links remaining. ${summary.headline}.`;
  }
  return `${summary.headline}. ${summary.detail}`;
}

/**
 * Orders edges so cyclic, proposed-removal, and protected links appear first in the list.
 */
export function sortEdgesForDisplay(
  edges: readonly Link[],
  metaById: ReadonlyMap<string, EdgeVisualMeta>,
): Link[] {
  return [...edges].sort((a, b) => {
    const ma = metaById.get(a.id);
    const mb = metaById.get(b.id);
    const score = (m?: EdgeVisualMeta) =>
      (m?.isProposedRemoval ? 8 : 0) +
      (m?.inCycle ? 4 : 0) +
      (m?.isProtected ? 2 : 0) +
      (m?.inWitness ? 1 : 0);
    const diff = score(mb) - score(ma);
    if (diff !== 0) return diff;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
}
