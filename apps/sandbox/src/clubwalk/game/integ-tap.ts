// 点击路由（INTEG）：只包一次 play.tapScreen。点屏幕时按 priority 从高到低问登记的路由，第一个命中的执行就停；
// 都不命中才落到原来的（演员表的点人 → 场景的互动点 / 地面）。同 priority 后登记的先问（和以前"后包的先拦"一样）。
// 路由给了 reach（INTEG-3）：总监够不着就先走过去（play.approach），到了再做。
import type { Play } from '../../clubsite/play';
import type { TapRoute, TapRouter } from './host';

export interface TapMount extends TapRouter {
  /** 调试：登记了哪些（按问的顺序） */
  list(): string[];
}

export function createTapRouter(play: Play): TapMount {
  const routes: { r: TapRoute; n: number }[] = [];
  let n = 0;
  const sorted = () => [...routes].sort((a, b) => b.r.priority - a.r.priority || b.n - a.n);
  const orig = play.tapScreen.bind(play);
  play.tapScreen = (x, y, w, h) => {
    for (const { r } of sorted()) {
      let act: (() => void) | null = null;
      try {
        act = r.hit(x, y, w, h);
      } catch (e) {
        console.error(`[game] tap route ${r.id} failed`, e);
      }
      if (act) {
        if (r.reach) play.approach(r.reach, act);
        else act();
        return;
      }
    }
    orig(x, y, w, h);
  };
  return {
    register(r) {
      const e = { r, n: n++ };
      routes.push(e);
      return () => {
        const i = routes.indexOf(e);
        if (i >= 0) routes.splice(i, 1);
      };
    },
    list: () => sorted().map((e) => e.r.id),
  };
}
