// 出口小箭头挑哪几个（纯函数，waysign.ts 画）。CAMFIX（2026-11-29）：镜头定成一屏 7 米以后，"离出口 9 米以内就出"（远镜头时定的）
// 一次在屏幕边上冒五六个（会所 1F 七个口挤在一起）。近镜头改成按画面挑：画面里看得见的出口（离总监近的先），不够再补最近的一个画面外的
// （它还得在 near 里：离得够近）；同屏最多 2 个。远镜头（玩法要了 host.camera）照旧：near 的都出。

export interface WayCand {
  /** 出口在屏幕上的位置（CSS 像素，可以在屏幕外） */
  x: number;
  y: number;
  /** 离总监多远（米） */
  d: number;
  /** 离得够近（出口半径 + 9 米以内）：远镜头只出这些；近镜头画面外的只从这些里补 */
  near: boolean;
}

/** 同屏最多几个（近镜头） */
export const WAY_MAX = 2;

export function pickWays<T extends WayCand>(list: readonly T[], W: number, H: number, far: boolean): T[] {
  if (far) return list.filter((c) => c.near);
  const inView = (c: T) => c.x >= 0 && c.x <= W && c.y >= 0 && c.y <= H;
  const byD = (a: T, b: T) => a.d - b.d;
  const vis = list.filter(inView).sort(byD);
  const out = vis.slice(0, WAY_MAX);
  if (out.length < WAY_MAX) {
    const off = list.filter((c) => !inView(c) && c.near).sort(byD)[0];
    if (off) out.push(off);
  }
  return out;
}
