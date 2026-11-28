// 俱乐部大地图（一整张连着的插画）：先铺大地形（沙漠、山、台地、干河床、南边的高尔夫长条），再铺路，
// 树林按"两个地点之间的分界"自动长出来（区域之间是树和崖，不是方框和空当），最后放地点的图标、名字、定位针。
import {
  CAR_LINKS,
  HOUSE_FLOORS,
  type Link,
  MAP,
  MESAS,
  NOW_LINKS,
  NOW_SPOTS,
  type NodeId,
  OFFMAP,
  PLAN_LINKS,
  ROUTES,
  SPOTS,
  type Spot,
  SUBSPOTS,
  WASH,
} from './atlas';
import {
  blobPath,
  bridge,
  C,
  compass,
  distToPts,
  FONT,
  frame,
  type G,
  inPoly,
  label,
  mesa,
  midOf,
  type P,
  peak,
  pin,
  rng,
  road,
  sample,
  speckle,
  type TreeKind,
  tag,
  tree,
  wash,
  wobble,
} from './draw';
import { bus, fairway, icon, lot } from './icons';

export interface Route {
  link: Link;
  pts: P[];
  car: boolean;
}

/** 一条连接的路线：两头的地点中心 + 中间的拐点（ROUTES 里正反都能找） */
export function routeOf(l: Link, spots: Partial<Record<NodeId, Spot>>): P[] | null {
  const end = (id: NodeId): P | null => {
    const s = spots[id];
    if (s) return [s.x, s.y];
    const o = OFFMAP[id];
    return o ? [o.x, o.y] : null;
  };
  const a = end(l.a);
  const b = end(l.b);
  if (!a || !b) return null;
  const fwd = ROUTES[`${l.a}-${l.b}`];
  const via = fwd ?? [...(ROUTES[`${l.b}-${l.a}`] ?? [])].reverse();
  return [a, ...via, b];
}

/** 南边高尔夫长条的范围 */
const FAIRWAY = { x0: 60, x1: 790, y: 768 } as const;

export function clubRoutes(now: boolean): Route[] {
  const spots = now ? NOW_SPOTS : SPOTS;
  const out: Route[] = [];
  for (const l of now ? NOW_LINKS : PLAN_LINKS) {
    const pts = routeOf(l, spots);
    if (pts) out.push({ link: l, pts, car: CAR_LINKS.has(`${l.a}-${l.b}`) || CAR_LINKS.has(`${l.b}-${l.a}`) });
  }
  return out;
}

function mountains(g: G) {
  const r = rng(7);
  const peaks: { x: number; y: number; w: number; h: number; far: boolean; snow: boolean }[] = [];
  // 北边：两排（远的浅、近的深），西北最高、带雪（圣哈辛托山）
  for (let x = -30; x < MAP.w + 60; x += 58 + r() * 26) {
    const west = 1 - x / MAP.w;
    peaks.push({ x, y: 84 + r() * 10, w: 120 + r() * 50, h: 70 + west * 50 + r() * 20, far: true, snow: west > 0.55 });
  }
  for (let x = -10; x < MAP.w + 40; x += 64 + r() * 30) {
    if (x > 520 && x < 590) continue; // 干河床从这里出山
    const west = 1 - x / MAP.w;
    peaks.push({ x, y: 118 + r() * 14, w: 100 + r() * 40, h: 50 + west * 40 + r() * 16, far: false, snow: west > 0.7 });
  }
  // 西边一列
  for (let y = 170; y < 720; y += 56 + r() * 20) {
    if (y > 520 && y < 560) continue;
    peaks.push({ x: 16 + r() * 18, y, w: 90 + r() * 30, h: 50 + r() * 26, far: false, snow: false });
  }
  // 东边：车道出山口的两边各几座（中间留垭口）
  for (const y of [370, 430, 500])
    peaks.push({ x: 990 + r() * 10, y, w: 80, h: 46 + r() * 18, far: false, snow: false });
  for (const y of [730, 790, 850])
    peaks.push({ x: 950 + r() * 30, y, w: 110, h: 50 + r() * 20, far: false, snow: false });
  peaks.push({ x: 860, y: 850, w: 120, h: 44, far: false, snow: false });
  peaks.sort((a, b) => Number(b.far) - Number(a.far) || a.y - b.y);
  // 山脚下一圈暗一点的坡
  g.fillStyle = C.sandLo;
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(MAP.w, 0);
  for (let x = MAP.w; x >= 0; x -= 40) g.lineTo(x, 124 + Math.sin(x * 0.05) * 8);
  g.closePath();
  g.fill();
  for (const [i, p] of peaks.entries()) peak(g, p.x, p.y, p.w, p.h, p.far, p.snow, 100 + i);
}

/** 树林：地点之间的分界、山脚、河床两岸长得密，地点里面和路上不长 */
function forest(g: G, spots: Spot[], routes: Route[]) {
  const r = rng(21);
  const roadPts = routes.map((q) => ({ pts: sample(q.pts, 6), w: q.car ? 22 : 20 }));
  const washPts = sample(WASH, 6);
  const trees: { x: number; y: number; k: TreeKind; s: number }[] = [];
  const STEP = 15;
  for (let gy = 150; gy < MAP.h - 30; gy += STEP)
    for (let gx = 30; gx < MAP.w - 26; gx += STEP) {
      const x = gx + (r() - 0.5) * STEP * 0.9;
      const y = gy + (r() - 0.5) * STEP * 0.9;
      const roll = r();
      if (x < 64 && y < 740) continue; // 西边的山
      if (y < 150 + Math.sin(x * 0.05) * 8) continue;
      // 地点里面
      const d = spots.map((s) => Math.hypot((x - s.x) / 1.15, (y - s.y) / 0.95) - s.r);
      if (d.some((v) => v < 12)) continue;
      const dr = Math.min(...roadPts.map((q) => distToPts(q.pts, x, y) - q.w));
      if (dr < 0) continue;
      const dw = distToPts(washPts, x, y);
      if (dw < 22) continue;
      const onMesa = MESAS.some((m) => inPoly(m, x, y + 8));
      if (onMesa && !MESAS.some((m) => inPoly(m, x, y + 24))) continue; // 崖壁上不长
      const inFair = x > FAIRWAY.x0 - 10 && x < FAIRWAY.x1 + 10 && Math.abs(y - FAIRWAY.y) < 52;
      if (inFair) continue;
      // 分界：最近两个地点的"离边距离"差不多 = 两块地中间
      const sorted = [...d].sort((a, b) => a - b);
      const border = sorted.length > 1 ? Math.max(0, 1 - Math.abs(sorted[0] - sorted[1]) / 46) : 0;
      let p = 0.08 + border * 0.62;
      if (dw < 46) p += 0.45;
      if (y < 200 || x < 110 || x > 900) p += 0.3;
      if (Math.abs(y - FAIRWAY.y) < 70 && x < FAIRWAY.x1) p += 0.25;
      if (sorted[0] > 90) p += 0.15;
      if (dr < 18) p *= 0.4; // 路两边留出来，路才看得见
      if (onMesa) p = 0.32;
      if (roll > p) continue;
      const kr = r();
      const k: TreeKind =
        dw < 46
          ? kr < 0.75
            ? 'palm'
            : 'verde'
          : border > 0.4
            ? kr < 0.45
              ? 'palm'
              : kr < 0.7
                ? 'verde'
                : 'shrub'
            : kr < 0.55
              ? 'shrub'
              : kr < 0.75
                ? 'cactus'
                : 'verde';
      trees.push({ x, y, k, s: 0.85 + r() * 0.35 });
    }
  trees.sort((a, b) => a.y - b.y);
  for (const [i, t] of trees.entries()) tree(g, t.x, t.y, t.k, t.s, 500 + i);
}

/** 路和河床交叉的地方搭桥 */
function bridges(g: G, routes: Route[]) {
  const washPts = sample(WASH, 4);
  for (const q of routes) {
    const pts = sample(q.pts, 3);
    let inside = false;
    let first: P | null = null;
    for (const [i, p] of pts.entries()) {
      const on = distToPts(washPts, p[0], p[1]) < 14;
      if (on && !inside) first = p;
      if (!on && inside && first) {
        const a = pts[Math.max(0, i - 6)];
        const b = pts[Math.min(pts.length - 1, i + 2)];
        const mid: P = [(first[0] + p[0]) / 2, (first[1] + p[1]) / 2];
        bridge(g, mid[0], mid[1], Math.atan2(b[1] - a[1], b[0] - a[0]), q.car ? 46 : 38);
      }
      inside = on;
    }
  }
}

/** 车道出图边的箭头尖 */
function arrowHead(g: G, x: number, y: number) {
  g.save();
  g.fillStyle = C.roadPaint;
  g.strokeStyle = C.ink;
  g.lineWidth = 2.5;
  g.beginPath();
  g.moveTo(x + 8, y);
  g.lineTo(x - 10, y - 13);
  g.lineTo(x - 10, y + 13);
  g.closePath();
  g.fill();
  g.stroke();
  g.restore();
}

/** 签离路多远（太短的路签放远一点） */
const TAG_OFF: Record<string, number> = { 'food-house': 34, 'court-food': 30 };

/** 会所旁边的楼层小牌（不画房间平面） */
function floors(g: G, s: Spot) {
  const w = 132;
  const rowH = 24;
  const x0 = s.x - 75 - 14 - w;
  const y0 = s.y - 40;
  const h = rowH * 3 + 10;
  g.save();
  // 立在楼西边的一块小牌，尖指着楼
  g.fillStyle = C.cream;
  g.strokeStyle = C.ink;
  g.lineWidth = 2.5;
  g.beginPath();
  g.moveTo(x0 + 8, y0);
  g.lineTo(x0 + w - 8, y0);
  g.quadraticCurveTo(x0 + w, y0, x0 + w, y0 + 8);
  g.lineTo(x0 + w, y0 + h / 2 - 9);
  g.lineTo(x0 + w + 14, y0 + h / 2);
  g.lineTo(x0 + w, y0 + h / 2 + 9);
  g.lineTo(x0 + w, y0 + h - 8);
  g.quadraticCurveTo(x0 + w, y0 + h, x0 + w - 8, y0 + h);
  g.lineTo(x0 + 8, y0 + h);
  g.quadraticCurveTo(x0, y0 + h, x0, y0 + h - 8);
  g.lineTo(x0, y0 + 8);
  g.quadraticCurveTo(x0, y0, x0 + 8, y0);
  g.closePath();
  g.fill();
  g.stroke();
  for (const [i, f] of HOUSE_FLOORS.entries()) {
    const y = y0 + 5 + i * rowH;
    if (f.tag === 'B1') {
      g.fillStyle = '#eadcc8';
      g.fillRect(x0 + 3, y, w - 6, rowH);
    }
    g.fillStyle = f.tag === 'B1' ? C.inkSoft : C.roof;
    g.beginPath();
    g.roundRect(x0 + 7, y + 3, 28, rowH - 6, 4);
    g.fill();
    g.fillStyle = C.white;
    g.font = `800 12px ${FONT}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(f.tag, x0 + 21, y + rowH / 2);
    g.fillStyle = C.ink;
    g.font = `700 13px ${FONT}`;
    g.textAlign = 'left';
    g.fillText(f.title, x0 + 41, y + rowH / 2);
  }
  g.restore();
}

export function drawClub(g: G, now: boolean) {
  const spotMap = now ? NOW_SPOTS : SPOTS;
  const spots = Object.values(spotMap) as Spot[];
  const routes = clubRoutes(now);
  if (now) {
    // 现在：车道和停车场都在，只是还不通小镇（没有这个出口）
    const pts = routeOf({ a: 'arrive', b: 'town', how: '车道', status: 'same' }, spotMap);
    if (pts) routes.push({ link: { a: 'arrive', b: 'town', how: '车道', status: 'same' }, pts, car: true });
  }
  // 沙漠
  g.fillStyle = C.sand;
  g.fillRect(0, 0, MAP.w, MAP.h);
  speckle(g, MAP.w, MAP.h, 3, 900);
  // 地点脚下的一块地（铺地 / 草）
  for (const [i, s] of spots.entries()) {
    if (s.ground === 'none') continue;
    blobPath(g, wobble(s.x, s.y + 6, s.r * 1.22, s.r * 0.98, 60 + i, 16, 0.08));
    g.fillStyle = s.ground === 'lawn' ? C.turf : s.ground === 'deck' ? C.deck : C.paving;
    g.fill();
    g.strokeStyle = s.ground === 'lawn' ? C.turfLo : C.pavingLo;
    g.lineWidth = 3;
    g.stroke();
  }
  // 大地形
  for (const m of MESAS) mesa(g, m);
  fairway(g, FAIRWAY.x0, FAIRWAY.x1, FAIRWAY.y, 31);
  wash(g, WASH, 30, 9);
  mountains(g);
  // 路
  for (const q of routes.filter((q) => !q.car)) road(g, q.pts, false);
  for (const q of routes.filter((q) => q.car)) road(g, q.pts, true);
  bridges(g, routes);
  forest(g, spots, routes);
  // 地点
  const order = [...spots].sort((a, b) => a.y - b.y);
  for (const s of order) icon(g, s.icon, s.x, s.y);
  for (const sub of SUBSPOTS) {
    const s = spotMap[sub.of];
    if (!s) continue;
    const x = s.x + sub.dx;
    const y = s.y + sub.dy;
    if (sub.icon === 'lot') lot(g, x, y);
    if (sub.icon === 'bus') bus(g, x, y);
    if (sub.icon !== 'desk') label(g, sub.name, x, y + (sub.icon === 'bus' ? 50 : 36), 3);
  }
  // 路上的签（怎么过去）：方案里新加 / 改了的用橙色
  for (const q of routes) {
    if (q.link.how === '走路' && q.link.status === 'same') continue;
    if (OFFMAP[q.link.b] || OFFMAP[q.link.a]) continue;
    // 签放在路边（往路的上方让开），不盖住路和桥
    const { p, ang } = midOf(q.pts);
    let nx = Math.sin(ang);
    let ny = -Math.cos(ang);
    if (ny > 0) {
      nx = -nx;
      ny = -ny;
    }
    const off = TAG_OFF[`${q.link.a}-${q.link.b}`] ?? 22;
    tag(g, q.link.how, p[0] + nx * off, p[1] + ny * off, q.link.status === 'same' || now ? undefined : C.orange);
  }
  // 名字
  for (const s of spots) {
    const [dx, dy] = s.label ?? [0, s.r + 16];
    label(g, s.name, s.x + dx, s.y + dy, s.tier);
  }
  label(g, '打位', FAIRWAY.x1 - 44, FAIRWAY.y - 12, 3);
  label(g, '高尔夫', 520, FAIRWAY.y + 2, 1);
  // 图外：小镇
  if (now && OFFMAP.town) label(g, '车道（还不通小镇）', OFFMAP.town.x - 96, OFFMAP.town.y + 34, 3, C.inkSoft);
  if (!now) {
    const t = OFFMAP.town;
    if (t) {
      label(g, '→ 小镇', t.x - 92, t.y - 28, 2);
      tag(g, '开车 / 坐公交', t.x - 96, t.y - 60, C.orange);
      arrowHead(g, MAP.w - 30, t.y);
    }
  }
  if (!now && spotMap.house) floors(g, spotMap.house);
  // 定位针（只几个）：到达 = 你在这
  const pinAt = (id: NodeId, hot = false) => {
    const s = spotMap[id];
    if (!s) return;
    // 中心球场的针插在看台北沿正中偏东（不和练习场混）
    if (id === 'court') pin(g, s.x + 34, s.y - 50, hot);
    else pin(g, s.x + s.r * 0.78, s.y - s.r * 0.5, hot);
  };
  pinAt('arrive', true);
  pinAt('court');
  pinAt(now ? 'lobby' : 'house');
  compass(g, MAP.w - 58, 58);
  frame(g, MAP.w, MAP.h, now ? '俱乐部（现在）' : '俱乐部');
}
