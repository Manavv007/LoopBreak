import { useId, type RefObject } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Eye,
  LockOpen,
  Repeat,
  RotateCcw,
  Scissors,
} from 'lucide-react';
import { resolutionText } from './impact';
import { ResolutionCopy } from './ResolutionCopy';
import type { Link, Result, Snapshot, Task } from './contracts';
import {
  formatEdgeShortPair,
  formatRelationshipSentence,
  formatWitnessChainText,
  type CandidateOption,
  type GraphMetrics,
  type WitnessStep,
} from './model';

export type AlternativesProps = {
  snapshot: Snapshot;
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

function pluralize(count: number, singular: string, plural: string): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

export function Alternatives({
  snapshot,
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
          0 circular links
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
              {isReady && <span className="lb-badge lb-badge-success">Can start now</span>}
              {isRoot && <span className="lb-badge lb-badge-brand">Current</span>}
            </li>
          );
        })}
      </ol>
    </div>
  );

  if (result.status === 'acyclic') {
    const orderIds = result.solutions[0]?.order ?? [];
    const orderedTasks = orderIds.map((id) => nodeMap.get(id) ?? { id, label: id });
    const readySet = new Set(activeMetrics.readyTaskIds);

    return (
      <section className="lb-decision-section" aria-labelledby={previewHeadingId}>
        <div className="lb-section-header">
          <h2 id={previewHeadingId} className="lb-section-heading">
            Valid execution order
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
          renderExecutionOrder(orderedTasks, readySet, 'Suggested order')
        ) : (
          <p className="lb-empty-note">
            Supported relationships use standard English <strong>blocks</strong> /{' '}
            <strong>is blocked by</strong> links. Choose <strong>Try example</strong> in the header
            to explore an overlapping dependency loop.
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
            Example dependency loop
          </h2>
          <span className="lb-badge lb-badge-danger">
            <Repeat size={11} aria-hidden="true" />
            {pluralize(witnessSteps.length, 'link', 'links')}
          </span>
        </div>

        <p className="lb-witness-chain" aria-label={`Dependency loop path: ${chainText}`}>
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
              <p className="lb-callout-title">Protected dependencies cannot all remain fixed</p>
              <p className="lb-callout-body">
                Every dependency in this loop is protected. Unlock at least one above or in the
                relationships section to see new options.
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
              <p className="lb-callout-title">Search limit reached (3 changes / 4,000 states)</p>
              <p className="lb-callout-body">
                This graph has more independent loops than the bounded search evaluates at once.
                Start from a narrower issue neighborhood or unlock constraints if any are active.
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

  const activeReadySet = new Set(activeOption?.afterMetrics.readyTaskIds ?? []);
  const singleOption = options.length === 1 ? options[0] : null;
  const copyText = activeOption
    ? resolutionText(snapshot, activeOption.removedEdges, protectedEdges, activeOption.impact)
    : '';

  return (
    <>
      <section className="lb-decision-section" aria-labelledby={optionsHeadingId}>
        <div className="lb-section-header">
          <div>
            <h2 id={optionsHeadingId} className="lb-section-heading">
              {singleOption
                ? 'Recommended change'
                : `${options.length} equivalent options`}
            </h2>
            {protectedEdges.length > 0 && (
              <p className="lb-section-caption">
                Keeping {protectedEdges.map(formatEdgeShortPair).join(', ')} protected.
              </p>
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

        {/* Single optimal solution: clean card with NO meaningless radio selector */}
        {singleOption ? (
          <div className="lb-option-card is-single is-selected">
            <div className="lb-option-content">
              <div className="lb-option-top">
                <span className="lb-option-title">
                  Reconsider {pluralize(singleOption.removedEdges.length, 'dependency', 'dependencies')}
                </span>
                <span className="lb-badge lb-badge-warning">
                  <Scissors size={11} aria-hidden="true" />
                  {isPreviewing ? 'Simulated change' : 'Suggested change'}
                </span>
              </div>
              <ul className="lb-option-links">
                {singleOption.removedEdges.map((edge) => (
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
          </div>
        ) : (
          <fieldset className="lb-options-fieldset">
            <legend className="lb-sr-only">
              Choose an equivalent option to simulate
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
                          Option {option.index + 1} · Reconsider{' '}
                          {pluralize(option.removedEdges.length, 'dependency', 'dependencies')}
                        </span>
                        <span className="lb-badge lb-badge-warning">
                          <Scissors size={11} aria-hidden="true" />
                          {isPreviewing && isSelected ? 'Simulated change' : 'Suggested'}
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
        )}

        {activeOption && (
          <>
            {activeOption.examples.length > 0 && (
              <details className="lb-proof">
                <summary>
                  {activeOption.removedEdges.length === 1 && activeOption.examples.length > 1
                    ? 'See two loops that share this dependency'
                    : 'Why this change works'}
                </summary>
                <p>Each row starts with a suggested link. Keeping it would leave this loop.</p>
                <ul>
                  {activeOption.examples.map((path, index) => (
                    <li key={index}>
                      <strong>{path[0]} → {path[1]}</strong>
                      {path.length > 2 && ' → ' + path.slice(2).join(' → ')}
                    </li>
                  ))}
                </ul>
              </details>
            )}
            <div className="lb-compare-strip" aria-label="Before and after comparison">
              <div className="lb-compare-cell">
                <span className="lb-compare-label">Before</span>
                <span className="lb-compare-value">
                  {pluralize(originalMetrics.cyclicLinkCount, 'circular link', 'circular links')} ·{' '}
                  {pluralize(originalMetrics.readyTaskCount, 'task', 'tasks')} ready
                </span>
              </div>
              <ArrowRight size={14} className="lb-compare-arrow" aria-hidden="true" />
              <div className="lb-compare-cell is-after">
                <span className="lb-compare-label">Simulated</span>
                <span className="lb-compare-value">
                  {pluralize(activeOption.afterMetrics.cyclicLinkCount, 'circular link', 'circular links')} ·{' '}
                  {pluralize(activeOption.afterMetrics.readyTaskCount, 'task', 'tasks')} ready
                </span>
              </div>
            </div>

            <p className="lb-why-note">
              {activeOption.impact.newlyReady.length
                ? <><strong>Newly ready</strong> · {activeOption.impact.newlyReady.join(', ')}</>
                : 'No additional task can start immediately.'}
              {activeOption.impact.later.length > 0 && (
                <> · {activeOption.impact.later.length} more can proceed after prerequisites.</>
              )}
            </p>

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
              <span className="lb-readonly-hint">Read-only · Jira is not changed</span>
            </div>
          </>
        )}
      </section>

      {isPreviewing && activeOption && (
        <section
          className="lb-decision-section lb-preview-section"
          aria-labelledby={previewHeadingId}
        >
          <div className="lb-preview-heading-row">
            <span className="lb-badge lb-badge-simulation">Simulation resolved</span>
            <h2 id={previewHeadingId} className="lb-section-heading">
              Valid execution order
            </h2>
          </div>

          <p className="lb-preview-note">
            Tasks in the same group can run in parallel based on visible links.
          </p>
          <ol className="lb-rounds" aria-label="One possible dependency schedule">
            {activeOption.impact.rounds.map((group, index) => (
              <li key={index}>
                <strong>{index === 0 ? 'Ready' : 'Group ' + (index + 1)}</strong>
                <div>
                  {group.map(id => (
                    <button type="button" key={id} className="lb-key-chip"
                      title={nodeMap.get(id)?.label} onClick={() => onSelectNode(id)}>
                      {id}
                    </button>
                  ))}
                </div>
              </li>
            ))}
          </ol>
          <details>
            <summary>View ordered task titles</summary>
            {renderExecutionOrder(activeOption.orderedTasks, activeReadySet, 'One valid order')}
          </details>
          <ResolutionCopy key={copyText} text={copyText} />
        </section>
      )}
    </>
  );
}
