// 地点的小图标（手画的矢量小图）：一眼认得出的东西 —— 看台围着的球场、红瓦会所、泳池、喷泉、餐车、旗杆、公交车。
// 不是平面图：每个地方挑一两样最有代表性的东西画大，3/4 俯视（墙朝南、看得见屋顶）。
import type { Icon } from './atlas';
import { blobPath, C, type G, path, rng, tree, wobble } from './draw';

const TAU = Math.PI * 2;

function rr(
  g: G,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number | number[],
  fill: string,
  stroke: string = C.ink,
  lw = 2,
) {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  g.fillStyle = fill;
  g.fill();
  if (stroke) {
    g.strokeStyle = stroke;
    g.lineWidth = lw;
    g.stroke();
  }
}
function shadow(g: G, x: number, y: number, rx: number, ry: number) {
  g.fillStyle = 'rgba(90,60,110,0.2)';
  g.beginPath();
  g.ellipse(x, y, rx, ry, 0, 0, TAU);
  g.fill();
}

/** 一块网球场（俯视，长边横着）：外场、内场、白线、网 */
export function court(
  g: G,
  cx: number,
  cy: number,
  w: number,
  h: number,
  kind: 'hard' | 'clay' | 'pickle' | 'practice' = 'hard',
) {
  const out = { hard: C.courtOut, clay: C.clayOut, pickle: C.courtOut, practice: C.practiceOut }[kind];
  const inn = { hard: C.courtIn, clay: C.clay, pickle: C.pickle, practice: C.practice }[kind];
  rr(g, cx - w / 2, cy - h / 2, w, h, 2, out);
  const iw = w * 0.74;
  const ih = h * 0.62;
  g.fillStyle = inn;
  g.fillRect(cx - iw / 2, cy - ih / 2, iw, ih);
  g.strokeStyle = C.white;
  g.lineWidth = 1.5;
  g.strokeRect(cx - iw / 2, cy - ih / 2, iw, ih);
  g.beginPath();
  g.moveTo(cx - iw * 0.27, cy - ih / 2 + ih * 0.12);
  g.lineTo(cx - iw * 0.27, cy + ih / 2 - ih * 0.12);
  g.moveTo(cx + iw * 0.27, cy - ih / 2 + ih * 0.12);
  g.lineTo(cx + iw * 0.27, cy + ih / 2 - ih * 0.12);
  g.moveTo(cx - iw * 0.27, cy);
  g.lineTo(cx + iw * 0.27, cy);
  g.stroke();
  // 网
  g.strokeStyle = C.ink;
  g.lineWidth = 2.5;
  g.beginPath();
  g.moveTo(cx, cy - ih / 2 - 3);
  g.lineTo(cx, cy + ih / 2 + 3);
  g.stroke();
}

/** 3/4 视角的一栋房子：墙（朝南）+ 屋顶；返回墙的范围 */
export function building(
  g: G,
  cx: number,
  base: number,
  w: number,
  wallH: number,
  roofH: number,
  roof: string,
  roofLo: string,
  wall: string = C.wall,
) {
  shadow(g, cx + 4, base + 3, w * 0.58, 6);
  // 墙
  rr(g, cx - w / 2, base - wallH, w, wallH, 1, wall);
  // 屋顶（梯形，前檐挑出一点）
  const top = base - wallH - roofH;
  path(
    g,
    [
      [cx - w / 2 - 5, base - wallH + 3],
      [cx - w / 2 + 6, top],
      [cx + w / 2 - 6, top],
      [cx + w / 2 + 5, base - wallH + 3],
    ],
    true,
  );
  g.fillStyle = roof;
  g.fill();
  g.strokeStyle = C.ink;
  g.lineWidth = 2;
  g.stroke();
  // 瓦的横纹
  g.strokeStyle = roofLo;
  g.lineWidth = 1.5;
  for (let k = 1; k < 4; k++) {
    const y = top + (roofH * k) / 4;
    const inset = 6 - (11 * k) / 4;
    g.beginPath();
    g.moveTo(cx - w / 2 + inset + 2, y);
    g.lineTo(cx + w / 2 - inset - 2, y);
    g.stroke();
  }
  return { x0: cx - w / 2, x1: cx + w / 2, y0: base - wallH, y1: base };
}
function windows(g: G, x0: number, x1: number, y: number, n: number, w: number, h: number, arch = false) {
  const step = (x1 - x0) / n;
  for (let i = 0; i < n; i++) {
    const x = x0 + step * (i + 0.5) - w / 2;
    g.fillStyle = arch ? '#5a4668' : '#6a88b8';
    g.beginPath();
    if (arch) {
      g.moveTo(x, y + h);
      g.lineTo(x, y + w / 2);
      g.arc(x + w / 2, y + w / 2, w / 2, Math.PI, 0);
      g.lineTo(x + w, y + h);
      g.closePath();
    } else g.rect(x, y, w, h);
    g.fill();
  }
}

// ── 每个地点 ──────────────────────────────────────────────────────────
function stadium(g: G, x: number, y: number) {
  shadow(g, x + 5, y + 6, 86, 58);
  // 看台：外圈椭圆，一排排座位
  g.beginPath();
  g.ellipse(x, y, 82, 58, 0, 0, TAU);
  g.fillStyle = C.wallLo;
  g.fill();
  g.strokeStyle = C.ink;
  g.lineWidth = 2.5;
  g.stroke();
  for (let k = 0; k < 4; k++) {
    g.beginPath();
    g.ellipse(x, y, 76 - k * 7, 52 - k * 6, 0, 0, TAU);
    g.strokeStyle = k % 2 ? C.seatLo : C.seat;
    g.lineWidth = 5;
    g.stroke();
  }
  // 北边看台的顶棚（暗）
  g.beginPath();
  g.ellipse(x, y, 82, 58, 0, Math.PI * 1.12, Math.PI * 1.88);
  g.strokeStyle = C.cream;
  g.lineWidth = 7;
  g.stroke();
  // 场子
  g.beginPath();
  g.ellipse(x, y, 47, 28, 0, 0, TAU);
  g.fillStyle = C.courtOut;
  g.fill();
  g.strokeStyle = C.ink;
  g.lineWidth = 2;
  g.stroke();
  court(g, x, y, 60, 30, 'hard');
  // 四根灯杆 + 两面小旗
  for (const [dx, dy] of [
    [-74, -36],
    [74, -36],
    [-74, 36],
    [74, 36],
  ]) {
    g.strokeStyle = C.ink;
    g.lineWidth = 2.5;
    g.beginPath();
    g.moveTo(x + dx, y + dy);
    g.lineTo(x + dx, y + dy - 18);
    g.stroke();
    rr(g, x + dx - 6, y + dy - 24, 12, 6, 1, C.yellow);
  }
}

function practice(g: G, x: number, y: number) {
  court(g, x - 6, y + 8, 76, 40, 'practice');
  // 练习墙（北边一道奶白的墙，画着网线）
  rr(g, x - 44, y - 34, 76, 14, 2, C.wall);
  g.strokeStyle = C.red;
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(x - 42, y - 27);
  g.lineTo(x + 30, y - 27);
  g.stroke();
  // 发球机 + 一筐球
  rr(g, x + 36, y - 2, 12, 14, 3, C.teal);
  for (const [dx, dy] of [
    [38, 22],
    [44, 24],
    [41, 19],
    [47, 20],
  ]) {
    g.fillStyle = C.yellow;
    g.beginPath();
    g.arc(x + dx, y + dy, 2.4, 0, TAU);
    g.fill();
  }
  // 凉棚
  building(g, x + 44, y - 22, 26, 10, 10, C.teal, C.seatLo, C.wood);
}

function house(g: G, x: number, y: number, big: boolean) {
  const w = big ? 150 : 110;
  const wallH = big ? 46 : 32;
  const base = y + (big ? 40 : 30);
  const b = building(g, x, base, w, wallH, big ? 34 : 26, C.roof, C.roofLo);
  // 一楼拱廊
  windows(g, b.x0 + 6, b.x1 - 6, base - 18, big ? 7 : 5, 10, 17, true);
  if (big) windows(g, b.x0 + 10, b.x1 - 10, base - 40, 6, 9, 10);
  // 门（正门在南墙中间）
  rr(g, x - 9, base - 22, 18, 22, [9, 9, 0, 0], C.wood);
  if (!big) return;
  // 钟楼（西头）
  const tx = b.x0 + 18;
  rr(g, tx - 13, base - wallH - 46, 26, 46 + wallH - 8, 1, C.wall);
  windows(g, tx - 9, tx + 9, base - wallH - 36, 1, 10, 14, true);
  path(
    g,
    [
      [tx - 17, base - wallH - 44],
      [tx, base - wallH - 66],
      [tx + 17, base - wallH - 44],
    ],
    true,
  );
  g.fillStyle = C.roof;
  g.fill();
  g.strokeStyle = C.ink;
  g.lineWidth = 2;
  g.stroke();
  g.fillStyle = C.yellow;
  g.beginPath();
  g.arc(tx, base - wallH - 28, 3.5, 0, TAU);
  g.fill();
  // 屋前两棵棕榈
  tree(g, b.x0 - 6, base + 6, 'palm', 1.1, 3);
  tree(g, b.x1 + 6, base + 6, 'palm', 1.1, 4);
}

function pool(g: G, x: number, y: number) {
  rr(g, x - 50, y - 30, 100, 60, 10, C.deck);
  rr(g, x - 40, y - 20, 70, 40, 12, C.water);
  g.strokeStyle = C.waterHi;
  g.lineWidth = 2.5;
  g.lineCap = 'round';
  for (const [dx, dy] of [
    [-26, -6],
    [-4, 6],
    [10, -10],
  ]) {
    g.beginPath();
    g.moveTo(x + dx, y + dy);
    g.quadraticCurveTo(x + dx + 5, y + dy - 3, x + dx + 10, y + dy);
    g.stroke();
  }
  // 两把伞
  for (const [dx, dy, c] of [
    [40, -14, C.red],
    [40, 14, C.teal],
  ] as const) {
    g.beginPath();
    g.arc(x + dx, y + dy, 9, 0, TAU);
    g.fillStyle = c;
    g.fill();
    g.strokeStyle = C.ink;
    g.lineWidth = 2;
    g.stroke();
    g.beginPath();
    g.moveTo(x + dx - 9, y + dy);
    g.lineTo(x + dx + 9, y + dy);
    g.moveTo(x + dx, y + dy - 9);
    g.lineTo(x + dx, y + dy + 9);
    g.strokeStyle = C.white;
    g.lineWidth = 1.5;
    g.stroke();
  }
  // 更衣棚（北边）
  building(g, x - 12, y - 30, 40, 12, 10, C.roof, C.roofLo);
}

function plaza(g: G, x: number, y: number) {
  // 圆形铺地
  g.beginPath();
  g.ellipse(x, y, 58, 40, 0, 0, TAU);
  g.fillStyle = C.paving;
  g.fill();
  g.strokeStyle = C.pavingLo;
  g.lineWidth = 3;
  g.stroke();
  // 池子
  g.beginPath();
  g.ellipse(x, y + 2, 30, 20, 0, 0, TAU);
  g.fillStyle = C.wall;
  g.fill();
  g.strokeStyle = C.ink;
  g.lineWidth = 2.5;
  g.stroke();
  g.beginPath();
  g.ellipse(x, y + 2, 24, 15, 0, 0, TAU);
  g.fillStyle = C.water;
  g.fill();
  // 中间的喷头
  rr(g, x - 5, y - 16, 10, 18, 3, C.wall);
  g.fillStyle = C.waterHi;
  g.beginPath();
  g.ellipse(x, y - 20, 9, 6, 0, 0, TAU);
  g.fill();
  g.strokeStyle = C.waterLo;
  g.lineWidth = 1.5;
  g.stroke();
  for (const dx of [-14, 14]) {
    g.strokeStyle = C.waterHi;
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(x + dx * 0.3, y - 18);
    g.quadraticCurveTo(x + dx, y - 22, x + dx * 1.2, y - 2);
    g.stroke();
  }
  // 四周棕榈
  for (const [dx, dy] of [
    [-52, -10],
    [52, -10],
    [-40, 30],
    [40, 30],
  ])
    tree(g, x + dx, y + dy, 'palm', 1.05, dx * 7 + dy);
}

function truck(g: G, x: number, y: number, body: string, awning: string) {
  shadow(g, x + 2, y + 13, 18, 4);
  rr(g, x - 16, y - 10, 32, 22, 4, body);
  rr(g, x - 12, y - 6, 16, 9, 2, '#6a88b8', C.ink, 1.5);
  // 遮阳篷（条纹）
  g.fillStyle = awning;
  g.fillRect(x - 16, y - 15, 32, 6);
  g.fillStyle = C.white;
  for (let i = 0; i < 4; i++) g.fillRect(x - 16 + i * 8 + 4, y - 15, 4, 6);
  g.strokeStyle = C.ink;
  g.lineWidth = 1.5;
  g.strokeRect(x - 16, y - 15, 32, 6);
  for (const dx of [-9, 9]) {
    g.fillStyle = C.ink;
    g.beginPath();
    g.arc(x + dx, y + 12, 3.5, 0, TAU);
    g.fill();
  }
}

function food(g: G, x: number, y: number) {
  // 一排餐车
  truck(g, x - 38, y - 26, '#5cb8a0', C.teal);
  truck(g, x, y - 30, '#f08a4a', C.orange);
  truck(g, x + 38, y - 26, '#e65a4c', C.red);
  // 凉棚 + 长桌 + 灯串
  rr(g, x - 46, y + 2, 92, 34, 2, '#e8c49a', C.ink, 2);
  for (const ty of [12, 26]) rr(g, x - 34, y + ty - 3, 68, 6, 1, C.wood, C.woodLo, 1);
  g.strokeStyle = C.woodLo;
  g.lineWidth = 3;
  for (const px of [-46, 46]) {
    g.beginPath();
    g.moveTo(x + px, y + 2);
    g.lineTo(x + px, y + 36);
    g.stroke();
  }
  g.strokeStyle = C.ink;
  g.lineWidth = 1;
  g.beginPath();
  g.moveTo(x - 46, y + 3);
  g.quadraticCurveTo(x, y + 14, x + 46, y + 3);
  g.stroke();
  for (let i = 0; i < 7; i++) {
    const t = (i + 0.5) / 7;
    const lx = x - 46 + 92 * t;
    const ly = y + 3 + 11 * 4 * t * (1 - t) * 0.5 + 0.5;
    g.fillStyle = C.yellow;
    g.beginPath();
    g.arc(lx, ly, 2.2, 0, TAU);
    g.fill();
  }
}

function arrive(g: G, x: number, y: number) {
  // 前台：一个小凉棚（条纹篷）+ 柜台
  shadow(g, x + 2, y + 18, 30, 6);
  rr(g, x - 26, y - 4, 52, 20, 2, C.wall);
  rr(g, x - 18, y + 2, 36, 8, 2, C.wood, C.ink, 1.5);
  g.fillStyle = C.teal;
  g.fillRect(x - 30, y - 16, 60, 12);
  g.fillStyle = C.white;
  for (let i = 0; i < 6; i++) g.fillRect(x - 30 + i * 10 + 5, y - 16, 5, 12);
  g.strokeStyle = C.ink;
  g.lineWidth = 2;
  g.strokeRect(x - 30, y - 16, 60, 12);
  // 牌子
  rr(g, x - 16, y - 32, 32, 12, 2, '#3172c4');
  g.fillStyle = C.cream;
  g.fillRect(x - 10, y - 27, 20, 2);
  tree(g, x - 40, y + 14, 'palm', 1, 11);
  tree(g, x + 40, y + 14, 'palm', 1, 12);
}

/** 停车场：灰的一块、白线、几辆车 */
export function lot(g: G, x: number, y: number) {
  rr(g, x - 42, y - 22, 84, 44, 4, C.road);
  g.strokeStyle = C.white;
  g.lineWidth = 1.5;
  for (let i = 0; i <= 5; i++) {
    const lx = x - 42 + 6 + i * 14.4;
    g.beginPath();
    g.moveTo(lx, y - 22);
    g.lineTo(lx, y - 8);
    g.moveTo(lx, y + 8);
    g.lineTo(lx, y + 22);
    g.stroke();
  }
  const cars: [number, number, string][] = [
    [-29, -15, C.cream],
    [1, -15, C.red],
    [15, 15, '#4a78c8'],
    [-15, 15, C.yellow],
  ];
  for (const [dx, dy, c] of cars) rr(g, x + dx - 5, y + dy - 7, 10, 14, 3, c, C.ink, 1.5);
}

/** 公交车 + 候车亭 */
export function bus(g: G, x: number, y: number) {
  // 车（侧面）停在车道上
  shadow(g, x, y + 12, 26, 4);
  rr(g, x - 25, y - 11, 50, 22, 5, C.yellow);
  g.fillStyle = '#6a88b8';
  for (let i = 0; i < 4; i++) g.fillRect(x - 20 + i * 10, y - 7, 7, 7);
  g.fillStyle = C.orange;
  g.fillRect(x - 25, y + 3, 50, 3);
  for (const dx of [-15, 15]) {
    g.fillStyle = C.ink;
    g.beginPath();
    g.arc(x + dx, y + 11, 4, 0, TAU);
    g.fill();
  }
  // 候车亭（路南边，紧挨着车）
  rr(g, x - 14, y + 18, 28, 10, 2, C.teal);
  g.strokeStyle = C.ink;
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(x - 11, y + 28);
  g.lineTo(x - 11, y + 36);
  g.moveTo(x + 11, y + 28);
  g.lineTo(x + 11, y + 36);
  g.stroke();
}

function street(g: G, x: number, y: number) {
  // 两片红土 + 两片匹克球，一条街两边排开
  court(g, x - 34, y - 20, 58, 30, 'clay');
  court(g, x + 30, y - 20, 58, 30, 'clay');
  court(g, x - 30, y + 20, 38, 22, 'pickle');
  court(g, x + 12, y + 20, 38, 22, 'pickle');
  // 小卖亭
  building(g, x + 52, y + 30, 20, 12, 9, C.teal, C.seatLo);
}

function academy(g: G, x: number, y: number) {
  court(g, x, y - 6, 74, 36, 'hard');
  // 锥桶一排 + 小看台
  for (let i = 0; i < 5; i++) {
    const cx = x - 26 + i * 13;
    path(
      g,
      [
        [cx - 3, y + 20],
        [cx, y + 13],
        [cx + 3, y + 20],
      ],
      true,
    );
    g.fillStyle = C.orange;
    g.fill();
    g.strokeStyle = C.ink;
    g.lineWidth = 1.2;
    g.stroke();
  }
  rr(g, x - 40, y + 24, 36, 10, 2, C.seat);
  rr(g, x + 10, y + 24, 30, 10, 2, C.seat);
}

function golf(g: G, x: number, y: number) {
  // 推杆果岭 + 旗 + 沙坑 + 水塘
  blobPath(g, wobble(x, y, 46, 26, 41, 12, 0.1));
  g.fillStyle = C.turfHi;
  g.fill();
  g.strokeStyle = C.turfLo;
  g.lineWidth = 3;
  g.stroke();
  blobPath(g, wobble(x - 58, y + 10, 18, 10, 42, 10, 0.15));
  g.fillStyle = C.mesaLip;
  g.fill();
  g.strokeStyle = C.sandLo;
  g.lineWidth = 2;
  g.stroke();
  blobPath(g, wobble(x + 70, y + 6, 26, 14, 43, 12, 0.12));
  g.fillStyle = C.water;
  g.fill();
  g.strokeStyle = C.ink;
  g.lineWidth = 2;
  g.stroke();
  g.fillStyle = C.ink;
  g.beginPath();
  g.ellipse(x + 6, y + 4, 3, 1.6, 0, 0, TAU);
  g.fill();
  g.strokeStyle = C.ink;
  g.lineWidth = 2.5;
  g.beginPath();
  g.moveTo(x + 6, y + 4);
  g.lineTo(x + 6, y - 30);
  g.stroke();
  path(
    g,
    [
      [x + 6, y - 30],
      [x + 24, y - 24],
      [x + 6, y - 18],
    ],
    true,
  );
  g.fillStyle = C.red;
  g.fill();
  g.lineWidth = 2;
  g.stroke();
}

/** 南边一长条的高尔夫（球道条纹 + 打位） */
export function fairway(g: G, x0: number, x1: number, y: number, seed: number) {
  const r = rng(seed);
  const pts: [number, number][] = [];
  const n = 12;
  for (let i = 0; i <= n; i++) pts.push([x0 + ((x1 - x0) * i) / n, y - 30 - r() * 8]);
  for (let i = n; i >= 0; i--) pts.push([x0 + ((x1 - x0) * i) / n, y + 30 + r() * 8]);
  blobPath(g, pts);
  g.fillStyle = C.turf;
  g.fill();
  g.strokeStyle = C.ink;
  g.lineWidth = 2.5;
  g.stroke();
  g.save();
  blobPath(g, pts);
  g.clip();
  g.fillStyle = C.turfHi;
  for (let x = x0; x < x1; x += 36) g.fillRect(x, y - 60, 18, 120);
  g.restore();
  // 东头一排打位
  for (let i = 0; i < 4; i++) rr(g, x1 - 70 + i * 14, y + 14, 10, 8, 1, C.courtOut, C.ink, 1.2);
  rr(g, x1 - 76, y + 4, 64, 8, 1, C.teal);
}

export function icon(g: G, kind: Icon, x: number, y: number) {
  switch (kind) {
    case 'stadium':
      return stadium(g, x, y);
    case 'practice':
      return practice(g, x, y);
    case 'house':
      return house(g, x, y, true);
    case 'lobby':
      return house(g, x, y, false);
    case 'pool':
      return pool(g, x, y);
    case 'plaza':
      return plaza(g, x, y);
    case 'food':
      return food(g, x, y);
    case 'arrive':
      return arrive(g, x, y);
    case 'street':
      return street(g, x, y);
    case 'academy':
      return academy(g, x, y);
    case 'golf':
      return golf(g, x, y);
  }
}
