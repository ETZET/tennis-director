// 前台一班的"专门的一幕"（host.stage，INTEG-4）：每个站一幕，用手做。
//   看 = 他的正面全身像（‹ › 转着看：冒汗、空水瓶、背上的拍包、拖着的箱子、跟着的孩子 / 球友、衣服的颜色）
//   柜台 = 隔着柜台看他（总监的位置）：台面上的毛巾、水杯、寄存牌、手里拿着的场地牌 / 失物——按住拖到他身上 = 递过去
//   订场 = 预约电脑的屏（哪块场这个钟头有人）+ 场地牌挂板（点一块牌拿下来）
//   毛巾车 = 毛巾车正面（点一摞拿起来，放到台面上）
//   水站 = 饮水桶 + 一托盘空杯（按住龙头接满一杯杯）
//   寄存 = 行李寄存架正面 + 柜台边上的箱子（一件件拖进空格）
//   失物 = 失物招领箱（点一件拿起来）
// 都不写结论：屏上只有"有人 / 空着"，东西不写给谁；递错了他"……"。
import * as THREE from 'three';
import type { Cloth } from '../../clubsite/cast/types';
import type { CourtId, Give, Guest, LostItem } from '../../clubsite/game/front';
import type { StageScene, StageSpec } from '../../clubsite/stage/stage';
import { COL, FACE, ROUND, sk, TOP } from '../../clubvista/assets/stage-kit';
import type { AssetCtx } from '../../clubvista/ctx';
import type { GameHost } from '../../clubwalk/game/host';
import { boxIn } from '../clinic/props';
import { frontSet, SKY } from '../sets-front';
import { bagMesh, clothRamp, dressGuest } from './props';
import { bagItem, claimItem, courtTagItem, cupItem, lostItem, towelItem } from './stage-items';

export interface StageDeps {
  host: GameHost;
  ctx: AssetCtx;
  asset(id: string, v?: number): THREE.Object3D | null;
}

const BG = SKY;
const CSS = `
.fd-mon{position:absolute;left:50%;top:max(64px,calc(env(safe-area-inset-top) + 56px));transform:translateX(-50%);width:min(320px,calc(100vw - 40px));padding:12px 12px 22px;
  background:#efe6d4;border:4px solid #171230;box-shadow:inset 0 -6px 0 #d4c8b4,0 5px 0 rgba(23,18,48,.5);pointer-events:none}
.fd-mon canvas{display:block;width:100%;image-rendering:pixelated;background:#1e3a4a;box-shadow:0 0 0 3px #8a8098}
.fd-mon::after{content:"";position:absolute;right:16px;bottom:7px;width:8px;height:8px;background:#6ad48a;box-shadow:-14px 0 0 #b8ae9c,-26px 0 0 #b8ae9c}
.fd-mon::before{content:"";position:absolute;left:50%;bottom:-16px;width:54px;height:12px;margin-left:-27px;background:#d4c8b4;border:4px solid #171230;border-top:0}
.fd-hold{position:absolute;left:50%;bottom:max(96px,calc(env(safe-area-inset-bottom) + 88px));width:96px;height:96px;margin-left:-48px;border-radius:48px;border:0;padding:0;
  background:#3a9ad8;box-shadow:0 0 0 6px #fff6e6,0 0 0 9px #171230,0 7px 0 rgba(23,18,48,.5);color:#fff6e6;font:700 40px/1 system-ui;touch-action:none;cursor:pointer}
.fd-hold.down{transform:translateY(3px);background:#6ac0f0}
`;
let cssDone = false;
function css() {
  if (cssDone) return;
  cssDone = true;
  const st = document.createElement('style');
  st.textContent = CSS;
  document.head.appendChild(st);
}
const el = (cls: string, parent: HTMLElement, tag = 'div') => {
  const e = document.createElement(tag);
  e.className = cls;
  parent.appendChild(e);
  return e;
};
/** 一件东西轻轻浮起再落下（拿起来的样子）；k 0..1 */
const lift = (o: THREE.Object3D, y0: number, k: number) => {
  o.position.y = y0 + Math.sin(Math.min(1, k) * Math.PI * 0.5) * 0.25;
};

/**
 * 能拿的东西：包一层（外层给拖 / 点，里层轻轻上下浮 1 厘米），底下垫一块浅色的亮斑（"这个能拿起来"）。
 * 递出去以后（不在这一幕的 root 下了）亮斑收掉、不再浮。返回外层。
 */
function liftable(ctx: AssetCtx, inner: THREE.Object3D, r: number, s: StageScene, phase = 0) {
  const outer = new THREE.Group();
  outer.add(inner);
  const k = sk(ctx);
  k.geo(
    k.m('clothWhite', [0xfffaf0, 0xfff4dc, 0xd8d0c8], { ...TOP, lightUp: 1, bands: [-2, -1.5], edge: 0 }),
    new THREE.CircleGeometry(r, 18).rotateX(-Math.PI / 2).translate(0, 0.004, 0),
  );
  const pad = k.done('lift-pad');
  pad.traverse((m) => {
    m.castShadow = false;
  });
  outer.add(pad);
  const y0 = inner.position.y;
  const bob = (t: number) => {
    const live = outer.parent === s.root;
    pad.visible = live;
    inner.position.y = live ? y0 + 0.012 + Math.sin(t * 2.6 + phase) * 0.006 : y0;
  };
  ((s.root.userData.bobs ??= []) as ((t: number) => void)[]).push(bob);
  return outer;
}
/** 每帧：能拿的东西浮一浮（frame 里调） */
function bobAll(s: StageScene, dt: number) {
  const t = ((s.root.userData.bobT as number | undefined) ?? 0) + dt;
  s.root.userData.bobT = t;
  for (const f of (s.root.userData.bobs ?? []) as ((t: number) => void)[]) f(t);
}

/** 一个客人（他自己 + 身上的样子）+ 旁边跟着的（孩子 / 球友 / 箱子） */
function guestGroup(d: StageDeps, x: Guest): { group: THREE.Group; fig: THREE.Object3D } {
  const group = new THREE.Group();
  const fig = d.host.makePerson(x.who);
  fig.name = 'stage-person';
  dressGuest(d.ctx, fig, x);
  fig.userData.pose?.('idle', 0.3);
  fig.userData.stageAnim = false;
  group.add(fig);
  if (x.need === 'book') {
    const pal = d.host.makePerson(null, x.kid ? 'kid' : 'adult');
    pal.name = 'stage-pal';
    pal.position.set(0.62, 0, -0.3);
    pal.rotation.y = -0.25;
    pal.userData.setProp?.(x.kid ? null : 'racket');
    pal.userData.pose?.('idle', 0.6);
    pal.userData.stageAnim = false;
    group.add(pal);
  }
  if (x.need === 'bag') {
    const b = bagMesh(d.ctx, !!x.big, x.n);
    b.name = 'stage-bag';
    b.position.set(-0.5, 0, 0.1);
    b.rotation.y = 0.3;
    group.add(b);
  }
  return { group, fig };
}

// ── 看：正面全身像 ────────────────────────────────────────────────────────────────

export function portraitStage(d: StageDeps, o: { guest: Guest; name: string; line?: string | null }): StageSpec {
  return {
    f: 'front',
    title: o.name,
    arrows: true,
    spinDrag: true,
    bg: BG,
    view: { target: [0.05, 0.9, 0], meters: 2.5, pitch: 0.16 },
    build(s) {
      s.root.add(frontSet(d, 'out', 0.16));
      const { group } = guestGroup(d, o.guest);
      s.spin.add(group);
      if (o.line) s.line(o.name, o.line);
      return () => group.removeFromParent();
    },
  };
}

// ── 柜台：隔着柜台递东西 ──────────────────────────────────────────────────────────

export interface CounterItem {
  item: Give;
  /** 场地牌 = 哪一块；失物 = 哪一件 */
  arg?: string | number;
  lost?: { kind: LostItem['kind']; color: Cloth };
}

export function counterStage(
  d: StageDeps,
  o: {
    guest: Guest;
    name: string;
    towels: number;
    cups: number;
    /** 手里拿着的（场地牌、失物） */
    hand: CounterItem | null;
    /** 递过去：'ok' 他拿着走、'wrong' 他不要、'' 递不了 */
    give(it: CounterItem): { r: 'ok' | 'wrong' | ''; line: string };
  },
): StageSpec {
  return {
    f: 'front',
    title: o.name,
    bg: BG,
    view: { target: [0, 1.22, 0.1], meters: 1.8, pitch: 0.5 },
    build(s) {
      // 背后：从柜台里往外看（凉棚沿、露台、草坪、球场）；柜台是近景版（clubvista/assets/stage-counter）
      s.root.add(frontSet(d, 'out', 0.5));
      const { group, fig } = guestGroup(d, o.guest);
      group.position.z = -0.75;
      s.root.add(group);
      const counter = d.asset('stage-counter');
      if (counter) s.root.add(counter);
      const book = d.asset('desk-signbook');
      if (book) {
        book.scale.setScalar(1.6);
        // 签到本挪到右头（一半出画）：手里拿着的那一样放在它前面，不被盖住
        book.position.set(1.12, 1.05, 0.42);
        book.rotation.y = -0.2;
        s.root.add(book);
      }
      const Y = 1.05;
      // 台面上的东西：毛巾一叠、水杯托盘、寄存牌、手里那一样；能拖的那一件浮一浮、底下垫一块亮斑
      const items: { obj: THREE.Object3D; it: CounterItem; x: number }[] = [];
      const put = (inner: THREE.Object3D, it: CounterItem, x: number, z = 0.3, sc = 1.6, r = 0.12) => {
        const obj = liftable(d.ctx, inner, r / sc, s, items.length * 1.3);
        obj.scale.setScalar(sc);
        obj.position.set(x, Y, z);
        obj.name = `stage-${it.item}`;
        s.root.add(obj);
        items.push({ obj, it, x });
        return obj;
      };
      // 毛巾：一叠里最上面那条能拖
      const TH = 0.08 * 1.6;
      const stack = new THREE.Group();
      for (let i = 0; i < Math.max(0, o.towels - 1); i++) {
        const t = towelItem(d.ctx);
        t.scale.setScalar(1.6);
        t.position.set(-0.7 + (i % 2) * 0.012, Y + i * TH, 0.3);
        stack.add(t);
      }
      s.root.add(stack);
      if (o.towels > 0) {
        const t = put(towelItem(d.ctx), { item: 'towel' }, -0.7);
        t.position.y = Y + (o.towels - 1) * TH;
      }
      // 水杯：木托盘（一圈矮边）上几杯，最前面那杯能拖
      {
        const k = sk(d.ctx);
        const wood = k.m('wood', COL.teak, TOP);
        const rim = k.m('wood', [0xc08a60, 0x9a6a4a, 0x52384e], FACE);
        k.box(wood, 0.5, 0.02, 0.32, 0, 0, 0);
        for (const z of [-0.155, 0.155]) k.box(rim, 0.5, 0.035, 0.012, 0, 0.0, z);
        for (const x of [-0.245, 0.245]) k.box(rim, 0.012, 0.035, 0.32, x, 0.0, 0);
        const tray = k.done('tray');
        tray.position.set(-0.3, Y, 0.28);
        s.root.add(tray);
      }
      for (let i = 1; i < o.cups; i++) {
        const c = cupItem(d.ctx);
        c.scale.setScalar(1.6);
        c.position.set(-0.3 + i * 0.12 - 0.06, Y + 0.02, 0.2);
        s.root.add(c);
      }
      if (o.cups > 0) put(cupItem(d.ctx), { item: 'cup' }, -0.27, 0.38).position.y = Y + 0.02;
      // 寄存牌：一块（拖走了再来一块），平放在台面上（挂孔那头朝后）
      {
        const c = claimItem(d.ctx, 7);
        c.rotation.x = -Math.PI / 2 + 0.25;
        c.position.set(0, 0.02, -0.12);
        put(c, { item: 'claim' }, 0.22, 0.38, 1.8);
      }
      // 手里拿着的（场地牌 / 失物）放在台面右边
      if (o.hand) {
        const h = o.hand;
        let inner: THREE.Object3D;
        if (h.item === 'court') {
          // 场地牌立着、往后靠一点（挂孔在上，牌面朝镜头，号一眼看得见）
          inner = courtTagItem(d.ctx, String(h.arg ?? '1'));
          inner.rotation.x = -0.35;
          inner.position.set(0, 0.41, -0.12);
        } else if (h.item === 'lost' && h.lost) inner = lostItem(d.ctx, h.lost.kind, clothRamp(h.lost.color));
        else if (h.item === 'towel') inner = towelItem(d.ctx);
        else if (h.item === 'cup') inner = cupItem(d.ctx);
        else inner = claimItem(d.ctx);
        put(inner, h, 0.55, 0.42, h.item === 'court' ? 1.3 : 1.6, 0.16);
      }
      let gone = false;
      for (const x of items) {
        const home = x.obj.position.clone();
        s.drag(x.obj, {
          onto: [fig],
          drop: (_px, _py, over) => {
            if (gone || !over) return;
            const res = o.give(x.it);
            if (res.r === 'ok') {
              gone = true;
              // 东西到他手里（左手）
              const hand = fig.getObjectByName('armL.hand') ?? fig;
              x.obj.removeFromParent();
              x.obj.scale.setScalar(1);
              x.obj.position.set(0, -0.08, 0.08);
              hand.add(x.obj);
              s.line(o.name, res.line);
              setTimeout(() => s.close(true, x.it.item), 1300);
            } else if (res.r === 'wrong') {
              x.obj.position.copy(home);
              s.line(o.name, res.line);
            }
          },
        });
      }
      return () => group.removeFromParent();
    },
    frame(dt, s) {
      bobAll(s, dt);
    },
  };
}

// ── 订场：预约电脑的屏 + 场地牌挂板 ───────────────────────────────────────────────

export function bookStage(
  d: StageDeps,
  o: { hour: number; rows: Record<CourtId, boolean>[]; take(court: CourtId): void },
): StageSpec {
  css();
  return {
    f: 'front',
    title: '订场',
    bg: BG,
    view: { target: [0, 1.0, 0], meters: 1.7, pitch: 0.1 },
    build(s) {
      s.root.add(frontSet(d, 'row', 0.1));
      const board = d.asset('stage-pegboard') ?? d.asset('desk-pegboard');
      if (!board) return undefined;
      s.root.add(board);
      // 屏：三行（这个钟头和后两个）× 五列（1–4 号场、儿童场）；有人 = 珊瑚红，空着 = 薄荷绿；这个钟头一行描黄边
      const mon = el('fd-mon', s.el);
      const cv = document.createElement('canvas');
      const W = 150;
      const H = 84;
      cv.width = W;
      cv.height = H;
      mon.appendChild(cv);
      const g = cv.getContext('2d');
      if (g) {
        g.fillStyle = '#1e3a4a';
        g.fillRect(0, 0, W, H);
        g.fillStyle = '#2c6c8c';
        g.fillRect(0, 0, W, 14);
        g.font = '10px "TD Pixel 12", monospace';
        g.textBaseline = 'middle';
        const cols: CourtId[] = ['1', '2', '3', '4', 'K'];
        cols.forEach((c, i) => {
          g.fillStyle = '#fff6e6';
          g.fillText(c === 'K' ? '儿' : c, 36 + i * 22 + 7, 7);
        });
        o.rows.forEach((row, r) => {
          const y = 18 + r * 22;
          g.fillStyle = r === 0 ? '#ffd860' : '#8ab0c0';
          g.fillText(`${o.hour + r}:00`, 3, y + 9);
          cols.forEach((c, i) => {
            g.fillStyle = row[c] ? '#ff7a68' : '#8ce8a8';
            g.fillRect(36 + i * 22, y + 1, 18, 16);
          });
          if (r === 0) {
            g.strokeStyle = '#ffd860';
            g.lineWidth = 2;
            g.strokeRect(33, y - 1, 22 * 5 + 2, 20);
          }
        });
      }
      const tags = (board.userData.tags ?? {}) as Record<string, THREE.Object3D>;
      let taken = false;
      // 牌子在钩上轻轻晃（能拿下来）
      const sway = Object.values(tags);
      s.root.userData.sway = (t: number) => {
        sway.forEach((g, i) => {
          if (!s.root.userData.gone) g.rotation.z = Math.sin(t * 2.2 + i * 1.3) * 0.05;
        });
      };
      for (const [id, t] of Object.entries(tags)) {
        s.tap(t, () => {
          if (taken) return;
          taken = true;
          const y0 = t.position.y;
          let k = 0;
          s.root.userData.tick = (dt: number) => {
            k += dt * 2.4;
            lift(t, y0, k);
            if (k >= 1 && !s.root.userData.gone) {
              s.root.userData.gone = true;
              o.take(id as CourtId);
              setTimeout(() => s.close(true, id), 250);
            }
          };
        });
      }
      return undefined;
    },
    frame(dt, s) {
      s.root.userData.swT = ((s.root.userData.swT as number | undefined) ?? 0) + dt;
      (s.root.userData.sway as ((t: number) => void) | undefined)?.(s.root.userData.swT as number);
      (s.root.userData.tick as ((dt: number) => void) | undefined)?.(dt);
    },
  };
}

// ── 毛巾车：点一摞拿起来 ──────────────────────────────────────────────────────────

export function towelStage(d: StageDeps, o: { n: number; take(): void }): StageSpec {
  return {
    f: 'front',
    title: '毛巾车',
    bg: BG,
    view: { target: [0, 0.62, 0.1], meters: 1.55, pitch: 0.3 },
    build(s) {
      s.root.add(frontSet(d, 'shade', 0.3));
      const cart = d.asset('stage-towel-cart') ?? d.asset('towel-cart');
      let top = 0.9;
      let at = new THREE.Vector3(0, top + 0.01, 0.05);
      if (cart) {
        s.root.add(cart);
        top = (cart.userData.top as number | undefined) ?? boxIn(cart, s.root).max.y;
        at = (cart.userData.stackAt as THREE.Vector3 | undefined)?.clone() ?? new THREE.Vector3(0, top + 0.01, 0.05);
      }
      // 车上叠好的一摞（这一摞 = 一次拿的条数），能拿：浮一浮、底下一块亮斑
      const pile = new THREE.Group();
      for (let i = 0; i < o.n; i++) {
        const t = towelItem(d.ctx);
        t.scale.setScalar(1.3);
        t.position.set((i % 2) * 0.01, i * 0.104, 0);
        pile.add(t);
      }
      const stack = liftable(d.ctx, pile, 0.24, s);
      stack.name = 'stack';
      stack.position.copy(at);
      s.root.add(stack);
      let taken = false;
      const grab = () => {
        if (taken) return;
        taken = true;
        const y0 = stack.position.y;
        let k = 0;
        s.root.userData.tick = (dt: number) => {
          k += dt * 2.4;
          lift(stack, y0, k);
          stack.position.z = at.z + Math.min(1, k) * 0.4;
          if (k >= 1 && !s.root.userData.gone) {
            s.root.userData.gone = true;
            o.take();
            setTimeout(() => s.close(true), 250);
          }
        };
      };
      s.tap(stack, grab);
      if (cart) s.tap(cart, grab);
      return undefined;
    },
    frame(dt, s) {
      bobAll(s, dt);
      (s.root.userData.tick as ((dt: number) => void) | undefined)?.(dt);
    },
  };
}

// ── 水站：按住龙头接满一托盘 ──────────────────────────────────────────────────────

export function waterStage(d: StageDeps, o: { n: number; fill(): void }): StageSpec {
  css();
  return {
    f: 'front',
    title: '水站',
    bg: BG,
    view: { target: [0, 0.95, 0.2], meters: 1.6, pitch: 0.3 },
    build(s) {
      s.root.add(frontSet(d, 'row', 0.3));
      const st = d.asset('stage-water') ?? d.asset('water-station');
      let ledge = 0.9;
      let front = 0.3;
      if (st) {
        s.root.add(st);
        if (typeof st.userData.ledge === 'number') {
          ledge = st.userData.ledge as number;
          front = (st.userData.front as number) + 0.02;
        } else {
          const bb = boxIn(st, s.root);
          ledge = bb.max.y > 1.3 ? 0.92 : bb.max.y;
          front = bb.max.z + 0.12;
        }
      }
      // 一只小木托盘（一圈矮边）+ 一排空杯，摆在龙头底下的接水盘上
      {
        const k = sk(d.ctx);
        const wood = k.m('wood', COL.teak, TOP);
        const rim = k.m('wood', [0xc08a60, 0x9a6a4a, 0x52384e], FACE);
        k.box(wood, 0.6, 0.02, 0.22, 0, 0, 0);
        for (const z of [-0.105, 0.105]) k.box(rim, 0.6, 0.035, 0.012, 0, 0, z);
        for (const x of [-0.295, 0.295]) k.box(rim, 0.012, 0.035, 0.22, x, 0, 0);
        const tray = k.done('tray');
        tray.position.set(0, ledge, front);
        s.root.add(tray);
      }
      const cups: THREE.Object3D[] = [];
      const levels: THREE.Object3D[] = [];
      const wm = sk(d.ctx).m('clothTeal', COL.water, { ...ROUND, lightUp: 0.8 });
      for (let i = 0; i < o.n; i++) {
        const c = cupItem(d.ctx, false);
        c.scale.setScalar(1.8);
        c.position.set(-0.19 + i * 0.19, ledge + 0.02, front);
        s.root.add(c);
        cups.push(c);
        // 杯里的水（青色，从杯底往上长）
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.074, 0.058, 1, 12), wm);
        d.ctx.mats.prepare(w);
        w.scale.y = 0.001;
        w.position.set(c.position.x, ledge + 0.03, front);
        s.root.add(w);
        levels.push(w);
      }
      const btn = el('fd-hold', s.el, 'button') as HTMLButtonElement;
      btn.type = 'button';
      btn.textContent = '▼';
      btn.setAttribute('aria-label', 'tap');
      let held = false;
      btn.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        held = true;
        btn.classList.add('down');
        try {
          btn.setPointerCapture(e.pointerId);
        } catch {}
      });
      const rel = (e: PointerEvent) => {
        e.stopPropagation();
        held = false;
        btn.classList.remove('down');
      };
      btn.addEventListener('pointerup', rel);
      btn.addEventListener('pointercancel', rel);
      let i = 0;
      let k = 0;
      let done = false;
      s.root.userData.water = { cup: () => i, k: () => k };
      s.root.userData.tick = (dt: number) => {
        if (done || !held || i >= levels.length) return;
        k += dt / 0.7;
        const h = Math.min(1, k) * 0.2;
        levels[i].scale.y = Math.max(0.001, h);
        levels[i].position.y = ledge + 0.03 + h / 2;
        if (k >= 1) {
          k = 0;
          i += 1;
          if (i >= levels.length) {
            done = true;
            o.fill();
            s.line(null, '接满了');
            setTimeout(() => s.close(true), 500);
          }
        }
      };
      return undefined;
    },
    frame(dt, s) {
      (s.root.userData.tick as ((dt: number) => void) | undefined)?.(dt);
    },
  };
}

// ── 寄存：把柜台边上的箱子一件件拖进空格 ──────────────────────────────────────────

export function rackStage(
  d: StageDeps,
  o: { loose: { big: boolean; n: number }[]; stored: number; store(): boolean; empty: string },
): StageSpec {
  return {
    f: 'front',
    title: '寄存',
    bg: BG,
    view: { target: [0, 0.85, 0.4], meters: 2.3, pitch: 0.2 },
    build(s) {
      s.root.add(frontSet(d, 'row', 0.2));
      const rack = d.asset('stage-rack') ?? d.asset('desk-luggage-rack');
      if (!rack) return undefined;
      s.root.add(rack);
      let stored = o.stored;
      (rack.userData.setStored as ((n: number) => void) | undefined)?.(stored);
      if (!o.loose.length) s.line(null, o.empty);
      let left = o.loose.length;
      o.loose.forEach((b, i) => {
        const bag = bagItem(d.ctx, b.big, b.n);
        bag.rotation.y = 0.15 - i * 0.15;
        const m = liftable(d.ctx, bag, 0.32, s, i * 1.7);
        m.name = `loose-${i}`;
        m.scale.setScalar(1.15);
        m.position.set((i - (o.loose.length - 1) / 2) * 0.7, 0, 0.95);
        s.root.add(m);
        s.drag(m, {
          onto: [rack],
          drop: (_x, _y, over) => {
            if (!over) return;
            if (!o.store()) return;
            m.removeFromParent();
            stored += 1;
            (rack.userData.setStored as ((n: number) => void) | undefined)?.(stored);
            left -= 1;
            if (left <= 0) setTimeout(() => s.close(true), 600);
          },
        });
      });
      return undefined;
    },
    frame(dt, s) {
      bobAll(s, dt);
    },
  };
}

// ── 失物：箱子里的东西摊开，点一件拿起来 ─────────────────────────────────────────

export function lostStage(d: StageDeps, o: { items: readonly LostItem[]; take(id: number): void }): StageSpec {
  return {
    f: 'front',
    title: '失物招领',
    bg: BG,
    view: { target: [0, 0.48, 0.12], meters: 1.65, pitch: 0.55 },
    build(s) {
      s.root.add(frontSet(d, 'row', 0.55));
      const box = d.asset('stage-lostbox') ?? d.asset('desk-lostbox');
      if (box) {
        (box.userData.setItems as ((l: unknown[]) => void) | undefined)?.([]);
        box.position.z = -0.35;
        s.root.add(box);
      }
      // 摊在箱子前面草地上的一块格子布（奶白底、两道会所蓝的边、四角压着）：一样一样（帽子、拍套、护腕，几种颜色）
      {
        const k = sk(d.ctx);
        const cloth = k.m('clothWhite', [0xf4e2bc, 0xcab098, 0x80688a], { ...TOP, edge: 0.1 });
        const band = k.m('clothBlue', [0x6a8ad8, 0x4a68b8, 0x2a3a78], { ...TOP, edge: 0 });
        k.box(cloth, 1.5, 0.012, 0.62, 0, 0, 0);
        for (const z of [-0.26, 0.26]) k.box(band, 1.5, 0.014, 0.035, 0, 0, z);
        for (const x of [-0.68, 0.68]) k.box(band, 0.035, 0.014, 0.62, x, 0, 0);
        for (let i = 1; i < 6; i++)
          k.box(
            k.m('clothWhite', [0xe8d4ac, 0xc0a890, 0x7a6684], { ...TOP, edge: 0 }),
            0.012,
            0.013,
            0.5,
            -0.75 + i * 0.25,
            0,
            0,
          );
        const c = k.done('cloth');
        c.position.set(0, 0.005, 0.4);
        s.root.add(c);
      }
      let taken = false;
      o.items.forEach((it, i) => {
        const inner = lostItem(d.ctx, it.kind, clothRamp(it.color));
        if (it.kind === 'cover') inner.rotation.y = 0.4;
        const m = liftable(d.ctx, inner, 0.15, s, i * 1.1);
        m.name = `lost-${it.id}`;
        const n = o.items.length;
        m.position.set(-0.55 + (i * 1.1) / Math.max(1, n - 1), 0.02, 0.4 + (i % 2 ? 0.08 : -0.08));
        m.scale.setScalar(1.5);
        s.root.add(m);
        s.tap(m, () => {
          if (taken) return;
          taken = true;
          const y0 = m.position.y;
          let k = 0;
          s.root.userData.tick = (dt: number) => {
            k += dt * 2.4;
            lift(m, y0, k);
            if (k >= 1 && !s.root.userData.gone) {
              s.root.userData.gone = true;
              o.take(it.id);
              setTimeout(() => s.close(true, it.id), 250);
            }
          };
        });
      });
      return undefined;
    },
    frame(dt, s) {
      bobAll(s, dt);
      (s.root.userData.tick as ((dt: number) => void) | undefined)?.(dt);
    },
  };
}

export type { StageScene };
