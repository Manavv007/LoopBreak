import dagre from '@dagrejs/dagre';
import type { Link, Task } from './contracts';

export const NODE_WIDTH = 176;
export const NODE_HEIGHT = 64;

export type LayoutDirection = 'LR' | 'TB';

export type NodePositionMap = Record<string, { x: number; y: number }>;

export type GraphLayoutBounds = {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
};

export type GraphLayoutResult = {
  positions: NodePositionMap;
  bounds: GraphLayoutBounds;
  hasBackEdge: boolean;
  hasSelfLoop: boolean;
};

/**
 * Computes fixed node top-left coordinates and tight layout bounds once per
 * snapshot revision and layout direction.
 *
 * Self-loops are excluded from Dagre input so rank assignment stays deterministic;
 * original directed edge orientations remain untouched for rendering and solving.
 */
export function computeGraphLayout(
  nodes: readonly Task[],
  edges: readonly Link[],
  rankdir: LayoutDirection,
): GraphLayoutResult {
  if (nodes.length === 0) {
    return {
      positions: {},
      bounds: { minX: 0, minY: 0, maxX: 0, maxY: 0, width: 0, height: 0 },
      hasBackEdge: false,
      hasSelfLoop: false,
    };
  }

  const graph = new dagre.graphlib.Graph({ multigraph: true });
  graph.setGraph({
    rankdir,
    ranker: 'network-simplex',
    nodesep: rankdir === 'LR' ? 38 : 34,
    ranksep: rankdir === 'LR' ? 76 : 56,
    edgesep: 18,
    marginx: 16,
    marginy: 16,
  });
  graph.setDefaultEdgeLabel(() => ({}));

  const nodeIdSet = new Set<string>();
  for (const node of nodes) {
    nodeIdSet.add(node.id);
    graph.setNode(node.id, { width: NODE_WIDTH, height: NODE_HEIGHT });
  }

  let hasSelfLoop = false;
  for (const edge of edges) {
    if (edge.from === edge.to) {
      hasSelfLoop = true;
      continue;
    }
    if (!nodeIdSet.has(edge.from) || !nodeIdSet.has(edge.to)) continue;
    graph.setEdge(edge.from, edge.to, {}, edge.id);
  }

  dagre.layout(graph);

  const positions: NodePositionMap = {};
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  nodes.forEach((node, index) => {
    const laidOut = graph.node(node.id);
    let x: number;
    let y: number;
    if (
      laidOut &&
      Number.isFinite(laidOut.x) &&
      Number.isFinite(laidOut.y)
    ) {
      x = Math.round(laidOut.x - NODE_WIDTH / 2);
      y = Math.round(laidOut.y - NODE_HEIGHT / 2);
    } else {
      const col = index % 3;
      const row = Math.floor(index / 3);
      x = col * (NODE_WIDTH + 44);
      y = row * (NODE_HEIGHT + 44);
    }

    positions[node.id] = { x, y };
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x + NODE_WIDTH > maxX) maxX = x + NODE_WIDTH;
    if (y + NODE_HEIGHT > maxY) maxY = y + NODE_HEIGHT;
  });

  let hasBackEdge = false;
  for (const edge of edges) {
    if (edge.from === edge.to) continue;
    const fromPos = positions[edge.from];
    const toPos = positions[edge.to];
    if (!fromPos || !toPos) continue;
    if (rankdir === 'LR' && fromPos.x >= toPos.x - 16) hasBackEdge = true;
    if (rankdir === 'TB' && fromPos.y >= toPos.y - 16) hasBackEdge = true;
  }

  return {
    positions,
    bounds: {
      minX,
      minY,
      maxX,
      maxY,
      width: Math.max(0, maxX - minX),
      height: Math.max(0, maxY - minY),
    },
    hasBackEdge,
    hasSelfLoop,
  };
}
