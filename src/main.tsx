import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { Snapshot } from './contracts';
import { sampleEdges, sampleNodes } from './sample.mjs';
import { LoopBreakPanel } from './ui';
import { scanJira, ScanError } from './jira.mjs';
import './shell.css';

const embedded = window.self !== window.top;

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
      if (current()) setSnapshot({ ...graph, source, rootKey: graph.nodes[0]?.id ?? key, revision });
    } catch (cause) {
      if (current()) setError(cause instanceof ScanError ? cause.message : 'Could not read this Jira issue. Check access and retry, or try the example.');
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
      {embedded && <button disabled={!snapshot && !error} onClick={() => load('jira')}>{snapshot?.source === 'practice' ? 'Scan Jira' : 'Refresh Jira'}</button>}
      {snapshot?.source !== 'practice' && <button onClick={() => load('practice')}>Try example</button>}
    </header>
    {error ? <p role="alert">{error}</p> : snapshot ? <>
      <p>{snapshot.nodes.length} issues · {snapshot.edges.length} links · {snapshot.source === 'jira' ? 'Visible English Blocks links only' : 'Sample data'} · Read-only simulation</p>
      <LoopBreakPanel snapshot={snapshot} key={snapshot.revision}/>
    </> : <p role="status">Scanning visible Jira dependencies…</p>}
  </main>;
}

createRoot(document.getElementById('root')!).render(<App/>);
