import dagre from '@dagrejs/dagre';
import type { Link, Task } from './contracts';

export const NODE_WIDTH = 196;
export const NODE_HEIGHT = 68;

export type LayoutDirection = 'LR' | 'TB';

export type NodePositionMap = Record<string, { x: number; y: number }>;

/**
 * Computes fixed node top-left coordinates once for a snapshot and layout direction.
 * Self-loops are excluded from Dagre input so rank assignment stays deterministic;
 * original directed edge orientations remain untouched for rendering and solving.
 */
export function computeNodePositions(
  nodes: readonly Task[],
  edges: readonly Link[],
  rankdir: LayoutDirection,
): NodePositionMap {
  if (nodes.length === 0) return {};

  const graph = new dagre.graphlib.Graph({ multigraph: true });
  graph.setGraph({
    rankdir,
    nodesep: rankdir === 'LR' ? 46 : 40,
    ranksep: rankdir === 'LR' ? 118 : 86,
    edgesep: 24,
    marginx: 28,
    marginy: 28,
  });
  graph.setDefaultEdgeLabel(() => ({}));

  const nodeIdSet = new Set<string>();
  for (const node of nodes) {
    nodeIdSet.add(node.id);
    graph.setNode(node.id, { width: NODE_WIDTH, height: NODE_HEIGHT });
  }

  for (const edge of edges) {
    if (edge.from === edge.to) continue;
    if (!nodeIdSet.has(edge.from) || !nodeIdSet.has(edge.to)) continue;
    graph.setEdge(edge.from, edge.to, {}, edge.id);
  }

  dagre.layout(graph);

  const positions: NodePositionMap = {};
  nodes.forEach((node, index) => {
    const laidOut = graph.node(node.id);
    if (
      laidOut &&
      Number.isFinite(laidOut.x) &&
      Number.isFinite(laidOut.y)
    ) {
      positions[node.id] = {
        x: Math.round(laidOut.x - NODE_WIDTH / 2),
        y: Math.round(laidOut.y - NODE_HEIGHT / 2),
      };
    } else {
      const col = index % 3;
      const row = Math.floor(index / 3);
      positions[node.id] = {
        x: col * (NODE_WIDTH + 48),
        y: row * (NODE_HEIGHT + 48),
      };
    }
  });

  return positions;
}
