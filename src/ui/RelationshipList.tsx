import { useId } from 'react';
import { Lock, LockOpen, Repeat, Scissors } from 'lucide-react';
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
    <section className="lb-card lb-relationships-card" aria-labelledby={headingId}>
      <div className="lb-section-header">
        <div>
          <h2 id={headingId} className="lb-section-heading">
            Blocking relationships ({edges.length})
          </h2>
          <p className="lb-section-caption">
            Protect links that cannot move. LoopBreak recalculates locally with zero extra Jira reads.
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
            const showWitness = Boolean(meta?.inWitness) && !(isPreviewing && isProposed);
            const sentence = formatRelationshipSentence(edge, nodeMap);
            const checkboxId = `lb-protect-${edge.id}`;

            const rowClasses = [
              'lb-rel-row',
              isProtected ? 'is-protected' : '',
              isProposed ? 'is-proposed' : '',
              showWitness ? 'is-witness' : '',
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
                        {isProtected && (
                          <span className="lb-badge lb-badge-protected">
                            <Lock size={11} aria-hidden="true" />
                            Protected
                          </span>
                        )}
                        {!isProtected && isProposed && (
                          <span className="lb-badge lb-badge-warning">
                            <Scissors size={11} aria-hidden="true" />
                            Would relax
                          </span>
                        )}
                        {showWitness && (
                          <span className="lb-badge lb-badge-danger">
                            <Repeat size={11} aria-hidden="true" />
                            In loop
                          </span>
                        )}
                        {!isProtected && !isProposed && !showWitness && (
                          <span className="lb-rel-hint">
                            <LockOpen size={11} aria-hidden="true" />
                            Flexible
                          </span>
                        )}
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
