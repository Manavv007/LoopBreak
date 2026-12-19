import test from 'node:test';
import assert from 'node:assert/strict';
import { sampleNodes, sampleEdges } from '../sample.mjs';
import { analyze } from '../core.mjs';
import { compareImpact, resolutionText, explainChanges } from './impact.ts';

test('shared dependency releases one task first and four later, including reporting', () => {
  const impact = compareImpact(sampleNodes, sampleEdges, ['AB']);
  assert.deepEqual(impact.newlyReady, ['B']);
  assert.deepEqual(impact.later, ['C','D','A','E']);
  assert.deepEqual(impact.rounds, [['B'],['C','D'],['A','E']]);
});

test('do not credit a change for an existing root, independent chain or a task still waiting', () => {
  const nodes = [...sampleNodes, {id:'F'}, {id:'G'}];
  const edges = [...sampleEdges, {id:'FB',from:'F',to:'B'}, {id:'FG',from:'F',to:'G'}];
  const impact = compareImpact(nodes, edges, ['AB']);
  assert.deepEqual(impact.newlyReady, []);
  assert.deepEqual(impact.rounds[0], ['F']);
  assert.deepEqual(impact.later, ['B','C','D','A','E']);
});

test('every protected option respects all retained links, including parallel ones', () => {
  const edges = [...sampleEdges,{id:'BC2',from:'B',to:'C'}];
  const result = analyze(sampleNodes,edges,['AB']);
  assert.equal(result.status,'solved');
  for (const {removed} of result.solutions) {
    const {rounds} = compareImpact(sampleNodes,edges,removed);
    assert.deepEqual(rounds.flat().sort(), ['A','B','C','D','E']);
    const group = id => rounds.findIndex(ids => ids.includes(id));
    for (const edge of edges) {
      if (!removed.includes(edge.id)) assert.ok(group(edge.from) < group(edge.to));
    }
  }
});

test('summary keeps partial coverage, protected pairs and simulation scope without issue titles', () => {
  const snapshot = {source:'jira',rootKey:'A',gaps:['private reason'],nodes:sampleNodes};
  const text = resolutionText(snapshot,[sampleEdges[0]],[sampleEdges[1]],compareImpact(sampleNodes,sampleEdges,['AB']));
  assert.match(text,/Partial coverage/);
  assert.match(text,/Keep protected · B → C/);
  assert.match(text,/No Jira links were changed/);
  assert.doesNotMatch(text,/Checkout|private reason/);
});

test('proof paths show the common link and exclude the other proposed changes', () => {
  assert.deepEqual(explainChanges(sampleEdges,[sampleEdges[0]]), [
    [['A','B','C','A'],['A','B','D','A']],
  ]);
  const result = analyze(sampleNodes,sampleEdges,['AB']);
  for (const {removed} of result.solutions) {
    const changes = sampleEdges.filter(edge => removed.includes(edge.id));
    const proofs = explainChanges(sampleEdges,changes);
    proofs.forEach(([path], index) => {
      assert.equal(path[0],changes[index].from);
      assert.equal(path[1],changes[index].to);
      assert.equal(path.at(-1),path[0]);
      for (let i=2; i<path.length; i++) {
        assert.ok(sampleEdges.some(e => !removed.includes(e.id) && e.from === path[i-1] && e.to === path[i]));
      }
    });
  }
});

test('proof handles self-links and does not double-count parallel return paths', () => {
  const loop = {id:'X',from:'A',to:'A'};
  assert.deepEqual(explainChanges([loop],[loop]),[[['A','A']]]);
  const pair = [{id:'1',from:'A',to:'B'},{id:'2',from:'B',to:'A'},{id:'3',from:'B',to:'A'}];
  assert.deepEqual(explainChanges(pair,[pair[0]]),[[['A','B','A']]]);
});
