import { useId } from 'react';
import { Lock, Repeat, Scissors } from 'lucide-react';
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
  onHighlightEdge,
}: RelationshipListProps) {
  const headingId = useId();
  const orderedEdges = sortEdgesForDisplay(edges, edgeMetaById);

  return (
    <section className="lb-decision-section lb-relationships-section" aria-labelledby={headingId}>
      <div className="lb-section-header">
        <div>
          <h2 id={headingId} className="lb-section-heading">
            Blocking relationships ({edges.length})
          </h2>
          <p className="lb-section-caption">
            Check a link to protect it and recompute alternatives locally.
          </p>
        </div>
      </div>

      {orderedEdges.length === 0 ? (
        <p className="lb-empty-note">
          No visible blocking links to inspect in this snapshot.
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
                            {isPreviewing ? 'Relaxed' : 'Would relax'}
                          </span>
                        ) : inActiveCycle ? (
                          <span className="lb-badge lb-badge-danger">
                            <Repeat size={10} aria-hidden="true" />
                            In loop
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
    </section>
  );
}
