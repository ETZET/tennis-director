// S7 陪他做他想做的事 + 叫人离岗（演出）。纯逻辑在 clubsite/game/s7-wishes.ts；说明在 docs/lab/2026-11-26-stier/wishes.md。
//
// 玩家看到的：
//   - 点一个人 → 人物卡（clubwalk/cast 的像素半屏卡）第一层多一行（cast.cardRow）：他为什么想做什么（"刚开张，想看红土场打球"）+ 一个按钮
//    「陪他去」（当面 / 先走过去）或「叫他过来」（见过面、5.5 米外：点他直接开卡，总监不跑；按下去总监举手，他喊"收摊！"、盖上布、走过来），
//     按钮上画代价：几件到好朋友、多久、吃的一共多少钱、岗位关门（声望 / 10 分钟）、岗位前在等几个人。
//   - 他排在总监身后（最多 3 个，wishes-follow.ts），头上一个暖黄的进度环（中间是他那件事的图标）；每个目的地一块引路牌。
//   - 到了地方他就近坐上长椅（挑头上没挡着的；池边、树下就躺下）。隔一会儿他回头看你（头上一颗心）：2 秒内点他 / 按动作键 = 一起鼓掌、
//     回应他，圈涨一截、冒心；错过不扣。总监站在他 2.5 米内就算陪着（圈涨得快一半）。吃喝的摊主递过来、他接过去，每份俱乐部付钱。
//   - 叫走在岗的人：位置空着，红白拦路架 +"暂停营业？"泡，摊上盖布；等着的人"人呢？"，等久了"算了…"真的转身走开一段（好感掉）；
//     收盘结算卡那一行画成声望，下面一行扑空的客人和少做的生意；第二天他念叨"昨天的客人都跑了…"。
//   - 点跟着的人 → 他的人物卡，那一行是"让他回去"。好感满的人以后见到总监会走过来挥手打招呼（一天一次）。
// 规矩：状态只在 clubsite/game；这里只读状态、调命令、画。随机只用本文件的种子流（只决定谁抱怨、说哪句），不用 Math.random。
import * as THREE from 'three';
import { CAST } from '../../clubsite/cast';
import type { CastPerson, SceneId } from '../../clubsite/cast/types';
import { SCENES } from '../../clubsite/cast/types';
import { headHeight } from '../../clubsite/castui/bind';
import { OPEN_MIN } from '../../clubsite/game';
import {
  actOf,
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
  markWish,
  meetPerson,
  party,
  peekWish,
  portion,
  postName,
  reasonOf,
  recognize,
  reloadParty,
  type S7State,
  taOf,
  type WishDef,
  type WishDone,
} from '../../clubsite/game/s7-wishes';
import { type KitRow, registerActionIcon } from '../../clubsite/hud';
import type { BaseCtx } from '../../clubsite/render/ctx';
import { box } from '../../clubsite/render/geo';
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
  tiredBye: '今天够了，我回去了',
  want: '正想要这个！',
  /** 路上的会员认出总监（陪过谁、做了什么） */
  recog: (who: string, act: string) => `你就是陪*${who}*${act}的？`,
  /** 圆环里的几格（按住才看见名字，≤ 4 字） */
  ringWith: '陪着',
  talk: '对话',
  ringCall: '叫过来',
  ringTreat: '请客',
  ringBack: '让他走',
  backLine: '那我先回了',
  backWork: '回去开门了',
  busyParty: '你带着人呢',
  thanks: '谢啦！',
  nextTime: '下次吧',
  fullLine: '以后常来找你！',
  greet: ['总监！', '今天也好呀', '嘿，总监！'],
  complain: ['人呢？', '关门了？', '等半天了…', '怎么没人？'],
  giveUp: ['算了…', '不等了', '下次吧'],
  grumble: '昨天的客人都跑了…',
  lostRow: (n: number) => `${n} 个客人扑空`,
  memo: (ta: string, w: WishDef) => `总监陪${ta}${w.text.replace(/^想/, '')}`,
  reopen: '回去开门',
  closeUp: '收摊！',
  /** 回头看你时动作键上的字 */
  momentLabel: (w: WishDef, ta: string) => (w.kind === 'see' && w.pose === 'clap' ? '一起鼓掌' : `回应${ta}`),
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
const MET_R = 6;
/** 远远叫来的人走过来多快（米/秒）：走的，离岗这一拍看得清 */
const CALL_V = 1.5;
/** 回头看你：窗口几秒、点了涨几成、隔多久一次 */
const MOMENT_SEC = 2.2;
const MOMENT_GAIN = 0.12;
/** 总监站在他多近算陪着、圈涨得快多少 */
const COMPANY_R = 2.5;
const COMPANY_K = 1.5;
/** 吃喝：在摊前站多久算一份（秒）；摊前多大一片算"在摊前" */
const PORTION_SEC = 7;
const STALL_R = 6;
/** 好朋友：多近会走过来打招呼 */
const GREET_R = 8;
/** 点远处的人：多远以内的人点得到（米） */
const PICK_R = 32;

interface Target {
  zone: Zone | null;
  to: [number, number] | null;
  blocked: '' | 'closed' | 'absent';
  /** 摊主 / 要认识的人（递东西、看着他） */
  obj?: THREE.Object3D | null;
}

export function presentWishes(host: GameHost): void {
  const { game: g, kit, play, cast, director } = host;
  if (!cast) return;
  registerWishIcons();
  reloadParty(g);
  const ui = createWishUi(host);

  const name = (id: string) => cast.nameOf(id);
  const P = (id: string) => cast.person(id) as CastPerson;
  const ta = (id: string) => {
    const p = cast.person(id);
    return p ? taOf(p) : '他';
  };
  /** 人当场说一句（白气泡，直接看得见；review-3 第二节第 6 条）；sec 不给 = 2.8 秒 */
  const say = (o: THREE.Object3D, text: string, mood?: string, sec?: number) =>
    host.say(o, text, mood, sec ? { sec } : undefined);
  /** 过一会儿再说下一句（同一个人新说一句会顶掉上一句：隔开 2.9 秒） */
  const later: { t: number; obj: THREE.Object3D; text: string; mood?: string }[] = [];
  const sayLater = (obj: THREE.Object3D, text: string, mood?: string, sec = 2.9) =>
    later.push({ t: sec, obj, text, mood });
  /** 老界面（?gamehud=old）：点人不出圆环，S7 还在人物卡那一行里 */
  const oldHud = host.params.get('gamehud') === 'old';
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
      if (f) say(f.obj, TXT.lost, 'sad');
    },
    onHome(id) {
      arrived(g, id);
      removeSign(id);
      cloths.get(id)?.removeFromParent();
      cloths.delete(id);
      kit.ring(`s7:${id}`, null);
    },
    onGreet(_id, obj) {
      say(obj, pick(TXT.greet), 'heart');
      hearts(obj, 3);
    },
  });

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
  type Bench = { x: number; z: number; yaw: number; root: THREE.Object3D };
  const benchCache = new Map<string, Bench[]>();
  function benches(): Bench[] {
    const out: Bench[] = [];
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
          (list as Bench[]).push({ x: p.x, z: p.z, yaw: e.y, root: v.root });
        });
        benchCache.set(id, list);
      }
      out.push(...list);
    }
    return out;
  }
  const inPerson = (o: THREE.Object3D) => {
    for (let q: THREE.Object3D | null = o; q; q = q.parent) if (q.userData.isPerson) return true;
    return false;
  };
  /** 座位头上有没有东西挡着（伞、棚）：从坐着的人头那么高往上照 4 米（俯视下挡着的人看不见） */
  const upRay = new THREE.Raycaster();
  const coverCache = new Map<string, boolean>();
  function covered(root: THREE.Object3D, x: number, z: number): boolean {
    const k = `${x.toFixed(2)},${z.toFixed(2)}`;
    const c = coverCache.get(k);
    if (c !== undefined) return c;
    upRay.set(new THREE.Vector3(x, 1.25, z), new THREE.Vector3(0, 1, 0));
    upRay.far = 4;
    const hit = upRay.intersectObject(root, true).some((h) => h.object.visible && !inPerson(h.object));
    coverCache.set(k, hit);
    return hit;
  }
  /** 离 (x, z) 最近、r 以内、范围里、没人坐、头上没挡着的长椅座位 */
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
        if (covered(b.root, sx, sz)) continue;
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

  // ── 人物卡的一行（cast.cardRow）：他为什么想做什么 + 陪他去 / 叫他过来（跟着的人：让他回去） ──
  /** 关人物卡（卡上没有关的接口：发一个 Esc，演员表那边按 Esc 关最上面的卡） */
  const closeCard = () => dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape' }));
  /** 岗位前在等的人（不算跟着的） */
  function waitingAt(x: number, z: number, self: string): { id: string; obj: THREE.Object3D; kind: string }[] {
    return (cast?.bound() ?? []).filter((b) => {
      if (b.id === self || follow.has(b.id) || b.kind === 'kid') return false;
      const p = objPos(b.obj);
      return Math.hypot(p.x - x, p.z - z) < 7;
    });
  }
  if (oldHud)
    cast.cardRow((id) => {
      const person = cast?.person(id);
      if (!eligible(person)) return null;
      // 跟着的人：做到哪了 + 让他回去
      if (party(g).includes(id)) {
        const v = peekWish(g, id);
        const w = v?.wish;
        return {
          icon: w?.icon ?? 's7.heart',
          text: w ? reasonOf(person, w, minute()) : TXT.full,
          buttons: [
            {
              id: 'back',
              icon: 'hand',
              label: TXT.back(name(id)),
              gives: isAway(g, id) ? [{ icon: 's7.closed', value: TXT.reopen }] : undefined,
              onTap: () => {
                dismiss(g, id, 'sent');
                closeCard();
              },
            },
          ],
        };
      }
      const v = hear(g, person);
      if (v.full) return { icon: 's7.heart', text: TXT.full };
      if (v.tired) return { icon: 's7.zzz', text: TXT.tired };
      const w = v.wish;
      if (!w) return null;
      const obj = cast?.objOf(id) ?? null;
      const near = !!obj && distTo(obj) <= NEAR_CARD;
      if (near) meetPerson(g, person);
      const met = near || !!s7().people[id]?.met;
      // 当面 → 陪他去；远远的、见过面 → 叫他过来（他离岗）；远远的、没见过 → 陪他去 = 先走过去，到了再带上
      const call = !near && met;
      const can = canInvite(g, person, !call);
      let text = reasonOf(person, w, minute());
      if (can.why === 'party') text += ` · ${TXT.partyFull}`;
      if (can.why === 'night') text += ` · ${TXT.night}`;
      if (!can.ok) return { icon: w.icon, text };
      // 按钮上只写总监现在付的（review-2 第 0 条）：吃的钱。离岗的后果（岗位关门、摊前的人扑空）由世界演：
      // 他喊"收摊！"、盖布，摊前的人张望、抱怨、走掉，第二天有人来找你
      const gives: { icon: string; value: number | string }[] = [];
      if (w.kind === 'eat' && w.cost) gives.push({ icon: 'coin', value: -w.cost * w.need });
      return {
        icon: w.icon,
        text,
        buttons: [
          {
            id: 'go',
            icon: call ? 'hand' : 's7.heart',
            label: call ? TXT.call(name(id)) : TXT.go(name(id)),
            gives,
            onTap: () => {
              const o = cast?.objOf(id) ?? obj;
              closeCard();
              if (!o) return;
              if (call || distTo(o) <= NEAR_CARD) take(person, o, !call);
              else walkOver(id, o);
            },
          },
        ],
      };
    });

  // ── 点他 = 圆环（review-3 S7）：对话 / 陪着（远处见过面的：叫过来）/ 请客 / 让他走（跟着的人才有）。
  //    他想做的事不写在卡上：圆环一出来，他头上冒一句（"想喝*冰柠檬水*"）；累了、没空也由他自己说。按钮不写好感、不写几件 ──
  const spoke = new Map<string, number>();
  /** 同一个人 4 秒内不重复说（圆环一会儿开一会儿关） */
  const speak = (id: string, obj: THREE.Object3D, text: string, mood?: string) => {
    const now = performance.now();
    if ((spoke.get(id) ?? 0) > now) return;
    spoke.set(id, now + 4000);
    say(obj, text, mood);
  };
  host.ringItem('s7:with', (who) => {
    const id = who.id;
    const person = id ? cast?.person(id) : undefined;
    if (!id || !eligible(person)) return null;
    if (party(g).includes(id))
      return {
        id: 's7:back',
        icon: 'hand',
        label: TXT.ringBack,
        priority: 10,
        pick: () => {
          const worker = isAway(g, id);
          dismiss(g, id, 'sent');
          say(who.obj, worker ? TXT.backWork : TXT.backLine, worker ? '!' : 'happy');
          return undefined;
        },
      };
    const v = hear(g, person);
    if (v.full) return null;
    if (v.tired) {
      speak(id, who.obj, TXT.tiredRow, 'tired');
      return null;
    }
    const w = v.wish;
    if (!w) return null;
    const near = distTo(who.obj) <= NEAR_CARD;
    if (near) meetPerson(g, person);
    const met = near || !!s7().people[id]?.met;
    // 当面 → 陪着；远远的、见过面 → 叫过来（他离岗）；远远的、没见过 → 陪着 = 先走过去，到了再带上
    const call = !near && met;
    const can = canInvite(g, person, !call);
    if (!can.ok) {
      if (can.why === 'night') speak(id, who.obj, TXT.night, 'zzz');
      else if (can.why === 'party') speak(id, who.obj, TXT.busyParty, '?');
      else speak(id, who.obj, markWish(w), w.icon);
      return null;
    }
    speak(id, who.obj, markWish(w), w.icon);
    return {
      id: 's7:with',
      icon: call ? 'hand' : 's7.heart',
      label: call ? TXT.ringCall : TXT.ringWith,
      priority: 10,
      pick: () => {
        const o = cast?.objOf(id) ?? who.obj;
        if (call || distTo(o) <= NEAR_CARD) take(person, o, !call);
        else walkOver(id, o);
        return undefined;
      },
    };
  });
  // 请客（用户还没拍板：S9 的"买一份"留在摊位，这里是演员表的通用请客，钱和好感照人物卡那个按钮算）
  host.ringItem('s7:treat', (who) => {
    const id = who.id;
    if (!id || !cast?.person(id)) return null;
    return {
      id: 's7:treat',
      icon: 'cup',
      label: TXT.ringTreat,
      priority: 0,
      pick: () => {
        treatNow(id, who.obj);
        return undefined;
      },
    };
  });
  /**
   * 跟着的人的圆环：他已经离开了场景（挪到总监身后），演员表认不出他，圆环里的几格自己给：
   * 对话（他说现在想做的那件）/ 让他走 / 请客
   */
  function followerRing(f: Follower) {
    const id = f.id;
    const w = peekWish(g, id)?.wish;
    host.ring(f.obj, [
      {
        id: 'talk',
        icon: 'talk',
        label: TXT.talk,
        pick: () => {
          say(f.obj, w ? markWish(w) : TXT.letsGo, w?.icon ?? 'happy');
          return 'keep';
        },
      },
      {
        id: 's7:back',
        icon: 'hand',
        label: TXT.ringBack,
        pick: () => {
          const worker = isAway(g, id);
          dismiss(g, id, 'sent');
          say(f.obj, worker ? TXT.backWork : TXT.backLine, worker ? '!' : 'happy');
          return undefined;
        },
      },
      {
        id: 's7:treat',
        icon: 'cup',
        label: TXT.ringTreat,
        pick: () => {
          const r = cast?.act(id, 'treat');
          if (r?.ok) {
            hearts(f.obj, 2);
            say(f.obj, r.line || TXT.thanks, 'heart');
          } else say(f.obj, TXT.nextTime, '?');
          return undefined;
        },
      },
    ]);
  }
  /** 请客：当面就请，远了先走过去 */
  let pendingTreat: { id: string; t: number } | null = null;
  function treatNow(id: string, obj: THREE.Object3D) {
    if (distTo(obj) > 2.8) {
      pendingTreat = { id, t: 0 };
      walkNear(obj);
      return;
    }
    const r = cast?.act(id, 'treat');
    if (!r) return;
    if (r.ok) {
      hearts(obj, 2);
      say(obj, r.line || TXT.thanks, 'heart');
    } else say(obj, TXT.nextTime, '?');
  }

  // ── 点屏幕 ──
  //   跟着的人：开他的人物卡（卡上一行"让他回去"）；正在"回头看你"的人：一起鼓掌 / 回应他；
  //   见过面、5.5 米外的人：直接开人物卡（总监不跑过去：等你决定叫不叫他）。点人优先挑有名字的、离总监近的
  host.tap.register({
    id: 's7:people',
    priority: 10,
    hit(x, y, W, H) {
      if (play.isBusy()) return null;
      for (const f of follow.list()) {
        if (f.mode !== 'join' && f.mode !== 'trail') continue;
        const at = objPos(f.obj);
        at.y += 1.2;
        const s = play.project(at, W, H);
        if (Math.hypot(s.x - x, s.y - y) <= 36) {
          const id = f.id;
          return () => {
            if (moment?.id === id) answerMoment();
            else followerRing(f);
          };
        }
      }
      const hits: { id: string; obj: THREE.Object3D; px: number; d: number; named: boolean }[] = [];
      for (const b of cast?.bound() ?? []) {
        const d = distTo(b.obj);
        if (d > PICK_R) continue;
        const at = objPos(b.obj);
        at.y += Math.max(0.9, headHeight(b.kind as Parameters<typeof headHeight>[0]) - 0.55);
        const s = play.project(at, W, H);
        const px = Math.hypot(s.x - x, s.y - y);
        if (px < 30) hits.push({ id: b.id, obj: b.obj, px, d, named: eligible(cast?.person(b.id)) });
      }
      // 30 px 以内有几个人：有名字的先，再按离总监近的
      hits.sort((a, b) => Number(b.named) - Number(a.named) || a.d - b.d);
      const best = hits[0];
      if (best && best.d > NEAR_CARD && best.named && s7().people[best.id]?.met) {
        const id = best.id;
        return () => {
          if (play.pathLeft()) play.walkTo(director.position.x, director.position.z);
          cast?.open(id);
        };
      }
      return null;
    },
  });

  /** 还没见过面、离得远：先走过去，走到跟前再带上他 */
  let pending: { id: string; obj: THREE.Object3D; t: number } | null = null;
  function walkOver(id: string, obj: THREE.Object3D) {
    pending = { id, obj, t: 0 };
    walkNear(obj);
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
    if (pendingTreat) {
      pendingTreat.t += dt;
      const o = cast?.objOf(pendingTreat.id) ?? null;
      if (!o || pendingTreat.t > 25 || (!play.pathLeft() && play.state().speed > 0.1)) pendingTreat = null;
      else if (distTo(o) <= 2.8) {
        const id = pendingTreat.id;
        pendingTreat = null;
        if (play.pathLeft()) play.walkTo(director.position.x, director.position.z);
        treatNow(id, o);
      }
    }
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

  // ── 盖在摊上的布（收摊）：从他站的地方往前找柜台面，找得到就盖一块条纹布 ──
  const cloths = new Map<string, THREE.Object3D>();
  const ray = new THREE.Raycaster();
  function coverStall(id: string, f: Follower, scene: string | null) {
    const ctx = director.userData.peopleCtx as BaseCtx | undefined;
    const root = scene ? host.region(scene)?.root : null;
    if (!ctx || !root || cloths.has(id)) return;
    for (const r of [0.55, 0.8, 0.35]) {
      const x = f.home.x + Math.sin(f.home.yaw) * r;
      const z = f.home.z + Math.cos(f.home.yaw) * r;
      ray.set(new THREE.Vector3(x, 2.6, z), new THREE.Vector3(0, -1, 0));
      ray.far = 2.3;
      const hit = ray.intersectObject(root, true).find((h) => h.point.y > 0.6 && h.point.y < 1.7 && h.object.visible);
      if (!hit) continue;
      const cloth = new THREE.Mesh(box(1.1, 0.05, 0.62, 0, 0, 0), ctx.mat('fabricStripe'));
      cloth.name = 's7:cloth';
      cloth.position.set(x, hit.point.y + 0.01, z);
      cloth.rotation.y = f.home.yaw;
      ctx.mats.prepare(cloth);
      host.scene.add(cloth);
      cloths.set(id, cloth);
      return;
    }
  }

  function take(person: CastPerson, obj: THREE.Object3D, near: boolean) {
    const scene = cast?.bound().find((b) => b.id === person.id)?.scene ?? null;
    if (!invite(g, person, near, scene)) return;
    if (play.pathLeft()) play.walkTo(director.position.x, director.position.z);
    const p = objPos(obj);
    const worker = isAway(g, person.id);
    if (!near) {
      // 总监举手叫他；他头上冒"！"，在岗的喊一声"收摊！"，盖上布，走过来（走的，不是跑）
      play.busy({ name: 's7-call', dur: 1.4, pose: 'call', face: [p.x, p.z] });
      kit.float(obj, '!', 'plain');
    }
    // 他想做的事刚才已经在头上说过（点他出圆环那一下）；这里只应一声
    say(obj, worker ? TXT.closeUp : near ? TXT.letsGo : TXT.coming, worker ? '!' : 'happy');
    const f = follow.take(person.id, obj, 'join', { speed: near ? undefined : CALL_V });
    if (f && worker) {
      placeSign(person.id, f);
      coverStall(person.id, f, scene);
    }
  }

  // ── 做成一件 ──
  function onDone(r: WishDone, obj: THREE.Object3D) {
    const got = cast?.nudge(r.who, r.favor, TXT.memo(ta(r.who), r.wish)) ?? r.favor;
    const top = obj.getWorldPosition(new THREE.Vector3());
    top.y += 3.1;
    kit.float(top, `+${got.toFixed(1)}`, 'favor', 's7.heart');
    follow.setSpot(r.who, null);
    // 圈满：他当场说一句"正想要这个"（不报好感、不盖章）；再过一会儿说下一件想做的，或者"今天够了"转身回去
    say(obj, TXT.want, 'heart');
    if (r.full) {
      hearts(obj, 7);
      follow.flash(r.who, 'call', 2);
      play.busy({ name: 's7-full', dur: 1.6, pose: 'call', face: [objPos(obj).x, objPos(obj).z] });
      sayLater(obj, TXT.fullLine, 'heart');
    } else {
      hearts(obj, 3);
      follow.flash(r.who, 'clap', 1.2);
      if (r.tired || !r.next) sayLater(obj, TXT.tiredBye, 'tired');
      else sayLater(obj, markWish(r.next), '?');
    }
  }

  // ── 陪着的小时刻：待着时隔一会儿他回头看你（头上一颗心），2 秒内点他 / 按动作键 = 一起鼓掌 / 回应他，圈涨一截 ──
  //   错过不扣，只是慢；总监站在他 2.5 米内就算陪着（圈涨得快一半）
  let moment: { id: string; t: number; w: WishDef } | null = null;
  let removeAct: (() => void) | null = null;
  const momentT = new Map<string, number>();
  function openMoment(f: Follower, w: WishDef) {
    moment = { id: f.id, t: MOMENT_SEC, w };
    const head = new THREE.Vector3();
    director.getWorldPosition(head);
    head.y += 1.5;
    f.obj.userData.lookAt?.(head);
    host.attention.mark('s7:moment', f.obj, 's7.heart', { tone: 'favor', priority: 20 });
    const line = pick(TXT.ambient[w.kind === 'meet' ? 'meet' : (w.place ?? '')] ?? TXT.ambient.golf);
    say(f.obj, line, 'heart', MOMENT_SEC);
    const label = TXT.momentLabel(w, ta(f.id));
    registerActionIcon(label, 's7.heart');
    const at = new THREE.Vector3();
    removeAct?.();
    removeAct = play.add({
      id: 's7:moment',
      at: () => {
        f.obj.getWorldPosition(at);
        at.y += 1.0;
        return at;
      },
      radius: 4,
      priority: 3,
      label,
      onUse: () => answerMoment(),
    });
  }
  function closeMoment() {
    if (!moment) return;
    const f = follow.get(moment.id);
    f?.obj.userData.lookAt?.(null);
    host.attention.mark('s7:moment', null);
    removeAct?.();
    removeAct = null;
    moment = null;
  }
  function answerMoment() {
    if (!moment) return;
    const { id, w } = moment;
    const f = follow.get(id);
    closeMoment();
    if (!f) return;
    const p = objPos(f.obj);
    const watch = w.kind === 'see' && w.pose === 'clap';
    play.busy({ name: 's7-with', dur: 1.3, pose: watch ? 'clap' : 'call', face: [p.x, p.z] });
    follow.flash(id, watch ? 'clap' : 'call', 1.3);
    hearts(f.obj, 2);
    const r = advance(g, id, w.need * MOMENT_GAIN, cast?.favor(id) ?? 5);
    if (r) onDone(r, f.obj);
  }

  // ── 每步 ──
  const acc = new Map<string, number>();
  const eatT = new Map<string, number>();
  const said = new Map<string, string>();
  const vendorFlash = new Map<string, { obj: THREE.Object3D; t: number }>();
  let scanT = 0;
  let greetT = 0;
  let complainT = 0;
  let castDay = cast.clock().day;
  g.on('core/dawn', () => {
    follow.releaseAll();
  });

  let recogT = 0;
  host.onStep((dt) => {
    for (let i = later.length - 1; i >= 0; i--) {
      const l = later[i];
      l.t -= dt;
      if (l.t > 0) continue;
      later.splice(i, 1);
      say(l.obj, l.text, l.mood);
    }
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
    const dirSpeed = play.state().speed;
    if (moment) {
      moment.t -= dt;
      const mf = follow.get(moment.id);
      if (moment.t <= 0 || !mf?.settled) closeMoment();
    }

    // 圈：跟着的人（或总监）在地方里就涨；总监站在旁边涨得快一半；回头看你时点他涨一截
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
          say(f.obj, t.blocked === 'closed' ? TXT.closed : TXT.absent(w.who ? ta(w.who) : '他'), '?');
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
            say(f.obj, TXT.closer, '?', 2);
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
      const fp = pos ?? [director.position.x, director.position.z];
      const company = Math.hypot(fp[0] - director.position.x, fp[1] - director.position.z) <= COMPANY_R;
      const rate = company ? COMPANY_K : 1;
      // 待着时隔一会儿回头看你（吃喝的不用：吃喝有自己的递和接）
      if (f.settled && w.kind !== 'eat') {
        const a = (momentT.get(id) ?? 5 + fx() * 4) - dt;
        if (a <= 0 && !moment) {
          momentT.set(id, 8 + fx() * 5);
          openMoment(f, w);
          if (w.kind === 'meet' && t.obj) t.obj.userData.lookAt?.(objPos(f.obj).clone().setY(1.5));
        } else momentT.set(id, Math.max(a, 0));
      }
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
    recogT -= dt;
    if (greetT <= 0) {
      greetT = 1;
      const visiting = follow.list().some((f) => f.mode === 'visit');
      for (const b of cast?.bound() ?? []) {
        if (follow.has(b.id) || distTo(b.obj) > GREET_R) continue;
        if (grumbleDue(g, b.id)) {
          say(b.obj, TXT.grumble, 'grr', 3.2);
          break;
        }
        if (visiting || play.isBusy() || !open()) continue;
        // 陪成过几件以后：路上的会员认出总监，说一句你帮过谁（一天最多两个，隔开半分钟）
        if (recogT <= 0 && distTo(b.obj) < 6 && eligible(cast?.person(b.id))) {
          const rc = recognize(g, b.id);
          if (rc) {
            recogT = 30;
            b.obj.userData.lookAt?.(director.position.clone().setY(1.6));
            say(b.obj, TXT.recog(name(rc.who), actOf(rc.wish)), 'wow', 3.2);
            break;
          }
        }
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
            say(b.obj, pick(TXT.giveUp), 'sad');
            if (eligible(p)) cast?.nudge(b.id, d, `${postName(P(id))}关门，白等了一趟`);
            walkAway(b.id, b.obj, f.home.x, f.home.z);
            continue;
          }
        }
        say(b.obj, pick(TXT.complain), '?');
      }
    }
  });

  /** 等不到人的客人转身走开一段（借跟着走那一套：挪他本人，走开、站一会儿、再走回去） */
  function walkAway(id: string, obj: THREE.Object3D, px: number, pz: number) {
    if (follow.has(id) || follow.list().filter((f) => f.mode === 'leave').length >= 2) return;
    const p = objPos(obj);
    const dx = p.x - px;
    const dz = p.z - pz;
    const l = Math.hypot(dx, dz) || 1;
    for (const a of [0, 0.6, -0.6, 1.2, -1.2]) {
      const c = Math.cos(a);
      const sn = Math.sin(a);
      const ux = (dx / l) * c - (dz / l) * sn;
      const uz = (dx / l) * sn + (dz / l) * c;
      const tx = p.x + ux * 7;
      const tz = p.z + uz * 7;
      if (play.nav.standAt(tx, tz) === null) continue;
      follow.take(id, obj, 'leave', { to: [tx, tz] });
      return;
    }
  }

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
      // 说发生了什么，不报声望和少赚多少（review-2 第 0 条）
      rows.push({ icon: 's7.closed', text: r.text });
      if (c.lost) rows.push({ icon: 's7.party', text: TXT.lostRow(c.lost) });
    }
    return origSheet({ ...sh, rows });
  };

  // ── 每帧：头上的进度环（暖黄，中间是他那件事的图标）、引路牌、心 ──
  host.onFrame((dt) => {
    const order = party(g);
    const seen = new Set<string>();
    const gl: { key: string; icon: string; to: [number, number] }[] = [];
    for (const id of order) {
      const f = follow.get(id);
      if (!f || (f.mode !== 'join' && f.mode !== 'trail')) continue;
      const v = peekWish(g, id);
      const w = v?.wish;
      seen.add(id);
      kit.ring(`s7:${id}`, w ? f.obj : null, v?.prog ?? 0, w?.icon, 'gold');
      if (!w || f.mode !== 'trail') continue;
      const t = targetOf(w);
      const pos = follow.pos(id);
      if (!t.to || (t.zone && pos && inZone(t.zone, pos[0], pos[1]))) continue;
      const gk = `${Math.round(t.to[0])},${Math.round(t.to[1])}`;
      if (!gl.some((x) => x.key === gk)) gl.push({ key: gk, icon: w.icon, to: t.to });
    }
    for (const f of follow.list()) if (!seen.has(f.id)) kit.ring(`s7:${f.id}`, null);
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
    moment: () => (moment ? { id: moment.id, t: moment.t } : null),
    answer: () => answerMoment(),
  };
}
