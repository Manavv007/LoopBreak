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
  type LayoutDirection,
} from './layout';
import type { EdgeVisualMeta, NodeInspection } from './model';
import {
  routeGraphEdges,
  type NodeRect,
  type PortSide,
  type RoutedEdge,
} from './router';

type TaskNodeData = {
  task: Task;
  isRoot: boolean;
  inCycle: boolean;
  isReadyInPreview: boolean;
  orderNumber: number | null;
  isSelected: boolean;
  isConnectedToSelected: boolean;
  isDimmed: boolean;
};

type DependencyEdgeData = {
  link: Link;
  meta: EdgeVisualMeta;
  routed: RoutedEdge;
  isPreviewing: boolean;
  isHighlighted: boolean;
  isDimmed: boolean;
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
    'Blocking relationship. Use the relationships section to protect or unlock this dependency.',
  'controls.ariaLabel': 'Diagram viewport controls',
  'controls.zoomIn.ariaLabel': 'Zoom in diagram',
  'controls.zoomOut.ariaLabel': 'Zoom out diagram',
  'controls.fitView.ariaLabel': 'Fit diagram to view',
};

const HANDLE_SIDES: { id: PortSide; position: Position }[] = [
  { id: 'top', position: Position.Top },
  { id: 'right', position: Position.Right },
  { id: 'bottom', position: Position.Bottom },
  { id: 'left', position: Position.Left },
];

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
  } = data;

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
      {HANDLE_SIDES.map((side) => (
        <Handle
          key={`t-${side.id}`}
          id={`t-${side.id}`}
          type="target"
          position={side.position}
          isConnectable={false}
          className="lb-graph-handle"
        />
      ))}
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
      {HANDLE_SIDES.map((side) => (
        <Handle
          key={`s-${side.id}`}
          id={`s-${side.id}`}
          type="source"
          position={side.position}
          isConnectable={false}
          className="lb-graph-handle"
        />
      ))}
    </div>
  );
});

const DependencyEdge = memo(function DependencyEdge({
  id,
  markerEnd,
  data,
}: EdgeProps<DependencyFlowEdge>) {
  if (!data) return null;
  const { link, meta, routed, isPreviewing, isHighlighted, isDimmed, onHighlightEdge } = data;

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
    ? 0.2
    : isPreviewing && meta.isProposedRemoval
      ? 0.56
      : 1;

  return (
    <>
      <BaseEdge
        id={id}
        path={routed.path}
        markerEnd={markerEnd}
        interactionWidth={22}
        className={`lb-graph-edge ${stateClass} ${isHighlighted ? 'is-highlighted' : ''}`}
        style={{
          stroke: strokeColor,
          strokeWidth: isHighlighted
            ? 2.8
            : meta.isProposedRemoval || isActiveCycle || meta.isProtected
              ? 2.05
              : 1.5,
          strokeDasharray: meta.isProposedRemoval ? '6 4' : undefined,
          opacity,
        }}
      />
      <EdgeLabelRenderer>
        <div
          className={`lb-edge-pill nodrag nopan ${stateClass} ${isHighlighted ? 'is-highlighted' : ''} ${isDimmed ? 'is-dimmed' : ''}`}
          style={{
            transform: `translate(-50%, -50%) translate(${routed.labelX}px, ${routed.labelY}px)`,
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
  const { fitBounds, zoomIn, zoomOut } = useReactFlow();
  const headingId = useId();
  const canvasWrapRef = useRef<HTMLDivElement | null>(null);
  const lastFitSigRef = useRef<string>('');

  // Compute deterministic node layout and obstacle-aware orthogonal routes ONCE per revision & orientation.
  const { layout, routedById, visualBounds } = useMemo(() => {
    const computed = computeGraphLayout(nodes, edges, layoutDirection);
    const rects: NodeRect[] = nodes.map((node) => ({
      id: node.id,
      x: computed.positions[node.id]?.x ?? 0,
      y: computed.positions[node.id]?.y ?? 0,
      width: NODE_WIDTH,
      height: NODE_HEIGHT,
    }));
    const routed = routeGraphEdges(rects, edges, layoutDirection);

    let minX = computed.bounds.minX;
    let minY = computed.bounds.minY;
    let maxX = computed.bounds.maxX;
    let maxY = computed.bounds.maxY;

    for (const r of routed.values()) {
      for (const p of r.points) {
        if (p.x < minX) minX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.x > maxX) maxX = p.x;
        if (p.y > maxY) maxY = p.y;
      }
      if (r.labelX - r.labelHalfWidth < minX) minX = r.labelX - r.labelHalfWidth;
      if (r.labelX + r.labelHalfWidth > maxX) maxX = r.labelX + r.labelHalfWidth;
      if (r.labelY - 16 < minY) minY = r.labelY - 16;
      if (r.labelY + 16 > maxY) maxY = r.labelY + 16;
    }

    if (!Number.isFinite(minX)) {
      minX = 0;
      minY = 0;
      maxX = NODE_WIDTH;
      maxY = NODE_HEIGHT;
    }

    return {
      layout: computed,
      routedById: routed,
      visualBounds: {
        x: minX - 18,
        y: minY - 18,
        width: Math.max(NODE_WIDTH, maxX - minX + 36),
        height: Math.max(NODE_HEIGHT, maxY - minY + 36),
      },
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layoutKey]);

  const canvasHeight = useMemo(() => {
    const natural = visualBounds.height + 16;
    if (isExpanded) {
      return Math.max(400, Math.min(580, Math.max(natural, 420)));
    }
    const maxNormal = layoutDirection === 'LR' ? 360 : 372;
    return Math.max(220, Math.min(maxNormal, natural));
  }, [visualBounds.height, layoutDirection, isExpanded]);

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
  ]);

  const flowEdges = useMemo<DependencyFlowEdge[]>(() => {
    return edges
      .map((link): DependencyFlowEdge | null => {
        const routed = routedById.get(link.id);
        if (!routed) return null;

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
          sourceHandle: `s-${routed.sourceSide}`,
          targetHandle: `t-${routed.targetSide}`,
          type: 'dependencyEdge',
          zIndex: meta.isProposedRemoval || meta.inCycle || highlightedEdgeId === link.id ? 10 : 1,
          markerEnd: {
            type: MarkerType.ArrowClosed,
            width: 14,
            height: 14,
            color: markerColor,
          },
          data: {
            link,
            meta,
            routed,
            isPreviewing,
            isHighlighted: highlightedEdgeId === link.id,
            isDimmed,
            onHighlightEdge,
          },
        };
      })
      .filter((edge): edge is DependencyFlowEdge => edge !== null);
  }, [
    edges,
    routedById,
    edgeMetaById,
    connectedSets,
    isPreviewing,
    highlightedEdgeId,
    onHighlightEdge,
  ]);

  const runFit = useCallback(
    (duration = 0) => {
      void fitBounds(visualBounds, { padding: 0.04, duration });
    },
    [fitBounds, visualBounds],
  );

  useEffect(() => {
    const el = canvasWrapRef.current;
    if (!el) return;

    const triggerFit = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const sig = `${layoutKey}:${isExpanded}:${Math.round(rect.width / 32)}:${Math.round(rect.height / 32)}`;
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
              Circular link
            </span>
            <span className="lb-legend-item">
              <span className="lb-legend-swatch is-protected" aria-hidden="true" />
              Protected
            </span>
            <span className="lb-legend-item">
              <span className="lb-legend-swatch is-warning-dashed" aria-hidden="true" />
              {isPreviewing ? 'Simulated change' : 'Suggested change'}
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

      {nodeInspection ? (
        <div
          className="lb-node-inspector"
          role="region"
          aria-label={`Task ${nodeInspection.task.id} connections`}
        >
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
                        <span className="lb-badge lb-badge-warning">
                          {isPreviewing ? 'Simulated' : 'Suggested'}
                        </span>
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
                        <span className="lb-badge lb-badge-warning">
                          {isPreviewing ? 'Simulated' : 'Suggested'}
                        </span>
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
          Select any task to highlight its blockers and downstream work.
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
