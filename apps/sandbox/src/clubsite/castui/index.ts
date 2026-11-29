// 人物界面（原 clubwalk/cast，2026-11-26 提到 clubsite：clubwalk 和分图 clubvista 共用一套；通勤 commute.ts 绑着整座俱乐部的出入口，留在 clubwalk，从 opts.commute 给）：
// 把场景里的人对上演员表（bind.ts）、走近了头顶有名字小牌、点人 → 总监走过去 → 人物卡片（card.ts）、
// HUD 上的"名册"（roster.ts）、游戏时钟（1 秒 = 1 游戏分钟，?castspeed= 调；7:00–22:00，过了 22:00 进下一天重新选角）、
// 存档（save.ts，localStorage 'td-cast-v1'，?castreset=1 清掉）。?cast=0 整个关掉（main.ts 里判断）。
//
// 接进 main.ts（三行）：
//   const cast = params.get('cast') === '0' ? null : mountCast({ scene, lives, play, director, params, mats: dirKit.mats, scheme });
//   step() 的循环里 cast?.step(DT)；frame() 里 render 之后 cast?.frame()。
// 调试：window.__cast（state、open(id)、roster()、nextDay()、bound()…）。
import * as THREE from 'three';
import {
  act,
  activityOf,
  CAST,
  CLOSE,
  clockText,
  initState,
  learnAbout,
  memOf,
  OPEN,
  presenceOf,
  seekOf,
  thought,
  tick,
} from '../cast';
import { CLOTH, HAIR, SKIN } from '../cast/colors';
import type { ActionId, ActResult, CastPerson, CastState, LearnedEntry } from '../cast/types';
import { SCENE_NAME } from '../cast/types';
import { type Peek, provideSeekers, type Who } from '../hud';
import { createDresser } from '../people/dress';
import type { Play } from '../play';
import { Binder, type Bound, headHeight, type LiveLike } from './bind';
import { createCard } from './card';
import type { CastCtx, NowInfo } from './ctx';
import { accentMid } from './portrait';
import { createPxBoard } from './pxboard';
import { addCardRow, type CardRowFn, createPxCard, shortName } from './pxcard';
import { createRoster } from './roster';
import { loadState, saveState } from './save';
import { injectCastCss } from './style';
import { ACTIVITY_NAME, TXT } from './text';

export type { LiveLike } from './bind';
export { type SelfCardSpec, type SelfLog, type SelfRow, setSelfCard } from './pxself';

type DresserOpts = Parameters<typeof createDresser>[0];

export interface MountCastOpts {
  scene: THREE.Scene;
  lives: readonly LiveLike[];
  play: Play;
  director: THREE.Object3D;
  params: URLSearchParams;
  /** 换装用的材质库（clubsite/people/dress.ts） */
  mats: DresserOpts['mats'];
  /** 配色方案（dress.ts 按它调色） */
  scheme: DresserOpts['scheme'] | undefined;
  /**
   * 通勤（clubwalk/cast/commute.ts：人从停车场的车边、会所的门进出，按整座俱乐部的出入口写的，留在 clubwalk）：
   * 不给 = 不管人从哪儿出现（分图 clubvista 的人是摆上去的）
   */
  commute?: (deps: CommuteDeps) => CommuteLike | null;
  /** 演员表的状态盒子（createCastStore）：不给 = 自己读存档建一个 */
  store?: CastStore;
  /**
   * 像素界面（clubsite/hud）：不画名字小牌和"名册"牌子（名册由界面右下的图标开）；点人 = 头上一个小框（名字 + 一句话，peek），
   * 总监照样走过去，到了不自动开卡片，点小框才开。
   */
  quiet?: boolean;
  peek?: (p: Peek | null) => void;
  /** 人物卡开着：标出画面里的这个人（null = 收起） */
  focus?: (anchor: THREE.Object3D | null, dy: number) => void;
}

export interface CastStore {
  state: CastState;
}
/** 读存档（没有就新开一局）；一页里几处界面共用时先建好传给 mountCast({ store }) */
export function createCastStore(params: URLSearchParams): CastStore {
  return { state: loadState(params, () => initState(CAST, CAST.seed)) };
}

export interface CommuteDeps {
  scene: THREE.Scene;
  director: THREE.Object3D;
  nav: () => Play['nav'];
  dresser: ReturnType<typeof createDresser> | null;
  person: (obj: THREE.Object3D) => CastPerson | null;
}
export interface CommuteLike {
  hook(obj: THREE.Object3D, scene: string): void;
  suppress(on: boolean): void;
  step(dt: number): void;
  debug(): unknown;
}

export interface CastMount {
  step(dt: number): void;
  frame(): void;
  /**
   * 场景演出里的人整个藏起来（俱乐部的一天的观察模式，clubwalk/sim）：靠通勤装的 visible 访问器（commute.ts），
   * 不改演出代码。没有通勤（?commute=0）时不起作用。
   */
  suppress(on: boolean): void;
  /** 一个区域刚建好：马上给里面的人装上访问器（藏着的时候，不等下一次扫描，免得冒出来半秒） */
  adopt(root: THREE.Object3D, scene: string): void;
  /** 打开某个人的卡片 */
  open(id: string): void;
  /** 打开名册 */
  openRoster(): void;
  /** 卡片、名册都收起（换世界的时候） */
  close(): void;
  /** 钱（演员表的状态里的） */
  money(): number;
  /** 场景里这个人（Object3D）是谁：名字 + 发色、肤色、衣服色（界面上方那行字前面的小人头）；不是演员表里的人 = null */
  whoOf(anchor: unknown): Who | null;
  // ── 游戏层（clubwalk/game，大脚怪 S 档）用 ──
  /** 场景里这个人（Object3D）的演员表 id；不是 = null */
  idOf(anchor: unknown): string | null;
  /** 演员表里的人（名字、身份、属性、特质……） */
  person(id: string): CastPerson | undefined;
  /** 场景里这个人现在对上的 Object3D（不在附近 = null） */
  objOf(id: string): THREE.Object3D | null;
  /** 现在场景里对上了的人（总监附近的；id、Object3D、哪个场景、什么人） */
  bound(): readonly { id: string; obj: THREE.Object3D; scene: string; kind: string }[];
  /** 好感 0..10 */
  favor(id: string): number;
  /** 改好感（夹在 0..10，一位小数）并在他的记忆里留一行（人物卡"最近"看得到）；返回实际变了多少 */
  nudge(id: string, delta: number, line: string): number;
  /** 今天几点（演员表的钟：分钟）、第几天 */
  clock(): { day: number; minute: number };
  /**
   * 安静区（游戏层用）：fn() 为真时，场景里的人不出"和 X 说话"的动作键、点屏幕也不选人（岗位上干活、摊位窗口前，别被排队的人抢走）。
   * 返回移除函数。fn 每帧调，要便宜；常见写法：() => 一班正在跑 && 总监在岗位的范围里
   */
  mute(fn: () => boolean): () => void;
  /** 他的记忆（人物卡"最近"那几行，最新的在后）：{ day, minute, text, favor } */
  memories(id: string): readonly { day: number; minute: number; text: string; favor: number }[];
  /**
   * 人物卡第一层给游戏层留的一行（在 6 个固定槽上面）：fn(personId) 返回 { icon, text, buttons? } 或 null（这个人没有）。
   * S7 他想做的事 + 陪他去 / 叫他过来、S5 前科都放这儿，不另弹卡。返回移除函数。按钮按了以后卡会重画。
   */
  cardRow(fn: CardRowFn): () => void;
  /** 名字：中文界面中文叫法（两三个字），英文界面名（first name）。不认识的 id 原样返回。卡上、日志里写人一律用它，不写他 / 她 */
  nameOf(id: string): string;
  /**
   * 记下玩家对他的一条认识（第一次吃到某种后果时写：learn('hector', 'face', '爱面子')）：存进演员表状态（跟着存档），
   * 人物卡第二层一排小图标，点了显示那一句。同图标再记 = 换那句。返回是不是第一次学到这个图标
   */
  learn(id: string, icon: string, text: string): boolean;
  /** 学到的认识（早的在前） */
  learned(id: string): readonly LearnedEntry[];
  /**
   * 点屏幕上的人（INTEG-2）：给了 fn，点中一个人时先问它（id、他的 Object3D）；返回 true = 游戏层接了（出圆环），
   * 总监照样走到他跟前、到了只转身；上方那行字（小人头 + 名字 + 一句）照样冒，只是点它不开卡（卡在圆环里）。
   * 返回 false / 不给 = 原来的（上方那行字，再点一次开卡）。返回移除函数
   */
  onTapPerson(fn: (id: string, obj: THREE.Object3D) => boolean): () => void;
  /** 他此刻自己的一句话（按性子、在干什么挑的台词；点人时那句）；不认识 / 没有 = '' */
  lineOf(id: string): string;
  /**
   * 和他做一件人物卡上的事（'treat' 请客……），和卡上按那个按钮一样（钱、时间、好感照 state.ts 的 act 算）。
   * 游戏层的圆环用（S7 圆环里的"请客"，review-3）。不当面 = ok false（reason 说为什么）
   */
  act(id: string, a: ActionId): ActResult;
  /** 演员表里的这个人（id）：名字 + 发色、肤色、衣服色；没有 = null */
  whoById(id: string): Who | null;
}

/** 互动点：总监多近才给人注册（米） */
const INTERACT_R = 18;
/** 当面：总监离他多近（米，水平） */
const NEAR = 3.2;
/** 名字小牌：多近、最多几个 */
const TAG_R = 6;
const TAG_N = 3;

export function mountCast(o: MountCastOpts): CastMount {
  injectCastCss();
  const { play, director, params } = o;
  const speed = params.has('castspeed') ? Number(params.get('castspeed')) || 1 : 1;
  // 状态放在一个盒子里：同一页里两个世界（clubgame：分图 + 内场）各挂一份界面，共用一个盒子 = 同一份钱、好感、时钟
  const S: CastStore = o.store ?? createCastStore(params);
  let saveT = 10;

  const dresser = (() => {
    try {
      return createDresser({ mats: o.mats, scheme: o.scheme ?? null });
    } catch (e) {
      console.warn('[cast] no dresser', e);
      return null;
    }
  })();
  // 通勤（commute.ts）：人从停车场的车边、会所的门进出，不在路中间凭空出现 / 消失（?commute=0 关掉，对照用）
  const commute =
    o.commute && params.get('commute') !== '0'
      ? o.commute({
          scene: o.scene,
          director,
          nav: () => play.nav,
          dresser,
          person: (obj) => CAST.get(obj.userData.castId as string) ?? null,
        })
      : null;
  const binder = new Binder(
    o.lives,
    director,
    (scene, slot, kind, day) => CAST.who(scene, slot, kind, day),
    dresser,
    commute ? (obj, scene) => commute.hook(obj, scene) : undefined,
  );

  // ── 界面 ──
  const ui = document.createElement('div');
  ui.className = 'cast-ui';
  document.body.appendChild(ui);
  const tagsEl = document.createElement('div');
  tagsEl.className = 'cast-tags cast-ui';
  document.body.appendChild(tagsEl);
  const openBtn = document.createElement('button');
  openBtn.type = 'button';
  openBtn.className = 'cast-open cast-pbtn';
  openBtn.innerHTML = `<b>${TXT.rosterBtn}</b><small></small>`;
  if (!o.quiet) ui.appendChild(openBtn);
  if (o.quiet) tagsEl.hidden = true;
  const clockEl = openBtn.querySelector('small') as HTMLElement;

  const listeners = new Set<() => void>();
  const changed = () => {
    for (const f of listeners) f();
  };

  const tv = new THREE.Vector3();
  const dirPos = () => director.position;
  const flatDist = (b: Bound) => {
    b.obj.getWorldPosition(tv);
    return Math.hypot(tv.x - dirPos().x, tv.z - dirPos().z);
  };

  const ctx: CastCtx = {
    cast: CAST,
    state: () => S.state,
    person: (id) => CAST.get(id),
    mem: (id) => memOf(S.state, id, CAST.get(id)),
    bound: (id) => binder.objOf(id),
    near: (id) => {
      const b = binder.objOf(id);
      return !!b && flatDist(b) <= NEAR;
    },
    nowOf: (id) => nowOf(id),
    onChange(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    openCard: (id, list) => card.open(id, list),
    openRoster: () => roster.open(),
    walkTo: (id) => walkTo(id),
    doAct: (id, a) => doAct(id, a),
    nextDay: () => {
      // 跳到第二天早上 8 点（tick 过夜：说话次数清零、心情回落）
      advance(CLOSE - S.state.minute + (8 * 60 - OPEN), true);
      play.toast(TXT.nextDayToast(S.state.day), 2.2);
    },
    clock: () => clockText(S.state),
    seeking: (id) => seekIds().includes(id),
    seekers: () => seekIds(),
  };

  // ── 有人在找你：演员表状态里的 seeking（life 代理每半秒刷新），?seek=<id>,<id> 是假数据（定画法、截图用） ──
  const fakeSeek = (params.get('seek') ?? '').split(',').filter((x) => CAST.get(x));
  const fakeLeft = params.has('seekleft') ? Number(params.get('seekleft')) : null;
  function seekIds(): string[] {
    const st = S.state as CastState & { seeking?: string[] };
    return [...new Set([...(st.seeking ?? []), ...fakeSeek])];
  }
  if (o.quiet)
    provideSeekers(play, {
      list: () =>
        seekIds().flatMap((id) => {
          const p = CAST.get(id);
          if (!p) return [];
          const b = binder.objOf(id);
          return [{ id, who: whoOfPerson(p), obj: b ? b.obj : null, dy: b ? headHeight(b.kind) + 1.6 : 2.6 }];
        }),
      go: (id) => walkTo(id, true),
      // 还会等多久：演员表的 seekOf（从几点等到几点）→ (until − minute) / (until − from)；?seekleft=0.6 仍可强制成假数据
      left: (id) => {
        if (fakeLeft !== null) return fakeLeft;
        const k = seekOf(CAST, S.state, id);
        if (!k || k.until <= k.from) return null;
        return Math.min(1, Math.max(0, (k.until - S.state.minute) / (k.until - k.from)));
      },
      scenes: () =>
        seekIds().flatMap((id) => {
          const b = binder.objOf(id);
          const s = b ? b.scene : (presenceOf(CAST, S.state, id)?.scene ?? CAST.where(id, S.state.day)[0]?.scene);
          return s ? [s] : [];
        }),
    });

  // 像素界面：半屏的像素人物卡、"今天的人"看板（pxcard / pxboard）；旧界面还是全屏的文字卡、名册表
  const roster = o.quiet ? createPxBoard(ctx) : createRoster(ctx, ui);
  const card = o.quiet
    ? createPxCard(ctx, (id) => {
        // 开着卡：上方那行字收起（卡上有这句话），这个人头顶一个箭头
        if (id) o.peek?.(null);
        const b = id ? binder.objOf(id) : undefined;
        o.focus?.(b ? b.obj : null, b ? headHeight(b.kind) + 0.6 : 0);
      })
    : createCard(ctx, ui);
  const panelOpen = () => roster.isOpen() || card.isOpen();

  openBtn.addEventListener('click', () => roster.open());

  // 面板开着：键盘别让总监走（输入框照常打字）；Esc 关掉最上面的
  addEventListener(
    'keydown',
    (e) => {
      if (!panelOpen()) return;
      if (e.code === 'Escape') {
        if (card.isOpen()) card.close();
        else roster.close();
        e.preventDefault();
      }
      if ((e.target as HTMLElement | null)?.closest?.('input, textarea')) return;
      e.stopImmediatePropagation();
    },
    { capture: true },
  );

  // ── 现在在哪儿、干什么 ──
  function nowOf(id: string): NowInfo {
    const p = CAST.get(id);
    const b = binder.objOf(id);
    const homes = CAST.where(id, S.state.day);
    if (!p) return { here: false, scene: null, activity: 'idle', text: TXT.notHereToday, thought: '' };
    if (b) {
      const ud = b.obj.userData;
      const pose = (ud.poseName?.() as string | undefined) ?? 'idle';
      const prop = (ud.prop?.() as string | null | undefined) ?? null;
      const activity = activityOf(pose, prop);
      const sceneName = SCENE_NAME[b.scene];
      const salt = Math.floor(S.state.minute / 20) + S.state.day * 97;
      return {
        here: true,
        scene: b.scene,
        activity,
        text: TXT.nowAt(sceneName, ACTIVITY_NAME[activity]),
        thought: thought(p, memOf(S.state, id, p), activity, sceneName, salt),
      };
    }
    if (homes.length) {
      const names = [...new Set(homes.map((h) => SCENE_NAME[h.scene]))].join('、');
      return { here: true, scene: homes[0].scene, activity: 'idle', text: TXT.offScreen(names), thought: '' };
    }
    return { here: false, scene: null, activity: 'idle', text: TXT.notHereToday, thought: '' };
  }

  // ── 时钟 ──
  let minAcc = 0;
  /** 推进游戏时钟；过了 22:00 tick 自己进下一天（7:00）→ 重新选角、重新换装 */
  function advance(minutes: number, quiet = false) {
    if (minutes <= 0) return;
    const day0 = S.state.day;
    S.state = tick(S.state, minutes);
    if (S.state.day !== day0) {
      saveState(S.state);
      binder.step(0, S.state.day, true);
      if (!quiet) play.toast(TXT.newDayToast(S.state.day), 2.2);
      changed();
    }
  }

  // ── 互动 ──
  function doAct(id: string, a: ActionId): ActResult {
    const p = CAST.get(id) as CastPerson;
    const b = binder.objOf(id);
    const near = !!b && flatDist(b) <= NEAR;
    const now = nowOf(id);
    const r = act(S.state, p, a, { near, activity: now.activity, scene: b?.scene ?? null });
    S.state = r.state;
    const res = r.result;
    if (res.ok) {
      advance(res.minutes);
      saveState(S.state);
      if (b) {
        b.obj.getWorldPosition(tv);
        if (near) {
          play.busy({
            name: 'cast-talk',
            dur: Math.min(3, Math.max(0.8, res.minutes * 0.6)),
            pose: 'idle',
            face: [tv.x, tv.z],
          });
          lookAtDirector(b);
        }
        if (res.line) play.say(b.obj, res.line, 3.2, headHeight(b.kind) + 0.3);
      }
    }
    changed();
    return res;
  }

  let looking: Bound | null = null;
  const dirHead = new THREE.Vector3();
  function lookAtDirector(b: Bound) {
    if (looking && looking !== b) looking.obj.userData.lookAt?.(null);
    looking = b;
    director.getWorldPosition(dirHead);
    dirHead.y += 1.6;
    b.obj.userData.lookAt?.(dirHead);
  }

  // ── 走过去（卡片里"走过去"；到了自动打开卡片，当面） ──
  /** far = 他在还没建好的区域里：先往那个区域走，看得见他了再走到他跟前 */
  let pending: { id: string; tries: number; t: number; tx: number; tz: number; far: boolean; tap: boolean } | null =
    null;
  function walkTo(id: string, tap = false): boolean {
    const b = binder.objOf(id);
    if (b && flatDist(b) <= NEAR) {
      openNear(id, b, tap);
      return true;
    }
    card.close();
    roster.close();
    const ok = b ? planNear(b) : planScene(id);
    if (!ok) {
      play.toast(TXT.cantReach);
      return false;
    }
    if (b) b.obj.getWorldPosition(tv);
    pending = { id, tries: 0, t: 0, tx: b ? tv.x : 0, tz: b ? tv.z : 0, far: !b, tap };
    return true;
  }
  function planNear(b: Bound): boolean {
    b.obj.getWorldPosition(tv);
    const dx = dirPos().x - tv.x;
    const dz = dirPos().z - tv.z;
    const a0 = Math.atan2(dz, dx);
    for (const r of [1.3, 2.2]) {
      for (let k = 0; k < 8; k++) {
        const a = a0 + ((k % 2 ? 1 : -1) * Math.ceil(k / 2) * Math.PI) / 4;
        if (play.walkTo(tv.x + Math.cos(a) * r, tv.z + Math.sin(a) * r)) return true;
      }
    }
    return false;
  }
  /** 他今天在的区域还没建（画面外）：往那个区域里离总监近的能站的点走 */
  function planScene(id: string): boolean {
    const d = dirPos();
    for (const h of CAST.where(id, S.state.day)) {
      const rects = o.lives.find((l) => l.def.id === h.scene)?.def.rects;
      if (!rects) continue;
      const pts: [number, number][] = [];
      for (const r of rects)
        for (let i = 1; i < 4; i++)
          for (let j = 1; j < 4; j++) pts.push([r.x0 + ((r.x1 - r.x0) * i) / 4, r.z0 + ((r.z1 - r.z0) * j) / 4]);
      pts.sort((a, b) => Math.hypot(a[0] - d.x, a[1] - d.z) - Math.hypot(b[0] - d.x, b[1] - d.z));
      for (const [x, z] of pts.slice(0, 12)) if (play.walkTo(x, z)) return true;
    }
    return false;
  }
  function stepPending(dt: number) {
    if (!pending) return;
    pending.t += dt;
    const b = binder.objOf(pending.id);
    if (!b) {
      if (!pending.far || !play.pathLeft()) {
        if (pending.far) play.toast(TXT.cantReach);
        pending = null;
      }
      return;
    }
    if (pending.far) {
      // 看得见他了：改成走到他跟前
      pending.far = false;
      pending.t = 1;
      pending.tx = Number.POSITIVE_INFINITY;
    }
    const d = flatDist(b);
    if (d <= NEAR - 0.4 || (d <= NEAR && !play.pathLeft())) {
      const id = pending.id;
      const tap = pending.tap;
      pending = null;
      if (play.pathLeft()) play.walkTo(dirPos().x, dirPos().z); // 停下
      openNear(id, b, tap);
      return;
    }
    // 玩家自己拿摇杆走了：不跟他抢
    if (!play.pathLeft() && play.state().speed > 0.1 && pending.t > 0.3) {
      pending = null;
      return;
    }
    // 他走开了（或者路走完了还没到）：重新规划，最多几次
    b.obj.getWorldPosition(tv);
    const moved = !(Math.hypot(tv.x - pending.tx, tv.z - pending.tz) <= 1.2);
    if ((!play.pathLeft() && pending.t > 0.3) || moved) {
      if (++pending.tries > 5 || !planNear(b)) {
        pending = null;
        play.toast(TXT.cantReach);
        return;
      }
      pending.tx = tv.x;
      pending.tz = tv.z;
      pending.t = 0;
    }
  }
  function openNear(id: string, b: Bound, viaTap = false, faceOnly = false) {
    b.obj.getWorldPosition(tv);
    if (!play.isBusy()) play.busy({ name: 'cast-face', dur: 0.25, pose: 'idle', face: [tv.x, tv.z] });
    lookAtDirector(b);
    // 像素界面：点人走过去的，到了只转过来看总监（点的时候那句话已经在上方那行字里了；再点他一次才开卡片）；
    // 按动作键"说话"的照常开（游戏层出了圆环的 = faceOnly，只转过来）
    if (faceOnly || (viaTap && o.peek)) return;
    card.open(id, nearList());
  }
  function whoOfPerson(p: CastPerson): Who {
    const lk = p.look;
    return { name: shortName(p), hair: HAIR[lk.hair][1], skin: SKIN[lk.skin][0], shirt: CLOTH[lk.shirt][0] };
  }
  /** 点人：画面上方一行字（名字 + 他自己的一句话）；那行字还在的时候再点他一次（或点那行字）= 开卡片 */
  function peekAt(id: string, b: Bound, ringed = false) {
    const p = CAST.get(id);
    if (!p || !o.peek) return;
    const now = nowOf(id);
    // 一句他自己的话（thoughts：按性子、现在在干什么挑的台词），不是"在哪 · 干什么"的状态
    o.peek({
      who: whoOfPerson(p),
      anchor: b.obj,
      dy: headHeight(b.kind) + 0.3,
      title: shortName(p),
      line: now.thought || '……',
      sec: 6,
      // 游戏层出了圆环（ringed）：人物卡在圆环第一格里，这一行只是他的话，点它不开卡（一班里、静场时也不会误开）
      onTap: ringed ? undefined : () => card.open(id, nearList()),
    });
  }
  /** 从场景里点开时，◀ ▶ 在附近的人里切换（按远近） */
  function nearList(): string[] {
    return [...binder.bound]
      .filter((b) => b.d2 < INTERACT_R * INTERACT_R)
      .sort((a, b) => a.d2 - b.d2)
      .map((b) => b.id)
      .filter((id, i, a) => a.indexOf(id) === i);
  }

  // ── 场景里点人：附近的人注册互动点 ──
  const inters = new Map<string, { obj: THREE.Object3D; at: THREE.Vector3; h: number; remove: () => void }>();
  /** 安静区（mute）：任何一个为真，人就不抢动作键、不被点屏幕选中 */
  const mutes = new Set<() => boolean>();
  const muted = () => {
    for (const f of mutes) if (f()) return true;
    return false;
  };
  function refreshInters() {
    const keep = new Set<string>();
    for (const b of binder.bound) {
      if (b.d2 > INTERACT_R * INTERACT_R) continue;
      const iid = `cast:${b.id}`;
      if (keep.has(iid)) continue;
      const best = binder.objOf(b.id);
      if (best && best.obj !== b.obj) continue;
      keep.add(iid);
      const cur = inters.get(iid);
      if (cur && cur.obj === b.obj) continue;
      cur?.remove();
      const p = CAST.get(b.id);
      const name = p?.name ?? '?';
      const at = new THREE.Vector3();
      const h = Math.max(0.9, headHeight(b.kind) - 0.55);
      b.obj.getWorldPosition(at);
      at.y += h;
      const id = b.id;
      const remove = play.add({
        id: iid,
        at: () => at,
        radius: 2,
        priority: -1,
        label: TXT.talkTo(p ? shortName(p) : name),
        autoUse: true,
        canUse: () => !panelOpen() && !muted(),
        onUse: () => {
          const bb = binder.objOf(id);
          if (!bb) return;
          // 游戏层接了点人（新界面：出圆环）：动作键和点他一样先出圆环，人物卡在圆环里（用户 2026-11-28 定）
          if (tapHook) {
            tapHook(id, bb.obj);
            openNear(id, bb, true, true);
            return;
          }
          openNear(id, bb);
        },
      });
      inters.set(iid, { obj: b.obj, at, h, remove });
    }
    for (const [k, v] of inters)
      if (!keep.has(k)) {
        v.remove();
        inters.delete(k);
      }
  }
  function updateInterPos() {
    for (const v of inters.values()) {
      v.obj.getWorldPosition(v.at);
      v.at.y += v.h;
    }
  }

  // 点屏幕上的人：直接走到"他"跟前（play 的 autoUse 只认离总监最近的那个互动点，排队的人挤在一起时会点错人）。
  // 点到的地方离某个人的互动点 ≤ 30 像素就是点他；不然照常（地面、场景里的活）
  let tapHook: ((id: string, obj: THREE.Object3D) => boolean) | null = null;
  const origTap = play.tapScreen.bind(play);
  play.tapScreen = (x, y, W, H) => {
    if (!play.isBusy() && !panelOpen() && !muted()) {
      let best = '';
      let bd = 30;
      for (const [iid, v] of inters) {
        const sp = play.project(v.at, W, H);
        const d = Math.hypot(sp.x - x, sp.y - y);
        if (d < bd) {
          bd = d;
          best = iid.slice(5);
        }
      }
      if (best) {
        const bb = binder.objOf(best);
        // 游戏层接了（点人出圆环）：上方那行字（小人头 + 名字 + 一句）和圆环一起出，照样走过去
        const took = !!bb && !!tapHook?.(best, bb.obj);
        // 游戏层接了（出了圆环）：他的话由游戏层说在他头上的气泡里，上方那一行不再重复（用户 2026-11-28 定）
        if (bb && o.peek && !took) peekAt(best, bb, took);
        if (walkTo(best, true)) return;
      }
    }
    // 点了别处（地面、场景里的活）：不再往刚才点的那个人那儿走（不然走到地方又自己折回去找他）
    pending = null;
    origTap(x, y, W, H);
  };

  // ── 名字小牌 ──
  const tagEls: HTMLDivElement[] = [];
  const tagKey: string[] = [];
  for (let i = 0; i < TAG_N; i++) {
    const d = document.createElement('div');
    d.className = 'cast-tag';
    d.hidden = true;
    d.innerHTML = '<i></i><span></span>';
    tagsEl.appendChild(d);
    tagEls.push(d);
    tagKey.push('');
  }
  const cands: { b: Bound; d: number; p: THREE.Vector3 }[] = [];
  const tagPos: THREE.Vector3[] = Array.from({ length: 24 }, () => new THREE.Vector3());
  function drawTags() {
    cands.length = 0;
    if (!panelOpen()) {
      let k = 0;
      const seen = new Set<string>();
      for (const b of binder.bound) {
        if (b.d2 > 12 * 12 || k >= tagPos.length || seen.has(b.id)) continue;
        if (!b.obj.visible) continue;
        const p = b.obj.getWorldPosition(tagPos[k]);
        const d = Math.hypot(p.x - dirPos().x, p.z - dirPos().z);
        if (d > TAG_R) continue;
        seen.add(b.id);
        p.y += headHeight(b.kind) + 0.12;
        cands.push({ b, d, p });
        k++;
      }
      cands.sort((a, b) => a.d - b.d);
    }
    const w = innerWidth;
    const h = innerHeight;
    for (let i = 0; i < TAG_N; i++) {
      const el = tagEls[i];
      const c = cands[i];
      if (!c) {
        el.hidden = true;
        continue;
      }
      const p = CAST.get(c.b.id);
      if (!p) {
        el.hidden = true;
        continue;
      }
      const met = memOf(S.state, p.id, p).met;
      const key = `${p.id}|${met}`;
      if (tagKey[i] !== key) {
        tagKey[i] = key;
        (el.firstChild as HTMLElement).style.background = accentMid(p.look);
        (el.lastChild as HTMLElement).textContent = p.name.split(' ')[0];
        el.classList.toggle('unmet', !met);
        tagW[i] = 0;
      }
      const s = play.project(c.p, w, h);
      // 排队的人一个挨一个：和已经摆好的小牌重叠就往上挪
      const tw = (tagW[i] ||= el.offsetWidth || 60);
      let y = Math.round(s.y);
      for (let k = 0; k < placed.length; k++) {
        const q = placed[k];
        if (Math.abs(q.x - s.x) < (q.w + tw) / 2 + 2 && Math.abs(q.y - y) < TAG_H + 2) {
          y = q.y - TAG_H - 2;
          k = -1;
        }
      }
      placed.push({ x: s.x, y, w: tw });
      el.hidden = s.x < -40 || s.x > w + 40 || y < -20 || y > h + 20;
      el.style.transform = `translate(${Math.round(s.x)}px, ${y}px) translate(-50%, -100%)`;
    }
    placed.length = 0;
  }
  const TAG_H = 15;
  const tagW: number[] = [];
  const placed: { x: number; y: number; w: number }[] = [];

  // 走开了：卡片里当面的按钮要变；看着总监的人转回去
  let nearT = 0;
  let lastClock = '';

  const mount: CastMount = {
    suppress(on) {
      commute?.suppress(on);
      if (on) {
        for (const L of o.lives) if (L.region) mount.adopt(L.root, L.def.id);
        card.close();
        roster.close();
      }
    },
    adopt(root, scene) {
      if (!commute) return;
      root.traverse((obj) => {
        const ud = obj.userData;
        if (ud.pose && ud.setProp && obj !== director && ud.personKind !== 'director' && !ud.simActor)
          commute.hook(obj, scene);
      });
    },
    open(id) {
      card.open(id);
    },
    openRoster() {
      roster.open();
    },
    money: () => S.state.money,
    idOf(anchor) {
      return binder.bound.find((x) => x.obj === anchor)?.id ?? null;
    },
    person: (id) => CAST.get(id),
    objOf: (id) => binder.objOf(id)?.obj ?? null,
    bound: () => binder.bound.map((b) => ({ id: b.id, obj: b.obj, scene: b.scene as string, kind: b.kind as string })),
    favor: (id) => memOf(S.state, id, CAST.get(id)).favor,
    nudge(id, delta, line) {
      // 写进共用的盒子（S.state）：同一页两个世界看到的是同一份好感
      const st = S.state;
      const m = memOf(st, id, CAST.get(id));
      const before = m.favor;
      const after = Math.round(Math.max(0, Math.min(10, before + delta)) * 10) / 10;
      const mem = {
        ...m,
        favor: after,
        met: true,
        memory: [
          ...m.memory,
          { day: st.day, minute: st.minute, text: line, favor: Math.round((after - before) * 10) / 10 },
        ].slice(-8),
      };
      S.state = { ...st, people: { ...st.people, [id]: mem } };
      saveState(S.state);
      return after - before;
    },
    clock: () => ({ day: S.state.day, minute: S.state.minute }),
    memories: (id) => memOf(S.state, id, CAST.get(id)).memory,
    close() {
      if (card.isOpen()) card.close();
      if (roster.isOpen()) roster.close();
    },
    mute(fn) {
      mutes.add(fn);
      return () => mutes.delete(fn);
    },
    cardRow(fn) {
      return addCardRow(fn);
    },
    nameOf(id) {
      const p = CAST.get(id);
      return p ? shortName(p) : id;
    },
    learn(id, icon, text) {
      const r = learnAbout(S.state, id, icon, text, CAST.get(id));
      if (r.state !== S.state) {
        S.state = r.state;
        saveState(S.state);
        changed();
      }
      return r.fresh;
    },
    learned: (id) => memOf(S.state, id, CAST.get(id)).learned ?? [],
    onTapPerson(fn) {
      tapHook = fn;
      return () => {
        if (tapHook === fn) tapHook = null;
      };
    },
    lineOf: (id) => (CAST.get(id) ? nowOf(id).thought : ''),
    act: (id, a) => doAct(id, a),
    whoOf(anchor) {
      const b = binder.bound.find((x) => x.obj === anchor);
      const p = b ? CAST.get(b.id) : null;
      return p ? whoOfPerson(p) : null;
    },
    whoById(id) {
      const p = CAST.get(id);
      return p ? whoOfPerson(p) : null;
    },
    step(dt) {
      binder.step(dt, S.state.day);
      commute?.step(dt);
      // 时钟：1 秒 = speed 游戏分钟
      minAcc += dt * speed;
      if (minAcc >= 1) {
        const m = Math.floor(minAcc);
        minAcc -= m;
        advance(m);
      }
      nearT -= dt;
      if (nearT <= 0) {
        nearT = 0.5;
        refreshInters();
        if (looking && (!card.isOpen() || flatDist(looking) > NEAR + 2)) {
          looking.obj.userData.lookAt?.(null);
          looking = null;
        }
        card.tickNear();
      }
      updateInterPos();
      stepPending(dt);
      saveT -= dt;
      if (saveT <= 0) {
        saveT = 10;
        saveState(S.state);
      }
    },
    frame() {
      if (!o.quiet) drawTags();
      const ct = clockText(S.state);
      if (ct !== lastClock) {
        lastClock = ct;
        clockEl.textContent = ct;
        roster.tickClock();
      }
    },
  };
  addEventListener('pagehide', () => saveState(S.state));

  (window as unknown as Record<string, unknown>).__cast = {
    ctx,
    binder,
    state: () => S.state,
    open: (id: string) => card.open(id),
    roster: () => roster.open(),
    close: () => {
      card.close();
      roster.close();
    },
    nextDay: ctx.nextDay,
    bound: () =>
      binder.bound.map((b) => ({ id: b.id, scene: b.scene, slot: b.slot, kind: b.kind, d: Math.sqrt(b.d2) })),
    walkTo,
    /** 不再往点的那个人那儿走（测试脚本直接 tapWorld 之前调） */
    cancel: () => {
      pending = null;
    },
    pending: () => binder.pending(),
    commute: () => commute?.debug(),
  };
  return mount;
}
