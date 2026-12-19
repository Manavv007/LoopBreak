import { useId, useState } from 'react';
import { ChevronDown, ChevronUp, Lock, Repeat, RotateCcw, Scissors } from 'lucide-react';
import type { Link, Task } from './contracts';
import {
  formatRelationshipSentence,
  sortEdgesForDisplay,
  type EdgeVisualMeta,
} from './model';

export type RelationshipListProps = {
  edges: readonly Link[];
  nodeMap: ReadonlyMap<string, Task>;
  edgeMetaById: ReadonlyMap<string, EdgeVisualMeta>;
  protectedSet: ReadonlySet<string>;
  isPreviewing: boolean;
  highlightedEdgeId: string | null;
  onToggleProtect: (edgeId: string) => void;
  onClearLocks: () => void;
  onHighlightEdge: (edgeId: string | null) => void;
};

export function RelationshipList({
  edges,
  nodeMap,
  edgeMetaById,
  protectedSet,
  isPreviewing,
  highlightedEdgeId,
  onToggleProtect,
  onClearLocks,
  onHighlightEdge,
}: RelationshipListProps) {
  const [isOpen, setIsOpen] = useState(false);
  const headingId = useId();
  const contentId = useId();
  const orderedEdges = sortEdgesForDisplay(edges, edgeMetaById);
  const protectedCount = protectedSet.size;

  return (
    <section className="lb-decision-section lb-relationships-section" aria-labelledby={headingId}>
      <div className="lb-rel-header-bar">
        <button
          id={headingId}
          type="button"
          className="lb-rel-toggle-btn"
          aria-expanded={isOpen}
          aria-controls={contentId}
          onClick={() => setIsOpen((prev) => !prev)}
        >
          <span className="lb-rel-toggle-title">
            Protect relationships ({edges.length})
          </span>
          <span className="lb-rel-toggle-meta">
            <span
              className={`lb-badge ${protectedCount > 0 ? 'lb-badge-protected' : 'lb-badge-neutral'}`}
            >
              {protectedCount > 0 && <Lock size={10} aria-hidden="true" />}
              {protectedCount} protected
            </span>
            {isOpen ? (
              <ChevronUp size={15} aria-hidden="true" />
            ) : (
              <ChevronDown size={15} aria-hidden="true" />
            )}
          </span>
        </button>
      </div>

      <div id={contentId} hidden={!isOpen} className="lb-rel-collapsible-body">
        <div className="lb-rel-subbar">
          <p className="lb-section-caption">
            Check dependencies you cannot change to recalculate options locally.
          </p>
          {protectedCount > 0 && (
            <button
              type="button"
              className="lb-btn lb-btn-subtle lb-btn-sm"
              onClick={onClearLocks}
            >
              <RotateCcw size={12} aria-hidden="true" />
              Clear locks
            </button>
          )}
        </div>

        {orderedEdges.length === 0 ? (
          <p className="lb-empty-note">
            No visible blocking dependencies to protect in this view.
          </p>
        ) : (
          <ul className="lb-rel-list">
            {orderedEdges.map((edge) => {
              const meta = edgeMetaById.get(edge.id);
              const isProtected = protectedSet.has(edge.id);
              const isProposed = Boolean(meta?.isProposedRemoval);
              const inActiveCycle = Boolean(meta?.inCycle);
              const sentence = formatRelationshipSentence(edge, nodeMap);
              const checkboxId = `lb-protect-${edge.id}`;

              const rowClasses = [
                'lb-rel-row',
                isProtected ? 'is-protected' : '',
                isProposed ? 'is-proposed' : '',
                inActiveCycle ? 'is-cycle' : '',
                highlightedEdgeId === edge.id ? 'is-highlighted' : '',
              ]
                .filter(Boolean)
                .join(' ');

              return (
                <li
                  key={edge.id}
                  className={rowClasses}
                  onMouseEnter={() => onHighlightEdge(edge.id)}
                  onMouseLeave={() => onHighlightEdge(null)}
                >
                  <label className="lb-rel-control" htmlFor={checkboxId}>
                    <input
                      id={checkboxId}
                      type="checkbox"
                      className="lb-rel-checkbox"
                      checked={isProtected}
                      onChange={() => onToggleProtect(edge.id)}
                    />
                    <span className="lb-rel-body">
                      <span className="lb-rel-sentence">{sentence}</span>
                      <span className="lb-rel-meta">
                        <span className="lb-key-pair">
                          <span className="lb-key-chip">{edge.from}</span>
                          <span aria-hidden="true">→</span>
                          <span className="lb-key-chip">{edge.to}</span>
                        </span>
                        <span className="lb-rel-badges">
                          {isProtected ? (
                            <span className="lb-badge lb-badge-protected">
                              <Lock size={10} aria-hidden="true" />
                              Protected
                            </span>
                          ) : isProposed ? (
                            <span className="lb-badge lb-badge-warning">
                              <Scissors size={10} aria-hidden="true" />
                              {isPreviewing ? 'Simulated' : 'Suggested'}
                            </span>
                          ) : inActiveCycle ? (
                            <span className="lb-badge lb-badge-danger">
                              <Repeat size={10} aria-hidden="true" />
                              Circular
                            </span>
                          ) : null}
                        </span>
                      </span>
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
