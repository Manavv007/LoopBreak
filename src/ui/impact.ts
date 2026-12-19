import type { Link, Snapshot, Task } from './contracts';

// Each round contains tasks with no incoming links from unfinished work.
// Cycles and everything waiting on them stay in the remainder.
function schedule(nodes: readonly Task[], edges: readonly Link[], removed: ReadonlySet<string>) {
  const incoming = new Map(nodes.map(node => [node.id, 0]));
  const outgoing = new Map(nodes.map(node => [node.id, [] as string[]]));
  for (const {id, from, to} of edges) {
    if (removed.has(id)) continue;
    outgoing.get(from)!.push(to);
    incoming.set(to, incoming.get(to)! + 1);
  }
  const rounds: string[][] = [];
  let ready = [...incoming.keys()].filter(id => incoming.get(id) === 0);
  while (ready.length) {
    rounds.push(ready.sort());
    const next: string[] = [];
    for (const id of ready) {
      incoming.delete(id);
      for (const target of outgoing.get(id)!) {
        const count = incoming.get(target)! - 1;
        incoming.set(target, count);
        if (count === 0) next.push(target);
      }
    }
    ready = next;
  }
  return {rounds, waiting: new Set(incoming.keys())};
}

export function compareImpact(nodes: readonly Task[], edges: readonly Link[], removed: readonly string[]) {
  const before = schedule(nodes, edges, new Set());
  const after = schedule(nodes, edges, new Set(removed));
  const alreadyReady = new Set(before.rounds[0]);
  return {
    rounds: after.rounds,
    newlyReady: (after.rounds[0] ?? []).filter(id => !alreadyReady.has(id)),
    later: after.rounds.slice(1).flat().filter(id => before.waiting.has(id)),
  };
}

export type Impact = ReturnType<typeof compareImpact>;

export function resolutionText(
  snapshot: Snapshot, changes: readonly Link[], locks: readonly Link[], impact: Impact,
) {
  const pair = (link: Link) => link.from + ' → ' + link.to;
  const source = snapshot.source === 'practice' ? 'Practice example' : 'Jira · ' + snapshot.rootKey;
  return [
    'LoopBreak · ' + source + ' · Read-only simulation',
    snapshot.gaps.length ? 'Partial coverage. Only visible Blocks links were checked.' : 'Scope limited to visible Blocks links.',
    'Reconsider ' + changes.map(pair).join(', ') + ' to clear all visible loops.',
    locks.length ? 'Keep protected · ' + locks.map(pair).join(', ') : '',
    'Newly ready · ' + (impact.newlyReady.join(', ') || 'None'),
    impact.later.length ? 'Can proceed after prerequisites · ' + impact.later.join(', ') : '',
    'One possible sequence of groups · ' + impact.rounds.map(group => group.join(' + ')).join(' → '),
    'No Jira links were changed.',
  ].filter(Boolean).join('\n');
}

// Restoring any one link of a minimum solution must close a loop in the
// retained graph. Show up to two distinct task paths, never a total count.
export function explainChanges(edges: readonly Link[], changes: readonly Link[]) {
  const removed = new Set(changes.map(edge => edge.id));
  const outgoing = new Map<string, Set<string>>();
  for (const {id, from, to} of edges) {
    if (removed.has(id)) continue;
    if (!outgoing.has(from)) outgoing.set(from, new Set());
    outgoing.get(from)!.add(to);
  }
  return changes.map(({from, to}) => {
    const findPath = (skipFrom?: string, skipTo?: string) => {
      const seen = new Set([to]);
      const queue = [[to]];
      for (const path of queue) {
        const current = path[path.length - 1];
        if (current === from) return path;
        for (const next of outgoing.get(current) ?? []) {
          if (seen.has(next) || (current === skipFrom && next === skipTo)) continue;
          seen.add(next);
          queue.push([...path, next]);
        }
      }
    };
    const first = findPath();
    if (!first) return [];
    const paths = [[from, ...first]];
    if (changes.length === 1) {
      for (let i = 1; i < first.length; i++) {
        const second = findPath(first[i - 1], first[i]);
        if (second) {
          paths.push([from, ...second]);
          break;
        }
      }
    }
    return paths;
  });
}
