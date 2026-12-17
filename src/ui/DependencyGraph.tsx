import { memo, useCallback, useEffect, useId, useMemo, useRef } from 'react';
import {
  Background,
  BaseEdge,
  EdgeLabelRenderer,
  Handle,
  MarkerType,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type AriaLabelConfig,
  type Edge,
  type EdgeProps,
  type Node,
  type NodeProps,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { Lock, Maximize2, Minus, Plus, Repeat, Scissors } from 'lucide-react';
import type { Link, Task } from './contracts';
import { computeNodePositions, NODE_HEIGHT, NODE_WIDTH, type LayoutDirection } from './layout';
import type { EdgeVisualMeta } from './model';

type TaskNodeData = {
  task: Task;
  isRoot: boolean;
  inWitness: boolean;
  inPreviewOrder: boolean;
  orderNumber: number | null;
  rankdir: LayoutDirection;
};

type DependencyEdgeData = {
  link: Link;
  meta: EdgeVisualMeta;
  isPreviewing: boolean;
  isHighlighted: boolean;
  rankdir: LayoutDirection;
  onHighlightEdge: (edgeId: string | null) => void;
};

type TaskFlowNode = Node<TaskNodeData, 'taskNode'>;
type DependencyFlowEdge = Edge<DependencyEdgeData, 'dependencyEdge'>;

const READ_ONLY_ARIA_CONFIG: Partial<AriaLabelConfig> = {
  'node.a11yDescription.default':
    'Press Enter or Space to inspect this task. Use the relationship list for protection controls.',
  'node.a11yDescription.keyboardDisabled':
    'Task node in read-only dependency diagram.',
  'edge.a11yDescription.default':
    'Blocking relationship. Use the relationship list below to protect or unlock this link.',
  'controls.ariaLabel': 'Diagram viewport controls',
  'controls.zoomIn.ariaLabel': 'Zoom in diagram',
  'controls.zoomOut.ariaLabel': 'Zoom out diagram',
  'controls.fitView.ariaLabel': 'Fit diagram to view',
};

const TaskNode = memo(function TaskNode({ data }: NodeProps<TaskFlowNode>) {
  const { task, isRoot, inWitness, inPreviewOrder, orderNumber, rankdir } = data;
  const targetPos = rankdir === 'LR' ? Position.Left : Position.Top;
  const sourcePos = rankdir === 'LR' ? Position.Right : Position.Bottom;

  const classes = [
    'lb-graph-node',
    isRoot ? 'is-root' : '',
    inWitness ? 'is-witness' : '',
    inPreviewOrder ? 'is-ordered' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={classes} title={`${task.id}: ${task.label}`}>
      <Handle
        type="target"
        position={targetPos}
        isConnectable={false}
        className="lb-graph-handle"
      />
      <div className="lb-graph-node-header">
        <span className="lb-graph-node-key">{task.id}</span>
        {isRoot && <span className="lb-badge lb-badge-brand">Current</span>}
        {orderNumber !== null && (
          <span className="lb-badge lb-badge-success">Step {orderNumber}</span>
        )}
        {!orderNumber && inWitness && (
          <span className="lb-badge lb-badge-danger">In loop</span>
        )}
      </div>
      <div className="lb-graph-node-label">{task.label}</div>
      <Handle
        type="source"
        position={sourcePos}
        isConnectable={false}
        className="lb-graph-handle"
      />
    </div>
  );
});

function computeEdgeGeometry(
  sourceX: number,
  sourceY: number,
  targetX: number,
  targetY: number,
  rankdir: LayoutDirection,
  meta: EdgeVisualMeta,
): { path: string; labelX: number; labelY: number } {
  if (meta.isSelfLoop) {
    const nodeCenterX = (sourceX + targetX) / 2;
    const topY = Math.min(sourceY, targetY) - NODE_HEIGHT / 2;
    const startX = nodeCenterX - 24;
    const endX = nodeCenterX + 24;
    const apexY = topY - 46;
    const path = `M ${startX} ${topY} C ${startX - 22} ${apexY}, ${endX + 22} ${apexY}, ${endX} ${topY}`;
    return { path, labelX: nodeCenterX, labelY: apexY + 12 };
  }

  const laneOffset =
    meta.parallelCount > 1
      ? (meta.parallelIndex - (meta.parallelCount - 1) / 2) * 34
      : 0;

  const isBackwardLR = rankdir === 'LR' && sourceX >= targetX - 18;
  const isBackwardTB = rankdir === 'TB' && sourceY >= targetY - 18;

  if (isBackwardLR) {
    const drop = 66 + Math.abs(laneOffset) + (meta.parallelIndex % 2) * 18;
    const arcY = Math.max(sourceY, targetY) + drop;
    const c1x = sourceX + 42;
    const c2x = targetX - 42;
    const path = `M ${sourceX} ${sourceY} C ${c1x} ${arcY}, ${c2x} ${arcY}, ${targetX} ${targetY}`;
    const labelX = (sourceX + targetX) / 2;
    const labelY =
      0.125 * sourceY + 0.375 * arcY + 0.375 * arcY + 0.125 * targetY;
    return { path, labelX, labelY };
  }

  if (isBackwardTB) {
    const sideShift = 112 + Math.abs(laneOffset) + (meta.parallelIndex % 2) * 20;
    const arcX = Math.max(sourceX, targetX) + sideShift;
    const c1y = sourceY + 34;
    const c2y = targetY - 34;
    const path = `M ${sourceX} ${sourceY} C ${arcX} ${c1y}, ${arcX} ${c2y}, ${targetX} ${targetY}`;
    const labelX =
      0.125 * sourceX + 0.375 * arcX + 0.375 * arcX + 0.125 * targetX;
    const labelY = (sourceY + targetY) / 2;
    return { path, labelX, labelY };
  }

  const dx = targetX - sourceX;
  const dy = targetY - sourceY;
  const length = Math.hypot(dx, dy) || 1;
  const nx = -dy / length;
  const ny = dx / length;

  const midX = (sourceX + targetX) / 2 + nx * laneOffset;
  const midY = (sourceY + targetY) / 2 + ny * laneOffset;

  if (Math.abs(laneOffset) > 1) {
    const path = `M ${sourceX} ${sourceY} Q ${midX} ${midY} ${targetX} ${targetY}`;
    const labelX = 0.25 * sourceX + 0.5 * midX + 0.25 * targetX;
    const labelY = 0.25 * sourceY + 0.5 * midY + 0.25 * targetY;
    return { path, labelX, labelY };
  }

  const curveTension = rankdir === 'LR' ? Math.max(28, Math.abs(dx) * 0.35) : Math.max(28, Math.abs(dy) * 0.35);
  const c1x = rankdir === 'LR' ? sourceX + curveTension : sourceX;
  const c1y = rankdir === 'LR' ? sourceY : sourceY + curveTension;
  const c2x = rankdir === 'LR' ? targetX - curveTension : targetX;
  const c2y = rankdir === 'LR' ? targetY : targetY - curveTension;
  const path = `M ${sourceX} ${sourceY} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${targetX} ${targetY}`;
  const labelX = 0.125 * sourceX + 0.375 * c1x + 0.375 * c2x + 0.125 * targetX;
  const labelY = 0.125 * sourceY + 0.375 * c1y + 0.375 * c2y + 0.125 * targetY;
  return { path, labelX, labelY };
}

const DependencyEdge = memo(function DependencyEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  markerEnd,
  data,
}: EdgeProps<DependencyFlowEdge>) {
  if (!data) return null;
  const { link, meta, isPreviewing, isHighlighted, rankdir, onHighlightEdge } = data;

  const { path, labelX, labelY } = computeEdgeGeometry(
    sourceX,
    sourceY,
    targetX,
    targetY,
    rankdir,
    meta,
  );

  const showWitnessStyle = meta.inWitness && !(isPreviewing && meta.isProposedRemoval);
  const stateClass = meta.isProposedRemoval
    ? 'is-proposed'
    : meta.isProtected
      ? 'is-protected'
      : showWitnessStyle
        ? 'is-witness'
        : 'is-default';

  const strokeColor = meta.isProposedRemoval
    ? 'var(--lb-warning-stroke)'
    : meta.isProtected
      ? 'var(--lb-protected-stroke)'
      : showWitnessStyle
        ? 'var(--lb-danger-stroke)'
        : 'var(--lb-edge-stroke)';

  return (
    <>
      <BaseEdge
        id={id}
        path={path}
        markerEnd={markerEnd}
        interactionWidth={22}
        className={`lb-graph-edge ${stateClass} ${isHighlighted ? 'is-highlighted' : ''}`}
        style={{
          stroke: strokeColor,
          strokeWidth: isHighlighted ? 3 : meta.isProposedRemoval || showWitnessStyle || meta.isProtected ? 2.25 : 1.6,
          strokeDasharray: meta.isProposedRemoval ? '6 4' : undefined,
          opacity: isPreviewing && meta.isProposedRemoval ? 0.72 : 1,
        }}
      />
      <EdgeLabelRenderer>
        <div
          className={`lb-edge-pill nodrag nopan ${stateClass} ${isHighlighted ? 'is-highlighted' : ''}`}
          style={{
            transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
          }}
          onMouseEnter={() => onHighlightEdge(link.id)}
          onMouseLeave={() => onHighlightEdge(null)}
        >
          {meta.isProtected && <Lock size={11} strokeWidth={2.2} aria-hidden="true" />}
          {meta.isProposedRemoval && <Scissors size={11} strokeWidth={2.2} aria-hidden="true" />}
          {!meta.isProtected && !meta.isProposedRemoval && showWitnessStyle && (
            <Repeat size={11} strokeWidth={2.2} aria-hidden="true" />
          )}
          <span className="lb-edge-pill-text">
            {meta.isSelfLoop ? `${link.from} ↺ ${link.to}` : `${link.from} → ${link.to}`}
          </span>
          {meta.isProposedRemoval && (
            <span className="lb-edge-pill-cue">Would relax</span>
          )}
        </div>
      </EdgeLabelRenderer>
    </>
  );
});

const NODE_TYPES = { taskNode: TaskNode };
const EDGE_TYPES = { dependencyEdge: DependencyEdge };

type InnerGraphProps = {
  nodes: readonly Task[];
  edges: readonly Link[];
  rootKey: string | null;
  edgeMetaById: ReadonlyMap<string, EdgeVisualMeta>;
  witnessNodeIds: ReadonlySet<string>;
  previewOrder: readonly string[] | null;
  isPreviewing: boolean;
  layoutDirection: LayoutDirection;
  layoutKey: string;
  highlightedEdgeId: string | null;
  colorMode: 'light' | 'dark';
  onHighlightEdge: (edgeId: string | null) => void;
};

function InnerDependencyGraph({
  nodes,
  edges,
  rootKey,
  edgeMetaById,
  witnessNodeIds,
  previewOrder,
  isPreviewing,
  layoutDirection,
  layoutKey,
  highlightedEdgeId,
  colorMode,
  onHighlightEdge,
}: InnerGraphProps) {
  const { fitView, zoomIn, zoomOut } = useReactFlow();
  const headingId = useId();
  const lastFittedKeyRef = useRef<string>('');

  const positions = useMemo(
    () => computeNodePositions(nodes, edges, layoutDirection),
    // Layout runs once per snapshot revision & meaningful width-bucket change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [layoutKey],
  );

  const previewOrderIndex = useMemo(() => {
    if (!isPreviewing || !previewOrder) return new Map<string, number>();
    return new Map(previewOrder.map((id, idx) => [id, idx + 1]));
  }, [isPreviewing, previewOrder]);

  const flowNodes = useMemo<TaskFlowNode[]>(() => {
    return nodes.map((task) => {
      const pos = positions[task.id] ?? { x: 0, y: 0 };
      const orderNumber = previewOrderIndex.get(task.id) ?? null;
      return {
        id: task.id,
        type: 'taskNode',
        position: pos,
        width: NODE_WIDTH,
        height: NODE_HEIGHT,
        draggable: false,
        connectable: false,
        data: {
          task,
          isRoot: rootKey === task.id,
          inWitness: !isPreviewing && witnessNodeIds.has(task.id),
          inPreviewOrder: isPreviewing && orderNumber !== null,
          orderNumber,
          rankdir: layoutDirection,
        },
      };
    });
  }, [nodes, positions, previewOrderIndex, rootKey, isPreviewing, witnessNodeIds, layoutDirection]);

  const flowEdges = useMemo<DependencyFlowEdge[]>(() => {
    return edges.map((link) => {
      const meta: EdgeVisualMeta = edgeMetaById.get(link.id) ?? {
        id: link.id,
        inWitness: false,
        isProtected: false,
        isProposedRemoval: false,
        isSelfLoop: link.from === link.to,
        isReciprocal: false,
        parallelIndex: 0,
        parallelCount: 1,
      };

      const showWitness = meta.inWitness && !(isPreviewing && meta.isProposedRemoval);
      const markerColor = meta.isProposedRemoval
        ? '#b45309'
        : meta.isProtected
          ? '#475569'
          : showWitness
            ? '#dc2626'
            : '#64748b';

      return {
        id: link.id,
        source: link.from,
        target: link.to,
        type: 'dependencyEdge',
        zIndex: meta.isProposedRemoval || showWitness || highlightedEdgeId === link.id ? 10 : 1,
        markerEnd: {
          type: MarkerType.ArrowClosed,
          width: 16,
          height: 16,
          color: markerColor,
        },
        data: {
          link,
          meta,
          isPreviewing,
          isHighlighted: highlightedEdgeId === link.id,
          rankdir: layoutDirection,
          onHighlightEdge,
        },
      };
    });
  }, [edges, edgeMetaById, isPreviewing, highlightedEdgeId, layoutDirection, onHighlightEdge]);

  useEffect(() => {
    if (lastFittedKeyRef.current === layoutKey) return;
    lastFittedKeyRef.current = layoutKey;
    const raf = requestAnimationFrame(() => {
      void fitView({ padding: 0.16, duration: 0 });
    });
    return () => cancelAnimationFrame(raf);
  }, [layoutKey, fitView]);

  const handleFit = useCallback(() => {
    void fitView({ padding: 0.16, duration: 150 });
  }, [fitView]);

  const handleZoomIn = useCallback(() => {
    void zoomIn({ duration: 120 });
  }, [zoomIn]);

  const handleZoomOut = useCallback(() => {
    void zoomOut({ duration: 120 });
  }, [zoomOut]);

  return (
    <section className="lb-graph-card" aria-labelledby={headingId}>
      <div className="lb-graph-toolbar">
        <div className="lb-graph-title-group">
          <h2 id={headingId} className="lb-section-heading">
            Dependency map
          </h2>
          <div className="lb-legend" aria-label="Diagram key">
            {rootKey && (
              <span className="lb-legend-item">
                <span className="lb-legend-swatch is-brand" aria-hidden="true" />
                Current
              </span>
            )}
            <span className="lb-legend-item">
              <span className="lb-legend-swatch is-danger" aria-hidden="true" />
              In loop
            </span>
            <span className="lb-legend-item">
              <span className="lb-legend-swatch is-protected" aria-hidden="true" />
              Protected
            </span>
            <span className="lb-legend-item">
              <span className="lb-legend-swatch is-warning-dashed" aria-hidden="true" />
              Would relax
            </span>
          </div>
        </div>
        <div className="lb-graph-actions" role="group" aria-label="Diagram zoom controls">
          <button
            type="button"
            className="lb-icon-btn"
            onClick={handleZoomOut}
            aria-label="Zoom out diagram"
            title="Zoom out"
          >
            <Minus size={14} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="lb-icon-btn"
            onClick={handleZoomIn}
            aria-label="Zoom in diagram"
            title="Zoom in"
          >
            <Plus size={14} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="lb-btn lb-btn-subtle lb-btn-sm"
            onClick={handleFit}
            aria-label="Fit diagram to view"
          >
            <Maximize2 size={13} aria-hidden="true" />
            <span>Fit</span>
          </button>
        </div>
      </div>

      <div className="lb-graph-canvas">
        <ReactFlow
          nodes={flowNodes}
          edges={flowEdges}
          nodeTypes={NODE_TYPES}
          edgeTypes={EDGE_TYPES}
          colorMode={colorMode}
          nodesDraggable={false}
          nodesConnectable={false}
          edgesReconnectable={false}
          elementsSelectable={true}
          deleteKeyCode={null}
          zoomOnScroll={false}
          panOnScroll={false}
          minZoom={0.35}
          maxZoom={1.75}
          fitView
          fitViewOptions={{ padding: 0.16 }}
          ariaLabelConfig={READ_ONLY_ARIA_CONFIG}
          onEdgeMouseEnter={(_, edge) => onHighlightEdge(edge.id)}
          onEdgeMouseLeave={() => onHighlightEdge(null)}
        >
          <Background gap={18} size={1} />
        </ReactFlow>
      </div>
    </section>
  );
}

export type DependencyGraphProps = InnerGraphProps;

export function DependencyGraph(props: DependencyGraphProps) {
  return (
    <ReactFlowProvider>
      <InnerDependencyGraph {...props} />
    </ReactFlowProvider>
  );
}
