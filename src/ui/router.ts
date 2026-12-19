import type { Link } from './contracts';

export type PortSide = 'top' | 'right' | 'bottom' | 'left';

export type Point = {
  x: number;
  y: number;
};

export type NodeRect = {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
};

export type RoutedEdge = {
  id: string;
  from: string;
  to: string;
  sourceSide: PortSide;
  targetSide: PortSide;
  points: Point[];
  path: string;
  labelHalfWidth: number;
  labelX: number;
  labelY: number;
  isSelfLoop: boolean;
};

export type RouteIntersection = {
  edgeId: string;
  nodeId: string;
  segmentIndex: number;
};

const OBSTACLE_PAD = 14;
const STUB_LEN = 16;
const CORNER_RADIUS = 10;
const TURN_PENALTY = 64;
const LANE_REUSE_PENALTY = 18;
const OUTER_LANE_STEP = 28;
// Allow room for both monospace issue keys, the arrow, padding and a state icon.
function labelRadius(edge: Link) {
  return Math.ceil(((edge.from.length + edge.to.length + 3) * 7.5 + 30) / 2);
}
const LABEL_HALF_H = 12;

type Segment = {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
};

function dedupeSorted(values: number[], minGap = 3): number[] {
  const sorted = [...values].sort((a, b) => a - b);
  const out: number[] = [];
  for (const v of sorted) {
    if (out.length === 0 || v - out[out.length - 1] >= minGap) {
      out.push(v);
    }
  }
  return out;
}

function segmentIntersectsRect(seg: Segment, rect: NodeRect, pad: number): boolean {
  const minX = Math.min(seg.x1, seg.x2);
  const maxX = Math.max(seg.x1, seg.x2);
  const minY = Math.min(seg.y1, seg.y2);
  const maxY = Math.max(seg.y1, seg.y2);

  const rx1 = rect.x - pad;
  const ry1 = rect.y - pad;
  const rx2 = rect.x + rect.width + pad;
  const ry2 = rect.y + rect.height + pad;

  // Strict interior check (touching border outside padding is allowed only if pad <= 0).
  return maxX > rx1 && minX < rx2 && maxY > ry1 && minY < ry2;
}

function rectsOverlap(
  ax: number,
  ay: number,
  aw: number,
  ah: number,
  bx: number,
  by: number,
  bw: number,
  bh: number,
): boolean {
  return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
}

function getPortPoint(rect: NodeRect, side: PortSide, ratio: number): Point {
  const clamped = Math.max(0.18, Math.min(0.82, ratio));
  switch (side) {
    case 'top':
      return { x: rect.x + rect.width * clamped, y: rect.y };
    case 'bottom':
      return { x: rect.x + rect.width * clamped, y: rect.y + rect.height };
    case 'left':
      return { x: rect.x, y: rect.y + rect.height * clamped };
    case 'right':
      return { x: rect.x + rect.width, y: rect.y + rect.height * clamped };
  }
}

function getStubPoint(port: Point, side: PortSide, len = STUB_LEN): Point {
  switch (side) {
    case 'top':
      return { x: port.x, y: port.y - len };
    case 'bottom':
      return { x: port.x, y: port.y + len };
    case 'left':
      return { x: port.x - len, y: port.y };
    case 'right':
      return { x: port.x + len, y: port.y };
  }
}

function chooseSides(
  from: NodeRect,
  to: NodeRect,
  rankdir: 'LR' | 'TB',
): { sourceSide: PortSide; targetSide: PortSide; isBackward: boolean } {
  const fcx = from.x + from.width / 2;
  const fcy = from.y + from.height / 2;
  const tcx = to.x + to.width / 2;
  const tcy = to.y + to.height / 2;

  if (rankdir === 'TB') {
    if (from.y + from.height <= to.y - 2) {
      return { sourceSide: 'bottom', targetSide: 'top', isBackward: false };
    }
    if (to.y + to.height <= from.y - 2) {
      // Returning edge: exit bottom or outer side and re-enter top cleanly around obstacles.
      const exitSide: PortSide = fcx >= tcx ? 'right' : 'left';
      return { sourceSide: exitSide, targetSide: 'top', isBackward: true };
    }
    return {
      sourceSide: fcx <= tcx ? 'right' : 'left',
      targetSide: fcx <= tcx ? 'left' : 'right',
      isBackward: false,
    };
  }

  // LR layout
  if (from.x + from.width <= to.x - 2) {
    return { sourceSide: 'right', targetSide: 'left', isBackward: false };
  }
  if (to.x + to.width <= from.x - 2) {
    // Returning edge: exit bottom and enter left/bottom around lower outer lanes.
    return { sourceSide: 'bottom', targetSide: 'left', isBackward: true };
  }
  return {
    sourceSide: fcy <= tcy ? 'bottom' : 'top',
    targetSide: fcy <= tcy ? 'top' : 'bottom',
    isBackward: false,
  };
}

function simplifyOrthogonal(points: Point[]): Point[] {
  if (points.length <= 2) return points;
  const deduped: Point[] = [points[0]];
  for (let i = 1; i < points.length; i++) {
    const prev = deduped[deduped.length - 1];
    const curr = points[i];
    if (Math.hypot(curr.x - prev.x, curr.y - prev.y) > 0.5) {
      deduped.push(curr);
    }
  }
  if (deduped.length <= 2) return deduped;

  const out: Point[] = [deduped[0]];
  for (let i = 1; i < deduped.length - 1; i++) {
    const a = out[out.length - 1];
    const b = deduped[i];
    const c = deduped[i + 1];
    const sameX = Math.abs(a.x - b.x) < 0.8 && Math.abs(b.x - c.x) < 0.8;
    const sameY = Math.abs(a.y - b.y) < 0.8 && Math.abs(b.y - c.y) < 0.8;
    if (!sameX && !sameY) {
      out.push(b);
    }
  }
  out.push(deduped[deduped.length - 1]);
  return out;
}

/**
 * Converts a sequence of orthogonal waypoints into a crisp rounded-corner SVG path.
 */
export function buildRoundedOrthogonalPath(
  points: readonly Point[],
  radius = CORNER_RADIUS,
): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;

  let d = `M ${round1(points[0].x)} ${round1(points[0].y)}`;
  for (let i = 1; i < points.length - 1; i++) {
    const prev = points[i - 1];
    const curr = points[i];
    const next = points[i + 1];

    const dx1 = curr.x - prev.x;
    const dy1 = curr.y - prev.y;
    const len1 = Math.hypot(dx1, dy1);
    const dx2 = next.x - curr.x;
    const dy2 = next.y - curr.y;
    const len2 = Math.hypot(dx2, dy2);

    const r = Math.min(radius, len1 / 2, len2 / 2);
    if (r < 0.5 || len1 < 0.5 || len2 < 0.5) {
      d += ` L ${round1(curr.x)} ${round1(curr.y)}`;
      continue;
    }

    const sx = curr.x - (dx1 / len1) * r;
    const sy = curr.y - (dy1 / len1) * r;
    const ex = curr.x + (dx2 / len2) * r;
    const ey = curr.y + (dy2 / len2) * r;

    d += ` L ${round1(sx)} ${round1(sy)} Q ${round1(curr.x)} ${round1(curr.y)} ${round1(ex)} ${round1(ey)}`;
  }

  const last = points[points.length - 1];
  d += ` L ${round1(last.x)} ${round1(last.y)}`;
  return d;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function nearestIndex(sorted: number[], target: number): number {
  let best = 0;
  let bestDiff = Infinity;
  for (let i = 0; i < sorted.length; i++) {
    const diff = Math.abs(sorted[i] - target);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = i;
    }
  }
  return best;
}

function segmentUsageKey(ax: number, ay: number, bx: number, by: number): string {
  const x1 = Math.round(ax);
  const y1 = Math.round(ay);
  const x2 = Math.round(bx);
  const y2 = Math.round(by);
  if (x1 < x2 || (x1 === x2 && y1 <= y2)) {
    return `${x1},${y1}:${x2},${y2}`;
  }
  return `${x2},${y2}:${x1},${y1}`;
}

function routeOrthogonalAStar(
  start: Point,
  goal: Point,
  xs: number[],
  ys: number[],
  obstacles: readonly NodeRect[],
  endpointRects: readonly NodeRect[],
  usedSegments: ReadonlyMap<string, number>,
  preferDir: 'h' | 'v',
): Point[] {
  const sx = nearestIndex(xs, start.x);
  const sy = nearestIndex(ys, start.y);
  const gx = nearestIndex(xs, goal.x);
  const gy = nearestIndex(ys, goal.y);

  const width = xs.length;
  const height = ys.length;
  const encode = (ix: number, iy: number, dir: number) => (iy * width + ix) * 3 + dir;

  const gScore = new Map<number, number>();
  const cameFrom = new Map<number, number>();
  const closed = new Set<number>();

  // dir: 0 = start/none, 1 = horizontal, 2 = vertical
  type HeapItem = { key: number; ix: number; iy: number; dir: number; f: number; g: number };
  const open: HeapItem[] = [];

  const startKey = encode(sx, sy, 0);
  const h = (ix: number, iy: number) => Math.abs(xs[ix] - xs[gx]) + Math.abs(ys[iy] - ys[gy]);
  gScore.set(startKey, 0);
  open.push({ key: startKey, ix: sx, iy: sy, dir: 0, f: h(sx, sy), g: 0 });

  const neighbors = [
    { dx: 1, dy: 0, dir: 1 },
    { dx: -1, dy: 0, dir: 1 },
    { dx: 0, dy: 1, dir: 2 },
    { dx: 0, dy: -1, dir: 2 },
  ];

  const isBlocked = (x1: number, y1: number, x2: number, y2: number): boolean => {
    const seg: Segment = { x1, y1, x2, y2 };
    for (const obs of obstacles) {
      if (segmentIntersectsRect(seg, obs, OBSTACLE_PAD)) return true;
    }
    // Also disallow cutting straight through the interior of source or target nodes.
    for (const endRect of endpointRects) {
      if (segmentIntersectsRect(seg, endRect, -1)) return true;
    }
    return false;
  };

  let goalKey = -1;
  let iterations = 0;
  const maxIterations = Math.min(20000, width * height * 12);

  while (open.length > 0 && iterations++ < maxIterations) {
    let bestIdx = 0;
    for (let i = 1; i < open.length; i++) {
      if (open[i].f < open[bestIdx].f) bestIdx = i;
    }
    const current = open.splice(bestIdx, 1)[0];
    if (closed.has(current.key)) continue;
    closed.add(current.key);

    if (current.ix === gx && current.iy === gy) {
      goalKey = current.key;
      break;
    }

    const cx = xs[current.ix];
    const cy = ys[current.iy];

    for (const { dx, dy, dir } of neighbors) {
      const nix = current.ix + dx;
      const niy = current.iy + dy;
      if (nix < 0 || nix >= width || niy < 0 || niy >= height) continue;

      const nx = xs[nix];
      const ny = ys[niy];
      if (isBlocked(cx, cy, nx, ny)) continue;

      const dist = Math.abs(nx - cx) + Math.abs(ny - cy);
      let stepCost = dist;
      if (current.dir !== 0 && current.dir !== dir) {
        stepCost += TURN_PENALTY;
      } else if (current.dir === 0) {
        const isH = dir === 1;
        if ((preferDir === 'h' && !isH) || (preferDir === 'v' && isH)) {
          stepCost += 12;
        }
      }

      const usage = usedSegments.get(segmentUsageKey(cx, cy, nx, ny)) ?? 0;
      if (usage > 0) {
        stepCost += LANE_REUSE_PENALTY * usage + dist * 0.65 * usage;
      }

      const nKey = encode(nix, niy, dir);
      if (closed.has(nKey)) continue;
      const tentativeG = current.g + stepCost;
      const prevG = gScore.get(nKey);
      if (prevG === undefined || tentativeG < prevG) {
        cameFrom.set(nKey, current.key);
        gScore.set(nKey, tentativeG);
        open.push({ key: nKey, ix: nix, iy: niy, dir, f: tentativeG + h(nix, niy), g: tentativeG });
      }
    }
  }

  if (goalKey === -1) {
    // Guaranteed outer-corridor fallback avoiding all node bounding boxes.
    const minX = xs[0];
    const maxX = xs[xs.length - 1];
    const minY = ys[0];
    const maxY = ys[ys.length - 1];
    const escY = Math.abs(start.y - maxY) + Math.abs(goal.y - maxY) <=
      Math.abs(start.y - minY) + Math.abs(goal.y - minY)
      ? maxY
      : minY;
    const escX = Math.abs(start.x - maxX) + Math.abs(goal.x - maxX) <=
      Math.abs(start.x - minX) + Math.abs(goal.x - minX)
      ? maxX
      : minX;
    return preferDir === 'v'
      ? [start, { x: escX, y: start.y }, { x: escX, y: goal.y }, goal]
      : [start, { x: start.x, y: escY }, { x: goal.x, y: escY }, goal];
  }

  const pts: Point[] = [];
  let cursor: number | undefined = goalKey;
  while (cursor !== undefined) {
    const cell = Math.floor(cursor / 3);
    const iy = Math.floor(cell / width);
    const ix = cell % width;
    pts.push({ x: xs[ix], y: ys[iy] });
    cursor = cameFrom.get(cursor);
  }
  pts.reverse();
  return pts;
}

function chooseLabelPosition(
  points: readonly Point[],
  nodeRects: readonly NodeRect[],
  halfWidth: number,
  placedLabels: readonly { x: number; y: number; w: number; h: number }[],
): Point {
  const candidates: { p: Point; score: number }[] = [];

  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len < 16) continue;
    const samples = len > 110 ? [0.5, 0.35, 0.65] : [0.5];
    for (const t of samples) {
      const p = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
      const lx = p.x - halfWidth;
      const ly = p.y - LABEL_HALF_H;
      const lw = halfWidth * 2;
      const lh = LABEL_HALF_H * 2;

      let penalty = 0;
      for (const nr of nodeRects) {
        if (rectsOverlap(lx, ly, lw, lh, nr.x - 4, nr.y - 4, nr.width + 8, nr.height + 8)) {
          penalty += 10000;
        }
      }
      for (const pl of placedLabels) {
        if (rectsOverlap(lx, ly, lw, lh, pl.x - 4, pl.y - 4, pl.w + 8, pl.h + 8)) {
          penalty += 3000;
        }
      }
      // Prefer longer segments and central sample (0.5).
      const lengthBonus = Math.min(len, 220) * 0.6;
      const centerBonus = t === 0.5 ? 18 : 0;
      candidates.push({ p, score: penalty - lengthBonus - centerBonus });
    }
  }

  if (candidates.length === 0) {
    const mid = points[Math.floor(points.length / 2)] ?? { x: 0, y: 0 };
    return mid;
  }
  candidates.sort((a, b) => a.score - b.score);
  return candidates[0].p;
}

/**
 * Computes deterministic, obstacle-aware orthogonal rounded routes for every edge.
 */
export function routeGraphEdges(
  nodeRects: readonly NodeRect[],
  edges: readonly Link[],
  rankdir: 'LR' | 'TB',
): Map<string, RoutedEdge> {
  const rectById = new Map(nodeRects.map((rect) => [rect.id, rect]));
  const routed = new Map<string, RoutedEdge>();
  if (nodeRects.length === 0 || edges.length === 0) return routed;

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const r of nodeRects) {
    if (r.x < minX) minX = r.x;
    if (r.y < minY) minY = r.y;
    if (r.x + r.width > maxX) maxX = r.x + r.width;
    if (r.y + r.height > maxY) maxY = r.y + r.height;
  }

  // Classify edges and group ports per (nodeId, side) for even face distribution.
  type EdgePlan = {
    edge: Link;
    from: NodeRect;
    to: NodeRect;
    sourceSide: PortSide;
    targetSide: PortSide;
    isBackward: boolean;
    parallelIndex: number;
    parallelCount: number;
  };

  const plans: EdgePlan[] = [];
  const selfLoops: { edge: Link; rect: NodeRect }[] = [];
  const dirCounts = new Map<string, Link[]>();

  for (const edge of edges) {
    const from = rectById.get(edge.from);
    const to = rectById.get(edge.to);
    if (!from || !to) continue;
    if (edge.from === edge.to) {
      selfLoops.push({ edge, rect: from });
      continue;
    }
    const key = `${edge.from}\0${edge.to}`;
    const list = dirCounts.get(key);
    if (list) list.push(edge);
    else dirCounts.set(key, [edge]);
  }

  for (const edge of edges) {
    if (edge.from === edge.to) continue;
    const from = rectById.get(edge.from);
    const to = rectById.get(edge.to);
    if (!from || !to) continue;
    const { sourceSide, targetSide, isBackward } = chooseSides(from, to, rankdir);
    const group = dirCounts.get(`${edge.from}\0${edge.to}`) ?? [edge];
    plans.push({
      edge,
      from,
      to,
      sourceSide,
      targetSide,
      isBackward,
      parallelIndex: group.findIndex((item) => item.id === edge.id),
      parallelCount: group.length,
    });
  }

  // Sort deterministically: forward edges first, backward edges next, so feedback edges use outer lanes cleanly.
  plans.sort((a, b) => {
    if (a.isBackward !== b.isBackward) return a.isBackward ? 1 : -1;
    return a.edge.id < b.edge.id ? -1 : a.edge.id > b.edge.id ? 1 : 0;
  });

  // Assign port ratios evenly per (node, side).
  const sourcePortGroups = new Map<string, EdgePlan[]>();
  const targetPortGroups = new Map<string, EdgePlan[]>();
  for (const plan of plans) {
    const sk = `${plan.edge.from}:${plan.sourceSide}`;
    const tk = `${plan.edge.to}:${plan.targetSide}`;
    const sList = sourcePortGroups.get(sk);
    if (sList) sList.push(plan);
    else sourcePortGroups.set(sk, [plan]);
    const tList = targetPortGroups.get(tk);
    if (tList) tList.push(plan);
    else targetPortGroups.set(tk, [plan]);
  }

  const ratioFor = (list: EdgePlan[], plan: EdgePlan, side: PortSide, isSource: boolean): number => {
    if (list.length === 1) return 0.5;
    const sorted = [...list].sort((a, b) => {
      const otherA = isSource ? a.to : a.from;
      const otherB = isSource ? b.to : b.from;
      const coordA = side === 'top' || side === 'bottom' ? otherA.x + otherA.width / 2 : otherA.y + otherA.height / 2;
      const coordB = side === 'top' || side === 'bottom' ? otherB.x + otherB.width / 2 : otherB.y + otherB.height / 2;
      if (Math.abs(coordA - coordB) > 1) return coordA - coordB;
      return a.edge.id < b.edge.id ? -1 : 1;
    });
    const idx = sorted.indexOf(plan);
    const span = Math.min(0.64, 0.24 * (sorted.length - 1));
    return 0.5 - span / 2 + (idx / (sorted.length - 1)) * span;
  };

  // Pre-build base sparse Hanan coordinates including extra outer lanes for backward edges.
  const backCount = plans.filter((p) => p.isBackward).length;
  const laneCount = Math.max(2, backCount + 1);

  const baseXs: number[] = [];
  const baseYs: number[] = [];
  for (const r of nodeRects) {
    baseXs.push(r.x - OBSTACLE_PAD, r.x + r.width + OBSTACLE_PAD, r.x + r.width / 2);
    baseYs.push(r.y - OBSTACLE_PAD, r.y + r.height + OBSTACLE_PAD, r.y + r.height / 2);
  }
  for (let lane = 1; lane <= laneCount; lane++) {
    const offset = lane * OUTER_LANE_STEP;
    baseXs.push(minX - offset, maxX + offset);
    baseYs.push(minY - offset, maxY + offset);
  }

  // Add midpoint channels between non-overlapping node spans.
  const sortedByX = [...nodeRects].sort((a, b) => a.x - b.x);
  for (let i = 0; i < sortedByX.length - 1; i++) {
    const a = sortedByX[i];
    const b = sortedByX[i + 1];
    if (a.x + a.width < b.x) {
      baseXs.push((a.x + a.width + b.x) / 2);
    }
  }
  const sortedByY = [...nodeRects].sort((a, b) => a.y - b.y);
  for (let i = 0; i < sortedByY.length - 1; i++) {
    const a = sortedByY[i];
    const b = sortedByY[i + 1];
    if (a.y + a.height < b.y) {
      baseYs.push((a.y + a.height + b.y) / 2);
    }
  }

  const usedSegments = new Map<string, number>();
  const placedLabels: { x: number; y: number; w: number; h: number }[] = [];

  for (const plan of plans) {
    const sList = sourcePortGroups.get(`${plan.edge.from}:${plan.sourceSide}`) ?? [plan];
    const tList = targetPortGroups.get(`${plan.edge.to}:${plan.targetSide}`) ?? [plan];
    const sRatio = ratioFor(sList, plan, plan.sourceSide, true);
    const tRatio = ratioFor(tList, plan, plan.targetSide, false);

    const startPort = getPortPoint(plan.from, plan.sourceSide, sRatio);
    const endPort = getPortPoint(plan.to, plan.targetSide, tRatio);
    const startStub = getStubPoint(startPort, plan.sourceSide);
    const endStub = getStubPoint(endPort, plan.targetSide);

    const xs = dedupeSorted([...baseXs, startPort.x, endPort.x, startStub.x, endStub.x]);
    const ys = dedupeSorted([...baseYs, startPort.y, endPort.y, startStub.y, endStub.y]);

    const obstacles = nodeRects.filter(
      (r) => r.id !== plan.edge.from && r.id !== plan.edge.to,
    );
    const endpointRects = [plan.from, plan.to];

    const preferDir: 'h' | 'v' =
      plan.sourceSide === 'left' || plan.sourceSide === 'right' ? 'h' : 'v';

    const core = routeOrthogonalAStar(
      startStub,
      endStub,
      xs,
      ys,
      obstacles,
      endpointRects,
      usedSegments,
      preferDir,
    );

    const points = simplifyOrthogonal([startPort, startStub, ...core, endStub, endPort]);
    for (let i = 0; i < points.length - 1; i++) {
      const key = segmentUsageKey(points[i].x, points[i].y, points[i + 1].x, points[i + 1].y);
      usedSegments.set(key, (usedSegments.get(key) ?? 0) + 1);
    }

    const halfWidth = labelRadius(plan.edge);
    const labelPt = chooseLabelPosition(points, nodeRects, halfWidth, placedLabels);
    placedLabels.push({
      x: labelPt.x - halfWidth,
      y: labelPt.y - LABEL_HALF_H,
      w: halfWidth * 2,
      h: LABEL_HALF_H * 2,
    });

    routed.set(plan.edge.id, {
      id: plan.edge.id,
      from: plan.edge.from,
      to: plan.edge.to,
      sourceSide: plan.sourceSide,
      targetSide: plan.targetSide,
      points,
      path: buildRoundedOrthogonalPath(points),
      labelHalfWidth: halfWidth,
      labelX: labelPt.x,
      labelY: labelPt.y,
      isSelfLoop: false,
    });
  }

  // Deterministic self-loops avoiding nearby nodes.
  for (const { edge, rect } of selfLoops) {
    const cx = rect.x + rect.width / 2;
    const cy = rect.y + rect.height / 2;
    const loopSize = 36;
    const isTB = rankdir === 'TB';
    const points: Point[] = isTB
      ? [
          { x: rect.x, y: cy - 12 },
          { x: rect.x - loopSize, y: cy - 12 },
          { x: rect.x - loopSize, y: cy + 12 },
          { x: rect.x, y: cy + 12 },
        ]
      : [
          { x: cx - 18, y: rect.y },
          { x: cx - 18, y: rect.y - loopSize },
          { x: cx + 18, y: rect.y - loopSize },
          { x: cx + 18, y: rect.y },
        ];
    const halfWidth = labelRadius(edge);
    const labelPt = isTB
      ? { x: rect.x - Math.max(loopSize + 8, halfWidth + 6), y: cy }
      : { x: cx, y: rect.y - loopSize - 2 };
    placedLabels.push({
      x: labelPt.x - halfWidth,
      y: labelPt.y - LABEL_HALF_H,
      w: halfWidth * 2,
      h: LABEL_HALF_H * 2,
    });

    routed.set(edge.id, {
      id: edge.id,
      from: edge.from,
      to: edge.to,
      sourceSide: isTB ? 'left' : 'top',
      targetSide: isTB ? 'left' : 'top',
      points,
      path: buildRoundedOrthogonalPath(points, 8),
      labelHalfWidth: halfWidth,
      labelX: labelPt.x,
      labelY: labelPt.y,
      isSelfLoop: true,
    });
  }

  return routed;
}

/**
 * Geometric verification helper: returns every edge segment that intersects an unrelated node rectangle.
 */
export function findUnrelatedNodeIntersections(
  nodeRects: readonly NodeRect[],
  routedEdges: Iterable<RoutedEdge>,
  clearance = 1,
): RouteIntersection[] {
  const hits: RouteIntersection[] = [];
  for (const edge of routedEdges) {
    if (edge.isSelfLoop) continue;
    for (let i = 0; i < edge.points.length - 1; i++) {
      const seg: Segment = {
        x1: edge.points[i].x,
        y1: edge.points[i].y,
        x2: edge.points[i + 1].x,
        y2: edge.points[i + 1].y,
      };
      for (const node of nodeRects) {
        if (node.id === edge.from || node.id === edge.to) continue;
        if (segmentIntersectsRect(seg, node, clearance)) {
          hits.push({ edgeId: edge.id, nodeId: node.id, segmentIndex: i });
        }
      }
    }
  }
  return hits;
}
