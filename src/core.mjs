function inspect(nodes, edges, removed) {
  const adjacency = new Map(nodes.map(({ id }) => [id, []]));
  const incoming = new Map(nodes.map(({ id }) => [id, 0]));
  for (const edge of edges) {
    if (removed.has(edge.id)) continue;
    adjacency.get(edge.from).push(edge);
    incoming.set(edge.to, incoming.get(edge.to) + 1);
  }

  const order = nodes.filter(({ id }) => incoming.get(id) === 0).map(({ id }) => id);
  for (const id of order) {
    for (const { to } of adjacency.get(id)) {
      incoming.set(to, incoming.get(to) - 1);
      if (incoming.get(to) === 0) order.push(to);
    }
  }
  if (order.length === nodes.length) return { order, cycle: [] };

  const visited = new Set();
  const path = [];
  const active = new Map();
  function visit(id) {
    active.set(id, path.length);
    visited.add(id);
    for (const edge of adjacency.get(id)) {
      if (active.has(edge.to)) {
        return [...path.slice(active.get(edge.to)), edge].map(({ id }) => id);
      }
      if (visited.has(edge.to)) continue;
      path.push(edge);
      const cycle = visit(edge.to);
      if (cycle.length) return cycle;
      path.pop();
    }
    active.delete(id);
    return [];
  }
  for (const { id } of nodes) {
    if (visited.has(id)) continue;
    const cycle = visit(id);
    if (cycle.length) return { order: [], cycle };
  }
  throw new Error('Expected a cycle in the remaining graph');
}

export function analyze(nodes, edges, protectedIds = []) {
  const nodeIds = new Set(nodes.map(({ id }) => id));
  if (nodes.length !== nodeIds.size ||
      new Set(edges.map(({ id }) => id)).size !== edges.length ||
      edges.some(({ from, to }) => !nodeIds.has(from) || !nodeIds.has(to))) {
    throw new Error('Graph IDs must be unique and edges must refer to existing nodes');
  }

  const initial = inspect(nodes, edges, new Set());
  if (!initial.cycle.length) {
    return { status: 'acyclic', cycle: [], solutions: [{ removed: [], order: initial.order }] };
  }

  const locked = new Set(protectedIds);
  const optional = edges.filter(({ id }) => !locked.has(id)).map(({ id }) => id);
  const mandatory = inspect(nodes, edges, new Set(optional));
  if (mandatory.cycle.length) {
    return { status: 'impossible', cycle: mandatory.cycle, solutions: [] };
  }

  const solutions = [];
  const seen = new Set();
  const maxStates = 4000;
  let inspected = 0;
  function search(removed, remaining) {
    if (solutions.length === 3 || inspected >= maxStates) return;
    const key = JSON.stringify([...removed].sort());
    if (seen.has(key)) return;
    seen.add(key);
    inspected++;
    const { cycle, order } = inspect(nodes, edges, removed);
    if (!cycle.length) {
      solutions.push({ removed: [...removed], order });
      return;
    }
    if (remaining === 0) return;
    for (const id of cycle) {
      if (!locked.has(id)) search(new Set([...removed, id]), remaining - 1);
    }
  }

  for (let limit = 1; limit <= 3; limit++) {
    seen.clear();
    search(new Set(), limit);
    if (solutions.length) return { status: 'solved', cycle: initial.cycle, solutions };
    if (inspected >= maxStates) break;
  }
  return { status: 'limit', cycle: initial.cycle, solutions: [] };
}

// A retained edge u → v lies on a cycle exactly when v can reach u.
// Cache reachability by start node so parallel edges share the traversal.
export function cyclicEdgeIds(nodes, edges, removedIds = []) {
  const removed = new Set(removedIds);
  const retained = edges.filter(edge => !removed.has(edge.id));
  const adjacency = new Map(nodes.map(({id}) => [id, []]));
  for (const {from, to} of retained) {
    if (!adjacency.has(from) || !adjacency.has(to)) {
      throw new Error('Cycle analysis requires both endpoints of each link');
    }
    adjacency.get(from).push(to);
  }

  const reachable = new Map();
  for (const {to} of retained) {
    if (reachable.has(to)) continue;
    const visited = new Set([to]);
    for (const id of visited) {
      for (const next of adjacency.get(id)) visited.add(next);
    }
    reachable.set(to, visited);
  }
  return retained.filter(({from, to}) => reachable.get(to).has(from)).map(edge => edge.id);
}
