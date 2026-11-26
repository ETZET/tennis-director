// S7 陪他做他想做的事 + 叫人离岗（演出）。纯逻辑在 clubsite/game/s7-wishes.ts；说明在 docs/lab/2026-11-26-stier/wishes.md。
//
// 玩家看到的：
//   - 点一个人：上方那行字换成他想做的事（带图标）；再点他 / 点那行字 → 拇指区一张卡：想做什么、黄圈到哪了、好感几件到满、
//     要花什么（吃的每份的钱、在岗的人：他的摊 / 岗位关门）→「陪他去」（当面）或「叫他过来」（远远见过面的人：总监举手叫他）。
//   - 他跟在总监身后（最多 3 个排成一串，wishes-follow.ts），头顶一个黄圈；屏幕边一个小图标指着要去的地方。
//     到了地方（吃的：摊主在、每 7 秒一份、俱乐部付钱）圈就涨，只涨不退；满了好感涨一截、他说下一件，或者累了回去。
//   - 叫走在岗的人：他原来的位置空着，岗位前横一个红白条的拦路架（头上一个"？"泡），旁边的人冒"人呢？"；收盘结算卡上一行"塔可车关了 40 分钟"、扣一点声望。
//   - 点跟着的人：一张小卡（做到哪了）+「让他回去」。好感满的人以后见到总监会走过来打招呼（一天一次）。
// 规矩：状态只在 clubsite/game；这里只读状态、调命令、画。随机只用本文件的种子流（只决定谁抱怨、说哪句），不用 Math.random。
import * as THREE from 'three';
import { CAST } from '../../clubsite/cast';
import type { CastPerson, SceneId } from '../../clubsite/cast/types';
import { OPEN_MIN } from '../../clubsite/game';
import {
  advance,
  arrived,
  canInvite,
  dismiss,
  eligible,
  greet,
  hear,
  invite,
  away as isAway,
  isWorker,
  meetPerson,
  party,
  peekWish,
  portion,
  postName,
  provideS7,
  reloadParty,
  type S7State,
  type WishDef,
  type WishDone,
} from '../../clubsite/game/s7-wishes';
import type { IconId, Peek } from '../../clubsite/hud';
import { iconSpriteOf } from '../../clubsite/hud/icons';
import { blit, spriteCanvas } from '../../clubsite/hud/sprite';
import type { BaseCtx } from '../../clubsite/render/ctx';
import { box } from '../../clubsite/render/geo';
import type { GameHost } from './host';
import { createFollow, type Follower } from './wishes-follow';
import { registerWishIcons } from './wishes-icons';
import { inZone, PLACES, PLAZA_CENTER, SCENE_POINT, type Zone } from './wishes-places';

const TXT = {
  go: '陪他去',
  call: '叫他过来',
  card: '名片',
  back: '让他回去',
  closedPost: (post: string) => `${post}关门`,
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
  absent: '他今天不在…',
  lost: '跟丢了，我先回去',
  tiredBye: '今天够了，谢谢！',
  fullLine: '以后常来找你！',
  greet: ['总监！', '今天也好呀', '嘿，总监！'],
  complain: ['人呢？', '关门了？', '等半天了…', '怎么没人？'],
  memo: (w: WishDef) => `总监陪他${w.text.replace(/^想/, '')}`,
  pct: (p: number) => `${Math.round(p * 100)}%`,
  hearts: (d: number, g: number) => `${d}/${g}`,
};

/** 当面：卡上"陪他去"的距离（米）；见过面：走到多近算 */
const NEAR_CARD = 5.5;
const MET_R = 3.5;
/** 吃喝：在摊前站多久算一份（秒） */
const PORTION_SEC = 7;
/** 好朋友：多近会走过来打招呼 */
const GREET_R = 8;

interface Target {
  zone: Zone | null;
  to: [number, number] | null;
  blocked: '' | 'closed' | 'absent';
}

export function presentWishes(host: GameHost): void {
  const { game: g, kit, hud, play, cast, director } = host;
  if (!cast) return;
  registerWishIcons();
  provideS7(g);
  reloadParty(g);

  const name = (id: string) => cast.person(id)?.nameZh ?? id;
  const tv = new THREE.Vector3();
  const objPos = (o: THREE.Object3D) => o.getWorldPosition(tv);
  const distTo = (o: THREE.Object3D) => {
    const p = objPos(o);
    return Math.hypot(p.x - director.position.x, p.z - director.position.z);
  };
  const minute = () => g.s.clock.minute;
  const open = () => minute() >= OPEN_MIN && minute() < 22 * 60;

  // 画面用的种子流（只决定谁抱怨、说哪句）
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
    // 拦路架上一个"？"泡：走近就看得到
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
      kit.ring(`s7:${id}`, null);
    },
    onGreet(_id, obj) {
      play.say(obj, pick(TXT.greet), 2.6);
      kit.float(obj, '♥', 'favor', 's7.heart');
    },
  });

  // ── 他想做的事在哪 ──
  function personTarget(id: string): Target {
    const obj = cast?.objOf(id);
    if (obj) {
      const p = objPos(obj);
      return { zone: { kind: 'circle', x: p.x, z: p.z, r: 4.5 }, to: [p.x, p.z], blocked: '' };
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
  const distToPoint = (p: [number, number]) => Math.hypot(p[0] - director.position.x, p[1] - director.position.z);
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
      return p ? { zone: { kind: 'circle', x: p[0], z: p[1], r: 4.5 }, to: p, blocked: '' } : personTarget(who);
    }
    return personTarget(who);
  }

  // ── 点人：上方那行字换成他想做的事；再点 = 卡 ──
  const origPeek = hud.peek.bind(hud);
  let lastPeek: { title: string; until: number } | null = null;
  let peekRing: { id: string; obj: THREE.Object3D; until: number } | null = null;
  hud.peek = (p: Peek | null) => {
    if (!p) return origPeek(p);
    const now = performance.now();
    const second = !!lastPeek && lastPeek.title === p.title && lastPeek.until > now;
    const obj = p.anchor as THREE.Object3D;
    const id = (obj as { isObject3D?: boolean }).isObject3D ? cast.idOf(obj) : null;
    const person = id ? cast.person(id) : undefined;
    if (!id || !eligible(person) || follow.has(id)) {
      lastPeek = null;
      return origPeek(p);
    }
    const v = hear(g, person);
    let line = p.line;
    let icon: string | null = null;
    if (v.full) icon = 's7.heart';
    else if (v.tired) {
      line = TXT.tired;
      icon = 's7.zzz';
    } else if (v.wish) {
      line = v.wish.text;
      icon = v.wish.icon;
    }
    const p2: Peek = { ...p, line, onTap: () => void openWish(id, obj) };
    origPeek(p2);
    if (second) {
      lastPeek = null;
      return;
    }
    lastPeek = { title: p.title, until: now + (p.sec ?? 2.6) * 1000 };
    if (icon) hud.pop(line, icon as IconId, p.sec ?? 2.6, p.who ?? null);
    peekRing = v.prog > 0 && !v.full ? { id, obj, until: now + 6000 } : null;
  };

  // ── 卡：陪他去 / 叫他过来 ──
  let cardOpen = false;
  async function openWish(id: string, obj: THREE.Object3D) {
    if (cardOpen) return;
    const person = cast?.person(id);
    if (!eligible(person)) return;
    cardOpen = true;
    try {
      const v = hear(g, person);
      // 当面 → 陪他去；远远的、见过面 → 叫他过来（他离岗）；远远的、没见过 → 陪他去 = 先走过去，到了再带上
      const near = distTo(obj) <= NEAR_CARD;
      const call = !near && v.met;
      const can = canInvite(g, person, !call);
      const rows: { icon: string; text?: string; value?: number | string; stars?: number }[] = [];
      if (v.wish) rows.push({ icon: v.wish.icon, text: v.wish.text.replace(/^想/, ''), value: TXT.pct(v.prog) });
      rows.push({ icon: 's7.heart', text: v.full ? TXT.full : TXT.toFriend, value: TXT.hearts(v.done, v.goal) });
      if (!v.full && !v.tired && v.wish) {
        if (v.wish.kind === 'eat' && v.wish.cost)
          rows.push({ icon: 'coin', text: TXT.perPortion, value: -v.wish.cost });
        rows.push({ icon: 's7.time', text: TXT.time });
        if (isWorker(person) && open()) rows.push({ icon: 's7.closed', text: TXT.closedPost(postName(person)) });
      }
      if (can.why === 'party') rows.push({ icon: 's7.party', text: TXT.partyFull, value: '3/3' });
      if (can.why === 'tired') rows.push({ icon: 's7.zzz', text: TXT.tiredRow });
      if (can.why === 'night') rows.push({ icon: 's7.zzz', text: TXT.night });
      const buttons = [
        ...(can.ok
          ? [{ id: 'go', label: call ? TXT.call : TXT.go, icon: call ? 'hand' : 's7.heart', primary: true }]
          : []),
        { id: 'card', label: TXT.card, icon: 'roster' },
      ];
      kit.ring('s7:card', obj, v.prog);
      const r = await kit.card({ icon: v.wish?.icon ?? 's7.heart', title: person.nameZh, rows, buttons });
      kit.ring('s7:card', null);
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
    // 停下（点人时总监正往他那儿走）
    if (play.pathLeft()) play.walkTo(director.position.x, director.position.z);
    const p = objPos(obj);
    if (!near) {
      play.busy({ name: 's7-call', dur: 1.1, pose: 'call', face: [p.x, p.z] });
      kit.float(obj, '!', 'plain');
    }
    play.say(obj, near ? TXT.letsGo : TXT.coming, 2);
    const f = follow.take(person.id, obj, 'join');
    if (f && isAway(g, person.id)) placeSign(person.id, f);
  }

  // ── 点跟着的人：做到哪了 + 让他回去 ──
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
    }
    origTap(x, y, W, H);
  };
  async function openFollower(id: string) {
    const v = peekWish(g, id);
    const f = follow.get(id);
    if (!v || !f) return;
    cardOpen = true;
    try {
      const rows: { icon: string; text?: string; value?: number | string }[] = [];
      if (v.wish) rows.push({ icon: v.wish.icon, text: v.wish.text.replace(/^想/, ''), value: TXT.pct(v.prog) });
      rows.push({ icon: 's7.heart', value: TXT.hearts(v.done, v.goal) });
      const person = cast?.person(id);
      if (person && isAway(g, id)) rows.push({ icon: 's7.closed', text: TXT.closedPost(postName(person)) });
      const r = await kit.card({
        icon: v.wish?.icon ?? 's7.heart',
        title: name(id),
        rows,
        buttons: [{ id: 'back', label: TXT.back, icon: 'hand' }],
      });
      if (r === 'back') dismiss(g, id, 'sent');
    } finally {
      cardOpen = false;
    }
  }

  // ── 做成一件 ──
  function onDone(r: WishDone, obj: THREE.Object3D) {
    const got = cast?.nudge(r.who, r.favor, TXT.memo(r.wish)) ?? r.favor;
    kit.float(obj, `+${got.toFixed(1)}`, 'favor', 's7.heart');
    if (r.full) {
      kit.stamp('s7.heart', `${name(r.who)} · ${TXT.full}`);
      play.say(obj, TXT.fullLine, 3);
    } else {
      hud.pop(`${name(r.who)} ♥ ${TXT.hearts(r.done, r.goal)}`, 's7.heart' as IconId, 2.4);
      play.say(obj, r.tired || !r.next ? TXT.tiredBye : r.next.text, 3);
    }
  }

  // ── 每步 ──
  const acc = new Map<string, number>();
  const eatT = new Map<string, number>();
  const blockedSaid = new Map<string, string>();
  let scanT = 0;
  let greetT = 0;
  let complainT = 0;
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

    // 圈：跟着的人在地方里就涨
    for (const id of order) {
      const f = follow.get(id);
      if (f?.mode !== 'trail') continue;
      const v = peekWish(g, id);
      const w = v?.wish;
      if (!w) continue;
      const t = targetOf(w);
      const pos = follow.pos(id);
      if (t.blocked) {
        follow.setAct(id, null);
        if (
          blockedSaid.get(id) !== `${w.id}:${t.blocked}` &&
          t.to &&
          pos &&
          Math.hypot(t.to[0] - pos[0], t.to[1] - pos[1]) < 12
        ) {
          blockedSaid.set(id, `${w.id}:${t.blocked}`);
          play.say(f.obj, t.blocked === 'closed' ? TXT.closed : TXT.absent, 2.6);
        }
        continue;
      }
      if (!t.zone || !pos || !inZone(t.zone, pos[0], pos[1])) {
        follow.setAct(id, null);
        continue;
      }
      follow.setAct(id, play.state().speed < 0.2 ? (w.pose ?? null) : null);
      if (w.kind === 'eat') {
        const e = (eatT.get(id) ?? 0) + dt;
        if (e >= PORTION_SEC) {
          eatT.set(id, 0);
          const r = portion(g, id, cast?.favor(id) ?? 5);
          if (r === 'closed') continue;
          if (w.cost) kit.float(f.obj, `-${w.cost}`, 'coin', 'coin');
          if (r) onDone(r, f.obj);
        } else eatT.set(id, e);
      } else {
        const a = (acc.get(id) ?? 0) + dt;
        if (a >= 0.5) {
          acc.set(id, 0);
          const r = advance(g, id, a, cast?.favor(id) ?? 5);
          if (r) onDone(r, f.obj);
        } else acc.set(id, a);
      }
    }

    // 见过面：走到跟前的人记下（以后能远远叫他）
    scanT -= dt;
    if (scanT <= 0) {
      scanT = 0.5;
      for (const b of cast?.bound() ?? []) {
        if (distTo(b.obj) > MET_R) continue;
        const p = cast?.person(b.id);
        if (eligible(p) && !g.st<S7State>('s7').people[p.id]?.met) meetPerson(g, p);
      }
    }

    // 好朋友见到总监走过来打招呼（一天一次，同一时间一个）
    greetT -= dt;
    if (greetT <= 0) {
      greetT = 1;
      const visiting = follow.list().some((f) => f.mode === 'visit');
      if (!visiting && !play.isBusy() && open()) {
        for (const b of cast?.bound() ?? []) {
          if (follow.has(b.id) || distTo(b.obj) > GREET_R) continue;
          const v = peekWish(g, b.id);
          if (!v?.full || !greet(g, b.id)) continue;
          follow.take(b.id, b.obj, 'visit');
          break;
        }
      }
    }

    // 关门的摊 / 岗位：排队的人抱怨
    complainT -= dt;
    if (complainT <= 0) {
      complainT = 4.5;
      for (const id of Object.keys(g.st<S7State>('s7').away)) {
        const f = follow.get(id);
        if (!f) continue;
        const near = (cast?.bound() ?? []).filter((b) => {
          const p = objPos(b.obj);
          return !follow.has(b.id) && Math.hypot(p.x - f.home.x, p.z - f.home.z) < 7 && b.kind !== 'kid';
        });
        if (near.length) play.say(pick(near).obj, pick(TXT.complain), 2.4);
      }
    }
  });

  // ── 每帧：黄圈、引路的小图标 ──
  const guide = document.createElement('div');
  guide.style.cssText =
    'position:absolute;transform:translate(-50%,-50%);display:none;pointer-events:none;flex-direction:column;align-items:center;';
  const guideIcon = document.createElement('canvas');
  guideIcon.style.imageRendering = 'pixelated';
  const guideArrow = document.createElement('canvas');
  guideArrow.style.imageRendering = 'pixelated';
  guide.append(guideIcon, guideArrow);
  kit.root.appendChild(guide);
  let guideKey = '';
  const arrowSrc = spriteCanvas(iconSpriteOf('arrow'), 'arrow', true);
  blit(guideArrow, arrowSrc, 2);

  host.onFrame(() => {
    const now = performance.now();
    const order = party(g);
    for (const f of follow.list()) {
      const following = (f.mode === 'join' || f.mode === 'trail') && order.includes(f.id);
      const v = following ? peekWish(g, f.id) : null;
      kit.ring(`s7:${f.id}`, following && v?.wish ? f.obj : null, v?.prog ?? 0);
    }
    if (peekRing && (peekRing.until < now || follow.has(peekRing.id))) {
      kit.ring('s7:peek', null);
      peekRing = null;
    } else if (peekRing) kit.ring('s7:peek', peekRing.obj, peekWish(g, peekRing.id)?.prog ?? 0);

    // 引路：第一个有事要做的人
    let shown = false;
    for (const id of order) {
      const f = follow.get(id);
      const w = peekWish(g, id)?.wish;
      if (f?.mode !== 'trail' || !w) continue;
      const t = targetOf(w);
      const pos = follow.pos(id);
      if (!t.to || (t.zone && pos && inZone(t.zone, pos[0], pos[1]))) break;
      const W = innerWidth;
      const H = innerHeight;
      tv.set(t.to[0], (play.nav.height(t.to[0], t.to[1]) ?? 0) + 1.6, t.to[1]);
      const s = play.project(tv, W, H);
      const x0 = 30;
      const x1 = W - 30;
      const y0 = 140;
      const y1 = H - 170;
      const onScreen = s.x >= x0 && s.x <= x1 && s.y >= y0 && s.y <= y1;
      let gx = s.x;
      let gy = s.y;
      let ang = 0;
      if (!onScreen) {
        const cx = W / 2;
        const cy = (y0 + y1) / 2;
        const dx = s.x - cx;
        const dy = s.y - cy;
        const k = Math.min(Math.abs((x1 - cx) / (dx || 1e-6)), Math.abs((y1 - cy) / (dy || 1e-6)));
        gx = cx + dx * k;
        gy = cy + dy * k;
        ang = Math.atan2(dy, dx) - Math.PI / 2;
      }
      if (guideKey !== w.icon) {
        guideKey = w.icon;
        blit(guideIcon, spriteCanvas(iconSpriteOf(w.icon), w.icon, true), 1);
      }
      guide.style.display = 'flex';
      guide.style.left = `${Math.round(gx)}px`;
      guide.style.top = `${Math.round(gy)}px`;
      guideArrow.style.transform = `rotate(${onScreen ? 0 : ang}rad)`;
      guideArrow.style.opacity = '1';
      shown = true;
      break;
    }
    if (!shown) guide.style.display = 'none';
  });

  // 调试钩子（场景脚本用）
  (window as unknown as Record<string, unknown>).__s7 = {
    follow,
    party: () => party(g).slice(),
    state: () => g.st<S7State>('s7'),
    near: () =>
      (cast?.bound() ?? [])
        .map((b) => ({ id: b.id, d: +distTo(b.obj).toFixed(1), scene: b.scene, el: eligible(cast?.person(b.id)) }))
        .sort((a, b) => a.d - b.d),
    signs: () => [...signs.keys()],
    target: (id: string) => {
      const w = peekWish(g, id)?.wish;
      return w ? targetOf(w) : null;
    },
  };
}
