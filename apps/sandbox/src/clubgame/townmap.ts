// 小镇里的小地图（右下地图键点开）：和俱乐部那张（worldmap.ts）同一种半屏像素卡，里面换成小镇和山谷的一整张图。
// 底图是 clubplan 的第二张图（plan/town.ts 的 drawTown，数据从 valley/layout.ts 现读：平地、山、路、绿地、楼、小区）缩成像素
// （先按卡的宽度缩小、再按像素界面的倍数放大，同像素界面的别的东西）；上面每次开卡重画：你在哪（草帽色小人头，闪）、车停在哪（红点）。
// 只看信息、不传送（玩法准则 1）。字只有底下一行：你在哪（地名）。
import { CREAM, hex, INK, INK_SHADOW, KEYS } from '../clubsite/hud/colors';
import { hudScale } from '../clubsite/hud/scale';
import { createSheet, px } from '../clubsite/hud/sheet';
import { type Sprite, spriteCanvas } from '../clubsite/hud/sprite';
import { REGIONS } from '../valley/layout';
import { drawTown, TOWN, townFloorBox, townXY } from './plan/town';

const S = (...rows: string[]): Sprite => ({ rows });
/** 俱乐部大门：木门框，两根柱顶各一颗网球 */
const GATE_ICON = S('.g.....g.', 'TTTTTTTTT', '.T.....T.', '.T.....T.', '.T.....T.');
/** 公交：奶油车身、水色窗、红腰线 */
const BUS_ICON = S('WWWWWWWWW', 'WAAWAAWAW', 'RRRRRRRRR', 'WWWWWWWWW', '.d.....d.');

export interface TownMapOpts {
  /** 总监在山谷里的位置（世界坐标，米）；null = 还没有 */
  where(): { x: number; z: number } | null;
  /** 地名（底下那行） */
  place(): string;
  /** 车停在哪 */
  cars(): { kind: 'cart' | 'car'; x: number; z: number }[];
  /** 锁着的区域（valley 的 REGIONS id）：压暗 */
  locked(): ReadonlySet<string>;
  /** 回俱乐部的两个地方：大门、公交站棚（世界坐标） */
  marks(): { gate: [number, number]; bus: [number, number] } | null;
}

export interface TownMap {
  open(): void;
  close(): void;
  isOpen(): boolean;
  toggle(): void;
}

export function createTownMap(o: TownMapOpts): TownMap {
  const sheet = createSheet('townmap');
  const wrap = document.createElement('div');
  wrap.style.margin = '0 auto';
  const here = document.createElement('div');
  here.className = 'pxs-name';
  here.style.textAlign = 'center';
  sheet.body.append(wrap, here);
  /** 缩好的底图（纹素）：第一次开卡才画（drawTown 要几十毫秒） */
  let base: HTMLCanvasElement | null = null;
  let k = 1;
  let blink = 0;
  let timer = 0;

  /** 底图在 TOWN 坐标里裁哪一块（平地的外框 + 一圈山） */
  let crop: { x0: number; y0: number; w: number; h: number } = { x0: 0, y0: 0, w: TOWN.w, h: TOWN.h };
  let lockKey = '';
  function bake() {
    const S = hudScale();
    // 卡里放得下多少纹素宽（两边留一点），最多 360
    const room = (sheet.el.clientWidth || innerWidth - 12) - S * 10;
    const W = Math.max(120, Math.min(360, Math.floor(room / S)));
    const lk = [...o.locked()].sort().join();
    if (base && base.width === W && lk === lockKey) return;
    lockKey = lk;
    const full = document.createElement('canvas');
    full.width = TOWN.w;
    full.height = TOWN.h;
    const fg = full.getContext('2d') as CanvasRenderingContext2D;
    drawTown(fg, { labels: false });
    // 锁着的区域压暗（同山谷里"锁着 = 暗"）
    for (const r of REGIONS) {
      if (!o.locked().has(r.id)) continue;
      fg.beginPath();
      for (const [i, [x, z]] of r.poly.entries()) {
        const [px0, py0] = townXY(x, z);
        if (i) fg.lineTo(px0, py0);
        else fg.moveTo(px0, py0);
      }
      fg.closePath();
      fg.fillStyle = 'rgba(30, 24, 60, 0.5)';
      fg.fill();
    }
    // 裁到俱乐部大门 + 镇中心（"小镇"那一片的外框）+ 一圈：山只剩边，锁着的学校、公园露一角
    const town = REGIONS.find((r) => r.id === 'town')?.poly ?? [];
    const wx0 = -30;
    const wx1 = Math.max(...town.map((p) => p[0]), 300) + 30;
    const wz0 = -110;
    const wz1 = 60;
    const [ax, ay] = townXY(wx0, wz0);
    const [bx, by] = townXY(wx1, wz1);
    const fb = townFloorBox();
    const x0 = Math.max(0, Math.min(ax, fb.x1));
    const y0 = Math.max(0, ay);
    crop = { x0, y0, w: Math.min(TOWN.w, bx) - x0, h: Math.min(TOWN.h, by) - y0 };
    k = W / crop.w;
    base = document.createElement('canvas');
    base.width = W;
    base.height = Math.round(crop.h * k);
    const g = base.getContext('2d') as CanvasRenderingContext2D;
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = 'high';
    g.drawImage(full, crop.x0, crop.y0, crop.w, crop.h, 0, 0, base.width, base.height);
  }

  function draw() {
    bake();
    if (!base) return;
    const cv = document.createElement('canvas');
    cv.width = base.width;
    cv.height = base.height;
    const g = cv.getContext('2d') as CanvasRenderingContext2D;
    g.drawImage(base, 0, 0);
    const fill = (c: number, x: number, y: number, w: number, h: number) => {
      g.fillStyle = hex(c);
      g.fillRect(Math.round(x), Math.round(y), w, h);
    };
    const at = (x: number, z: number) => {
      const [px0, py0] = townXY(x, z);
      return [(px0 - crop.x0) * k, (py0 - crop.y0) * k] as const;
    };
    const mk = o.marks();
    if (mk) {
      // 回俱乐部的两个口：大门（木门框 + 两颗网球柱帽）、公交站（奶油小公交，同黑幕上那辆）
      const icon = (sp: HTMLCanvasElement, x: number, y: number) =>
        g.drawImage(sp, Math.round(x - sp.width / 2), Math.round(y - sp.height + 2));
      const [gx, gy] = at(mk.gate[0], mk.gate[1]);
      icon(spriteCanvas(GATE_ICON, 'townmap-gate'), gx, gy);
      const [bx, by] = at(mk.bus[0], mk.bus[1]);
      icon(spriteCanvas(BUS_ICON, 'townmap-bus'), bx, by);
    }
    for (const c of o.cars()) {
      if (c.kind !== 'car') continue;
      const [x, y] = at(c.x, c.z);
      fill(INK, x - 2, y - 2, 4, 4);
      fill(KEYS.R, x - 1, y - 1, 2, 2);
    }
    const w = o.where();
    if (w) {
      // 你在这：草帽色小人头（墨边 + 底下一纹素深影），闪
      const [x, y] = at(w.x, w.z);
      // 一圈草帽色的环一胀一缩（找得到自己）
      const r = 6 + (blink % 3) * 2;
      g.strokeStyle = hex(blink % 2 ? CREAM : KEYS.X);
      g.lineWidth = 1;
      g.beginPath();
      g.arc(Math.round(x) + 0.5, Math.round(y) - 2.5, r, 0, Math.PI * 2);
      g.stroke();
      const hx = Math.round(x) - 2;
      const hy = Math.round(y) - 6;
      fill(INK_SHADOW, hx - 1, hy, 7, 9);
      fill(INK, hx - 1, hy - 1, 7, 8);
      fill(blink % 2 ? CREAM : KEYS.X, hx, hy, 5, 3);
      fill(KEYS.F, hx + 1, hy + 3, 3, 3);
    }
    const view = px(cv, 1);
    const S = hudScale();
    wrap.style.width = `${cv.width * S}px`;
    wrap.replaceChildren(view);
    here.textContent = o.place();
  }

  const api: TownMap = {
    open() {
      sheet.open();
      draw();
      clearInterval(timer);
      timer = window.setInterval(() => {
        if (!sheet.isOpen()) {
          clearInterval(timer);
          return;
        }
        blink++;
        draw();
      }, 450);
    },
    close: () => sheet.close(),
    isOpen: () => sheet.isOpen(),
    toggle() {
      if (sheet.isOpen()) sheet.close();
      else api.open();
    },
  };
  return api;
}
