// 小镇里的小地图（右下地图键点开）：和俱乐部那张（worldmap.ts）同一种半屏像素卡，里面换成小镇和山谷的一整张图。
// 底图是 clubplan 的第二张图（plan/town.ts 的 drawTown，数据从 valley/layout.ts 现读：平地、山、路、绿地、楼、小区）缩成像素
// （先按卡的宽度缩小、再按像素界面的倍数放大，同像素界面的别的东西）；上面每次开卡重画：你在哪（草帽色小人头，闪）、车停在哪（红点）。
// 只看信息、不传送（玩法准则 1）。字只有底下一行：你在哪（地名）。
import { CREAM, hex, INK, INK_SHADOW, KEYS } from '../clubsite/hud/colors';
import { hudScale } from '../clubsite/hud/scale';
import { createSheet, px } from '../clubsite/hud/sheet';
import { drawTown, TOWN, townXY } from './plan/town';

export interface TownMapOpts {
  /** 总监在山谷里的位置（世界坐标，米）；null = 还没有 */
  where(): { x: number; z: number } | null;
  /** 地名（底下那行） */
  place(): string;
  /** 车停在哪 */
  cars(): { kind: 'cart' | 'car'; x: number; z: number }[];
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

  function bake() {
    const S = hudScale();
    // 卡里放得下多少纹素宽（两边留一点），最多 320
    const room = (sheet.el.clientWidth || innerWidth - 12) - S * 10;
    const W = Math.max(120, Math.min(320, Math.floor(room / S)));
    if (base && base.width === W) return;
    const full = document.createElement('canvas');
    full.width = TOWN.w;
    full.height = TOWN.h;
    drawTown(full.getContext('2d') as CanvasRenderingContext2D);
    k = W / TOWN.w;
    base = document.createElement('canvas');
    base.width = W;
    base.height = Math.round(TOWN.h * k);
    const g = base.getContext('2d') as CanvasRenderingContext2D;
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = 'high';
    g.drawImage(full, 0, 0, base.width, base.height);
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
      return [px0 * k, py0 * k] as const;
    };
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
