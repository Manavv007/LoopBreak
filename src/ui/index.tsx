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
import { analyze } from '../core.mjs';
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
  const [lockDelta, setLockDelta] = useState<LockDelta | null>(null);
  const [highlightedEdgeId, setHighlightedEdgeId] = useState<string | null>(null);
  const [showNarrowGraph, setShowNarrowGraph] = useState(false);
  const [widthBucket, setWidthBucket] = useState<WidthBucket>('wide');
  const [colorMode, setColorMode] = useState<'light' | 'dark'>(detectColorMode);

  // Reset all simulation/lock/selection state synchronously when snapshot revision or dataset changes.
  if (trackedIdentity !== snapshotIdentity) {
    setTrackedIdentity(snapshotIdentity);
    setProtectedIds([]);
    setSelectedCandidateKey(null);
    setIsPreviewing(false);
    setLockDelta(null);
    setHighlightedEdgeId(null);
  }

  // Track panel container width bucket for layout direction without moving focus on resize.
  useEffect(() => {
    const el = panelRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const updateBucket = (width: number) => {
      if (width <= 0) return;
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

  const options = useMemo(
    () => buildCandidateOptions(result.solutions, edgeMap, nodeMap),
    [result.solutions, edgeMap, nodeMap],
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

  const edgeMetaById = useMemo(
    () => classifyEdges(snapshot.edges, result, normalizedProtectedIds, proposedRemovalIds),
    [snapshot.edges, result, normalizedProtectedIds, proposedRemovalIds],
  );

  const witnessSteps = useMemo(
    () => buildWitnessSteps(result.cycle, edgeMap, nodeMap, protectedSet),
    [result.cycle, edgeMap, nodeMap, protectedSet],
  );

  const witnessNodeIds = useMemo(() => {
    const ids = new Set<string>();
    for (const step of witnessSteps) {
      ids.add(step.fromTask.id);
      ids.add(step.toTask.id);
    }
    return ids;
  }, [witnessSteps]);

  const protectedEdges = useMemo(
    () =>
      normalizedProtectedIds
        .map((id) => edgeMap.get(id))
        .filter((edge): edge is NonNullable<typeof edge> => edge !== undefined),
    [normalizedProtectedIds, edgeMap],
  );

  const summary = useMemo(
    () => buildResultSummary(snapshot, result, normalizedProtectedIds, edgeMap, lockDelta),
    [snapshot, result, normalizedProtectedIds, edgeMap, lockDelta],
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

      // If unlocking resolves an impossible loop, the inline Unlock button disappears; keep focus anchored.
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

  const layoutDirection: LayoutDirection = widthBucket === 'wide' ? 'LR' : 'TB';
  const layoutKey = `${snapshotIdentity}:${layoutDirection}:${snapshot.nodes.length}:${snapshot.edges.length}`;

  const showDiagramByDefault = widthBucket !== 'narrow';
  const diagramVisible = snapshot.nodes.length > 0 && (showDiagramByDefault || showNarrowGraph);

  return (
    <div
      ref={panelRef}
      className={`lb-panel lb-theme-${colorMode}`}
      data-color-mode={colorMode}
      data-width-bucket={widthBucket}
    >
      {/* Single quiet polite live region for state announcements */}
      <div className="lb-sr-only" aria-live="polite" aria-atomic="true">
        {liveAnnouncement}
      </div>

      {/* Persistent coverage gap warning above the result even when acyclic */}
      {snapshot.gaps.length > 0 && (
        <div className="lb-banner lb-banner-warning" role="status">
          <AlertTriangle size={16} className="lb-banner-icon" aria-hidden="true" />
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

      {/* Result summary bar */}
      <header
        className={`lb-summary-card lb-tone-${summary.tone}`}
        aria-labelledby={summaryHeadingId}
      >
        <div className="lb-summary-top">
          <div className="lb-summary-badges">
            <span className="lb-badge lb-badge-scope">
              <Info size={11} aria-hidden="true" />
              {summary.scopeBadge}
            </span>
            <span className="lb-summary-meta">{summary.scopeDetail}</span>
          </div>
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

      {/* Responsive decision workspace */}
      <div className="lb-workspace">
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
              witnessNodeIds={witnessNodeIds}
              previewOrder={activeOption?.solution.order ?? result.solutions[0]?.order ?? null}
              isPreviewing={isPreviewing}
              layoutDirection={layoutDirection}
              layoutKey={layoutKey}
              highlightedEdgeId={highlightedEdgeId}
              colorMode={colorMode}
              onHighlightEdge={setHighlightedEdgeId}
            />
          )}
        </div>

        <div className="lb-workspace-decisions">
          <Alternatives
            result={result}
            rootKey={snapshot.rootKey}
            nodeMap={nodeMap}
            options={options}
            activeOption={activeOption}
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
          />
        </div>

        <div className="lb-workspace-relationships">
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
      </div>
    </div>
  );
}
