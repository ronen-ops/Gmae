import { BUSINESS_CATALOG } from './content';
import { BusinessKind, BusinessNode, DistrictId, MapObstacle } from './types';

export const MAP_WIDTH = 2200;
export const MAP_HEIGHT = 1500;

export function createSeededRng(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function circleIntersectsRect(
  cx: number,
  cy: number,
  cr: number,
  rx: number,
  ry: number,
  rw: number,
  rh: number
): boolean {
  const closestX = Math.max(rx, Math.min(cx, rx + rw));
  const closestY = Math.max(ry, Math.min(cy, ry + rh));
  const dx = cx - closestX;
  const dy = cy - closestY;
  return dx * dx + dy * dy < cr * cr;
}

export function resolveCircleRect(
  cx: number,
  cy: number,
  cr: number,
  rx: number,
  ry: number,
  rw: number,
  rh: number
): { x: number; y: number; collided: boolean } {
  const closestX = Math.max(rx, Math.min(cx, rx + rw));
  const closestY = Math.max(ry, Math.min(cy, ry + rh));
  const dx = cx - closestX;
  const dy = cy - closestY;
  const distSq = dx * dx + dy * dy;
  if (distSq >= cr * cr) {
    return { x: cx, y: cy, collided: false };
  }
  const dist = Math.sqrt(distSq);
  if (dist > 0.0001) {
    const push = cr - dist;
    return {
      x: cx + (dx / dist) * push,
      y: cy + (dy / dist) * push,
      collided: true,
    };
  }
  const left = Math.abs(cx - rx);
  const right = Math.abs(rx + rw - cx);
  const top = Math.abs(cy - ry);
  const bottom = Math.abs(ry + rh - cy);
  const m = Math.min(left, right, top, bottom);
  if (m === left) return { x: rx - cr, y: cy, collided: true };
  if (m === right) return { x: rx + rw + cr, y: cy, collided: true };
  if (m === top) return { x: cx, y: ry - cr, collided: true };
  return { x: cx, y: ry + rh + cr, collided: true };
}

export function segmentIntersectsRect(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  rx: number,
  ry: number,
  rw: number,
  rh: number
): boolean {
  const dx = x2 - x1;
  const dy = y2 - y1;
  let t0 = 0;
  let t1 = 1;
  const checks = [
    [-dx, x1 - rx],
    [dx, rx + rw - x1],
    [-dy, y1 - ry],
    [dy, ry + rh - y1],
  ];
  for (const [p, q] of checks) {
    if (Math.abs(p) < 1e-6) {
      if (q < 0) return false;
    } else {
      const r = q / p;
      if (p < 0) {
        if (r > t1) return false;
        if (r > t0) t0 = r;
      } else {
        if (r < t0) return false;
        if (r < t1) t1 = r;
      }
    }
  }
  return t0 <= t1;
}

export function hasLineOfSight(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  obstacles: MapObstacle[]
): boolean {
  for (const ob of obstacles) {
    if (ob.hp <= 0) continue;
    if (segmentIntersectsRect(x1, y1, x2, y2, ob.x, ob.y, ob.w, ob.h)) {
      return false;
    }
  }
  return true;
}

export function generateDistrictLayout(
  district: DistrictId,
  seed: number
): {
  obstacles: MapObstacle[];
  businesses: BusinessNode[];
  spawnPoints: Array<{ x: number; y: number }>;
  getawayZone: { x: number; y: number; radius: number };
} {
  const rng = createSeededRng(seed + (district === 'docks' ? 71 : district === 'golden' ? 193 : 17));
  const obstacles: MapObstacle[] = [];
  let idNum = 1;

  const centerX = MAP_WIDTH / 2;
  const centerY = MAP_HEIGHT / 2;

  const businessSpecs: Array<{ kind: BusinessKind; x: number; y: number }> = [
    { kind: 'diner', x: 520, y: 410 },
    { kind: 'garage', x: 1680, y: 410 },
    { kind: 'pawnshop', x: 520, y: 1090 },
    { kind: 'speakeasy', x: 1680, y: 1090 },
  ];

  const businesses: BusinessNode[] = businessSpecs.map((spec, idx) => ({
    id: `biz_${idx}`,
    kind: spec.kind,
    name: BUSINESS_CATALOG[spec.kind].name,
    buffDesc: BUSINESS_CATALOG[spec.kind].buffDesc,
    x: spec.x,
    y: spec.y,
    radius: 86,
    captureProgress: 0,
    captureState: 'idle',
    activeTimer: 0,
    cooldownTimer: 0,
  }));

  const getawayZone = { x: MAP_WIDTH - 220, y: centerY, radius: 105 };

  const isClearZone = (x: number, y: number, w: number, h: number) => {
    const cx = x + w / 2;
    const cy = y + h / 2;
    if (Math.hypot(cx - centerX, cy - centerY) < 220) return false;
    if (Math.hypot(cx - getawayZone.x, cy - getawayZone.y) < 185) return false;
    for (const b of businesses) {
      if (Math.hypot(cx - b.x, cy - b.y) < 165) return false;
    }
    if (Math.abs(cy - centerY) < 95) return false;
    if (Math.abs(cx - centerX) < 95) return false;
    return true;
  };

  const buildingBlocks = [
    { x: 260, y: 200, w: 120, h: 78 },
    { x: 820, y: 220, w: 130, h: 64 },
    { x: 1250, y: 220, w: 130, h: 64 },
    { x: 1820, y: 200, w: 120, h: 78 },
    { x: 260, y: 1220, w: 120, h: 78 },
    { x: 820, y: 1220, w: 130, h: 64 },
    { x: 1250, y: 1220, w: 130, h: 64 },
    { x: 1820, y: 1220, w: 120, h: 78 },
    { x: 760, y: 500, w: 72, h: 72 },
    { x: 1368, y: 500, w: 72, h: 72 },
    { x: 760, y: 928, w: 72, h: 72 },
    { x: 1368, y: 928, w: 72, h: 72 },
  ];

  const wallColor =
    district === 'docks' ? '#233342' : district === 'golden' ? '#33243b' : '#252b3b';

  for (const blk of buildingBlocks) {
    if (!isClearZone(blk.x, blk.y, blk.w, blk.h)) continue;
    obstacles.push({
      id: `obs_${idNum++}`,
      kind: district === 'docks' ? 'crate' : 'wall',
      x: blk.x,
      y: blk.y,
      w: blk.w,
      h: blk.h,
      destructible: false,
      explosive: false,
      hp: 99999,
      maxHp: 99999,
      hitFlashTimer: 0,
      color: wallColor,
    });
  }

  const carSpots = [
    { x: 420, y: 615, w: 108, h: 52 },
    { x: 1640, y: 615, w: 108, h: 52 },
    { x: 420, y: 840, w: 108, h: 52 },
    { x: 1580, y: 840, w: 108, h: 52 },
    { x: 930, y: 360, w: 54, h: 104 },
    { x: 1220, y: 1030, w: 54, h: 104 },
  ];

  for (const car of carSpots) {
    if (!isClearZone(car.x, car.y, car.w, car.h)) continue;
    obstacles.push({
      id: `obs_${idNum++}`,
      kind: 'car',
      x: car.x,
      y: car.y,
      w: car.w,
      h: car.h,
      destructible: true,
      explosive: false,
      hp: 260,
      maxHp: 260,
      hitFlashTimer: 0,
      color: district === 'golden' ? '#4f3b2b' : '#334155',
    });
  }

  for (let i = 0; i < 16; i++) {
    const isBarrel = i % 2 === 0;
    const w = isBarrel ? 32 : 46;
    const h = isBarrel ? 32 : 46;
    const x = 180 + Math.floor(rng() * (MAP_WIDTH - 400));
    const y = 160 + Math.floor(rng() * (MAP_HEIGHT - 360));
    if (!isClearZone(x, y, w, h)) continue;
    const overlapsExisting = obstacles.some(
      (o) =>
        x < o.x + o.w + 48 &&
        x + w + 48 > o.x &&
        y < o.y + o.h + 48 &&
        y + h + 48 > o.y
    );
    if (overlapsExisting) continue;
    obstacles.push({
      id: `obs_${idNum++}`,
      kind: isBarrel ? 'barrel' : 'crate',
      x,
      y,
      w,
      h,
      destructible: true,
      explosive: isBarrel,
      hp: isBarrel ? 55 : 110,
      maxHp: isBarrel ? 55 : 110,
      hitFlashTimer: 0,
      color: isBarrel ? '#b91c1c' : '#78350f',
    });
  }

  ensureMapReachability(obstacles, centerX, centerY, [
    ...businesses.map((b) => ({ x: b.x, y: b.y })),
    { x: getawayZone.x, y: getawayZone.y },
  ]);

  const spawnPoints = [
    { x: centerX - 45, y: centerY - 25 },
    { x: centerX + 45, y: centerY - 25 },
    { x: centerX - 45, y: centerY + 35 },
    { x: centerX + 45, y: centerY + 35 },
  ];

  return { obstacles, businesses, spawnPoints, getawayZone };
}

export function ensureMapReachability(
  obstacles: MapObstacle[],
  startX: number,
  startY: number,
  targets: Array<{ x: number; y: number }>
): void {
  const cell = 60;
  const cols = Math.floor(MAP_WIDTH / cell);
  const rows = Math.floor(MAP_HEIGHT / cell);

  const runBfs = () => {
    const blocked = new Uint8Array(cols * rows);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const cx = c * cell + cell / 2;
        const cy = r * cell + cell / 2;
        for (const o of obstacles) {
          if (o.hp <= 0) continue;
          if (circleIntersectsRect(cx, cy, 20, o.x, o.y, o.w, o.h)) {
            blocked[r * cols + c] = 1;
            break;
          }
        }
      }
    }
    const visited = new Uint8Array(cols * rows);
    const sc = Math.max(0, Math.min(cols - 1, Math.floor(startX / cell)));
    const sr = Math.max(0, Math.min(rows - 1, Math.floor(startY / cell)));
    const q: number[] = [sr * cols + sc];
    visited[sr * cols + sc] = 1;
    while (q.length > 0) {
      const idx = q.shift()!;
      const r = Math.floor(idx / cols);
      const c = idx % cols;
      const dirs = [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ];
      for (const [dc, dr] of dirs) {
        const nc = c + dc;
        const nr = r + dr;
        if (nc < 0 || nc >= cols || nr < 0 || nr >= rows) continue;
        const nIdx = nr * cols + nc;
        if (visited[nIdx] || blocked[nIdx]) continue;
        visited[nIdx] = 1;
        q.push(nIdx);
      }
    }
    return visited;
  };

  let visited = runBfs();
  for (const t of targets) {
    const tc = Math.max(0, Math.min(cols - 1, Math.floor(t.x / cell)));
    const tr = Math.max(0, Math.min(rows - 1, Math.floor(t.y / cell)));
    if (!visited[tr * cols + tc]) {
      for (let i = obstacles.length - 1; i >= 0; i--) {
        const o = obstacles[i];
        if (segmentIntersectsRect(startX, startY, t.x, t.y, o.x - 24, o.y - 24, o.w + 48, o.h + 48)) {
          obstacles.splice(i, 1);
        }
      }
      visited = runBfs();
    }
  }
}
