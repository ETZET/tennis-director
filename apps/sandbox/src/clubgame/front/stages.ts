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
import { FACE, kit, TOP } from '../../clubvista/assets/clinic-kit';
import type { AssetCtx } from '../../clubvista/ctx';
import type { GameHost } from '../../clubwalk/game/host';
import { backdrop, boxIn } from '../clinic/props';
import { bagMesh, C, clothRamp, cupMesh, dressGuest, giveMesh, lostMesh, towelMesh } from './props';

export interface StageDeps {
  host: GameHost;
  ctx: AssetCtx;
  asset(id: string, v?: number): THREE.Object3D | null;
}

const BG = 0x3a4a78;
/** 一个材质（同 clinic-kit 的 m：按 ramp 手挑三档） */
const mat = (
  d: StageDeps,
  key: Parameters<ReturnType<typeof kit>['m']>[0],
  ramp: [number, number, number],
  extra?: object,
) => kit(d.ctx).m(key, ramp, extra);

const CSS = `
.fd-mon{position:absolute;left:50%;top:max(64px,calc(env(safe-area-inset-top) + 56px));transform:translateX(-50%);width:min(320px,calc(100vw - 40px));padding:10px;
  background:#e8e0d0;border:4px solid #171230;box-shadow:0 5px 0 rgba(23,18,48,.5);pointer-events:none}
.fd-mon canvas{display:block;width:100%;image-rendering:pixelated;background:#1e3a4a}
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
/** 一幕的布景：前台台地的石板地 + 后面一片天蓝（露天） */
const yard = (d: StageDeps, w = 2.4, back = -0.9) => backdrop(d.ctx, { floor: C.flag, wall: C.wall, w, h: 3.2, back });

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
      s.root.add(yard(d));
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
      s.root.add(yard(d, 2.4, -1.4));
      const { group, fig } = guestGroup(d, o.guest);
      group.position.z = -0.75;
      s.root.add(group);
      // 柜台（总监这一侧）：浅石台面，台面下面是木头的里侧：一层隔板，放着一叠表格、一卷寄存牌的绳、一只铃
      const k = kit(d.ctx);
      const T = k.T;
      const u = (m: number) => m / T;
      const stone = k.m('clothWhite', C.top, TOP);
      const woodIn = k.m('wood', [0xc08a60, 0x9a6a4a, 0x52384e], FACE);
      const woodDk = k.m('wood', [0x8a5a48, 0x6a4440, 0x3a2638], FACE);
      const paper = k.m('clothWhite', C.white, TOP);
      const brass = k.m('brass', [0xffe08a, 0xd8a24e, 0x6e4a5a], { ...FACE, convex: 0.3 });
      k.box(stone, u(2.6), u(0.08), u(0.7), 0, u(0.97), u(0.25));
      k.box(woodDk, u(2.5), u(0.97), u(0.5), 0, 0, u(0.2));
      k.box(woodIn, u(2.5), u(0.06), u(0.12), 0, u(0.5), u(0.5));
      k.box(woodIn, u(2.5), u(0.05), u(0.12), 0, u(0.9), u(0.5));
      for (const x of [-1.24, -0.4, 0.4, 1.24]) k.box(woodIn, u(0.06), u(0.97), u(0.12), u(x), 0, u(0.5));
      // 隔板上：一叠空白表格、一卷绳
      k.box(paper, u(0.3), u(0.12), u(0.2), u(-0.8), u(0.56), u(0.45));
      k.box(paper, u(0.28), u(0.03), u(0.22), u(-0.8), u(0.68), u(0.45));
      k.cyl(
        k.m('clothRed', [0xff6a5a, 0xd8404e, 0x7a2a50], { ...FACE, convex: 0.3 }),
        u(0.09),
        u(0.1),
        u(0.0),
        u(0.56),
        u(0.45),
        8,
      );
      // 台面右后角一只服务铃
      k.cyl(brass, u(0.07), u(0.06), u(1.05), u(1.05), u(0.05), 8);
      k.cyl(brass, u(0.02), u(0.04), u(1.05), u(1.11), u(0.05), 6);
      const counter = k.done('counter');
      s.root.add(counter);
      const book = d.asset('desk-signbook');
      if (book) {
        book.scale.setScalar(1.6);
        book.position.set(0.95, 1.05, 0.42);
        book.rotation.y = -0.2;
        s.root.add(book);
      }
      const Y = 1.05;
      // 台面上的东西：毛巾一叠、水杯托盘、寄存牌一串、手里那一样
      const items: { obj: THREE.Object3D; it: CounterItem; x: number }[] = [];
      const put = (obj: THREE.Object3D, it: CounterItem, x: number, z = 0.3, sc = 2.1) => {
        obj.scale.setScalar(sc);
        obj.position.set(x, Y, z);
        obj.name = `stage-${it.item}`;
        s.root.add(obj);
        items.push({ obj, it, x });
        return obj;
      };
      // 毛巾：一叠里最上面那条能拖
      const stack = new THREE.Group();
      for (let i = 0; i < Math.max(0, o.towels - 1); i++) {
        const t = towelMesh(d.ctx);
        t.scale.setScalar(2.1);
        t.position.set(-0.7, Y + i * 0.2, 0.3);
        stack.add(t);
      }
      s.root.add(stack);
      if (o.towels > 0) {
        const t = put(towelMesh(d.ctx), { item: 'towel' }, -0.7);
        t.position.y = Y + (o.towels - 1) * 0.2;
      }
      // 水杯：托盘上几杯，最前面那杯能拖
      const tray = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.03, 0.32), mat(d, 'wood', C.wood, TOP));
      d.ctx.mats.prepare(tray);
      tray.position.set(-0.3, Y + 0.015, 0.28);
      s.root.add(tray);
      for (let i = 1; i < o.cups; i++) {
        const c = cupMesh(d.ctx);
        c.scale.setScalar(2.1);
        c.position.set(-0.3 + i * 0.15, Y + 0.03, 0.22);
        s.root.add(c);
      }
      if (o.cups > 0) put(cupMesh(d.ctx), { item: 'cup' }, -0.24, 0.38).position.y = Y + 0.03;
      // 寄存牌：一块（拖走了再来一块）
      put(giveMesh(d.ctx, 'claim'), { item: 'claim' }, 0.22, 0.34, 2.4);
      // 手里拿着的（场地牌 / 失物）放在台面右边
      if (o.hand)
        put(
          giveMesh(d.ctx, o.hand.item, { court: String(o.hand.arg ?? '1'), lost: o.hand.lost }),
          o.hand,
          0.68,
          0.3,
          o.hand.item === 'court' ? 1.7 : 1.8,
        );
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
      s.root.add(yard(d, 1.8, -0.5));
      const board = d.asset('desk-pegboard');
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
    view: { target: [0, 0.75, 0.1], meters: 1.9, pitch: 0.3 },
    build(s) {
      s.root.add(yard(d, 1.8, -0.7));
      const cart = d.asset('towel-cart');
      let top = 0.9;
      if (cart) {
        s.root.add(cart);
        top = boxIn(cart, s.root).max.y;
      }
      // 车顶上一摞叠好的（这一摞 = 一次拿的条数）
      const stack = new THREE.Group();
      stack.name = 'stack';
      for (let i = 0; i < o.n; i++) {
        const t = towelMesh(d.ctx);
        t.scale.setScalar(1.3);
        t.position.set(0, i * 0.13, 0);
        stack.add(t);
      }
      stack.position.set(0, top + 0.01, 0.05);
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
          stack.position.z = 0.05 + Math.min(1, k) * 0.4;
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
      s.root.add(yard(d, 1.8, -0.7));
      const st = d.asset('water-station');
      let ledge = 0.9;
      let front = 0.3;
      if (st) {
        s.root.add(st);
        const bb = boxIn(st, s.root);
        ledge = bb.max.y > 1.3 ? 0.92 : bb.max.y;
        front = bb.max.z + 0.12;
      }
      // 一只小木托盘 + 一排空杯，摆在饮水桶前面（龙头底下）的台子沿上
      const tray = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.04, 0.24), mat(d, 'wood', C.wood, TOP));
      d.ctx.mats.prepare(tray);
      tray.position.set(0, ledge, front);
      s.root.add(tray);
      const cups: THREE.Object3D[] = [];
      const levels: THREE.Object3D[] = [];
      for (let i = 0; i < o.n; i++) {
        const c = cupMesh(d.ctx, false);
        c.scale.setScalar(1.8);
        c.position.set(-0.19 + i * 0.19, ledge + 0.02, front);
        s.root.add(c);
        cups.push(c);
        // 杯里的水（一块薄的青色，从杯底往上长）
        const w = new THREE.Mesh(
          new THREE.CylinderGeometry(0.075, 0.07, 1, 8),
          mat(d, 'clothTeal', [0xb4ecff, 0x7cc4f0, 0x3a6aa8], { ...TOP, lightUp: 0.8 }),
        );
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
        const h = Math.min(1, k) * 0.24;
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
      s.root.add(yard(d, 2.4, -0.6));
      const rack = d.asset('desk-luggage-rack');
      if (!rack) return undefined;
      s.root.add(rack);
      let stored = o.stored;
      (rack.userData.setStored as ((n: number) => void) | undefined)?.(stored);
      if (!o.loose.length) s.line(null, o.empty);
      let left = o.loose.length;
      o.loose.forEach((b, i) => {
        const m = bagMesh(d.ctx, b.big, b.n);
        m.name = `loose-${i}`;
        m.scale.setScalar(1.25);
        m.position.set((i - (o.loose.length - 1) / 2) * 0.7, 0, 0.95);
        m.rotation.y = 0.15 - i * 0.15;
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
  };
}

// ── 失物：箱子里的东西摊开，点一件拿起来 ─────────────────────────────────────────

export function lostStage(d: StageDeps, o: { items: readonly LostItem[]; take(id: number): void }): StageSpec {
  return {
    f: 'front',
    title: '失物招领',
    bg: BG,
    view: { target: [0, 0.55, 0.2], meters: 1.9, pitch: 0.55 },
    build(s) {
      s.root.add(yard(d, 1.8, -0.9));
      const box = d.asset('desk-lostbox');
      if (box) {
        (box.userData.setItems as ((l: unknown[]) => void) | undefined)?.([]);
        box.position.z = -0.35;
        s.root.add(box);
      }
      // 摊在箱子前面地上的一块布上：一样一样（帽子、拍套、护腕，几种颜色）
      const cloth = new THREE.Mesh(
        new THREE.BoxGeometry(1.5, 0.02, 0.6),
        mat(d, 'clothWhite', [0xf4e2bc, 0xcab098, 0x80688a], TOP),
      );
      d.ctx.mats.prepare(cloth);
      cloth.position.set(0, 0.01, 0.4);
      s.root.add(cloth);
      let taken = false;
      o.items.forEach((it, i) => {
        const m = lostMesh(d.ctx, it.kind, clothRamp(it.color));
        m.name = `lost-${it.id}`;
        const n = o.items.length;
        m.position.set(
          -0.6 + (i * 1.2) / Math.max(1, n - 1),
          it.kind === 'cover' ? 0.16 : 0.02,
          0.4 + (i % 2 ? 0.08 : -0.08),
        );
        if (it.kind === 'cover') m.rotation.x = -1.2;
        m.scale.setScalar(1.25);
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
      (s.root.userData.tick as ((dt: number) => void) | undefined)?.(dt);
    },
  };
}

export type { StageScene };
