import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Info,
  Network,
} from 'lucide-react';
import { analyze, cyclicEdgeIds } from '../core.mjs';
import type { PanelProps } from './contracts';
import type { LayoutDirection } from './layout';
import {
  buildCandidateOptions,
  buildEdgeMap,
  buildLiveAnnouncement,
  buildResultSummary,
  buildTaskMap,
  buildWitnessSteps,
  classifyEdges,
  computeGraphMetrics,
  inspectNodeConnections,
  normalizeProtectedIds,
  resolveCandidate,
  type LockDelta,
} from './model';
import { DependencyGraph } from './DependencyGraph';
import { RelationshipList } from './RelationshipList';
import { Alternatives } from './Alternatives';
import './panel.css';

export type { PanelProps, Snapshot, Task, Link, Result, Solution } from './contracts';

type WidthBucket = 'narrow' | 'medium' | 'wide';

function getWidthBucket(width: number): WidthBucket {
  if (width >= 840) return 'wide';
  if (width >= 520) return 'medium';
  return 'narrow';
}

function detectColorMode(): 'light' | 'dark' {
  if (typeof document === 'undefined') return 'light';
  const root = document.documentElement;
  const dsMode = root.getAttribute('data-color-mode') ?? root.getAttribute('data-theme');
  if (dsMode === 'dark') return 'dark';
  if (dsMode === 'light') return 'light';
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
    return 'dark';
  }
  return 'light';
}

export function LoopBreakPanel({ snapshot }: PanelProps) {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const summaryHeadingRef = useRef<HTMLHeadingElement | null>(null);
  const previewButtonRef = useRef<HTMLButtonElement | null>(null);
  const summaryHeadingId = useId();
  const narrowGraphId = useId();

  const snapshotIdentity = `${snapshot.source}:${snapshot.rootKey ?? ''}:${snapshot.revision}`;
  const [trackedIdentity, setTrackedIdentity] = useState(snapshotIdentity);

  const [protectedIds, setProtectedIds] = useState<string[]>([]);
  const [selectedCandidateKey, setSelectedCandidateKey] = useState<string | null>(null);
  const [isPreviewing, setIsPreviewing] = useState(false);
  const [isGraphExpanded, setIsGraphExpanded] = useState(false);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [lockDelta, setLockDelta] = useState<LockDelta | null>(null);
  const [highlightedEdgeId, setHighlightedEdgeId] = useState<string | null>(null);
  const [showNarrowGraph, setShowNarrowGraph] = useState(false);
  const [widthBucket, setWidthBucket] = useState<WidthBucket>('wide');
  const [panelWidth, setPanelWidth] = useState<number>(1024);
  const [colorMode, setColorMode] = useState<'light' | 'dark'>(detectColorMode);

  // Reset all simulation/lock/selection state synchronously when snapshot revision or dataset changes.
  if (trackedIdentity !== snapshotIdentity) {
    setTrackedIdentity(snapshotIdentity);
    setProtectedIds([]);
    setSelectedCandidateKey(null);
    setIsPreviewing(false);
    setSelectedNodeId(null);
    setLockDelta(null);
    setHighlightedEdgeId(null);
  }

  // Track panel container width bucket for layout direction without moving focus on resize.
  useEffect(() => {
    const el = panelRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const updateBucket = (width: number) => {
      if (width <= 0) return;
      setPanelWidth((prev) => (Math.abs(prev - width) < 24 ? prev : width));
      const next = getWidthBucket(width);
      setWidthBucket((prev) => (prev === next ? prev : next));
    };
    updateBucket(el.getBoundingClientRect().width);
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        updateBucket(entry.contentRect.width);
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Track Atlassian host theme attribute or OS dark mode preference.
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const sync = () => setColorMode(detectColorMode());
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-color-mode', 'data-theme'],
    });
    const media = window.matchMedia?.('(prefers-color-scheme: dark)');
    media?.addEventListener('change', sync);
    return () => {
      observer.disconnect();
      media?.removeEventListener('change', sync);
    };
  }, []);

  const nodeMap = useMemo(() => buildTaskMap(snapshot.nodes), [snapshot.nodes]);
  const edgeMap = useMemo(() => buildEdgeMap(snapshot.edges), [snapshot.edges]);

  const normalizedProtectedIds = useMemo(
    () => normalizeProtectedIds(snapshot.edges, protectedIds),
    [snapshot.edges, protectedIds],
  );
  const protectedSet = useMemo(() => new Set(normalizedProtectedIds), [normalizedProtectedIds]);

  // Run the deterministic local solver only when snapshot graph or normalized locks change.
  const result = useMemo(
    () => analyze(snapshot.nodes, snapshot.edges, normalizedProtectedIds),
    [snapshot.nodes, snapshot.edges, normalizedProtectedIds],
  );

  // Full cycle membership on the original graph.
  const originalCyclicIds = useMemo(
    () => cyclicEdgeIds(snapshot.nodes, snapshot.edges, []),
    [snapshot.nodes, snapshot.edges],
  );

  const originalMetrics = useMemo(
    () => computeGraphMetrics(snapshot.nodes, snapshot.edges, originalCyclicIds, []),
    [snapshot.nodes, snapshot.edges, originalCyclicIds],
  );

  const options = useMemo(
    () =>
      buildCandidateOptions(
        snapshot.nodes,
        snapshot.edges,
        result.solutions,
        edgeMap,
        nodeMap,
        cyclicEdgeIds,
      ),
    [snapshot.nodes, snapshot.edges, result.solutions, edgeMap, nodeMap],
  );

  const resolvedSolution = useMemo(
    () => resolveCandidate(result.solutions, selectedCandidateKey),
    [result.solutions, selectedCandidateKey],
  );

  const activeOption = useMemo(() => {
    if (!resolvedSolution) return null;
    return (
      options.find((opt) => opt.solution === resolvedSolution) ??
      options[0] ??
      null
    );
  }, [options, resolvedSolution]);

  const proposedRemovalIds = useMemo(() => {
    if (result.status !== 'solved' || !activeOption) return [];
    return activeOption.solution.removed;
  }, [result.status, activeOption]);

  // Recompute remaining cyclic edges using cyclicEdgeIds during simulation preview.
  const activeCyclicIds = useMemo(() => {
    if (!isPreviewing) return originalCyclicIds;
    return cyclicEdgeIds(snapshot.nodes, snapshot.edges, proposedRemovalIds);
  }, [isPreviewing, originalCyclicIds, snapshot.nodes, snapshot.edges, proposedRemovalIds]);

  const activeMetrics = useMemo(
    () =>
      computeGraphMetrics(
        snapshot.nodes,
        snapshot.edges,
        activeCyclicIds,
        isPreviewing ? proposedRemovalIds : [],
      ),
    [snapshot.nodes, snapshot.edges, activeCyclicIds, isPreviewing, proposedRemovalIds],
  );

  const readyTaskIdsInPreview = useMemo(
    () => new Set(activeMetrics.readyTaskIds),
    [activeMetrics.readyTaskIds],
  );

  const edgeMetaById = useMemo(
    () =>
      classifyEdges(
        snapshot.edges,
        result,
        activeCyclicIds,
        normalizedProtectedIds,
        proposedRemovalIds,
      ),
    [snapshot.edges, result, activeCyclicIds, normalizedProtectedIds, proposedRemovalIds],
  );

  const witnessSteps = useMemo(
    () => buildWitnessSteps(result.cycle, edgeMap, nodeMap, protectedSet),
    [result.cycle, edgeMap, nodeMap, protectedSet],
  );

  const protectedEdges = useMemo(
    () =>
      normalizedProtectedIds
        .map((id) => edgeMap.get(id))
        .filter((edge): edge is NonNullable<typeof edge> => edge !== undefined),
    [normalizedProtectedIds, edgeMap],
  );

  const nodeInspection = useMemo(() => {
    if (!selectedNodeId) return null;
    return inspectNodeConnections(selectedNodeId, snapshot.edges, nodeMap, edgeMetaById);
  }, [selectedNodeId, snapshot.edges, nodeMap, edgeMetaById]);

  const summary = useMemo(
    () =>
      buildResultSummary(
        snapshot,
        result,
        normalizedProtectedIds,
        edgeMap,
        lockDelta,
        originalMetrics,
      ),
    [snapshot, result, normalizedProtectedIds, edgeMap, lockDelta, originalMetrics],
  );

  const liveAnnouncement = useMemo(
    () => buildLiveAnnouncement(summary, isPreviewing, activeOption),
    [summary, isPreviewing, activeOption],
  );

  const focusSummaryHeading = useCallback(() => {
    requestAnimationFrame(() => {
      summaryHeadingRef.current?.focus();
    });
  }, []);

  const handleToggleProtect = useCallback(
    (edgeId: string) => {
      const wasProtected = protectedSet.has(edgeId);
      const nextIds = wasProtected
        ? normalizedProtectedIds.filter((id) => id !== edgeId)
        : [...normalizedProtectedIds, edgeId];

      const previousMinimum =
        result.status === 'solved' && result.solutions.length > 0
          ? result.solutions[0].removed.length
          : null;

      setLockDelta({
        edgeId,
        action: wasProtected ? 'unprotected' : 'protected',
        previousMinimum,
        previousStatus: result.status,
      });
      setProtectedIds(normalizeProtectedIds(snapshot.edges, nextIds));
      setSelectedCandidateKey(null);
      setIsPreviewing(false);

      if (wasProtected && result.status === 'impossible') {
        focusSummaryHeading();
      }
    },
    [
      protectedSet,
      normalizedProtectedIds,
      result.status,
      result.solutions,
      snapshot.edges,
      focusSummaryHeading,
    ],
  );

  const handleSelectCandidate = useCallback((candidateKey: string) => {
    setSelectedCandidateKey(candidateKey);
  }, []);

  const handleEnterPreview = useCallback(() => {
    setIsPreviewing(true);
  }, []);

  const handleExitPreview = useCallback(() => {
    setIsPreviewing(false);
    requestAnimationFrame(() => {
      previewButtonRef.current?.focus();
    });
  }, []);

  const handleResetAll = useCallback(() => {
    setProtectedIds([]);
    setSelectedCandidateKey(null);
    setIsPreviewing(false);
    setLockDelta(null);
    focusSummaryHeading();
  }, [focusSummaryHeading]);

  const layoutDirection: LayoutDirection =
    widthBucket === 'wide' && (panelWidth >= 1120 || isGraphExpanded) ? 'LR' : 'TB';
  const layoutKey = `${snapshotIdentity}:${layoutDirection}:${snapshot.nodes.length}:${snapshot.edges.length}`;

  const showDiagramByDefault = widthBucket !== 'narrow';
  const diagramVisible = snapshot.nodes.length > 0 && (showDiagramByDefault || showNarrowGraph);

  return (
    <div
      ref={panelRef}
      className={`lb-panel lb-theme-${colorMode} ${isGraphExpanded ? 'is-graph-expanded' : ''}`}
      data-color-mode={colorMode}
      data-width-bucket={widthBucket}
    >
      <div className="lb-sr-only" aria-live="polite" aria-atomic="true">
        {liveAnnouncement}
      </div>

      {snapshot.gaps.length > 0 && (
        <div className="lb-banner lb-banner-warning" role="status">
          <AlertTriangle size={15} className="lb-banner-icon" aria-hidden="true" />
          <div className="lb-banner-content">
            <p className="lb-banner-title">Partial coverage — results apply within visible links</p>
            <ul className="lb-banner-list">
              {snapshot.gaps.map((gap, index) => (
                <li key={`${index}-${gap}`}>{gap}</li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* Compact decision header */}
      <header
        className={`lb-summary-card lb-tone-${summary.tone}`}
        aria-labelledby={summaryHeadingId}
      >
        <div className="lb-summary-main">
          <div className="lb-summary-copy">
            <div className="lb-summary-kicker">
              <span className="lb-badge lb-badge-scope">
                <Info size={11} aria-hidden="true" />
                {summary.scopeBadge}
              </span>
              {isPreviewing && (
                <span className="lb-badge lb-badge-simulation">Simulation</span>
              )}
            </div>
            <h1
              id={summaryHeadingId}
              ref={summaryHeadingRef}
              tabIndex={-1}
              className="lb-summary-headline"
            >
              {summary.headline}
            </h1>
            <p className="lb-summary-detail">{summary.detail}</p>
          </div>

          {snapshot.edges.length > 0 && (
            <dl className="lb-metrics-bar" aria-label="Graph state metrics">
              <div className="lb-metric">
                <dt>In loops</dt>
                <dd className={activeMetrics.cyclicLinkCount === 0 ? 'is-good' : 'is-danger'}>
                  {activeMetrics.loopTaskCount}/{activeMetrics.totalTasks} tasks
                </dd>
              </div>
              <div className="lb-metric">
                <dt>Circular links</dt>
                <dd className={activeMetrics.cyclicLinkCount === 0 ? 'is-good' : 'is-danger'}>
                  {activeMetrics.cyclicLinkCount}/{activeMetrics.totalLinks}
                </dd>
              </div>
              <div className="lb-metric">
                <dt>Ready to start</dt>
                <dd className={activeMetrics.readyTaskCount > 0 ? 'is-good' : ''}>
                  {activeMetrics.readyTaskCount}
                </dd>
              </div>
            </dl>
          )}
        </div>

        {widthBucket === 'narrow' && snapshot.nodes.length > 0 && (
          <div className="lb-narrow-graph-toggle">
            <button
              type="button"
              className="lb-btn lb-btn-subtle lb-btn-sm"
              aria-expanded={showNarrowGraph}
              aria-controls={narrowGraphId}
              onClick={() => setShowNarrowGraph((prev) => !prev)}
            >
              <Network size={14} aria-hidden="true" />
              <span>{showNarrowGraph ? 'Hide dependency map' : 'Show dependency map'}</span>
              {showNarrowGraph ? (
                <ChevronUp size={14} aria-hidden="true" />
              ) : (
                <ChevronDown size={14} aria-hidden="true" />
              )}
            </button>
          </div>
        )}
      </header>

      {/* Primary workspace */}
      <div className={`lb-workspace ${isGraphExpanded ? 'is-expanded' : ''}`}>
        <div
          id={narrowGraphId}
          className={`lb-workspace-diagram ${diagramVisible ? 'is-visible' : 'is-collapsed'}`}
        >
          {diagramVisible && (
            <DependencyGraph
              nodes={snapshot.nodes}
              edges={snapshot.edges}
              rootKey={snapshot.rootKey}
              edgeMetaById={edgeMetaById}
              activeLoopTaskIds={activeMetrics.loopTaskIds}
              readyTaskIdsInPreview={readyTaskIdsInPreview}
              previewOrder={activeOption?.solution.order ?? result.solutions[0]?.order ?? null}
              isPreviewing={isPreviewing}
              isExpanded={isGraphExpanded}
              onToggleExpand={() => setIsGraphExpanded((prev) => !prev)}
              layoutDirection={layoutDirection}
              layoutKey={layoutKey}
              highlightedEdgeId={highlightedEdgeId}
              selectedNodeId={selectedNodeId}
              nodeInspection={nodeInspection}
              colorMode={colorMode}
              onHighlightEdge={setHighlightedEdgeId}
              onSelectNode={setSelectedNodeId}
            />
          )}
        </div>

        <aside className="lb-workspace-rail" aria-label="Decision and relationship controls">
          <div className="lb-decision-shell">
            <Alternatives
              result={result}
              rootKey={snapshot.rootKey}
              nodeMap={nodeMap}
              options={options}
              activeOption={activeOption}
              originalMetrics={originalMetrics}
              activeMetrics={activeMetrics}
              witnessSteps={witnessSteps}
              protectedEdges={protectedEdges}
              isPreviewing={isPreviewing}
              hasEdges={snapshot.edges.length > 0}
              previewButtonRef={previewButtonRef}
              onSelectCandidate={handleSelectCandidate}
              onEnterPreview={handleEnterPreview}
              onExitPreview={handleExitPreview}
              onResetAll={handleResetAll}
              onUnlockEdge={handleToggleProtect}
              onHighlightEdge={setHighlightedEdgeId}
              onSelectNode={setSelectedNodeId}
            />

            <RelationshipList
              edges={snapshot.edges}
              nodeMap={nodeMap}
              edgeMetaById={edgeMetaById}
              protectedSet={protectedSet}
              isPreviewing={isPreviewing}
              highlightedEdgeId={highlightedEdgeId}
              onToggleProtect={handleToggleProtect}
              onHighlightEdge={setHighlightedEdgeId}
            />
          </div>
        </aside>
      </div>
    </div>
  );
}
