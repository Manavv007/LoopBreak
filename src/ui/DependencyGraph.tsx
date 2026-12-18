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
import {
  ArrowLeft,
  ArrowRight,
  Expand,
  Lock,
  Maximize2,
  Minimize2,
  Minus,
  Plus,
  Scissors,
  X,
} from 'lucide-react';
import type { Link, Task } from './contracts';
import {
  computeGraphLayout,
  NODE_HEIGHT,
  NODE_WIDTH,
  type GraphLayoutBounds,
  type LayoutDirection,
} from './layout';
import type { EdgeVisualMeta, NodeInspection } from './model';

type TaskNodeData = {
  task: Task;
  isRoot: boolean;
  inCycle: boolean;
  isReadyInPreview: boolean;
  orderNumber: number | null;
  isSelected: boolean;
  isConnectedToSelected: boolean;
  isDimmed: boolean;
  rankdir: LayoutDirection;
};

type DependencyEdgeData = {
  link: Link;
  meta: EdgeVisualMeta;
  backLaneIndex: number;
  isPreviewing: boolean;
  isHighlighted: boolean;
  isDimmed: boolean;
  rankdir: LayoutDirection;
  bounds: GraphLayoutBounds;
  onHighlightEdge: (edgeId: string | null) => void;
};

type TaskFlowNode = Node<TaskNodeData, 'taskNode'>;
type DependencyFlowEdge = Edge<DependencyEdgeData, 'dependencyEdge'>;

const READ_ONLY_ARIA_CONFIG: Partial<AriaLabelConfig> = {
  'node.a11yDescription.default':
    'Press Enter or Space to inspect incoming and outgoing dependencies for this task.',
  'node.a11yDescription.keyboardDisabled':
    'Task node in read-only dependency diagram.',
  'edge.a11yDescription.default':
    'Blocking relationship. Use the relationships list to protect or unlock this link.',
  'controls.ariaLabel': 'Diagram viewport controls',
  'controls.zoomIn.ariaLabel': 'Zoom in diagram',
  'controls.zoomOut.ariaLabel': 'Zoom out diagram',
  'controls.fitView.ariaLabel': 'Fit diagram to view',
};

const TaskNode = memo(function TaskNode({ data }: NodeProps<TaskFlowNode>) {
  const {
    task,
    isRoot,
    inCycle,
    isReadyInPreview,
    orderNumber,
    isSelected,
    isConnectedToSelected,
    isDimmed,
    rankdir,
  } = data;
  const targetPos = rankdir === 'LR' ? Position.Left : Position.Top;
  const sourcePos = rankdir === 'LR' ? Position.Right : Position.Bottom;

  const classes = [
    'lb-graph-node',
    isRoot ? 'is-root' : '',
    inCycle ? 'is-cycle' : '',
    orderNumber !== null ? 'is-ordered' : '',
    isReadyInPreview ? 'is-ready' : '',
    isSelected ? 'is-selected' : '',
    isConnectedToSelected ? 'is-connected' : '',
    isDimmed ? 'is-dimmed' : '',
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
        <span className="lb-graph-node-badges">
          {isRoot && <span className="lb-badge lb-badge-brand">Current</span>}
          {isReadyInPreview ? (
            <span className="lb-badge lb-badge-success">Ready · #{orderNumber}</span>
          ) : (
            orderNumber !== null && (
              <span className="lb-badge lb-badge-neutral">#{orderNumber}</span>
            )
          )}
        </span>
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
  backLaneIndex: number,
  bounds: GraphLayoutBounds,
): { path: string; labelX: number; labelY: number } {
  if (meta.isSelfLoop) {
    const nodeCenterX = (sourceX + targetX) / 2;
    const nodeCenterY = (sourceY + targetY) / 2;
    if (rankdir === 'TB') {
      const leftX = nodeCenterX - NODE_WIDTH / 2;
      const startY = nodeCenterY - 12;
      const endY = nodeCenterY + 12;
      const apexX = leftX - 48;
      const path = `M ${leftX} ${startY} C ${apexX} ${startY - 16}, ${apexX} ${endY + 16}, ${leftX} ${endY}`;
      const labelX = 0.25 * leftX + 0.75 * apexX;
      return { path, labelX, labelY: nodeCenterY };
    }
    const topY = Math.min(sourceY, targetY) - NODE_HEIGHT / 2;
    const startX = nodeCenterX - 20;
    const endX = nodeCenterX + 20;
    const apexY = topY - 40;
    const path = `M ${startX} ${topY} C ${startX - 18} ${apexY}, ${endX + 18} ${apexY}, ${endX} ${topY}`;
    const labelY = 0.25 * topY + 0.75 * apexY;
    return { path, labelX: nodeCenterX, labelY };
  }

  const laneStep = rankdir === 'TB' ? 84 : 46;
  const laneOffset =
    meta.parallelCount > 1
      ? (meta.parallelIndex - (meta.parallelCount - 1) / 2) * laneStep
      : 0;

  const isBackwardLR = rankdir === 'LR' && sourceX >= targetX - 16;
  const isBackwardTB = rankdir === 'TB' && sourceY >= targetY - 16;

  if (isBackwardLR) {
    const baseArcY = Math.max(bounds.maxY + 34, Math.max(sourceY, targetY) + 54);
    const arcY = baseArcY + backLaneIndex * 34;
    const c1x = sourceX + 36;
    const c2x = targetX - 36;
    const path = `M ${sourceX} ${sourceY} C ${c1x} ${arcY}, ${c2x} ${arcY}, ${targetX} ${targetY}`;
    const labelX = (sourceX + targetX) / 2;
    const labelY = 0.125 * sourceY + 0.375 * arcY + 0.375 * arcY + 0.125 * targetY;
    return { path, labelX, labelY };
  }

  if (isBackwardTB) {
    const baseArcX = Math.max(bounds.maxX + 46, Math.max(sourceX, targetX) + 86);
    const arcX = baseArcX + backLaneIndex * 40;
    const c1y = sourceY + 32;
    const c2y = targetY - 32;
    const path = `M ${sourceX} ${sourceY} C ${arcX} ${c1y}, ${arcX} ${c2y}, ${targetX} ${targetY}`;
    const labelX = 0.125 * sourceX + 0.375 * arcX + 0.375 * arcX + 0.125 * targetX;
    const labelY = (sourceY + targetY) / 2;
    return { path, labelX, labelY };
  }

  const dx = targetX - sourceX;
  const dy = targetY - sourceY;
  const length = Math.hypot(dx, dy) || 1;
  const nx = -dy / length;
  const ny = dx / length;

  if (meta.parallelCount > 1) {
    const midX = (sourceX + targetX) / 2 + nx * laneOffset;
    const midY = (sourceY + targetY) / 2 + ny * laneOffset;
    const path = `M ${sourceX} ${sourceY} Q ${midX} ${midY} ${targetX} ${targetY}`;
    // Stagger t along the curve so parallel edge pills separate vertically as well as laterally.
    const t = 0.3 + (meta.parallelIndex / (meta.parallelCount - 1)) * 0.4;
    const omt = 1 - t;
    const labelX = omt * omt * sourceX + 2 * omt * t * midX + t * t * targetX;
    const labelY = omt * omt * sourceY + 2 * omt * t * midY + t * t * targetY;
    return { path, labelX, labelY };
  }

  const curveTension =
    rankdir === 'LR'
      ? Math.max(24, Math.abs(dx) * 0.34)
      : Math.max(22, Math.abs(dy) * 0.34);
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
  const {
    link,
    meta,
    backLaneIndex,
    isPreviewing,
    isHighlighted,
    isDimmed,
    rankdir,
    bounds,
    onHighlightEdge,
  } = data;

  const { path, labelX, labelY } = computeEdgeGeometry(
    sourceX,
    sourceY,
    targetX,
    targetY,
    rankdir,
    meta,
    backLaneIndex,
    bounds,
  );

  // Use active cycle state from cyclicEdgeIds (recomputed during simulation).
  const isActiveCycle = meta.inCycle;
  const stateClass = meta.isProposedRemoval
    ? 'is-proposed'
    : meta.isProtected
      ? 'is-protected'
      : isActiveCycle
        ? 'is-cycle'
        : isPreviewing
          ? 'is-resolved'
          : 'is-default';

  const strokeColor = meta.isProposedRemoval
    ? 'var(--lb-warning-stroke)'
    : isActiveCycle
      ? 'var(--lb-danger-stroke)'
      : meta.isProtected
        ? 'var(--lb-protected-stroke)'
        : isPreviewing
          ? 'var(--lb-resolved-stroke)'
          : 'var(--lb-edge-stroke)';

  const opacity = isDimmed
    ? 0.22
    : isPreviewing && meta.isProposedRemoval
      ? 0.58
      : 1;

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
          strokeWidth: isHighlighted
            ? 2.8
            : meta.isProposedRemoval || isActiveCycle || meta.isProtected
              ? 2.1
              : 1.5,
          strokeDasharray: meta.isProposedRemoval ? '5 4' : undefined,
          opacity,
        }}
      />
      <EdgeLabelRenderer>
        <div
          className={`lb-edge-pill nodrag nopan ${stateClass} ${isHighlighted ? 'is-highlighted' : ''} ${isDimmed ? 'is-dimmed' : ''}`}
          style={{
            transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
          }}
          onMouseEnter={() => onHighlightEdge(link.id)}
          onMouseLeave={() => onHighlightEdge(null)}
        >
          {meta.isProtected && <Lock size={10} strokeWidth={2.3} aria-hidden="true" />}
          {meta.isProposedRemoval && <Scissors size={10} strokeWidth={2.3} aria-hidden="true" />}
          <span className="lb-edge-pill-text">
            {meta.isSelfLoop ? `${link.from} ↺ ${link.to}` : `${link.from} → ${link.to}`}
          </span>
        </div>
      </EdgeLabelRenderer>
    </>
  );
});

const NODE_TYPES = { taskNode: TaskNode };
const EDGE_TYPES = { dependencyEdge: DependencyEdge };

export type DependencyGraphProps = {
  nodes: readonly Task[];
  edges: readonly Link[];
  rootKey: string | null;
  edgeMetaById: ReadonlyMap<string, EdgeVisualMeta>;
  activeLoopTaskIds: ReadonlySet<string>;
  readyTaskIdsInPreview: ReadonlySet<string>;
  previewOrder: readonly string[] | null;
  isPreviewing: boolean;
  isExpanded: boolean;
  onToggleExpand: () => void;
  layoutDirection: LayoutDirection;
  layoutKey: string;
  highlightedEdgeId: string | null;
  selectedNodeId: string | null;
  nodeInspection: NodeInspection | null;
  colorMode: 'light' | 'dark';
  onHighlightEdge: (edgeId: string | null) => void;
  onSelectNode: (nodeId: string | null) => void;
};

function InnerDependencyGraph({
  nodes,
  edges,
  rootKey,
  edgeMetaById,
  activeLoopTaskIds,
  readyTaskIdsInPreview,
  previewOrder,
  isPreviewing,
  isExpanded,
  onToggleExpand,
  layoutDirection,
  layoutKey,
  highlightedEdgeId,
  selectedNodeId,
  nodeInspection,
  colorMode,
  onHighlightEdge,
  onSelectNode,
}: DependencyGraphProps) {
  const { fitView, fitBounds, zoomIn, zoomOut } = useReactFlow();
  const headingId = useId();
  const canvasWrapRef = useRef<HTMLDivElement | null>(null);
  const lastFitSigRef = useRef<string>('');

  const layout = useMemo(
    () => computeGraphLayout(nodes, edges, layoutDirection),
    // Layout recalculates only when graph identity or meaningful orientation bucket changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [layoutKey],
  );

  // Adaptive canvas height based on laid-out graph height so small graphs don't leave dead space.
  const canvasHeight = useMemo(() => {
    const extraArc =
      (layout.hasBackEdge && layoutDirection === 'LR' ? 88 : 28) +
      (layout.hasSelfLoop ? 52 : 0);
    const natural = layout.bounds.height + extraArc + 40;
    if (isExpanded) {
      return Math.max(420, Math.min(580, Math.max(natural, 440)));
    }
    const maxNormal = layoutDirection === 'LR' ? 360 : 390;
    return Math.max(248, Math.min(maxNormal, natural));
  }, [layout, layoutDirection, isExpanded]);

  const previewOrderIndex = useMemo(() => {
    if (!isPreviewing || !previewOrder) return new Map<string, number>();
    return new Map(previewOrder.map((id, idx) => [id, idx + 1]));
  }, [isPreviewing, previewOrder]);

  const connectedSets = useMemo(() => {
    if (!selectedNodeId) return null;
    const nodeIds = new Set<string>([selectedNodeId]);
    const edgeIds = new Set<string>();
    for (const edge of edges) {
      if (edge.from === selectedNodeId || edge.to === selectedNodeId) {
        edgeIds.add(edge.id);
        nodeIds.add(edge.from);
        nodeIds.add(edge.to);
      }
    }
    return { nodeIds, edgeIds };
  }, [selectedNodeId, edges]);

  const flowNodes = useMemo<TaskFlowNode[]>(() => {
    return nodes.map((task) => {
      const pos = layout.positions[task.id] ?? { x: 0, y: 0 };
      const orderNumber = previewOrderIndex.get(task.id) ?? null;
      const isSelected = selectedNodeId === task.id;
      const isConnected = connectedSets ? connectedSets.nodeIds.has(task.id) : false;
      const isDimmed = connectedSets ? !isConnected : false;

      return {
        id: task.id,
        type: 'taskNode',
        position: pos,
        width: NODE_WIDTH,
        height: NODE_HEIGHT,
        draggable: false,
        connectable: false,
        selected: isSelected,
        data: {
          task,
          isRoot: rootKey === task.id,
          inCycle: activeLoopTaskIds.has(task.id),
          isReadyInPreview: isPreviewing && readyTaskIdsInPreview.has(task.id),
          orderNumber,
          isSelected,
          isConnectedToSelected: isConnected && !isSelected,
          isDimmed,
          rankdir: layoutDirection,
        },
      };
    });
  }, [
    nodes,
    layout.positions,
    previewOrderIndex,
    selectedNodeId,
    connectedSets,
    rootKey,
    activeLoopTaskIds,
    isPreviewing,
    readyTaskIdsInPreview,
    layoutDirection,
  ]);

  const backLaneById = useMemo(() => {
    const map = new Map<string, number>();
    let idx = 0;
    for (const link of edges) {
      if (link.from === link.to) continue;
      const fromPos = layout.positions[link.from];
      const toPos = layout.positions[link.to];
      if (!fromPos || !toPos) continue;
      const isBack =
        (layoutDirection === 'LR' && fromPos.x >= toPos.x - 16) ||
        (layoutDirection === 'TB' && fromPos.y >= toPos.y - 16);
      if (isBack) {
        map.set(link.id, idx++);
      }
    }
    return map;
  }, [edges, layout.positions, layoutDirection]);

  const flowEdges = useMemo<DependencyFlowEdge[]>(() => {
    return edges.map((link) => {
      const meta: EdgeVisualMeta = edgeMetaById.get(link.id) ?? {
        id: link.id,
        inCycle: false,
        inWitness: false,
        isProtected: false,
        isProposedRemoval: false,
        isSelfLoop: link.from === link.to,
        isReciprocal: false,
        parallelIndex: 0,
        parallelCount: 1,
      };

      const isDimmed = connectedSets ? !connectedSets.edgeIds.has(link.id) : false;
      const markerColor = meta.isProposedRemoval
        ? '#b45309'
        : meta.inCycle
          ? '#c9372c'
          : meta.isProtected
            ? '#334155'
            : isPreviewing
              ? '#1f6f4c'
              : '#626f86';

      return {
        id: link.id,
        source: link.from,
        target: link.to,
        type: 'dependencyEdge',
        zIndex: meta.isProposedRemoval || meta.inCycle || highlightedEdgeId === link.id ? 10 : 1,
        markerEnd: {
          type: MarkerType.ArrowClosed,
          width: 15,
          height: 15,
          color: markerColor,
        },
        data: {
          link,
          meta,
          backLaneIndex: backLaneById.get(link.id) ?? 0,
          isPreviewing,
          isHighlighted: highlightedEdgeId === link.id,
          isDimmed,
          rankdir: layoutDirection,
          bounds: layout.bounds,
          onHighlightEdge,
        },
      };
    });
  }, [
    edges,
    edgeMetaById,
    backLaneById,
    connectedSets,
    isPreviewing,
    highlightedEdgeId,
    layoutDirection,
    layout.bounds,
    onHighlightEdge,
  ]);

  const fitPadding = 0.08;
  const runFit = useCallback(
    (duration = 0) => {
      if (layout.bounds.width > 0 && (layout.hasSelfLoop || layout.hasBackEdge)) {
        const padLeft = layout.hasSelfLoop && layoutDirection === 'TB' ? 92 : 20;
        const padTop = layout.hasSelfLoop && layoutDirection === 'LR' ? 52 : 16;
        const padBottom = layout.hasBackEdge && layoutDirection === 'LR' ? 84 : 18;
        const padRight = layout.hasBackEdge && layoutDirection === 'TB' ? 104 : 20;
        void fitBounds(
          {
            x: layout.bounds.minX - padLeft,
            y: layout.bounds.minY - padTop,
            width: layout.bounds.width + padLeft + padRight,
            height: layout.bounds.height + padTop + padBottom,
          },
          { padding: 0.06, duration },
        );
        return;
      }
      void fitView({
        padding: fitPadding,
        duration,
        minZoom: 0.42,
        maxZoom: 1.15,
      });
    },
    [fitView, fitBounds, layout, layoutDirection],
  );

  // Fit on layout key, expanded state, or canvas container size change.
  useEffect(() => {
    const el = canvasWrapRef.current;
    if (!el) return;

    const triggerFit = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const sig = `${layoutKey}:${isExpanded}:${Math.round(rect.width / 40)}:${Math.round(rect.height / 40)}`;
      if (lastFitSigRef.current === sig) return;
      lastFitSigRef.current = sig;
      requestAnimationFrame(() => runFit(0));
    };

    triggerFit();

    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => triggerFit());
    ro.observe(el);
    return () => ro.disconnect();
  }, [layoutKey, isExpanded, runFit]);

  const handleFit = useCallback(() => {
    runFit(140);
  }, [runFit]);

  const handleZoomIn = useCallback(() => {
    void zoomIn({ duration: 120 });
  }, [zoomIn]);

  const handleZoomOut = useCallback(() => {
    void zoomOut({ duration: 120 });
  }, [zoomOut]);

  const handleKeyDown = useCallback(
    (event: React.KeyboardEvent) => {
      if (event.key === 'Escape' && selectedNodeId) {
        event.stopPropagation();
        onSelectNode(null);
      }
    },
    [selectedNodeId, onSelectNode],
  );

  return (
    <section
      className="lb-graph-card"
      aria-labelledby={headingId}
      onKeyDown={handleKeyDown}
    >
      <div className="lb-graph-toolbar">
        <div className="lb-graph-title-group">
          <div className="lb-graph-heading-row">
            <h2 id={headingId} className="lb-section-heading">
              Dependency map
            </h2>
            {isPreviewing && (
              <span className="lb-badge lb-badge-success">Simulated preview</span>
            )}
          </div>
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
              {isPreviewing ? 'Relaxed' : 'Proposed'}
            </span>
          </div>
        </div>

        <div className="lb-graph-actions" role="group" aria-label="Diagram controls">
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
            <Expand size={13} aria-hidden="true" />
            <span>Fit</span>
          </button>
          <button
            type="button"
            className="lb-btn lb-btn-subtle lb-btn-sm"
            onClick={onToggleExpand}
            aria-expanded={isExpanded}
            aria-label={isExpanded ? 'Collapse diagram view' : 'Expand diagram view'}
          >
            {isExpanded ? (
              <>
                <Minimize2 size={13} aria-hidden="true" />
                <span>Compact</span>
              </>
            ) : (
              <>
                <Maximize2 size={13} aria-hidden="true" />
                <span>Expand</span>
              </>
            )}
          </button>
        </div>
      </div>

      <div
        ref={canvasWrapRef}
        className="lb-graph-canvas"
        style={{ height: `${canvasHeight}px` }}
      >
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
          ariaLabelConfig={READ_ONLY_ARIA_CONFIG}
          onNodeClick={(_, node) =>
            onSelectNode(selectedNodeId === node.id ? null : node.id)
          }
          onPaneClick={() => {
            if (selectedNodeId) onSelectNode(null);
          }}
          onEdgeMouseEnter={(_, edge) => onHighlightEdge(edge.id)}
          onEdgeMouseLeave={() => onHighlightEdge(null)}
        >
          <Background gap={16} size={1} />
        </ReactFlow>
      </div>

      {/* Docked node inspector on click/selection */}
      {nodeInspection ? (
        <div className="lb-node-inspector" role="region" aria-label={`Task ${nodeInspection.task.id} connections`}>
          <div className="lb-node-inspector-header">
            <div className="lb-node-inspector-title">
              <span className="lb-key-chip">{nodeInspection.task.id}</span>
              <strong>{nodeInspection.task.label}</strong>
            </div>
            <button
              type="button"
              className="lb-btn lb-btn-subtle lb-btn-sm"
              onClick={() => onSelectNode(null)}
              aria-label="Clear task selection"
            >
              <X size={12} aria-hidden="true" />
              <span>Clear</span>
            </button>
          </div>
          <div className="lb-node-inspector-cols">
            <div className="lb-node-inspector-col">
              <span className="lb-node-inspector-kicker">
                <ArrowRight size={12} aria-hidden="true" />
                Blocked by ({nodeInspection.incoming.length})
              </span>
              {nodeInspection.incoming.length === 0 ? (
                <span className="lb-node-inspector-empty">No incoming blockers</span>
              ) : (
                <ul className="lb-node-inspector-list">
                  {nodeInspection.incoming.map(({ edge, otherTask, meta }) => (
                    <li
                      key={edge.id}
                      onMouseEnter={() => onHighlightEdge(edge.id)}
                      onMouseLeave={() => onHighlightEdge(null)}
                    >
                      <span className="lb-key-chip">{otherTask.id}</span>
                      <span>{otherTask.label}</span>
                      {meta?.isProposedRemoval && (
                        <span className="lb-badge lb-badge-warning">Relaxed</span>
                      )}
                      {meta?.isProtected && (
                        <span className="lb-badge lb-badge-protected">Protected</span>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="lb-node-inspector-col">
              <span className="lb-node-inspector-kicker">
                <ArrowLeft size={12} aria-hidden="true" />
                Blocks ({nodeInspection.outgoing.length})
              </span>
              {nodeInspection.outgoing.length === 0 ? (
                <span className="lb-node-inspector-empty">Does not block other tasks</span>
              ) : (
                <ul className="lb-node-inspector-list">
                  {nodeInspection.outgoing.map(({ edge, otherTask, meta }) => (
                    <li
                      key={edge.id}
                      onMouseEnter={() => onHighlightEdge(edge.id)}
                      onMouseLeave={() => onHighlightEdge(null)}
                    >
                      <span className="lb-key-chip">{otherTask.id}</span>
                      <span>{otherTask.label}</span>
                      {meta?.isProposedRemoval && (
                        <span className="lb-badge lb-badge-warning">Relaxed</span>
                      )}
                      {meta?.isProtected && (
                        <span className="lb-badge lb-badge-protected">Protected</span>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      ) : (
        <p className="lb-graph-hint">
          Click any task node to inspect its incoming blockers and downstream tasks.
        </p>
      )}
    </section>
  );
}

export function DependencyGraph(props: DependencyGraphProps) {
  return (
    <ReactFlowProvider>
      <InnerDependencyGraph {...props} />
    </ReactFlowProvider>
  );
}
