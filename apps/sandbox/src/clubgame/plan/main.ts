// clubplan：俱乐部拼接方案，画成游戏里那种"一整张连着的插画地图"（Canvas 2D，以后也当小地图用）。
// 第一张"俱乐部"（club.ts）、第二张"小镇和山谷"（town.ts）；数据和连法在 atlas.ts。
// 默认画方案；?v=now 画现在 main 上的连法。图下面：哪些分图出口方向要改（自动比对）、现有分图要改的、要你定的、连接表。
// 手机：图按宽度缩放，点"放大"可以左右滚着看。画完设 window.__planReady。

import type { MapDef } from '../../clubvista/mapdef';
import { MAPS } from '../../clubvista/maps';
import {
  ASKS,
  CHANGES,
  EXIT_ALIAS,
  type Link,
  MAP,
  NODE_NAME,
  NOW_LINKS,
  NOW_SPOTS,
  type NodeId,
  OFFMAP,
  PLAN_LINKS,
  SPOTS,
  type Spot,
} from './atlas';
import { drawClub, routeOf } from './club';
import { C } from './draw';
import { drawTown, TOWN } from './town';

declare global {
  interface Window {
    __planReady?: boolean;
  }
}

const params = new URLSearchParams(location.search);
const NOW = params.get('v') === 'now';
const RES = 2;

function canvasFor(id: string, w: number, h: number) {
  const cv = document.getElementById(id) as HTMLCanvasElement;
  cv.width = w * RES;
  cv.height = h * RES;
  cv.style.aspectRatio = `${w} / ${h}`;
  const g = cv.getContext('2d') as CanvasRenderingContext2D;
  g.scale(RES, RES);
  return g;
}

drawClub(canvasFor('club', MAP.w, MAP.h), NOW);
const townWrap = document.getElementById('town-wrap') as HTMLElement;
if (NOW) townWrap.hidden = true;
else drawTown(canvasFor('town', TOWN.w, TOWN.h));

// 手机：默认放大（图两倍宽，上下左右都能拖，一打开对准"你在这"），"看全图"缩回按宽度放下
function setBig(box: HTMLElement, on: boolean) {
  box.classList.toggle('big', on);
  const btn = box.querySelector('button.zoom') as HTMLButtonElement;
  btn.textContent = on ? '看全图' : '放大';
  if (!on) return;
  const sc = box.querySelector('.scroll') as HTMLElement;
  const [fx, fy] = (box.dataset.focus ?? '0.5,0.5').split(',').map(Number);
  sc.scrollLeft = sc.scrollWidth * fx - sc.clientWidth / 2;
  sc.scrollTop = sc.scrollHeight * fy - sc.clientHeight / 2;
}
const narrow = matchMedia('(max-width: 760px)').matches;
for (const box of document.querySelectorAll<HTMLElement>('.map')) {
  const btn = box.querySelector('button.zoom') as HTMLButtonElement;
  btn.addEventListener('click', () => setBig(box, !box.classList.contains('big')));
  if (narrow && !box.hidden) setBig(box, true);
}

// ── 出口方向：分图出口在哪边 vs 大地图上路从哪边出去 ─────────────────────
type Side = 'N' | 'S' | 'E' | 'W';
const SIDE_CN: Record<Side, string> = { N: '北', S: '南', E: '东', W: '西' };
const mapById = new Map<string, MapDef>(MAPS.map((m) => [m.id, m]));

/** 分图里一个出口在哪边：离哪条边最近（出口都在边框上或框外） */
function exitSide(m: MapDef, at: readonly [number, number]): Side {
  const [x, z] = at;
  const d: [Side, number][] = [
    ['N', z],
    ['S', m.D - z],
    ['W', x],
    ['E', m.W - x],
  ];
  d.sort((a, b) => a[1] - b[1]);
  return d[0][0];
}
/** 大地图上：从 a 出去的那段路朝哪边 */
function mapSide(pts: readonly (readonly [number, number])[]): Side {
  const [ax, ay] = pts[0];
  const [bx, by] = pts[1];
  const dx = bx - ax;
  const dy = by - ay;
  return Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'E' : 'W') : dy > 0 ? 'S' : 'N';
}

interface Check {
  from: NodeId;
  to: NodeId;
  split: Side | null;
  onMap: Side;
}
function exitChecks(links: Link[], spots: Partial<Record<NodeId, Spot>>, now: boolean): Check[] {
  const out: Check[] = [];
  for (const l of links) {
    const pts = routeOf(l, spots);
    if (!pts) continue;
    for (const [from, to, line] of [
      [l.a, l.b, pts],
      [l.b, l.a, [...pts].reverse()],
    ] as const) {
      if (OFFMAP[from]) continue;
      const m = mapById.get(from);
      const onMap = mapSide(line);
      if (!m) {
        out.push({ from, to, split: null, onMap });
        continue;
      }
      const target = (!now && EXIT_ALIAS[from]?.[to]) || to;
      const e = m.exits.find((q) => q.to === target);
      out.push({ from, to, split: e ? exitSide(m, e.at) : null, onMap });
    }
  }
  return out;
}

const links = NOW ? NOW_LINKS : PLAN_LINKS;
const checks = exitChecks(links, NOW ? NOW_SPOTS : SPOTS, NOW);
const bad = checks.filter((c) => c.split && c.split !== c.onMap);
const fresh = checks.filter((c) => !c.split && mapById.has(c.from));
const blocks = checks.filter((c) => !mapById.has(c.from));

const name = (id: NodeId) => NODE_NAME[id];
const legend = document.getElementById('legend') as HTMLElement;
legend.innerHTML = `
<h2>${NOW ? '现在的连法放到这张地图上：对不上的出口' : '哪些出口方向要改'}</h2>
<p class="sub">比对的是：分图里这个出口在哪条边上，和大地图上路从这个地方往哪边出去。大地图照旧俱乐部的真实总图摆（会所西北、餐车院子在它东边、再往东中心球场；泳池挨着会所；大门在东；高尔夫在南）。</p>
${
  bad.length
    ? `<ul class="fix">${bad.map((c) => `<li><b>${name(c.from)}</b>：去${name(c.to)}的出口现在在<b>${SIDE_CN[c.split as Side]}边</b> → 改到<b class="hot">${SIDE_CN[c.onMap]}边</b></li>`).join('')}</ul>`
    : '<p>全都对得上。</p>'
}
${
  fresh.length
    ? `<h3>要新开的出口（已有分图）</h3><ul>${fresh.map((c) => `<li><b>${name(c.from)}</b>：${SIDE_CN[c.onMap]}边开一个去${name(c.to)}的口</li>`).join('')}</ul>`
    : ''
}
${
  blocks.length
    ? `<h3>新做的块的出口</h3><ul>${blocks.map((c) => `<li><b>${name(c.from)}</b>：${SIDE_CN[c.onMap]}边 → ${name(c.to)}</li>`).join('')}</ul>`
    : ''
}
${
  NOW
    ? ''
    : `<h2>现有分图要改的</h2><ul>${CHANGES.map((c) => `<li><b>${name(c.id)}</b>：${c.text}</li>`).join('')}</ul>
<h2>要你定的</h2><ol>${ASKS.map((a) => `<li>${a}</li>`).join('')}</ol>`
}
<h2>连接</h2><table><tr><th>从</th><th>到</th><th>怎么过去</th><th>状态</th></tr>
${links.map((l) => `<tr><td>${name(l.a)}</td><td>${name(l.b)}</td><td>${l.how}</td><td class="${l.status}">${{ same: '不变', new: '新加', moved: '改了' }[l.status]}</td></tr>`).join('')}
</table>
<p class="sub">数据：地点、路线、连法在 <code>clubgame/plan/atlas.ts</code>；分图出口从 <code>clubvista/map-*.ts</code> 现读；小镇从 <code>valley/layout.ts</code> 读。</p>`;

const head = document.getElementById('head') as HTMLElement;
head.innerHTML = `<h1>俱乐部拼接${NOW ? '：现在 main 上的样子' : '方案（待批准）'}</h1>
<p class="sub">${NOW ? '<a href="?">看方案</a>' : '<a href="?v=now">对照现在 main 上的连法</a>'} · 路上<span style="color:${C.orange}">橙色的签</span> = 方案里新加或改了的连接 · 脚印针 = 能直达的地方（橙圈 = 你在这）</p>`;
window.__planReady = true;
