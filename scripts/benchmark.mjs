import { cpus, platform, arch } from 'node:os';
import { performance } from 'node:perf_hooks';
import { analyze, cyclicEdgeIds } from '../src/core.mjs';
import { sampleNodes, sampleEdges } from '../src/sample.mjs';

const tasks = Array.from({length:20}, (_, i) => ({id:String(i)}));
function link(from, to) {
  return {id: from + '-' + to, from:String(from), to:String(to)};
}
const ring = tasks.map((_, i) => link(i, (i + 1) % tasks.length));
const dense = tasks.flatMap(({id}) => tasks.filter(n => n.id !== id).map(n => link(id, n.id)));
const cases = [
  ['Practice', sampleNodes, sampleEdges, []],
  ['Shared link locked', sampleNodes, sampleEdges, ['AB']],
  ['Mandatory loop', sampleNodes, sampleEdges, ['AB','BC','CA']],
  ['Chain', tasks, ring.slice(0,-1), []],
  ['Ring', tasks, ring, []],
  ['Dense', tasks, dense, []],
];

console.log(process.version, platform(), arch(), cpus()[0]?.model);
for (const [name,nodes,edges,locks] of cases) {
  const run = () => {
    const result = analyze(nodes, edges, locks);
    cyclicEdgeIds(nodes, edges, result.solutions[0]?.removed);
    return result.status;
  };
  for (let n = 0; n < 20; n++) run();
  const times = Array.from({length:30}, () => {
    const start = performance.now();
    run();
    return performance.now() - start;
  }).sort((a,b) => a-b);
  console.log(name, nodes.length, edges.length, run(), 'median ms', ((times[14]+times[15])/2).toFixed(3),
    'p95 ms', times[28].toFixed(3));
}
