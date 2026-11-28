// 去小镇 / 回俱乐部的黑幕上：一辆像素小公交（或小汽车）从左往右开过去（回来的时候从右往左），车底下一条点点的路。
// 不写字（第四轮"让布局说话"：黑幕上不写去哪）——看车就知道是坐公交还是开车、在路上；第一次去要加载几秒，车就多开一会儿、
// 开到头再从另一头进来。只是画面，不碰状态。
import { hex, KEYS } from '../clubsite/hud/colors';
import { hudScale } from '../clubsite/hud/scale';
import type { Sprite } from '../clubsite/hud/sprite';
import { spriteCanvas } from '../clubsite/hud/sprite';

const S = (...rows: string[]): Sprite => ({ rows });

/** 小公交（侧面，车头朝右）：奶油车身、一排水色窗、红腰线、前门、车灯 */
const BUS = S(
  '..WWWWWWWWWWWWWWWWWWWWWW..',
  '.WWWWWWWWWWWWWWWWWWWWWWWW.',
  '.WAAaWAAaWAAaWAAaWAAaWAAA.',
  '.WAaaWAaaWAaaWAaaWAaaWAaAW',
  '.WwwwwwwwwwwwwwwwwwwwWwwAW',
  '.RRRRRRRRRRRRRRRRRRRRWRRRR',
  '.WWWWWWWWWWWWWWWWWWWWWWWWY',
  '.wwwwwwwwwwwwwwwwwwwwwwwww',
  '.vv.ddd.vvvvvvvvvvv.ddd.v.',
  '...dSsSd...........dSsSd..',
  '....ddd.............ddd...',
);
/** 小汽车（侧面，车头朝右）：红车身、两扇水色窗、车灯 */
const CAR = S(
  '.....RRRRRRRR.....',
  '....RAAAaRAAAaR...',
  '...RAAAAaRAAAAaR..',
  '.RRRRRRRRRRRRRRRRR',
  'RRRRRRRRRRRRRRRRRY',
  'rrrrrrrrrrrrrrrrrr',
  '.rr.ddd.....ddd.r.',
  '...dSsSd...dSsSd..',
  '....ddd.....ddd...',
);

export interface Travel {
  /** 开始开（kind：公交 / 汽车；dir：1 = 往右（去小镇），-1 = 往左（回来）） */
  start(kind: 'bus' | 'car', dir: 1 | -1): void;
  stop(): void;
}

export function createTravel(): Travel {
  const el = document.createElement('div');
  Object.assign(el.style, {
    position: 'fixed',
    left: '0',
    right: '0',
    top: '58%',
    height: '0',
    zIndex: '41',
    pointerEvents: 'none',
    display: 'none',
  });
  const road = document.createElement('canvas');
  const car = document.createElement('canvas');
  for (const c of [road, car]) {
    c.style.position = 'absolute';
    c.style.imageRendering = 'pixelated';
  }
  el.append(road, car);
  document.body.appendChild(el);
  let raf = 0;
  let t0 = 0;

  function frame(kind: 'bus' | 'car', dir: 1 | -1) {
    const k = hudScale() * 2;
    const sp = spriteCanvas(kind === 'bus' ? BUS : CAR, `travel-${kind}`);
    if (car.width !== sp.width || car.dataset.kind !== kind) {
      car.width = sp.width;
      car.height = sp.height;
      const g = car.getContext('2d') as CanvasRenderingContext2D;
      g.clearRect(0, 0, car.width, car.height);
      if (dir < 0) {
        g.translate(car.width, 0);
        g.scale(-1, 1);
      }
      g.drawImage(sp, 0, 0);
      car.dataset.kind = kind;
      car.dataset.dir = String(dir);
    }
    car.style.width = `${car.width * k}px`;
    car.style.height = `${car.height * k}px`;
    // 路：一排点点（暗纸色），屏幕宽
    const W = Math.ceil(innerWidth / k);
    if (road.width !== W) {
      road.width = W;
      road.height = 1;
      const g = road.getContext('2d') as CanvasRenderingContext2D;
      g.fillStyle = hex(KEYS.v);
      for (let x = 0; x < W; x += 4) g.fillRect(x, 0, 2, 1);
    }
    road.style.width = `${W * k}px`;
    road.style.height = `${k}px`;
    road.style.top = `${car.height * k}px`;
    // 车从屏幕外开进来、开出去（1.1 秒公交 / 0.8 秒汽车一趟，加载久了就再来一趟）；车身随路一颠一颠
    const lap = kind === 'bus' ? 1100 : 800;
    const f = ((performance.now() - t0) % lap) / lap;
    const span = innerWidth + car.width * k;
    const x = dir > 0 ? -car.width * k + f * span : innerWidth - f * span;
    const bob = Math.floor((performance.now() - t0) / 120) % 2;
    car.style.left = `${Math.round(x)}px`;
    car.style.top = `${-bob * k}px`;
  }

  return {
    start(kind, dir) {
      cancelAnimationFrame(raf);
      car.dataset.kind = '';
      t0 = performance.now();
      el.style.display = '';
      const loop = () => {
        frame(kind, dir);
        raf = requestAnimationFrame(loop);
      };
      loop();
    },
    stop() {
      cancelAnimationFrame(raf);
      el.style.display = 'none';
    },
  };
}
