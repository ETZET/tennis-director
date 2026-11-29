// 点人的圆环（INTEG-2，review-3 第二节第 2 条）：点一个人，他身边出一圈图标（≤ 4 个，不写字，按住看名字）。
// "对话"永远第一格：点了他当场说一句（自己的台词，白气泡），那一格换成"人物卡"，再点才开人物大卡（人物卡不再是点人的默认结果）。
// 别的玩法往圆环里登记（host.ringItem）：巡查的"查平板"、穿线台的"看拍子"、S7 的"陪着 / 请客 / 让他走"……按 priority 补满 4 个。
// 点屏幕上的人默认走这里（演员表的 onTapPerson）；?gamehud=old 时不接，还是老样子（上方一行字，再点开卡）。
import type * as THREE from 'three';
import type { CastMount } from '../../clubsite/castui';
import type { Kit2, RingMenuItem } from '../../clubsite/hud/kit2';
import { moodOf } from '../../clubsite/hud/mood';
import type { RingItem, RingWho } from './host';
import { pickRing, RING_TALK } from './integ-logic';

const TXT = {
  talk: '对话',
  card: '人物卡',
  quiet: '……',
};

export interface RingMount {
  ring(who: string | THREE.Object3D, items?: RingItem[]): void;
  ringItem(id: string, fn: (who: RingWho) => RingItem | null): () => void;
  /** 调试：现在开着没、登记了哪些、上一次摆了哪几个 */
  debug(): { open: boolean; providers: string[]; last: string[] };
}

export function createRing(o: {
  kit2: Kit2;
  cast: CastMount | null;
  say(who: string | THREE.Object3D, text: string, mood?: string): void;
  /** 点人默认出圆环（新界面）；false = 只给玩法自己调 host.ring */
  onTap: boolean;
  /** 静场中（host.hush）：点人不出圆环 */
  hushed?(): boolean;
  /** 真的开人物卡（圆环里选了"人物卡"）：mount 把 cast.open 包了一层（玩法自己开 = 出圆环、一班里不开），这里用没包的 */
  openCard(id: string): void;
}): RingMount {
  const { kit2, cast } = o;
  const providers = new Map<string, (who: RingWho) => RingItem | null>();
  let last: string[] = [];

  /** 默认的"对话"：他说一句 → 这一格换成"人物卡"，再点开卡 */
  const talkItem = (id: string): RingItem => ({
    id: RING_TALK,
    icon: 'talk',
    label: TXT.talk,
    pick: () => {
      const line = cast?.lineOf(id) || TXT.quiet;
      const m = moodOf(line);
      o.say(id, line, m === '…' ? undefined : m);
      return {
        id: 'card',
        icon: 'roster',
        label: TXT.card,
        pick: () => {
          o.openCard(id);
        },
      };
    },
  });

  const resolve = (who: string | THREE.Object3D): RingWho | null => {
    if (typeof who === 'string') {
      const obj = cast?.objOf(who) ?? null;
      return obj ? { id: who, obj } : null;
    }
    return { id: cast?.idOf(who) ?? null, obj: who };
  };

  const api: RingMount = {
    ring(who, items) {
      const w = resolve(who);
      if (!w) return;
      let list: RingItem[];
      if (items) list = items;
      else {
        list = w.id ? [talkItem(w.id)] : [];
        for (const [pid, fn] of providers) {
          try {
            const it = fn(w);
            if (it) list.push(it);
          } catch (e) {
            console.error(`[game] ring item ${pid} failed`, e);
          }
        }
        // 登记了 'talk' 的顶掉默认的对话
        const own = list.filter((x) => x.id === RING_TALK);
        if (own.length > 1) list = list.filter((x, i) => x.id !== RING_TALK || i > 0);
      }
      const pick = pickRing(list);
      if (!pick.length) return;
      last = pick.map((x) => x.id);
      kit2.ring(w.obj, pick as RingMenuItem[]);
    },
    ringItem(id, fn) {
      providers.set(id, fn);
      return () => {
        if (providers.get(id) === fn) providers.delete(id);
      };
    },
    debug: () => ({ open: kit2.ringOpen(), providers: [...providers.keys()], last }),
  };

  if (o.onTap && cast)
    cast.onTapPerson((id) => {
      // 静场时：点人什么都不出（也不冒上方那行字）
      if (o.hushed?.()) return true;
      api.ring(id);
      return kit2.ringOpen();
    });
  return api;
}
