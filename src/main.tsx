import { useEffect, useRef, useState, type ComponentType } from 'react';
import { createRoot } from 'react-dom/client';
import type { PanelProps, Snapshot } from './contracts';
import { sampleEdges, sampleNodes } from './sample.mjs';
import { analyze } from './core.mjs';
import { scanJira } from './jira.mjs';
import './shell.css';

const panels = import.meta.glob<{ LoopBreakPanel: ComponentType<PanelProps> }>(
  './ui/index.tsx', { eager: true }
);
const Panel = panels['./ui/index.tsx']?.LoopBreakPanel ?? Diagnostic;
const embedded = window.self !== window.top;

function Diagnostic({ snapshot }: PanelProps) {
  const [locks, setLocks] = useState<string[]>([]);
  const result = analyze(snapshot.nodes, snapshot.edges, locks);
  const label = (id: string) => snapshot.nodes.find(node => node.id === id)?.label ?? id;
  return <section className="lb-diagnostic">
    <h2 aria-live="polite">{({
      solved: 'Minimum changes: ' + result.solutions[0]?.removed.length,
      impossible: 'Protected links form a loop',
      acyclic: 'No visible loop',
      limit: 'Search limit reached'
    })[result.status]}</h2>
    <fieldset><legend>Protect required dependencies</legend>
      {snapshot.edges.map(edge => <label key={edge.id}>
        <input type="checkbox" checked={locks.includes(edge.id)}
          onChange={event => setLocks(event.target.checked ? [...locks, edge.id] : locks.filter(id => id !== edge.id))}/>
        {edge.from} · {label(edge.from)} → {edge.to} · {label(edge.to)}
      </label>)}
    </fieldset>
    {result.solutions.map(({removed, order}) => <p key={JSON.stringify(removed)}>
      {removed.length > 0 && <>Revisit {removed.map(id => {
        const edge = snapshot.edges.find(e => e.id === id)!;
        return edge.from + ' → ' + edge.to;
      }).join(', ')}. </>}Possible order: {order.join(' → ')}
    </p>)}
    <button onClick={() => setLocks([])}>Reset</button>
  </section>;
}

function App() {
  const [snapshot, setSnapshot] = useState<Snapshot>();
  const [error, setError] = useState('');
  const generation = useRef(0);

  async function load(source: Snapshot['source']) {
    const revision = ++generation.current;
    setError('');
    setSnapshot(undefined);
    if (source === 'practice') {
      setSnapshot({source, revision, rootKey: null, nodes: sampleNodes, edges: sampleEdges, gaps: []});
      return;
    }
    const current = () => generation.current === revision;
    try {
      const { view, requestJira } = await import('@forge/bridge');
      if (!current()) return;
      void view.theme.enable().catch(() => {});
      const key = (await view.getContext()).extension.issue?.key;
      if (typeof key !== 'string' || !key) throw new Error('Missing issue context');
      const graph = await scanJira(requestJira, key, current);
      if (current()) setSnapshot({ ...graph, source, rootKey: key, revision });
    } catch {
      if (current()) setError('Could not read this Jira issue. Check access and retry, or try the example.');
    }
  }

  useEffect(() => {
    void load(embedded ? 'jira' : 'practice');
    return () => { generation.current++; };
  }, []);

  return <main className="lb-shell">
    <header className="lb-bar">
      <h1>LoopBreak</h1>
      <strong>{snapshot?.source === 'practice' ? 'Practice' : snapshot?.rootKey ?? 'Jira'}</strong>
      {embedded && <button onClick={() => load('jira')}>{snapshot?.source === 'practice' ? 'Scan Jira' : 'Refresh Jira'}</button>}
      {snapshot?.source !== 'practice' && <button onClick={() => load('practice')}>Try example</button>}
    </header>
    {error ? <p role="alert">{error}</p> : snapshot ? <>
      <p>{snapshot.nodes.length} issues · {snapshot.edges.length} links · {snapshot.source === 'jira' ? 'Visible English Blocks links only' : 'Sample data'} · Read-only simulation</p>
      {snapshot.gaps.map(gap => <p role="status" key={gap}>{gap}</p>)}
      <Panel snapshot={snapshot} key={snapshot.revision}/>
    </> : <p role="status">Scanning visible Jira dependencies…</p>}
  </main>;
}

createRoot(document.getElementById('root')!).render(<App/>);
