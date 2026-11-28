// clubplan：俱乐部拼接方案的平面图（Canvas 2D，和 valleyplan 同一种画法）。
// 已有分图从 clubvista/map-*.ts 现读；餐车院子从 clubfood/layout.ts、会所三层从 clubhouse/layout.ts、小镇从 valley/layout.ts 读。
// 北在上（−z），东在右（+x）；?s=像素每米（默认 3）；?v=now 画现在 main 上的连法（默认画方案）。画完设 window.__planReady。

import {
  LAWN_GAMES,
  PERGOLA,
  PICNIC_XS,
  PICNIC_Z,
  QUEUE_BAND,
  SPINE,
  TABLE,
  TABLE_ROWS,
  TABLE_XS,
  TRUCKS,
} from '../../clubfood/layout';
import { FOOT, ROOMS } from '../../clubhouse/layout';
import { ARCADE_YARD, FOOD_COURT } from '../../clubsite/world';
import type { MapDef } from '../../clubvista/mapdef';
import { MAPS } from '../../clubvista/maps';
import { REGIONS, ROADS, VIEW as VALLEY } from '../../valley/layout';
import {
  ASKS,
  BLOCKS,
  type BlockId,
  CHANGES,
  FOOD_SHIFT,
  FRAME,
  HOUSE_FLOORS,
  HOUSE_SHIFT,
  type Link,
  type MapId,
  NOW_LINKS,
  type NodeId,
  PLACE,
  PLAN_LINKS,
} from './atlas';

declare global {
  interface Window {
    __planReady?: boolean;
  }
}

type V2 = readonly [number, number];
interface R {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

const params = new URLSearchParams(location.search);
const S = Number(params.get('s') ?? 4.5);
const NOW = params.get('v') === 'now';
const VIEW = { x0: -20, x1: 270, z0: -14, z1: 336 };
const M = 16;
const W = Math.ceil((VIEW.x1 - VIEW.x0) * S) + M * 2;
const H = Math.ceil((VIEW.z1 - VIEW.z0) * S) + M * 2;
const sx = (x: number) => M + (x - VIEW.x0) * S;
const sy = (z: number) => M + (z - VIEW.z0) * S;

const FONT = '"PingFang SC", "Hiragino Sans GB", "Noto Sans SC", system-ui, sans-serif';
const INK = '#2b2530';
const NEW = '#d0582a';
const OLD = '#c7a24a';

const canvas = document.getElementById('plan') as HTMLCanvasElement;
const dpr = Math.min(devicePixelRatio || 1, 2);
canvas.width = W * dpr;
canvas.height = H * dpr;
canvas.style.width = `${W}px`;
canvas.style.height = `${H}px`;
const g = canvas.getContext('2d') as CanvasRenderingContext2D;
g.scale(dpr, dpr);

const MAT: Record<string, string> = {
  floor: '#e8c48c',
  mesa: '#d9a66c',
  washBed: '#c9b79a',
  turf: '#8fc95a',
  lawn: '#9fd06a',
  puttGreen: '#6fbf5a',
  puttFringe: '#86c766',
  bunker: '#f1dcaa',
  flagstone: '#e6dcc6',
  paving: '#ddd1b8',
  poolStone: '#d8d0c0',
  lagoon: '#4fb3e0',
  lotAsphalt: '#6d6d78',
  road: '#5b5b66',
  curb: '#a9a9b0',
  woodWeathered: '#a7825a',
  timber: '#9a6f45',
  floorWood: '#c49766',
  drillIn: '#4fa89a',
  drillOut: '#3e8c7f',
  rubber: '#3f8f86',
  gravel: '#b4aea3',
  roofClay: '#c96a46',
  wallCut: '#4b4466',
  clay: '#d0683a',
  surround: '#4d9a6e',
  court: '#4f7fc2',
};
const ROOM_FILL: Record<string, string> = {
  floorOak: '#d8b07a',
  wood: '#c99a64',
  tile: '#e4d2b4',
  floorCool: '#c9cfd8',
  concrete: '#bdb8b0',
  rubber: '#5d8f88',
  turf: '#8fc95a',
};
const TREE = /palm|verde|smoke|creosote|brittle|planter|hedge|cholla|ocotillo|bougain|cactus|agave/;
const BIG =
  /shelter|ramada|front-desk|stand-|tunnel|kiosk|fountain|valet-booth|shuttle|^car$|golf-cart|scoreboard|practice-wall|counter|boba|trophy|fireplace|shoe-wall|racket-wall|back-door|monument|stringing|sofa/;

function poly(pts: readonly V2[], ox: number, oz: number) {
  g.beginPath();
  for (const [i, [x, z]] of pts.entries()) {
    if (i) g.lineTo(sx(x + ox), sy(z + oz));
    else g.moveTo(sx(x + ox), sy(z + oz));
  }
  g.closePath();
}
function box(r: R, dx = 0, dz = 0) {
  g.beginPath();
  g.rect(sx(r.x0 + dx), sy(r.z0 + dz), (r.x1 - r.x0) * S, (r.z1 - r.z0) * S);
}
function text(
  t: string,
  x: number,
  z: number,
  o: { size?: number; color?: string; bold?: boolean; align?: CanvasTextAlign } = {},
) {
  g.font = `${o.bold ? 700 : 500} ${o.size ?? 11}px ${FONT}`;
  g.textAlign = o.align ?? 'center';
  g.textBaseline = 'middle';
  g.lineWidth = 3;
  g.strokeStyle = 'rgba(255,250,236,0.92)';
  g.strokeText(t, sx(x), sy(z));
  g.fillStyle = o.color ?? INK;
  g.fillText(t, sx(x), sy(z));
}
function title(t: string, x: number, z: number, color = INK) {
  g.font = `700 13px ${FONT}`;
  const w = g.measureText(t).width + 12;
  g.fillStyle = '#fffbe9';
  g.strokeStyle = color;
  g.lineWidth = 1.2;
  g.beginPath();
  g.roundRect(sx(x), sy(z) - 10, w, 20, 4);
  g.fill();
  g.stroke();
  g.fillStyle = color;
  g.textAlign = 'left';
  g.textBaseline = 'middle';
  g.fillText(t, sx(x) + 6, sy(z));
}

// ── 已有分图 ─────────────────────────────────────────────────────────
const mapById = new Map(MAPS.map((m) => [m.id, m]));
const idOf = (m: MapDef): MapId => (m.id === 'oasis' ? 'oasis' : (m.id as MapId));

function drawMap(m: MapDef) {
  const id = idOf(m);
  const { ox, oz } = PLACE[id];
  const clip: R = { x0: FRAME.x0, x1: FRAME.x1, z0: -5, z1: m.D + 5 };
  g.save();
  box(clip, ox, oz);
  g.fillStyle = m.interior ? '#15131c' : '#d9c9a4';
  g.fill();
  g.clip();
  const plates = [...m.plates].sort((a, b) => Number(a.top === 'lagoon') - Number(b.top === 'lagoon') || a.h - b.h);
  for (const p of plates) {
    poly(p.pts, ox, oz);
    g.fillStyle = MAT[String(p.top)] ?? '#ccc';
    g.fill();
    if (p.h > 0.6) {
      g.strokeStyle = '#4b4466';
      g.lineWidth = 1;
      g.stroke();
    }
  }
  for (const st of m.strips) {
    g.beginPath();
    for (const [i, [x, z]] of st.pts.entries()) {
      if (i) g.lineTo(sx(x + ox), sy(z + oz));
      else g.moveTo(sx(x + ox), sy(z + oz));
    }
    const mat = String(st.mat);
    g.strokeStyle = /Paint|line|Stripe/.test(mat) ? '#f4f1e8' : '#c08a55';
    g.lineWidth = Math.max(1, st.w * S);
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.stroke();
  }
  for (const c of m.courts) {
    const pk = c.kind === 'pickle';
    const cl = String(c.inMat ?? '').includes('lay');
    box(c, ox, oz);
    g.fillStyle = pk ? '#69b5d8' : cl ? '#d8743f' : '#4f7fc2';
    g.fill();
  }
  for (const p of m.props) {
    const k = p.a.split(':').pop() ?? '';
    if (TREE.test(k)) {
      g.fillStyle = '#3f7d44';
      g.beginPath();
      g.arc(sx(p.x + ox), sy(p.z + oz), (/palm|verde|smoke/.test(k) ? 1.3 : 0.7) * S, 0, 7);
      g.fill();
    } else if (BIG.test(k)) {
      g.fillStyle = '#3b3550';
      g.fillRect(sx(p.x + ox - 0.9), sy(p.z + oz - 0.6), 1.8 * S, 1.2 * S);
    }
  }
  g.restore();
  box(clip, ox, oz);
  g.strokeStyle = '#8d8163';
  g.lineWidth = 1;
  g.stroke();
  title(`${m.name}  ${m.W}×${m.D} m`, FRAME.x0 + ox, oz - 9);
}

// ── 新块：餐车院子（clubfood 的世界坐标平移过来） ───────────────────────
function drawFood() {
  const { dx, dz } = FOOD_SHIFT;
  box(BLOCKS.food);
  g.fillStyle = '#efe4cc';
  g.fill();
  box(FOOD_COURT, dx, dz);
  g.fillStyle = '#e6dcc6';
  g.fill();
  box(ARCADE_YARD, dx, dz);
  g.fillStyle = '#d9a46e';
  g.fill();
  box(QUEUE_BAND, dx, dz);
  g.fillStyle = '#cfc6b2';
  g.fill();
  box(SPINE, dx, dz);
  g.fillStyle = '#bfb39a';
  g.fill();
  box(LAWN_GAMES, dx, dz);
  g.fillStyle = '#8fc95a';
  g.fill();
  box(PERGOLA, dx, dz);
  g.strokeStyle = '#7a5530';
  g.lineWidth = 2;
  g.stroke();
  for (const z of TABLE_ROWS)
    for (const x of TABLE_XS) {
      g.fillStyle = '#9a6f45';
      g.fillRect(sx(x - TABLE.len / 2 + dx), sy(z - TABLE.w / 2 + dz), TABLE.len * S, TABLE.w * S);
    }
  for (const x of PICNIC_XS) {
    g.fillStyle = '#f0e6d0';
    g.beginPath();
    g.arc(sx(x + dx), sy(PICNIC_Z + dz), 1.2 * S, 0, 7);
    g.fill();
  }
  const truckColor: Record<string, string> = { coffee: '#5cb8a0', taco: '#e07a3a', pizza: '#c8453a' };
  for (const [k, t] of Object.entries(TRUCKS)) {
    g.fillStyle = truckColor[k] ?? '#888';
    g.fillRect(sx(t.x - t.len / 2 + dx), sy(t.z - t.dep / 2 + dz), t.len * S, t.dep * S);
  }
  text('咖啡 · 塔可 · 披萨（北墙一排）', -31 + dx, -37 + dz, { size: 10 });
  text('凉棚 + 长桌 + 灯串', -31.5 + dx, -28.6 + dz, { size: 10, bold: true });
  text('野餐桌', -31 + dx, -18.4 + dz, { size: 10 });
  text('沙包投洞', -32.9 + dx, -11.9 + dz, { size: 10 });
  text('球员通道 →', -36 + dx, -21 + dz, { size: 10, color: NEW, bold: true });
  text('+ 汉堡拖车、鲜果水、奶茶、冰棍、吉事果', -31 + dx, -6 + dz, { size: 10 });
  dashed(BLOCKS.food);
  title(BLOCKS.food.name, BLOCKS.food.x0, BLOCKS.food.z0 - 9, NEW);
}

// ── 新块：会所三层（clubhouse 的世界坐标平移过来） ─────────────────────
function drawHouse() {
  const b = BLOCKS.house;
  box(b);
  g.fillStyle = '#231c2e';
  g.fill();
  for (const f of HOUSE_FLOORS) {
    const dx = HOUSE_SHIFT.dx;
    const dz = HOUSE_SHIFT.dz + f.dz;
    for (const r of FOOT[f.level]) {
      box(r, dx, dz);
      g.fillStyle = '#3a3048';
      g.fill();
    }
    for (const room of ROOMS.filter((q) => q.level === f.level)) {
      box(room.r, dx, dz);
      g.fillStyle = room.hole ? '#231c2e' : room.open ? '#d9a46e' : (ROOM_FILL[room.floor] ?? '#ccc');
      g.fill();
      g.strokeStyle = '#231c2e';
      g.lineWidth = 1;
      g.stroke();
    }
    for (const room of ROOMS.filter((q) => q.level === f.level && !q.noLabel && !q.hole)) {
      const cx = (room.r.x0 + room.r.x1) / 2 + dx;
      const cz = (room.r.z0 + room.r.z1) / 2 + dz;
      const tall = room.r.z1 - room.r.z0 > (room.r.x1 - room.r.x0) * 1.6;
      g.save();
      g.translate(sx(cx), sy(cz));
      if (tall) g.rotate(-Math.PI / 2);
      g.font = `600 ${Math.max(8, Math.min(11, S * 2))}px ${FONT}`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = INK;
      g.fillText(room.name, 0, 0);
      g.restore();
    }
    g.font = `800 16px ${FONT}`;
    g.fillStyle = '#ffd9b8';
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.fillText(f.tag, sx(b.x0 + 2), sy(HOUSE_SHIFT.dz + f.dz - 30));
    g.font = `600 11px ${FONT}`;
    g.fillText(f.title, sx(b.x0 + 2), sy(HOUSE_SHIFT.dz + f.dz - 26));
  }
  text('楼梯 / 电梯换层（圆形转场）', (b.x0 + b.x1) / 2, b.z0 + 3, { size: 10, color: '#ffd9b8' });
  dashed(b);
  title(b.name, b.x0, b.z0 - 9, NEW);
}

// ── 新块：小镇（valley 的平面缩进来） ──────────────────────────────────
function drawTown() {
  const b = BLOCKS.town;
  // 按路网的范围缩（整片山谷连山太大，小镇会缩成一小块）
  const pts = ROADS.flatMap((r) => r.pts);
  const bb = {
    x0: Math.max(VALLEY.x0, Math.min(...pts.map((p) => p[0])) - 30),
    x1: Math.min(VALLEY.x1, Math.max(...pts.map((p) => p[0])) + 30),
    z0: Math.max(VALLEY.z0, Math.min(...pts.map((p) => p[1])) - 30),
    z1: Math.min(VALLEY.z1, Math.max(...pts.map((p) => p[1])) + 30),
  };
  const k = Math.min((b.x1 - b.x0 - 6) / (bb.x1 - bb.x0), (b.z1 - b.z0 - 10) / (bb.z1 - bb.z0));
  const tx = (x: number) => (b.x0 + b.x1) / 2 + (x - (bb.x0 + bb.x1) / 2) * k;
  const tz = (z: number) => (b.z0 + b.z1) / 2 - 2 + (z - (bb.z0 + bb.z1) / 2) * k;
  g.save();
  box(b);
  g.fillStyle = '#b07a6a';
  g.fill();
  g.clip();
  for (const r of REGIONS) {
    g.beginPath();
    for (const [i, [x, z]] of r.poly.entries()) {
      if (i) g.lineTo(sx(tx(x)), sy(tz(z)));
      else g.moveTo(sx(tx(x)), sy(tz(z)));
    }
    g.closePath();
    g.fillStyle = r.id === 'club' ? '#e8c48c' : '#ecd2a2';
    g.fill();
    g.strokeStyle = '#8a6a52';
    g.lineWidth = 0.8;
    g.stroke();
  }
  for (const road of ROADS) {
    g.beginPath();
    for (const [i, [x, z]] of road.pts.entries()) {
      if (i) g.lineTo(sx(tx(x)), sy(tz(z)));
      else g.moveTo(sx(tx(x)), sy(tz(z)));
    }
    g.strokeStyle = road.kind === 'trail' ? '#8a5a3a' : '#7d7a84';
    g.lineWidth = Math.max(1, road.w * k * S);
    g.stroke();
  }
  for (const r of REGIONS) {
    let cx = 0;
    let cz = 0;
    for (const [x, z] of r.poly) {
      cx += x;
      cz += z;
    }
    text(r.name, tx(cx / r.poly.length), tz(cz / r.poly.length), { size: 10, bold: true });
  }
  g.restore();
  text('详细见 valleyplan.html', (b.x0 + b.x1) / 2, b.z1 - 3, { size: 10 });
  dashed(b);
  title(b.name, b.x0, b.z0 - 9, NEW);
}

function dashed(r: R) {
  box(r);
  g.setLineDash([8, 6]);
  g.strokeStyle = NEW;
  g.lineWidth = 3;
  g.stroke();
  g.setLineDash([]);
}

// ── 连线：两头各取出口位置（分图用 exits.at；块用边上离对方最近的点） ─────────────
function anchor(id: NodeId, to: NodeId): [number, number] {
  if (id in PLACE) {
    const m = mapById.get(id);
    const { ox, oz } = PLACE[id as MapId];
    if (m) {
      const target = to === 'food' ? 'oasis' : to === 'house' ? 'lobby' : to;
      const e = m.exits.find((q) => q.to === target) ?? m.exits.find((q) => q.to === to);
      if (e) return [Math.min(Math.max(e.at[0], FRAME.x0), FRAME.x1) + ox, e.at[1] + oz];
      return [14 + ox, m.D / 2 + oz];
    }
  }
  const b = BLOCKS[id as BlockId];
  const other = center(to);
  const cx = (b.x0 + b.x1) / 2;
  const cz = (b.z0 + b.z1) / 2;
  const dx = other[0] - cx;
  const dz = other[1] - cz;
  if (Math.abs(dx) / (b.x1 - b.x0) > Math.abs(dz) / (b.z1 - b.z0))
    return [dx > 0 ? b.x1 : b.x0, Math.min(Math.max(other[1], b.z0 + 8), b.z1 - 8)];
  return [Math.min(Math.max(other[0], b.x0 + 8), b.x1 - 8), dz > 0 ? b.z1 : b.z0];
}
function center(id: NodeId): [number, number] {
  if (id in PLACE) {
    const m = mapById.get(id);
    const { ox, oz } = PLACE[id as MapId];
    return [14 + ox, (m ? m.D / 2 : 30) + oz];
  }
  const b = BLOCKS[id as BlockId];
  return [(b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2];
}
function drawLink(l: Link) {
  const a = anchor(l.a, l.b);
  const b = anchor(l.b, l.a);
  const col = l.status === 'same' ? OLD : NEW;
  g.beginPath();
  g.moveTo(sx(a[0]), sy(a[1]));
  g.lineTo(sx(b[0]), sy(b[1]));
  g.strokeStyle = col;
  g.lineWidth = 5;
  g.lineCap = 'round';
  g.setLineDash(l.status === 'same' ? [2, 9] : []);
  g.stroke();
  g.setLineDash([]);
  for (const p of [a, b]) {
    g.fillStyle = '#d23c2c';
    g.beginPath();
    g.arc(sx(p[0]), sy(p[1]), 4, 0, 7);
    g.fill();
  }
  if (l.status !== 'same' || l.how !== '走路')
    text(l.how, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 3, { size: 11, color: col, bold: true });
}

// ── 画 ───────────────────────────────────────────────────────────────
g.fillStyle = '#ebe3d2';
g.fillRect(0, 0, W, H);
for (const m of MAPS) {
  if (!NOW && m.id === 'lobby') continue;
  drawMap(m);
}
if (!NOW) {
  drawFood();
  drawHouse();
  drawTown();
}
for (const l of NOW ? NOW_LINKS : PLAN_LINKS) drawLink(l);

// ── 说明 ─────────────────────────────────────────────────────────────
const legend = document.getElementById('legend') as HTMLElement;
const name = (id: NodeId) => (id in PLACE ? (mapById.get(id)?.name ?? id) : BLOCKS[id as BlockId].name);
legend.innerHTML = `
<h1>俱乐部拼接${NOW ? '：现在 main 上的样子' : '方案（待批准）'}</h1>
<p class="sub">北在上；每张图按真实米数画，图和图之间的空当不是真实距离。${NOW ? '<a href="?">看方案</a>' : '<a href="?v=now">对照现在</a>'} · 已有分图从 <code>clubvista/map-*.ts</code> 现读，餐车院子从 <code>clubfood/layout.ts</code>、会所从 <code>clubhouse/layout.ts</code>、小镇从 <code>valley/layout.ts</code> 读；摆放和连法在 <code>clubgame/plan/atlas.ts</code>。</p>
<ul>
<li><i style="background:${OLD}"></i>虚线黄 = 不变的出口</li>
<li><i style="background:${NEW}"></i>橙实线 = 新加 / 改了的连接；橙虚框 = 要新做的块</li>
<li><i class="dot" style="background:#d23c2c"></i>出口位置</li>
</ul>
${
  NOW
    ? ''
    : `<h2>现有分图要改的</h2><ul>${CHANGES.map((c) => `<li><b>${name(c.id)}</b>：${c.text}</li>`).join('')}</ul>
<h2>要你定的</h2><ol>${ASKS.map((a) => `<li>${a}</li>`).join('')}</ol>`
}
<h2>连接</h2><table><tr><th>从</th><th>到</th><th>怎么过去</th><th>状态</th></tr>
${(NOW ? NOW_LINKS : PLAN_LINKS).map((l) => `<tr><td>${name(l.a)}</td><td>${name(l.b)}</td><td>${l.how}</td><td>${{ same: '不变', new: '新加', moved: '改了' }[l.status]}</td></tr>`).join('')}
</table>`;
window.__planReady = true;
