// 第二张图"小镇和山谷"（像参考里单独的那张"海洋"）：同一种画法。数据从 valley/layout.ts 读：
// 平地（FLOOR）外面是山、北边山口外的风车田（PASS），路（ROADS）、区域（REGIONS）、绿地（GREENS）、楼（BUILDINGS + houses()）、办事找人的地方（POIS）。
import { COURTS } from '../../clubsite/world';
import {
  BUILDINGS,
  FLOOR,
  GREENS,
  HOTEL_PLOT,
  houses,
  PASS,
  POIS,
  type Poi,
  REGIONS,
  ROADS,
  TRACK,
  windmills,
} from '../../valley/layout';
import {
  C,
  compass,
  distToPts,
  FONT,
  frame,
  type G,
  inPoly,
  Labels,
  label,
  type P,
  path,
  peak,
  pin,
  rng,
  road,
  sample,
  speckle,
} from './draw';
import { building, icon } from './icons';

/** 第二张图的画布（逻辑像素） */
export const TOWN = { w: 1000, h: 600 } as const;
const B = { x0: -100, x1: 690, z0: -236, z1: 190 };
const K = Math.min((TOWN.w - 70) / (B.x1 - B.x0), (TOWN.h - 70) / (B.z1 - B.z0));
const OX = (TOWN.w - (B.x1 - B.x0) * K) / 2;
const OY = (TOWN.h - (B.z1 - B.z0) * K) / 2;
const tx = (x: number) => OX + (x - B.x0) * K;
const ty = (z: number) => OY + (z - B.z0) * K;
const T = (p: readonly [number, number]): P => [tx(p[0]), ty(p[1])];
/** 山谷的世界坐标（米）→ 这张图的逻辑像素（clubgame 的小镇小地图在上面标"你在这"） */
export const townXY = (x: number, z: number): P => [tx(x), ty(z)];
/** 平地（FLOOR）在这张图上的外框（逻辑像素） */
export function townFloorBox(): { x0: number; y0: number; x1: number; y1: number } {
  const ps = FLOOR.map(T);
  return {
    x0: Math.min(...ps.map((p) => p[0])),
    y0: Math.min(...ps.map((p) => p[1])),
    x1: Math.max(...ps.map((p) => p[0])),
    y1: Math.max(...ps.map((p) => p[1])),
  };
}

const POI_GLYPH: Record<Poi['kind'], { fill: string; glyph: string }> = {
  errand: { fill: '#3172c4', glyph: '办' },
  person: { fill: '#d8714c', glyph: '人' },
  event: { fill: '#3fb0a0', glyph: '活' },
  find: { fill: '#9a6fb0', glyph: '找' },
  view: { fill: '#7a76a0', glyph: '景' },
};
const KIND_ROOF: Record<string, [string, string, string]> = {
  shop: [C.teal, C.seatLo, C.wall],
  civic: ['#e8d8b8', '#b8a080', C.wall],
  office: ['#8a9ac8', '#5a6a9c', C.wall],
  school: [C.roof, C.roofLo, '#f0c8a0'],
  museum: ['#c8b0d0', '#8a78aa', C.wall],
  hotel: [C.roof, C.roofLo, C.wall],
  gas: [C.red, C.roofLo, C.wall],
  misc: [C.roof, C.roofLo, C.wall],
};

function townMountains(g: G) {
  const r = rng(77);
  const fl = FLOOR.map(T);
  const pass = PASS.map(T);
  const peaks: { x: number; y: number; w: number; h: number; snow: boolean }[] = [];
  const edge = sample([...fl, fl[0]], 8);
  for (let y = -10; y < TOWN.h + 60; y += 34)
    for (let x = -20; x < TOWN.w + 40; x += 52) {
      const px = x + (r() - 0.5) * 26;
      const py = y + (r() - 0.5) * 16;
      if (inPoly(fl, px, py) || inPoly(pass, px, py)) continue;
      // 挨着平地的一圈山密，远处稀
      if (distToPts(edge, px, py) > 70 && r() < 0.6) continue;
      // 山不压平地：往上量到平地边，峰高不超过它
      let h = 40 + r() * 34;
      for (let k = 4; k < h; k += 4)
        if (inPoly(fl, px, py - k) || inPoly(pass, px, py - k)) {
          h = Math.max(10, k - 4);
          break;
        }
      peaks.push({ x: px, y: py, w: 56 + r() * 30, h, snow: py < 120 && h > 56 });
    }
  peaks.sort((a, b) => a.y - b.y);
  for (const [i, p] of peaks.entries()) peak(g, p.x, p.y, p.w, p.h, false, p.snow, 900 + i);
}

function windmill(g: G, x: number, y: number, a: number) {
  g.strokeStyle = C.ink;
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(x, y);
  g.lineTo(x, y - 18);
  g.stroke();
  g.strokeStyle = C.white;
  g.lineWidth = 2.5;
  for (let i = 0; i < 3; i++) {
    const t = a + (i * Math.PI * 2) / 3;
    g.beginPath();
    g.moveTo(x, y - 18);
    g.lineTo(x + Math.cos(t) * 10, y - 18 + Math.sin(t) * 10);
    g.stroke();
  }
}

function centroid(pts: readonly (readonly [number, number])[]): P {
  let x = 0;
  let y = 0;
  for (const p of pts) {
    x += p[0];
    y += p[1];
  }
  return [x / pts.length, y / pts.length];
}

/** labels = false：不写字、不插针、不画指北针和画框（clubgame 小镇的像素小地图：缩下来字都糊了，地名在卡底下那一行） */
export function drawTown(g: G, o: { labels?: boolean } = {}) {
  const labels = o.labels ?? true;
  // 山脚的底色
  g.fillStyle = C.cliff;
  g.fillRect(0, 0, TOWN.w, TOWN.h);
  // 北边山口外的风车田
  path(g, PASS.map(T), true);
  g.fillStyle = C.sandLo;
  g.fill();
  // 平地
  path(g, FLOOR.map(T), true);
  g.fillStyle = C.sand;
  g.fill();
  g.save();
  path(g, FLOOR.map(T), true);
  g.clip();
  speckle(g, TOWN.w, TOWN.h, 5, 700);
  g.restore();
  path(g, FLOOR.map(T), true);
  g.strokeStyle = C.cliffLo;
  g.lineWidth = 3;
  g.stroke();
  townMountains(g);
  for (const [i, [x, z]] of windmills().entries()) windmill(g, tx(x), ty(z), i * 0.7);
  // 绿地
  for (const q of GREENS) {
    path(g, q.poly.map(T), true);
    g.fillStyle = C.turf;
    g.fill();
    g.strokeStyle = C.turfLo;
    g.lineWidth = 2.5;
    g.stroke();
  }
  const [trx, trz] = T(TRACK);
  g.beginPath();
  g.ellipse(trx, trz, 34, 18, 0, 0, Math.PI * 2);
  g.strokeStyle = C.clay;
  g.lineWidth = 6;
  g.stroke();
  // 俱乐部那块：南边高尔夫长条的草（像素小地图不画：缩下来只是一条不明的绿条）
  if (labels) {
    g.fillStyle = C.turf;
    g.strokeStyle = C.ink;
    g.lineWidth = 2;
    g.beginPath();
    g.roundRect(tx(-64), ty(53), (92 + 64) * K, 21 * K, 8);
    g.fill();
    g.stroke();
  }
  // 以后的酒店地块
  g.setLineDash([6, 5]);
  g.strokeStyle = C.inkSoft;
  g.lineWidth = 2;
  g.strokeRect(
    tx(HOTEL_PLOT.x0),
    ty(HOTEL_PLOT.z0),
    (HOTEL_PLOT.x1 - HOTEL_PLOT.x0) * K,
    (HOTEL_PLOT.z1 - HOTEL_PLOT.z0) * K,
  );
  g.setLineDash([]);
  // 路
  const order = ['trail', 'lane', 'street', 'road', 'avenue', 'highway'];
  for (const q of [...ROADS].sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind))) {
    const w = Math.max(4, q.w * K * 0.95);
    road(g, q.pts.map(T), q.kind !== 'trail', w);
  }
  // 小区的房子（一样的小图标）+ 有名字的楼
  const hs = [...houses()].sort((a, b) => a.z - b.z);
  const r = rng(8);
  for (const h of hs) {
    const roofs = [C.roof, '#e8c88a', C.teal, '#d8a0b8'];
    const rf = roofs[Math.floor(r() * roofs.length)];
    const w = Math.max(8, Math.min(h.w, h.d) * K * 0.85);
    const x = tx(h.x);
    const y = ty(h.z);
    g.fillStyle = C.wall;
    g.fillRect(x - w / 2, y - w * 0.1, w, w * 0.45);
    g.fillStyle = rf;
    g.fillRect(x - w / 2 - 1, y - w * 0.55, w + 2, w * 0.5);
    g.strokeStyle = C.inkSoft;
    g.lineWidth = 1.2;
    g.strokeRect(x - w / 2 - 1, y - w * 0.55, w + 2, w);
  }
  for (const o of [...BUILDINGS].sort((a, b) => a.z - b.z)) {
    const [rf, rl, wall] = KIND_ROOF[o.kind] ?? KIND_ROOF.misc;
    const w = Math.max(16, o.w * K);
    const d = Math.max(10, o.d * K);
    building(g, tx(o.x), ty(o.z) + d / 2, w, Math.min(18, d * 0.55), d * 0.5, rf, rl, wall);
    if (o.id === 'cityhall') {
      // 钟塔
      const x = tx(o.x) - w / 2 - 2;
      const y = ty(o.z) + d / 2;
      g.fillStyle = C.wall;
      g.strokeStyle = C.ink;
      g.lineWidth = 2;
      g.beginPath();
      g.rect(x - 5, y - 34, 10, 34);
      g.fill();
      g.stroke();
      g.fillStyle = C.yellow;
      g.beginPath();
      g.arc(x, y - 27, 3, 0, Math.PI * 2);
      g.fill();
    }
  }
  // 俱乐部（缩小的会所 + 中心球场）；像素小地图不画（缩下来认不出，小地图自己在大门那儿画一个门）
  if (!labels) return;
  g.save();
  const st = COURTS.find((c) => c.kind === 'stadium');
  g.translate(tx(st?.x ?? 0), ty(st?.z ?? -21));
  g.scale(0.36, 0.36);
  icon(g, 'stadium', 0, 0);
  g.restore();
  g.save();
  g.translate(tx(-51), ty(-25));
  g.scale(0.36, 0.36);
  icon(g, 'house', 0, 0);
  g.restore();
  g.save();
  g.translate(tx(-50), ty(8));
  g.scale(0.36, 0.36);
  icon(g, 'pool', 0, 0);
  g.restore();
  const regionAt: Record<string, P> = {
    club: T([10, -40]),
    school: centroid(REGIONS.find((q) => q.id === 'school')?.poly.map(T) ?? []),
    park: T([410, 120]),
    town: T([300, -100]),
  };
  // 办事找人的地方：小圆标 + 短名字（名字互相躲开）
  const L = new Labels(g);
  for (const q of REGIONS) {
    const at = regionAt[q.id];
    if (!at) continue;
    g.font = `800 30px ${FONT}`;
    const w = g.measureText(q.id === 'club' ? '俱乐部' : q.name).width;
    L.block(at[0] - w / 2 - 4, at[1] - 18, at[0] + w / 2 + 34, at[1] + 18);
  }
  const pins: [number, number, boolean][] = [
    [tx(30), ty(-60), true],
    [tx(206), ty(-4), false],
  ];
  for (const [x, y] of pins) L.block(x - 21, y - 56, x + 21, y);
  const marks = POIS.map((p) => ({ p, x: tx(p.x), y: ty(p.z) + 12 }));
  for (const m of marks) L.block(m.x - 9, m.y - 9, m.x + 9, m.y + 9);
  for (const { p, x, y } of marks) {
    const s = POI_GLYPH[p.kind];
    g.fillStyle = s.fill;
    g.strokeStyle = C.ink;
    g.lineWidth = 2;
    g.beginPath();
    g.arc(x, y, 9, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.fillStyle = C.white;
    g.font = `800 10px ${FONT}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(s.glyph, x, y + 0.5);
  }
  // 先写要紧的（活动、找人），景点最后，挤不下就不写
  const pri: Record<Poi['kind'], number> = { event: 0, person: 1, errand: 2, find: 3, view: 4 };
  for (const { p, x, y } of [...marks].sort((a, b) => pri[a.p.kind] - pri[b.p.kind])) L.put(p.name, x, y, 3, 10);
  // 区域大字（锁着的加一把锁）
  for (const q of REGIONS) {
    const at = regionAt[q.id];
    if (!at) continue;
    const name = q.id === 'club' ? '俱乐部' : q.name;
    label(g, name, at[0], at[1], 1);
    if (!q.open) {
      g.font = `800 30px ${FONT}`;
      const w = g.measureText(name).width;
      lock(g, at[0] + w / 2 + 16, at[1] - 2);
    }
  }
  label(g, '酒店（以后）', tx((HOTEL_PLOT.x0 + HOTEL_PLOT.x1) / 2), ty(HOTEL_PLOT.z1) - 10, 3, C.inkSoft);
  label(g, '风车田（远景）', tx(400), ty(-226), 3);
  label(g, '高尔夫', tx(14), ty(64), 3);
  label(g, '俱乐部车道', tx(150), ty(0) - 14, 3);
  for (const [x, y, hot] of pins) pin(g, x, y, hot);
  compass(g, TOWN.w - 58, 58);
  frame(g, TOWN.w, TOWN.h, '小镇和山谷');
}

/** 锁（锁着的区域：以后由事件和人打开） */
function lock(g: G, x: number, y: number) {
  g.strokeStyle = C.ink;
  g.lineWidth = 3;
  g.beginPath();
  g.arc(x, y - 4, 6, Math.PI, 0);
  g.stroke();
  g.fillStyle = C.yellow;
  g.beginPath();
  g.roundRect(x - 9, y - 4, 18, 14, 3);
  g.fill();
  g.stroke();
}
