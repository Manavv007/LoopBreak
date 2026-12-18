import { useId, type RefObject } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Eye,
  Lock,
  LockOpen,
  Repeat,
  RotateCcw,
  Scissors,
} from 'lucide-react';
import type { Link, Result, Task } from './contracts';
import {
  formatEdgeShortPair,
  formatRelationshipSentence,
  formatWitnessChainText,
  type CandidateOption,
  type GraphMetrics,
  type WitnessStep,
} from './model';

export type AlternativesProps = {
  result: Result;
  rootKey: string | null;
  nodeMap: ReadonlyMap<string, Task>;
  options: readonly CandidateOption[];
  activeOption: CandidateOption | null;
  originalMetrics: GraphMetrics;
  activeMetrics: GraphMetrics;
  witnessSteps: readonly WitnessStep[];
  protectedEdges: readonly Link[];
  isPreviewing: boolean;
  hasEdges: boolean;
  previewButtonRef: RefObject<HTMLButtonElement>;
  onSelectCandidate: (candidateKey: string) => void;
  onEnterPreview: () => void;
  onExitPreview: () => void;
  onResetAll: () => void;
  onUnlockEdge: (edgeId: string) => void;
  onHighlightEdge: (edgeId: string | null) => void;
  onSelectNode: (nodeId: string) => void;
};

export function Alternatives({
  result,
  rootKey,
  nodeMap,
  options,
  activeOption,
  originalMetrics,
  activeMetrics,
  witnessSteps,
  protectedEdges,
  isPreviewing,
  hasEdges,
  previewButtonRef,
  onSelectCandidate,
  onEnterPreview,
  onExitPreview,
  onResetAll,
  onUnlockEdge,
  onHighlightEdge,
  onSelectNode,
}: AlternativesProps) {
  const optionsHeadingId = useId();
  const previewHeadingId = useId();
  const witnessHeadingId = useId();
  const radioGroupName = useId();

  const canReset = protectedEdges.length > 0 || isPreviewing;

  const renderExecutionOrder = (
    tasks: readonly Task[],
    readyIds: ReadonlySet<string>,
    title: string,
  ) => (
    <div className="lb-order-block">
      <div className="lb-order-header">
        <span className="lb-order-title">{title}</span>
        <span className="lb-badge lb-badge-success">
          <CheckCircle2 size={11} aria-hidden="true" />
          0 loops remaining
        </span>
      </div>
      <ol className="lb-order-list">
        {tasks.map((task, idx) => {
          const isRoot = rootKey === task.id;
          const isReady = readyIds.has(task.id);
          return (
            <li
              key={task.id}
              className={`lb-order-item ${isRoot ? 'is-root' : ''} ${isReady ? 'is-ready' : ''}`}
            >
              <span className="lb-order-step" aria-hidden="true">
                {idx + 1}
              </span>
              <button
                type="button"
                className="lb-order-task-btn"
                onClick={() => onSelectNode(task.id)}
              >
                <span className="lb-key-chip">{task.id}</span>
                <span className="lb-order-label">{task.label}</span>
              </button>
              {isReady && <span className="lb-badge lb-badge-success">Ready now</span>}
              {isRoot && <span className="lb-badge lb-badge-brand">Current</span>}
            </li>
          );
        })}
      </ol>
    </div>
  );

  // Acyclic state: show valid order directly and hide removal/candidate controls.
  if (result.status === 'acyclic') {
    const orderIds = result.solutions[0]?.order ?? [];
    const orderedTasks = orderIds.map((id) => nodeMap.get(id) ?? { id, label: id });
    const readySet = new Set(activeMetrics.readyTaskIds);

    return (
      <section className="lb-decision-section" aria-labelledby={previewHeadingId}>
        <div className="lb-section-header">
          <h2 id={previewHeadingId} className="lb-section-heading">
            Execution sequence
          </h2>
          {canReset && (
            <button
              type="button"
              className="lb-btn lb-btn-subtle lb-btn-sm"
              onClick={onResetAll}
            >
              <RotateCcw size={13} aria-hidden="true" />
              Reset
            </button>
          )}
        </div>
        {hasEdges && orderedTasks.length > 0 ? (
          renderExecutionOrder(orderedTasks, readySet, 'Valid topological order')
        ) : (
          <p className="lb-empty-note">
            Supported relationships use the standard English <strong>blocks</strong> /{' '}
            <strong>is blocked by</strong> link type. Try the practice example in the header to
            explore how LoopBreak resolves overlapping loops.
          </p>
        )}
      </section>
    );
  }

  const renderWitnessBlock = (allowDirectUnlock: boolean) => {
    if (!witnessSteps.length) return null;
    const chainText = formatWitnessChainText(witnessSteps);

    return (
      <section className="lb-decision-section" aria-labelledby={witnessHeadingId}>
        <div className="lb-section-header">
          <h2 id={witnessHeadingId} className="lb-section-heading">
            Observed cycle witness
          </h2>
          <span className="lb-badge lb-badge-danger">
            <Repeat size={11} aria-hidden="true" />
            {witnessSteps.length} {witnessSteps.length === 1 ? 'link' : 'links'}
          </span>
        </div>

        <p className="lb-witness-chain" aria-label={`Cycle path: ${chainText}`}>
          {chainText}
        </p>

        <ul className="lb-witness-steps">
          {witnessSteps.map((step) => (
            <li
              key={step.edge.id}
              className="lb-witness-step"
              onMouseEnter={() => onHighlightEdge(step.edge.id)}
              onMouseLeave={() => onHighlightEdge(null)}
            >
              <div className="lb-witness-step-text">
                <span className="lb-key-pair">
                  <span className="lb-key-chip">{step.fromTask.id}</span>
                  <span aria-hidden="true">→</span>
                  <span className="lb-key-chip">{step.toTask.id}</span>
                </span>
                <span className="lb-witness-sentence">
                  {formatRelationshipSentence(step.edge, nodeMap)}
                </span>
              </div>
              {allowDirectUnlock && step.isProtected && (
                <button
                  type="button"
                  className="lb-btn lb-btn-subtle lb-btn-sm"
                  onClick={() => onUnlockEdge(step.edge.id)}
                  aria-label={`Unlock ${step.fromTask.id} to ${step.toTask.id}`}
                >
                  <LockOpen size={12} aria-hidden="true" />
                  Unlock
                </button>
              )}
            </li>
          ))}
        </ul>
      </section>
    );
  };

  if (result.status === 'impossible') {
    return (
      <>
        {renderWitnessBlock(true)}
        <section className="lb-decision-section">
          <div className="lb-callout lb-callout-danger">
            <AlertTriangle size={16} aria-hidden="true" />
            <div>
              <p className="lb-callout-title">Protected constraints cannot all be kept</p>
              <p className="lb-callout-body">
                Every link in this witness cycle is currently locked. Unlock one link above or in
                the relationships list to let LoopBreak propose a relaxation.
              </p>
            </div>
          </div>
          {canReset && (
            <div className="lb-action-row">
              <button
                type="button"
                className="lb-btn lb-btn-secondary"
                onClick={onResetAll}
              >
                <RotateCcw size={14} aria-hidden="true" />
                Reset all locks
              </button>
            </div>
          )}
        </section>
      </>
    );
  }

  if (result.status === 'limit') {
    return (
      <>
        {renderWitnessBlock(false)}
        <section className="lb-decision-section">
          <div className="lb-callout lb-callout-warning">
            <AlertTriangle size={16} aria-hidden="true" />
            <div>
              <p className="lb-callout-title">Search bound reached (3 changes / 4,000 states)</p>
              <p className="lb-callout-body">
                This graph has more independent loops than the bounded search relaxes at once. Start
                from a smaller issue neighborhood or unlock constraints if any are active.
              </p>
            </div>
          </div>
          {canReset && (
            <div className="lb-action-row">
              <button
                type="button"
                className="lb-btn lb-btn-secondary"
                onClick={onResetAll}
              >
                <RotateCcw size={14} aria-hidden="true" />
                Reset
              </button>
            </div>
          )}
        </section>
      </>
    );
  }

  // Solved state: show equal-minimum options, before/after comparison, and simulation preview.
  const activeReadySet = new Set(activeOption?.afterMetrics.readyTaskIds ?? []);
  const chainText = formatWitnessChainText(witnessSteps);

  return (
    <>
      <section className="lb-decision-section" aria-labelledby={optionsHeadingId}>
        <div className="lb-section-header">
          <div>
            <h2 id={optionsHeadingId} className="lb-section-heading">
              {options.length > 1
                ? `Equal-minimum options (${options.length})`
                : 'Recommended change'}
            </h2>
            {protectedEdges.length > 0 ? (
              <p className="lb-section-caption">
                Keeps {protectedEdges.map(formatEdgeShortPair).join(', ')} protected.
              </p>
            ) : (
              chainText && (
                <p className="lb-section-caption">
                  Sample loop witness: <span className="lb-mono">{chainText}</span>
                </p>
              )
            )}
          </div>
          {canReset && (
            <button
              type="button"
              className="lb-btn lb-btn-subtle lb-btn-sm"
              onClick={onResetAll}
            >
              <RotateCcw size={13} aria-hidden="true" />
              Reset
            </button>
          )}
        </div>

        <fieldset className="lb-options-fieldset">
          <legend className="lb-sr-only">
            Choose a candidate set of links to relax and preview
          </legend>
          <div className="lb-options-list">
            {options.map((option) => {
              const isSelected = activeOption?.key === option.key;
              const optionId = `${radioGroupName}-${option.index}`;
              return (
                <label
                  key={option.key}
                  htmlFor={optionId}
                  className={`lb-option-card ${isSelected ? 'is-selected' : ''}`}
                >
                  <input
                    id={optionId}
                    type="radio"
                    name={radioGroupName}
                    className="lb-option-radio"
                    checked={isSelected}
                    onChange={() => onSelectCandidate(option.key)}
                  />
                  <div className="lb-option-content">
                    <div className="lb-option-top">
                      <span className="lb-option-title">
                        Option {option.index + 1} · Relax {option.removedEdges.length}{' '}
                        {option.removedEdges.length === 1 ? 'link' : 'links'}
                      </span>
                      <span className="lb-badge lb-badge-warning">
                        <Scissors size={11} aria-hidden="true" />
                        Would relax
                      </span>
                    </div>
                    <ul className="lb-option-links">
                      {option.removedEdges.map((edge) => (
                        <li
                          key={edge.id}
                          className="lb-option-link-item"
                          onMouseEnter={() => onHighlightEdge(edge.id)}
                          onMouseLeave={() => onHighlightEdge(null)}
                        >
                          <span className="lb-key-pair">
                            <span className="lb-key-chip">{edge.from}</span>
                            <span aria-hidden="true">→</span>
                            <span className="lb-key-chip">{edge.to}</span>
                          </span>
                          <span className="lb-option-link-text">
                            {formatRelationshipSentence(edge, nodeMap)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </label>
              );
            })}
          </div>
        </fieldset>

        {activeOption && (
          <div className="lb-compare-strip" aria-label="Before and after comparison">
            <div className="lb-compare-cell">
              <span className="lb-compare-label">Current</span>
              <span className="lb-compare-value">
                {originalMetrics.cyclicLinkCount} in loops · {originalMetrics.readyTaskCount} ready
              </span>
            </div>
            <ArrowRight size={14} className="lb-compare-arrow" aria-hidden="true" />
            <div className="lb-compare-cell is-after">
              <span className="lb-compare-label">After relaxing</span>
              <span className="lb-compare-value">
                {activeOption.afterMetrics.cyclicLinkCount} in loops ·{' '}
                {activeOption.afterMetrics.readyTaskCount} ready (
                {activeOption.afterMetrics.readyTaskIds.join(', ') || 'none'})
              </span>
            </div>
          </div>
        )}

        {activeOption && (
          <div className="lb-action-row">
            {!isPreviewing ? (
              <button
                ref={previewButtonRef}
                type="button"
                className="lb-btn lb-btn-primary"
                onClick={onEnterPreview}
              >
                <Eye size={14} aria-hidden="true" />
                Preview simulation
              </button>
            ) : (
              <button
                type="button"
                className="lb-btn lb-btn-secondary"
                onClick={onExitPreview}
              >
                Restore original view
              </button>
            )}
          </div>
        )}
      </section>

      {isPreviewing && activeOption && (
        <section
          className="lb-decision-section lb-preview-section"
          aria-labelledby={previewHeadingId}
        >
          <div className="lb-preview-heading-row">
            <span className="lb-badge lb-badge-simulation">Simulation</span>
            <h2 id={previewHeadingId} className="lb-section-heading">
              Proposed sequence
            </h2>
          </div>

          <p className="lb-preview-note">
            Relaxing{' '}
            <strong>
              {activeOption.removedEdges.map(formatEdgeShortPair).join(' and ')}
            </strong>{' '}
            leaves <strong>{activeOption.afterMetrics.cyclicLinkCount}</strong> circular links.
            Existing Jira links remain unchanged.
          </p>

          {protectedEdges.length > 0 && (
            <p className="lb-preview-locks">
              <Lock size={12} aria-hidden="true" />
              Preserved locks: {protectedEdges.map(formatEdgeShortPair).join(', ')}
            </p>
          )}

          {renderExecutionOrder(
            activeOption.orderedTasks,
            activeReadySet,
            'Valid execution order if relaxed',
          )}
        </section>
      )}
    </>
  );
}
