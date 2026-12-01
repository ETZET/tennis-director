// 点人的圆环（INTEG-2，review-3 第二节第 2 条）：点一个人，他身边出一圈图标（≤ 4 个，不写字，按住看名字）。
// 第 0 波合 main：点人时 main 的那一行（日钟下面：小人头 + 名字 + 他的一句，locked 11）和圆环一起出 —— 他的话已经在那一行里了，
// 所以圆环第一格从"对话"改成"人物卡"（点了开人物大卡）。第 1 波（用户的小默认）：他的话只出在他头上的白气泡里，日钟下那一行不再出。玩法登记了自己的 'talk'（S6 的"问"）就占第一格，人物卡挪到后面。
// 别的玩法往圆环里登记（host.ringItem）：巡查的"查平板"、穿线台的"看拍子"、S7 的"陪着 / 请客 / 让他走"……按 priority 补满 4 个。
// 点屏幕上的人默认走这里（演员表的 onTapPerson）。
// 2026-12-01（clinic.md 第 8 节第 4、7 条）：圆环上面一块名字牌写他是谁、图标一律单色（hud/ring-glyphs.ts；玩法的彩色图标 id 在这里指到单色的那几个）；
// 说话框左上写谁说的：名字从演员表来（kit2.setNamer）。
import type * as THREE from 'three';
import type { CastMount } from '../../clubsite/castui';
import type { Kit2, RingMenuItem } from '../../clubsite/hud/kit2';
import { ringGlyphAlias } from '../../clubsite/hud/ring-glyphs';
import type { RingItem, RingWho } from './host';
import { pickRing, RING_MAX, RING_TALK } from './integ-logic';

const TXT = {
  card: '人物卡',
};

/**
 * 玩法的圆环图标 → 单色图标（ring-glyphs.ts 里画好的）。没列的自动压成单色。
 * 门诊（clubgame/clinic）的五个：对话 / 看 / 测 / 给（急救箱）/ 让他走（门 + 往外的箭头；原来的小房子读不出）；
 * 测的三间（录像 = 摄像机、体能 = 心 + 心跳线、查拍子自动压）、给的四种（穿线 = 拍面上的线、回家歇着 = 月牙 + z、理疗床 / 上课自动压）；老教练那一圈的 ✓ ✗
 */
ringGlyphAlias({
  'cl-talk': 'talk',
  'cl-look': 'look',
  'cl-test': 'test',
  'cl-give': 'give',
  'cl-home': 'leave',
  'cl-cam': 'camera',
  'cl-fit': 'pulse',
  'cl-string': 'restring',
  'cl-rest': 'rest',
  'cl-yes': 'yes',
  'cl-no': 'no',
  's6-eye': 'look',
});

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
  /** 静场中（host.hush）：点人不出圆环 */
  hushed?(): boolean;
  /** 真的开人物卡（圆环里选了"人物卡"）：mount 把 cast.open 包了一层（玩法自己开 = 出圆环、一班里不开），这里用没包的 */
  openCard(id: string): void;
}): RingMount {
  const { kit2, cast } = o;
  const providers = new Map<string, (who: RingWho) => RingItem | null>();
  let last: string[] = [];
  // 说话框左上写谁说的、圆环上的名字牌：演员表里的人 = 他的名字；别的（总监、牌子、地上一点）不写
  kit2.setNamer((at) => {
    const id = castIdOf(at);
    return id && cast ? cast.nameOf(id) : null;
  });

  /** 默认的第一格："人物卡"（点了开人物大卡） */
  const cardItem = (id: string, rid = RING_TALK, priority?: number): RingItem => ({
    id: rid,
    // 一图一义：名册键是"两个人"（roster），这一格是"一张人物卡"（card）
    icon: 'card',
    label: TXT.card,
    priority,
    pick: () => {
      o.openCard(id);
    },
  });

  /**
   * 这个东西是演员表里的谁（名字牌、说话框写的名字）：玩法自己 makePerson 出来、按 '玩法:演员 id' 起了名字的人（门诊 'clinic:harold'）
   * 先认名字里的那个 id —— 分图的 makeAsset 会把这样的人顺手绑成一个随机客人（idOf、userData.castId → 'guest:…'），
   * 按绑定认名字就写错了（哈罗德的圆环上写"马克"）；名字里没有演员 id 的，再认演员表的绑定（cast.idOf）
   */
  const castIdOf = (at: unknown): string | null => {
    if (!cast || !(at as { isObject3D?: boolean })?.isObject3D) return null;
    const ob = at as THREE.Object3D;
    const m = /^[a-z0-9-]+:([a-z0-9-]+)$/i.exec(ob.name);
    if (m && cast.person(m[1])) return m[1];
    return cast.idOf(ob);
  };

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
        list = w.id ? [cardItem(w.id)] : [];
        for (const [pid, fn] of providers) {
          try {
            const it = fn(w);
            if (it) list.push(it);
          } catch (e) {
            console.error(`[game] ring item ${pid} failed`, e);
          }
        }
        // 登记了 'talk' 的（S6 的"问"）占第一格，人物卡挪到后面（priority 25：在玩法的动作前面、来访的 "!" 后面）
        const own = list.filter((x) => x.id === RING_TALK);
        if (own.length > 1 && w.id) {
          list = list.filter((x, i) => x.id !== RING_TALK || i > 0);
          list.push(cardItem(w.id, 'card', 25));
        }
      }
      // 玩法自己给的一圈（host.ring(who, items)）最多 5 个（INTEG-4：门诊的病人 对话 / 看 / 测 / 给 / 让他走，照医生的五个）；默认那一圈照旧 4 个
      const pick = pickRing(list, items ? Math.min(5, Math.max(RING_MAX, list.length)) : RING_MAX);
      if (!pick.length) return;
      last = pick.map((x) => x.id);
      // 上面的名字牌：演员表里的人写他的名字（不是演员表里的不写）
      const nameId = castIdOf(w.obj) ?? w.id;
      kit2.ring(w.obj, pick as RingMenuItem[], { title: nameId && cast ? cast.nameOf(nameId) : undefined });
    },
    ringItem(id, fn) {
      providers.set(id, fn);
      return () => {
        if (providers.get(id) === fn) providers.delete(id);
      };
    },
    debug: () => ({ open: kit2.ringOpen(), providers: [...providers.keys()], last }),
  };

  if (cast)
    cast.onTapPerson((id) => {
      // 静场时：点人什么都不出（也不冒上方那行字）
      if (o.hushed?.()) return true;
      api.ring(id);
      // 他的话只在他头上的白气泡里说一次（用户 2026-11-28 定的小默认：不在日钟下那一行再重复同一句；圆环出了，那一行就不出）
      // 玩法这一下已经让他说了话（S3 门口的人"这块牌子归报社管"……）就不再用闲话顶掉
      const obj = cast.objOf(id);
      if (kit2.ringOpen() && obj && !kit2.saying(obj)) {
        const line = cast.lineOf(id);
        if (line) o.say(id, line, undefined);
      }
      return kit2.ringOpen();
    });
  return api;
}
