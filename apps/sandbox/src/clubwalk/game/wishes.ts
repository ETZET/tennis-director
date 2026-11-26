// S7 陪他做他想做的事 + 叫人离岗（演出）。纯逻辑在 clubsite/game/s7-wishes.ts；说明在 docs/lab/2026-11-26-stier/wishes.md。
//
// 玩家看到的：
//   - 点一个人：上方那行字换成他为什么想做什么（"卖了一上午，想看红土场打球"，带图标和一只小手 = 能点）；再点他 / 点那行字 →
//     拇指区一张卡：做到几成、几件到好朋友、要付什么（吃的每份的钱；在岗的人：他的岗位关门、每 10 分钟掉多少声望、摊前在等几个人）
//     →「陪他去」（当面 / 先走过去）或「叫他过来」（见过面、5.5 米外：总监不动，举手一叫，他放下手里的事走过来）。
//   - 他排在总监身后（最多 3 个，wishes-follow.ts），头上一块圆牌：他那件事的图标 + 黄的进度；每个目的地一块引路牌。
//   - 到了地方他就近坐上长椅（池边、树下就躺下），看球的鼓掌冒"好球！"；吃喝的摊主递过来、他接过去，每份俱乐部付钱。
//     总监按住动作键"一起看 / 陪她歇会 / 一起吃"= 陪着，圈涨得快一倍。圈只涨不退；满了好感一截、心形炸开、他说下一件，或者累了回去。
//   - 叫走在岗的人：他的位置空着，岗位前横一个红白条的拦路架（头上一个"？"泡），旁边等着的人冒"算了…"真的放弃（好感掉）；
//     收盘结算卡上那一行画成声望（"饮料车关了 41 分钟 · 声望 −1.6"）；第二天他念叨"昨天的客人都跑了…"。
//   - 点跟着的人：一张小卡 +「让他回去」。好感满的人以后见到总监会走过来挥手打招呼（一天一次）。
// 规矩：状态只在 clubsite/game；这里只读状态、调命令、画。随机只用本文件的种子流（只决定谁抱怨、说哪句），不用 Math.random。
import * as THREE from 'three';
import { CAST } from '../../clubsite/cast';
import type { CastPerson, SceneId } from '../../clubsite/cast/types';
import { SCENES } from '../../clubsite/cast/types';
import { OPEN_MIN } from '../../clubsite/game';
import {
  advance,
  arrived,
  canInvite,
  dismiss,
  eligible,
  gaveUp,
  greet,
  grumbleDue,
  hear,
  invite,
  away as isAway,
  isWorker,
  meetPerson,
  party,
  peekWish,
  portion,
  postName,
  REP_PER_MIN,
  reasonOf,
  reloadParty,
  type S7State,
  taOf,
  type WishDef,
  type WishDone,
} from '../../clubsite/game/s7-wishes';
import { type KitRow, type Peek, registerActionIcon } from '../../clubsite/hud';
import { iconSpriteOf } from '../../clubsite/hud/icons';
import { blit, spriteCanvas } from '../../clubsite/hud/sprite';
import type { BaseCtx } from '../../clubsite/render/ctx';
import { box } from '../../clubsite/render/geo';
import { headHeight } from '../cast/bind';
import type { GameHost } from './host';
import { createFollow, type Follower, type Spot } from './wishes-follow';
import { registerWishIcons } from './wishes-icons';
import { inZone, PLACES, PLAZA_CENTER, SCENE_POINT, type Zone } from './wishes-places';
import { createWishUi } from './wishes-ui';

const TXT = {
  go: (ta: string) => `陪${ta}去`,
  call: (ta: string) => `叫${ta}过来`,
  card: '名片',
  back: (ta: string) => `让${ta}回去`,
  closedPost: (post: string) => `${post}关门`,
  repPer10: (r: number) => `声望 −${r}/10分`,
  waiting: '摊前在等',
  people: (n: number) => `${n} 人`,
  perPortion: '每份',
  time: '1–3 分钟',
  partyFull: '跟着的人满了',
  tired: '今天玩够了',
  tiredRow: '今天累了',
  full: '好朋友',
  night: '下班了',
  letsGo: '走！',
  coming: '来了！',
  closed: '关门了…',
  closedBubble: '暂停营业？',
  toFriend: '到好朋友',
  absent: (ta: string) => `${ta}今天不在…`,
  closer: '再近点',
  lost: '跟丢了，我先回去',
  tiredBye: '今天够了，谢谢！',
  fullLine: '以后常来找你！',
  greet: ['总监！', '今天也好呀', '嘿，总监！'],
  complain: ['人呢？', '关门了？', '等半天了…', '怎么没人？'],
  giveUp: ['算了…', '不等了', '下次吧'],
  grumble: '昨天的客人都跑了…',
  rep: (r: number) => `声望 −${r}`,
  lostRow: (n: number) => `${n} 个客人扑空`,
  memo: (ta: string, w: WishDef) => `总监陪${ta}${w.text.replace(/^想/, '')}`,
  pct: (p: number) => `${Math.round(p * 100)}%`,
  hearts: (d: number, g: number) => `${d}/${g}`,
  /** 陪着的动作键 */
  withLabel: (w: WishDef, ta: string) =>
    w.kind === 'eat' ? '一起吃' : w.kind === 'meet' ? '一起聊' : w.kind === 'see' ? '一起看' : `陪${ta}歇会`,
  /** 待着时冒的话（按地方） */
  ambient: {
    stadium: ['好球！', '这一拍漂亮', '好球！'],
    clay: ['好球！', '红土真好看', '好球！'],
    pickle: ['好球！', '哈，网前抢到了', '好球！'],
    birds: ['看，那只！', '它们回来了', '嘘——'],
    pool: ['真舒服…', '水声好听', '晒一会儿'],
    lawn: ['风来了', '树下真凉', '睡着了…'],
    golf: ['这边真安静', '果岭真绿', '风真舒服'],
    meet: ['久仰！', '原来是你', '下次一起打'],
    eat: ['好吃！', '再来一口', '值了'],
  } as Record<string, string[]>,
};

/** 当面：卡上"陪他去"的距离（米）；见过面：走到多近算 */
const NEAR_CARD = 5.5;
const MET_R = 4.6;
/** 吃喝：在摊前站多久算一份（秒）；摊前多大一片算"在摊前" */
const PORTION_SEC = 7;
const STALL_R = 6;
/** 好朋友：多近会走过来打招呼 */
const GREET_R = 8;
/** 点远处的人：多远以内的人点得到（米） */
const PICK_R = 32;
/** 那行字亮多久（秒）：这段时间里再点他 / 点那行字 = 开卡 */
const PEEK_SEC = 8;

interface Target {
  zone: Zone | null;
  to: [number, number] | null;
  blocked: '' | 'closed' | 'absent';
  /** 摊主 / 要认识的人（递东西、看着他） */
  obj?: THREE.Object3D | null;
}

export function presentWishes(host: GameHost): void {
  const { game: g, kit, hud, play, cast, director } = host;
  if (!cast) return;
  registerWishIcons();
  reloadParty(g);
  const ui = createWishUi(host);

  const name = (id: string) => cast.person(id)?.nameZh ?? id;
  const P = (id: string) => cast.person(id) as CastPerson;
  const ta = (id: string) => {
    const p = cast.person(id);
    return p ? taOf(p) : '他';
  };
  const tv = new THREE.Vector3();
  const objPos = (o: THREE.Object3D) => o.getWorldPosition(tv);
  const distTo = (o: THREE.Object3D) => {
    const p = objPos(o);
    return Math.hypot(p.x - director.position.x, p.z - director.position.z);
  };
  const distToPoint = (p: [number, number]) => Math.hypot(p[0] - director.position.x, p[1] - director.position.z);
  const minute = () => g.s.clock.minute;
  const open = () => minute() >= OPEN_MIN && minute() < 22 * 60;
  const s7 = () => g.st<S7State>('s7');

  // 画面用的种子流（只决定谁抱怨、说哪句、多久说一次）
  let seed = 0x5eed7 ^ g.s.seed;
  const fx = () => {
    seed = (seed + 0x6d2b79f5) >>> 0;
    let t = seed;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const pick = <T>(a: readonly T[]) => a[Math.floor(fx() * a.length)];

  // ── 关门的拦路架（红白条的木马：照人物的同一套材质建），立在他空出来的岗位前面 ──
  const signs = new Map<string, THREE.Object3D>();
  function buildSign(): THREE.Object3D | null {
    const ctx = director.userData.peopleCtx as BaseCtx | undefined;
    if (!ctx) return null;
    const g0 = new THREE.Group();
    g0.name = 's7:closed-sign';
    const wood = ctx.mat('wood');
    const white = ctx.mat('clothWhite');
    const red = ctx.mat('clothRed');
    // 横板：红白相间五段（1.6 米宽、0.27 米高：俯视下红白条要有几个纹素），两头各一对斜腿
    const W = 1.6;
    const seg = W / 5;
    for (let i = 0; i < 5; i++)
      g0.add(new THREE.Mesh(box(seg, 0.27, 0.08, -W / 2 + seg * (i + 0.5), 0.66, 0), i % 2 ? white : red));
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        const leg = new THREE.Mesh(box(0.08, 0.95, 0.08, 0, 0, 0), wood);
        leg.position.set(sx * (W / 2 - 0.12), 0, sz * 0.1);
        leg.rotation.x = sz * 0.22;
        g0.add(leg);
      }
    ctx.mats.prepare(g0);
    return g0;
  }
  function placeSign(id: string, f: Follower) {
    if (signs.has(id)) return;
    const s = buildSign();
    if (!s) return;
    // 他原来站的地方往客人那边（他面朝的方向）挪出来，找一块站得住的地；都不行就往镜头这边
    const nav = play.nav;
    let at: [number, number] = [f.home.x, f.home.z + 1.4];
    for (const [a, r] of [
      [f.home.yaw, 1.5],
      [f.home.yaw, 2.2],
      [0, 1.5],
      [0, 2.2],
    ] as const) {
      const x = f.home.x + Math.sin(a) * r;
      const z = f.home.z + Math.cos(a) * r;
      if (nav.standAt(x, z) !== null) {
        at = [x, z];
        break;
      }
    }
    s.position.set(at[0], nav.height(at[0], at[1]) ?? 0, at[1]);
    host.scene.add(s);
    signs.set(id, s);
    play.bubble(`s7:closed:${id}`, s, TXT.closedBubble, 1.2);
  }
  function removeSign(id: string) {
    const s = signs.get(id);
    if (!s) return;
    s.removeFromParent();
    signs.delete(id);
    play.bubble(`s7:closed:${id}`, null);
  }

  // ── 跟着的人 ──
  const follow = createFollow(host, {
    onLost(id) {
      dismiss(g, id, 'lost');
      const f = follow.get(id);
      if (f) play.say(f.obj, TXT.lost, 2.6);
    },
    onHome(id) {
      arrived(g, id);
      removeSign(id);
      ui.plate(`s7:${id}`, null);
    },
    onGreet(id, obj) {
      play.say(obj, pick(TXT.greet), 2.6);
      hearts(obj, 3);
      hud.pop(pick(TXT.greet), 's7.heart', 2.4, whoZh(obj, id));
    },
  });
  const whoZh = (obj: THREE.Object3D, id: string) => {
    const w = cast?.whoOf(obj);
    return w ? { ...w, name: name(id) } : { name: name(id), hair: 0x2c2848, skin: 0xfff0c4, shirt: 0x2c2848 };
  };

  /** 一串心往上冒 */
  const burst: { at: () => THREE.Vector3 | null; t: number; text: string }[] = [];
  function hearts(obj: THREE.Object3D, n: number) {
    for (let i = 0; i < n; i++) {
      const dx = (i - (n - 1) / 2) * 0.45;
      burst.push({
        at: () => {
          const v = obj.getWorldPosition(new THREE.Vector3());
          v.x += dx;
          v.y += 3.3 + (i % 2) * 0.3;
          return v;
        },
        t: i * 0.18,
        text: '♥',
      });
    }
  }

  // ── 他想做的事在哪 ──
  function personTarget(id: string, r: number): Target {
    const obj = cast?.objOf(id);
    if (obj) {
      const p = objPos(obj);
      return { zone: { kind: 'circle', x: p.x, z: p.z, r }, to: [p.x, p.z], blocked: '', obj };
    }
    const day = cast?.clock().day ?? 1;
    const homes = CAST.where(id, day);
    if (!homes.length) return { zone: null, to: null, blocked: 'absent' };
    const scene = homes[0].scene as SceneId;
    const reg = host.region(scene);
    // 他今天在、区域就在眼前却对不上：被藏着（下班、走开了）
    if (reg?.visible && distToPoint(SCENE_POINT[scene] ?? PLAZA_CENTER) < 14)
      return { zone: null, to: SCENE_POINT[scene] ?? null, blocked: 'absent' };
    return { zone: null, to: SCENE_POINT[scene] ?? (scene === 'clubplaza' ? PLAZA_CENTER : null), blocked: '' };
  }
  function targetOf(w: WishDef): Target {
    if (w.place) {
      const pl = PLACES[w.place];
      return pl ? { zone: pl.zone, to: pl.to, blocked: '' } : { zone: null, to: null, blocked: 'absent' };
    }
    const who = w.stall ?? w.who;
    if (!who) return { zone: null, to: null, blocked: 'absent' };
    if (w.stall && isAway(g, w.stall)) {
      const f = follow.get(w.stall);
      return { zone: null, to: f ? [f.home.x, f.home.z] : null, blocked: 'closed' };
    }
    if (follow.has(who)) {
      // 要认识的人正跟着总监：在一起就算
      const p = follow.pos(who);
      const f = follow.get(who);
      return p
        ? { zone: { kind: 'circle', x: p[0], z: p[1], r: 4.5 }, to: p, blocked: '', obj: f?.obj }
        : personTarget(who, 4.5);
    }
    return personTarget(who, w.kind === 'eat' ? STALL_R : 4.5);
  }

  // ── 长椅（陪他坐）：区域里名字是 slot:bench* 的，第一次要的时候找一遍记下来 ──
  const benchCache = new Map<string, { x: number; z: number; yaw: number }[]>();
  function benches(): { x: number; z: number; yaw: number }[] {
    const out: { x: number; z: number; yaw: number }[] = [];
    for (const id of SCENES) {
      const v = host.region(id);
      if (!v?.visible) continue;
      let list = benchCache.get(id);
      if (!list) {
        list = [];
        const q = new THREE.Quaternion();
        const e = new THREE.Euler();
        v.root.traverse((o) => {
          if (!o.name.startsWith('slot:bench')) return;
          o.updateWorldMatrix(true, false);
          const p = new THREE.Vector3().setFromMatrixPosition(o.matrixWorld);
          o.getWorldQuaternion(q);
          e.setFromQuaternion(q, 'YXZ');
          (list as { x: number; z: number; yaw: number }[]).push({ x: p.x, z: p.z, yaw: e.y });
        });
        benchCache.set(id, list);
      }
      out.push(...list);
    }
    return out;
  }
  /** 离 (x, z) 最近、r 以内、范围里、没人坐的长椅座位 */
  function freeSeat(x: number, z: number, r: number, zone: Zone | null, self: string): Spot | null {
    const taken: [number, number][] = [];
    for (const b of cast?.bound() ?? []) {
      const p = objPos(b.obj);
      taken.push([p.x, p.z]);
    }
    for (const f of follow.list()) if (f.id !== self && f.spot) taken.push([f.spot.x, f.spot.z]);
    let best: Spot | null = null;
    let bd = r;
    for (const b of benches()) {
      for (const side of [-0.45, 0.45]) {
        const sx = b.x + Math.cos(b.yaw) * side + Math.sin(b.yaw) * 0.08;
        const sz = b.z - Math.sin(b.yaw) * side + Math.cos(b.yaw) * 0.08;
        const d = Math.hypot(sx - x, sz - z);
        if (d > bd) continue;
        if (zone && !inZone(zone, sx, sz)) continue;
        if (taken.some(([tx, tz]) => Math.hypot(tx - sx, tz - sz) < 0.5)) continue;
        bd = d;
        best = { x: sx, z: sz, yaw: b.yaw, seat: 0.5, pose: 'sit', prop: null };
      }
    }
    return best;
  }
  /** 到了地方：他去哪待着、做什么 */
  function spotFor(id: string, w: WishDef, t: Target): Spot | null {
    const pos = follow.pos(id);
    if (!pos) return null;
    const watch = w.kind === 'see' && w.pose === 'clap';
    if (w.place === 'pool' || w.place === 'lawn') {
      // 池边、树下：就地躺下（朝镜头）
      if (play.nav.standAt(pos[0], pos[1]) === null) return null;
      return { x: pos[0], z: pos[1], yaw: 0.4, seat: 0.06, pose: 'lie', prop: null };
    }
    const near: [number, number] = w.kind === 'eat' && t.to ? t.to : pos;
    const seat = freeSeat(near[0], near[1], w.kind === 'eat' ? 8 : 9, w.kind === 'eat' ? null : t.zone, id);
    if (seat) {
      if (watch) seat.pose = 'clap';
      if (w.kind === 'eat') {
        seat.pose = w.pose === 'sip' ? 'sip' : 'eat';
        seat.prop = w.pose === 'sip' ? 'cup' : null;
      }
      return seat;
    }
    // 没有长椅：站在原地，看着那边
    const look = t.to ?? pos;
    return {
      x: pos[0],
      z: pos[1],
      yaw: Math.atan2(look[0] - pos[0], look[1] - pos[1]),
      seat: null,
      pose: watch ? 'clap' : 'idle',
      prop: w.pose === 'sip' ? 'cup' : null,
    };
  }

  // ── 点人：上方那行字换成他想做的事（名字一律中文） ──
  const origPeek = hud.peek.bind(hud);
  let lastPeek: { title: string; until: number } | null = null;
  let peekPlate: { id: string; obj: THREE.Object3D; until: number } | null = null;
  hud.peek = (p: Peek | null) => {
    if (!p) return origPeek(p);
    const now = performance.now();
    const obj = p.anchor as THREE.Object3D;
    const id = (obj as { isObject3D?: boolean }).isObject3D ? cast.idOf(obj) : null;
    const person = id ? cast.person(id) : undefined;
    if (!id || !person) return origPeek(p);
    const title = person.nameZh;
    const who = p.who ? { ...p.who, name: title } : null;
    const second = !!lastPeek && lastPeek.title === title && lastPeek.until > now;
    if (!eligible(person) || follow.has(id)) {
      lastPeek = null;
      return origPeek({ ...p, title, who });
    }
    const v = hear(g, person);
    let line = p.line;
    let icon: string | null = null;
    if (v.full) icon = 's7.heart';
    else if (v.tired) {
      line = TXT.tired;
      icon = 's7.zzz';
    } else if (v.wish) {
      line = reasonOf(person, v.wish, minute());
      icon = v.wish.icon;
    }
    const sec = PEEK_SEC;
    const p2: Peek = { ...p, title, who, line, sec, onTap: () => void openWish(id, obj) };
    origPeek(p2);
    if (second) {
      lastPeek = null;
      return;
    }
    lastPeek = { title, until: now + sec * 1000 };
    hud.pop(line, icon, sec, who);
    // 那行字后面一只小手：点这行字就开卡
    const lineEl = hud.root.querySelector('.pxh-toast .pxh-line');
    if (lineEl) {
      const hand = document.createElement('canvas');
      hand.className = 's7-tap';
      lineEl.appendChild(hand);
      blit(hand, spriteCanvas(iconSpriteOf('hand'), 'hand', true), 1);
      hand.style.imageRendering = 'pixelated';
      hand.style.marginLeft = '6px';
      hand.style.verticalAlign = 'middle';
    }
    peekPlate = v.wish && !v.full ? { id, obj, until: now + sec * 1000 } : null;
  };

  // ── 点屏幕：跟着的人 → 他的小卡；见过面、5.5 米外的人 → 只出那行字（总监不跑过去：等你决定叫不叫他） ──
  const origTap = play.tapScreen.bind(play);
  play.tapScreen = (x, y, W, H) => {
    if (!play.isBusy() && !cardOpen) {
      for (const f of follow.list()) {
        if (f.mode !== 'join' && f.mode !== 'trail') continue;
        const at = objPos(f.obj);
        at.y += 1.2;
        const s = play.project(at, W, H);
        if (Math.hypot(s.x - x, s.y - y) <= 34) {
          void openFollower(f.id);
          return;
        }
      }
      let best: { id: string; obj: THREE.Object3D } | null = null;
      let bd = 30;
      for (const b of cast?.bound() ?? []) {
        const d = distTo(b.obj);
        if (d > PICK_R) continue;
        const at = objPos(b.obj);
        at.y += Math.max(0.9, headHeight(b.kind as Parameters<typeof headHeight>[0]) - 0.55);
        const s = play.project(at, W, H);
        const dd = Math.hypot(s.x - x, s.y - y);
        if (dd < bd) {
          bd = dd;
          best = { id: b.id, obj: b.obj };
        }
      }
      if (best && distTo(best.obj) > NEAR_CARD) {
        const person = cast?.person(best.id);
        if (eligible(person) && s7().people[best.id]?.met) {
          if (play.pathLeft()) play.walkTo(director.position.x, director.position.z);
          const who = cast?.whoOf(best.obj) ?? null;
          hud.peek({
            anchor: best.obj,
            dy: 2.15,
            title: person.nameZh,
            line: '……',
            sec: PEEK_SEC,
            who,
            onTap: () => {},
          });
          return;
        }
      }
    }
    origTap(x, y, W, H);
  };

  // ── 卡：陪他去 / 叫他过来 ──
  let cardOpen = false;
  // 卡开着：场景里的人不抢动作键、点屏幕不选人（点空白收起卡）
  cast.mute(() => cardOpen);
  /** 摊前在等的人（不算跟着的） */
  function waitingAt(x: number, z: number, self: string): { id: string; obj: THREE.Object3D; kind: string }[] {
    return (cast?.bound() ?? []).filter((b) => {
      if (b.id === self || follow.has(b.id) || b.kind === 'kid') return false;
      const p = objPos(b.obj);
      return Math.hypot(p.x - x, p.z - z) < 7;
    });
  }
  async function openWish(id: string, obj: THREE.Object3D) {
    if (cardOpen) return;
    const person = cast?.person(id);
    if (!eligible(person)) return;
    cardOpen = true;
    try {
      const v = hear(g, person);
      const t = taOf(person);
      // 当面 → 陪他去；远远的、见过面 → 叫他过来（他离岗）；远远的、没见过 → 陪他去 = 先走过去，到了再带上
      const near = distTo(obj) <= NEAR_CARD;
      const call = !near && v.met;
      if (call && play.pathLeft()) play.walkTo(director.position.x, director.position.z);
      if (near) meetPerson(g, person);
      const can = canInvite(g, person, !call);
      const rows: KitRow[] = [];
      if (v.wish) rows.push({ icon: v.wish.icon, text: reasonOf(person, v.wish, minute()), value: TXT.pct(v.prog) });
      rows.push({ icon: 's7.heart', text: v.full ? TXT.full : TXT.toFriend, value: TXT.hearts(v.done, v.goal) });
      if (!v.full && !v.tired && v.wish) {
        if (v.wish.kind === 'eat' && v.wish.cost)
          rows.push({ icon: 'coin', text: TXT.perPortion, value: -v.wish.cost });
        rows.push({ icon: 's7.time', text: TXT.time });
        if (isWorker(person) && open()) {
          rows.push({
            icon: 's7.closed',
            text: TXT.closedPost(postName(person)),
            value: TXT.repPer10(Math.round(REP_PER_MIN * 10 * 10) / 10),
          });
          const p = objPos(obj);
          const n = waitingAt(p.x, p.z, id).length;
          if (n) rows.push({ icon: 's7.party', text: TXT.waiting, value: TXT.people(n) });
        }
      }
      if (can.why === 'party') rows.push({ icon: 's7.party', text: TXT.partyFull, value: '3/3' });
      if (can.why === 'tired') rows.push({ icon: 's7.zzz', text: TXT.tiredRow });
      if (can.why === 'night') rows.push({ icon: 's7.zzz', text: TXT.night });
      const buttons = [
        ...(can.ok
          ? [{ id: 'go', label: call ? TXT.call(t) : TXT.go(t), icon: call ? 'hand' : 's7.heart', primary: true }]
          : []),
        { id: 'card', label: TXT.card, icon: 'roster' },
      ];
      peekPlate = v.wish && !v.full ? { id, obj, until: performance.now() + 60000 } : null;
      hud.focus(obj, 2.9);
      const r = await kit.card({ icon: v.wish?.icon ?? 's7.heart', title: person.nameZh, rows, buttons });
      peekPlate = null;
      hud.focus(null);
      if (r === 'go') {
        if (call || distTo(obj) <= NEAR_CARD) take(person, obj, !call);
        else walkOver(id, obj);
      } else if (r === 'card') cast?.open(id);
    } finally {
      cardOpen = false;
    }
  }

  /** 还没见过面、离得远：先走过去，走到跟前再带上他 */
  let pending: { id: string; obj: THREE.Object3D; t: number } | null = null;
  function walkOver(id: string, obj: THREE.Object3D) {
    pending = { id, obj, t: 0 };
    if (!play.pathLeft()) walkNear(obj);
  }
  function walkNear(obj: THREE.Object3D) {
    const p = objPos(obj);
    for (const r of [1.4, 2.2])
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        if (play.walkTo(p.x + Math.cos(a) * r, p.z + Math.sin(a) * r)) return true;
      }
    return false;
  }
  function stepPending(dt: number) {
    if (!pending) return;
    pending.t += dt;
    const o = cast?.objOf(pending.id) ?? null;
    if (!o || pending.t > 25) {
      pending = null;
      return;
    }
    if (distTo(o) <= NEAR_CARD) {
      const person = cast?.person(pending.id);
      pending = null;
      if (eligible(person)) take(person, o, true);
      return;
    }
    // 玩家自己按住走开了：算了；路走完了还没到：再规划一次
    if (!play.pathLeft() && pending.t > 0.6) {
      if (play.state().speed > 0.1 || !walkNear(o)) pending = null;
      else pending.t = Math.max(pending.t, 0.6);
    }
  }

  function take(person: CastPerson, obj: THREE.Object3D, near: boolean) {
    const scene = cast?.bound().find((b) => b.id === person.id)?.scene ?? null;
    if (!invite(g, person, near, scene)) return;
    if (play.pathLeft()) play.walkTo(director.position.x, director.position.z);
    const p = objPos(obj);
    if (!near) {
      // 总监举手叫他；他头上冒一个"！"
      play.busy({ name: 's7-call', dur: 1.4, pose: 'call', face: [p.x, p.z] });
      kit.float(obj, '!', 'plain');
    }
    const w = peekWish(g, person.id)?.wish;
    play.say(obj, w ? reasonOf(person, w, minute()) : near ? TXT.letsGo : TXT.coming, 3);
    const f = follow.take(person.id, obj, 'join');
    if (f && isAway(g, person.id)) placeSign(person.id, f);
  }

  // ── 跟着的人的小卡：做到哪了 + 让他回去 ──
  async function openFollower(id: string) {
    const v = peekWish(g, id);
    const f = follow.get(id);
    if (!v || !f) return;
    cardOpen = true;
    try {
      const rows: KitRow[] = [];
      const person = cast?.person(id);
      if (v.wish && person)
        rows.push({ icon: v.wish.icon, text: reasonOf(person, v.wish, minute()), value: TXT.pct(v.prog) });
      rows.push({ icon: 's7.heart', text: TXT.toFriend, value: TXT.hearts(v.done, v.goal) });
      if (person && isAway(g, id))
        rows.push({
          icon: 's7.closed',
          text: TXT.closedPost(postName(person)),
          value: TXT.repPer10(Math.round(REP_PER_MIN * 10 * 10) / 10),
        });
      const r = await kit.card({
        icon: v.wish?.icon ?? 's7.heart',
        title: name(id),
        rows,
        buttons: [{ id: 'back', label: TXT.back(ta(id)), icon: 'hand' }],
      });
      if (r === 'back') dismiss(g, id, 'sent');
    } finally {
      cardOpen = false;
    }
  }

  // ── 做成一件 ──
  function onDone(r: WishDone, obj: THREE.Object3D) {
    const got = cast?.nudge(r.who, r.favor, TXT.memo(ta(r.who), r.wish)) ?? r.favor;
    const top = ui.plateTop(`s7:${r.who}`);
    kit.float(top ?? obj, `+${got.toFixed(1)}`, 'favor', 's7.heart');
    follow.setSpot(r.who, null);
    if (r.full) {
      kit.stamp('s7.heart', `${name(r.who)} · ${TXT.full}`);
      hearts(obj, 7);
      follow.flash(r.who, 'call', 2);
      play.busy({ name: 's7-full', dur: 1.6, pose: 'call', face: [objPos(obj).x, objPos(obj).z] });
      play.say(obj, TXT.fullLine, 3);
    } else {
      hearts(obj, 3);
      follow.flash(r.who, 'clap', 1.2);
      hud.pop(`${name(r.who)} ♥ ${TXT.hearts(r.done, r.goal)}`, 's7.heart', 2.4);
      const person = cast?.person(r.who);
      play.say(obj, r.tired || !r.next ? TXT.tiredBye : person ? reasonOf(person, r.next, minute()) : r.next.text, 3.2);
    }
  }

  // ── 陪着：总监按住动作键，圈涨得快一倍 ──
  let withT = 0;
  let withKey = '';
  let removeWith: (() => void) | null = null;
  function setWith(f: Follower | null, w: WishDef | null) {
    const key = f && w ? `${f.id}:${w.id}` : '';
    if (key === withKey) return;
    withKey = key;
    removeWith?.();
    removeWith = null;
    if (!f || !w) return;
    const label = TXT.withLabel(w, ta(f.id));
    registerActionIcon(label, 's7.heart');
    const pose = w.kind === 'see' && w.pose === 'clap' ? 'clap' : 'idle';
    const at = new THREE.Vector3();
    removeWith = play.add({
      id: 's7:with',
      at: () => {
        f.obj.getWorldPosition(at);
        at.y += 1.0;
        return at;
      },
      radius: 3.2,
      priority: 2,
      label,
      pose,
      holdSpeed: 0,
      onHold: () => {
        withT = 0.25;
        return true;
      },
    });
  }

  // ── 每步 ──
  const acc = new Map<string, number>();
  const eatT = new Map<string, number>();
  const said = new Map<string, string>();
  const ambT = new Map<string, number>();
  const vendorFlash = new Map<string, { obj: THREE.Object3D; t: number }>();
  let scanT = 0;
  let greetT = 0;
  let complainT = 0;
  let heartT = 0;
  let castDay = cast.clock().day;
  g.on('core/dawn', () => {
    follow.releaseAll();
  });

  host.onStep((dt) => {
    // 换天（演员表的钟）：今天的人换了，跟着的人都回去
    const cd = cast?.clock().day ?? castDay;
    if (cd !== castDay) {
      castDay = cd;
      for (const id of party(g).slice()) dismiss(g, id, 'close');
      follow.releaseAll();
    }
    const order = party(g);
    // 不在队里了（累了、收盘、让他回去）→ 走回去
    for (const f of follow.list())
      if ((f.mode === 'join' || f.mode === 'trail') && !order.includes(f.id)) follow.send(f.id);
    follow.step(dt, order);
    stepPending(dt);
    // 递东西的摊主：这一步在演出之后摆（盖过 life 的姿势）
    for (const [id, vf] of vendorFlash) {
      vf.t -= dt;
      if (vf.t <= 0) vendorFlash.delete(id);
      else vf.obj.userData.pose?.('handout', 0.5);
    }
    withT -= dt;
    const dirSpeed = play.state().speed;

    // 圈：跟着的人（或总监）在地方里就涨；陪着（按住动作键）涨得快一倍
    let withF: Follower | null = null;
    let withW: WishDef | null = null;
    for (const id of order) {
      const f = follow.get(id);
      if (f?.mode !== 'trail') continue;
      const w = peekWish(g, id)?.wish;
      if (!w) continue;
      const t = targetOf(w);
      const pos = follow.pos(id);
      if (t.blocked) {
        follow.setSpot(id, null);
        const k = `${w.id}:${t.blocked}`;
        if (said.get(id) !== k && t.to && pos && Math.hypot(t.to[0] - pos[0], t.to[1] - pos[1]) < 12) {
          said.set(id, k);
          play.say(f.obj, t.blocked === 'closed' ? TXT.closed : TXT.absent(w.who ? ta(w.who) : '他'), 2.6);
        }
        continue;
      }
      const inF = !!(t.zone && pos && inZone(t.zone, pos[0], pos[1]));
      const inD = !!(t.zone && inZone(t.zone, director.position.x, director.position.z));
      if (!inF && !inD) {
        if (f.spot) follow.setSpot(id, null);
        // 摊前 9 米内还没进：他提醒一句
        if (w.kind === 'eat' && t.to && pos && said.get(id) !== `${w.id}:closer`) {
          const d = Math.hypot(t.to[0] - pos[0], t.to[1] - pos[1]);
          if (d < STALL_R + 3) {
            said.set(id, `${w.id}:closer`);
            play.say(f.obj, TXT.closer, 2);
          }
        }
        continue;
      }
      // 在地方里：总监停下来，他就近找个位置待着；总监走开 4 米以上，他起身跟上
      if (f.spot && Math.hypot(f.spot.x - director.position.x, f.spot.z - director.position.z) > 4.5)
        follow.setSpot(id, null);
      else if (!f.spot && dirSpeed < 0.2) {
        const sp = spotFor(id, w, t);
        if (sp) follow.setSpot(id, sp);
      }
      if (f.settled && !withF) {
        withF = f;
        withW = w;
      }
      const rate = withT > 0 ? 2 : 1;
      // 待着时冒的话、鼓掌
      const a = (ambT.get(id) ?? 4 + fx() * 4) - dt;
      if (a <= 0 && f.settled) {
        ambT.set(id, 7 + fx() * 5);
        const lines =
          TXT.ambient[w.kind === 'eat' ? 'eat' : w.kind === 'meet' ? 'meet' : (w.place ?? '')] ?? TXT.ambient.golf;
        const line = pick(lines);
        play.say(f.obj, line, 2.2);
        if (line === '好球！') follow.flash(id, 'clap', 1.6);
        if (w.kind === 'meet' && t.obj) t.obj.userData.lookAt?.(objPos(f.obj).clone().setY(1.5));
      } else ambT.set(id, a);
      if (w.kind === 'eat') {
        const e = (eatT.get(id) ?? 0) + dt * rate;
        if (e >= PORTION_SEC) {
          eatT.set(id, 0);
          const r = portion(g, id, cast?.favor(id) ?? 5);
          if (r === 'closed') continue;
          // 摊主递过来、他接过去；钱冒在摊子上方
          if (t.obj && w.stall) vendorFlash.set(w.stall, { obj: t.obj, t: 1.4 });
          follow.flash(id, 'handout', 1.2);
          if (w.cost) kit.float(t.obj ?? f.obj, `-${w.cost}`, 'coin', 'coin');
          if (r) onDone(r, f.obj);
        } else eatT.set(id, e);
      } else {
        const c = (acc.get(id) ?? 0) + dt * rate;
        if (c >= 0.5) {
          acc.set(id, 0);
          const r = advance(g, id, c, cast?.favor(id) ?? 5);
          if (r) onDone(r, f.obj);
        } else acc.set(id, c);
      }
    }
    setWith(withF, withW);
    // 陪着的时候时不时冒一颗小心
    heartT -= dt;
    if (withT > 0 && withF && heartT <= 0) {
      heartT = 1.4;
      kit.float(withF.obj, '♥', 'favor');
    }

    // 见过面：走到跟前的人记下（以后能远远叫他）
    scanT -= dt;
    if (scanT <= 0) {
      scanT = 0.5;
      for (const b of cast?.bound() ?? []) {
        if (distTo(b.obj) > MET_R) continue;
        const p = cast?.person(b.id);
        if (eligible(p) && !s7().people[p.id]?.met) meetPerson(g, p);
      }
    }

    // 好朋友见到总监走过来打招呼（一天一次，同一时间一个）；昨天岗位关了的人念叨一句
    greetT -= dt;
    if (greetT <= 0) {
      greetT = 1;
      const visiting = follow.list().some((f) => f.mode === 'visit');
      for (const b of cast?.bound() ?? []) {
        if (follow.has(b.id) || distTo(b.obj) > GREET_R) continue;
        if (grumbleDue(g, b.id)) {
          play.say(b.obj, TXT.grumble, 3.2);
          hud.pop(TXT.grumble, 's7.closed', 3, whoZh(b.obj, b.id));
          break;
        }
        if (visiting || play.isBusy() || !open()) continue;
        const v = peekWish(g, b.id);
        if (!v?.full || !greet(g, b.id)) continue;
        follow.take(b.id, b.obj, 'visit');
        break;
      }
    }

    // 关门的摊 / 岗位：等着的人抱怨，等久了放弃走开（好感掉）
    complainT -= dt;
    if (complainT <= 0) {
      complainT = 4.5;
      for (const id of Object.keys(s7().away)) {
        const f = follow.get(id);
        if (!f) continue;
        const near = waitingAt(f.home.x, f.home.z, id);
        if (!near.length) continue;
        const b = pick(near);
        const p = cast?.person(b.id);
        if (fx() < 0.5) {
          const d = gaveUp(g, b.id, id);
          if (d) {
            play.say(b.obj, pick(TXT.giveUp), 2.6);
            if (eligible(p)) cast?.nudge(b.id, d, `${postName(P(id))}关门，白等了一趟`);
            continue;
          }
        }
        play.say(b.obj, pick(TXT.complain), 2.4);
      }
    }
  });

  // ── 结算卡：关门那一行画成声望（不是 0） ──
  const origSheet = kit.sheet.bind(kit);
  kit.sheet = (sh) => {
    const lc = s7().lastClosed;
    if (!lc.length) return origSheet(sh);
    const rows: KitRow[] = [];
    for (const r of sh.rows) {
      const c = lc.find((x) => x.text === r.text);
      if (!c) {
        rows.push(r);
        continue;
      }
      rows.push({ icon: 's7.closed', text: r.text, value: TXT.rep(c.rep) });
      if (c.lost) rows.push({ icon: 's7.party', text: TXT.lostRow(c.lost) });
    }
    return origSheet({ ...sh, rows });
  };

  // ── 每帧：头上的圆牌、引路牌、心 ──
  host.onFrame((dt) => {
    const now = performance.now();
    const order = party(g);
    let i = 0;
    const seen = new Set<string>();
    const gl: { key: string; icon: string; to: [number, number] }[] = [];
    for (const id of order) {
      const f = follow.get(id);
      if (!f || (f.mode !== 'join' && f.mode !== 'trail')) continue;
      const v = peekWish(g, id);
      const w = v?.wish;
      const key = `s7:${id}`;
      seen.add(key);
      ui.plate(key, w ? f.obj : null, v?.prog ?? 0, w?.icon, 2.25 + i * 0.42);
      i++;
      if (!w || f.mode !== 'trail') continue;
      const t = targetOf(w);
      const pos = follow.pos(id);
      if (!t.to || (t.zone && pos && inZone(t.zone, pos[0], pos[1]))) continue;
      const gk = `${Math.round(t.to[0])},${Math.round(t.to[1])}`;
      if (!gl.some((x) => x.key === gk)) gl.push({ key: gk, icon: w.icon, to: t.to });
    }
    for (const f of follow.list()) if (!seen.has(`s7:${f.id}`)) ui.plate(`s7:${f.id}`, null);
    if (peekPlate && peekPlate.until > now && !follow.has(peekPlate.id)) {
      const v = peekWish(g, peekPlate.id);
      ui.plate('s7:peek', peekPlate.obj, v?.prog ?? 0, v?.wish?.icon);
    } else {
      ui.plate('s7:peek', null);
      peekPlate = null;
    }
    ui.guides(gl);
    for (let k = burst.length - 1; k >= 0; k--) {
      const b = burst[k];
      b.t -= dt;
      if (b.t > 0) continue;
      const v = b.at();
      if (v) kit.float(v, b.text, 'favor');
      burst.splice(k, 1);
    }
    ui.frame();
  });

  // 调试钩子（场景脚本用）
  (window as unknown as Record<string, unknown>).__s7 = {
    follow,
    party: () => party(g).slice(),
    state: () => s7(),
    near: () =>
      (cast?.bound() ?? [])
        .map((b) => ({ id: b.id, d: +distTo(b.obj).toFixed(1), scene: b.scene, el: eligible(cast?.person(b.id)) }))
        .sort((a, b) => a.d - b.d),
    signs: () => [...signs.keys()],
    target: (id: string) => {
      const w = peekWish(g, id)?.wish;
      return w ? targetOf(w) : null;
    },
    with: () => withKey,
  };
}
