// S3 钥匙的 3D 物件：每把钥匙锁着俱乐部里一样东西。
//   锁着 = 盖着暖色篷布、绑着绳（露出一点回报：吧台卷帘半开看得见酒瓶）+ 一圈警戒带 + 一根插着锁牌的木桩；到点有人在旁边张望（tease）。
//   拿到钥匙 = 篷布、警戒带、锁牌收走，东西换成开着的样子；到点有人来用（live）。
// 设计纹素 0.09 米（线、板缝 ≥ 1 纹素，最小厚度 2–3 纹素）；+z 朝镜头，原点 = 落地点中心。颜色只从俱乐部调色板拿。
// 演出（keys.ts）只调 setOpen / setLive / setTease / update；不决定任何数。
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { build as ballCart } from '../../clubsite/assets/ball-cart';
import { build as ballHopper } from '../../clubsite/assets/ball-hopper';
import { build as benchAsset } from '../../clubsite/assets/bench';
import { build as toolRack } from '../../clubsite/assets/tool-rack';
import { iconSpriteOf } from '../../clubsite/hud/icons';
import { spriteCanvas } from '../../clubsite/hud/sprite';
import { coach as coachRig, kid as kidRig, player as playerRig } from '../../clubsite/people';
import type { AssetCtx, BaseCtx } from '../../clubsite/render/ctx';
import type { ToonOpts } from '../../clubsite/render/toon';

type Ctx = AssetCtx;
type Key = Parameters<Ctx['mat']>[0];

const T = 0.09;

/** 一个盒子（按颜色收进 parts，最后合并） */
class Parts {
  private by = new Map<string, { key: Key; extra?: ToonOpts; gs: THREE.BufferGeometry[] }>();
  box(key: Key, w: number, h: number, d: number, x: number, y: number, z: number, ry = 0, extra?: ToonOpts) {
    const g = new THREE.BoxGeometry(w, h, d);
    if (ry) g.rotateY(ry);
    g.translate(x, y, z);
    this.add(key, g, extra);
  }
  add(key: Key, g: THREE.BufferGeometry, extra?: ToonOpts) {
    const id = `${String(key)}|${extra ? JSON.stringify(extra) : ''}`;
    let e = this.by.get(id);
    if (!e) this.by.set(id, (e = { key, extra, gs: [] }));
    e.gs.push(g.index ? g.toNonIndexed() : g);
  }
  build(ctx: Ctx, into: THREE.Object3D) {
    for (const e of this.by.values()) {
      const m = new THREE.Mesh(mergeGeometries(e.gs), ctx.mat(e.key, e.extra));
      m.castShadow = true;
      m.receiveShadow = true;
      into.add(m);
    }
    return into;
  }
}

const FLAT: ToonOpts = { lightUp: 0.5, bands: [0.1, 0.5] };
const GLOW: ToonOpts = { lightUp: 1, bands: [0, 0.1] };
/** 篷布：朝镜头的面也留在亮档、中档（暖），不掉进梅紫的暗档 */
const TARP: ToonOpts = { lightUp: 0.55, bands: [0.08, 0.45] };

/**
 * 篷布：一块暖色帆布罩住 w × h × d 的东西（顶面略鼓、四边垂到离地 0.15 米、下摆外翻一圈），两道绑绳绕过顶面和朝镜头的一面。
 * 颜色 = 珊瑚橙帆布（fabric）+ 稻草色绳（straw）：一眼读成"盖起来的、等着开的"，不是坏了。
 */
function tarp(p: Parts, w: number, h: number, d: number, x = 0, z = 0) {
  p.box('toolOrange', w, h - 0.15, d, x, (h + 0.15) / 2, z, 0, TARP);
  p.box('toolOrange', w + 0.12, 0.12, d + 0.12, x, h, z, 0, TARP);
  p.box('toolOrange', w + 0.24, 0.1, d + 0.24, x, 0.2, z, 0, TARP);
  for (const t of [-0.28, 0.28]) {
    const rx = x + t * w;
    p.box('wood', 0.1, 0.06, d + 0.18, rx, h + 0.07, z);
    p.box('wood', 0.1, h - 0.2, 0.06, rx, h / 2 + 0.05, z + d / 2 + 0.1);
  }
}

export interface Facility {
  root: THREE.Group;
  /** 世界坐标：落地中心 */
  x: number;
  z: number;
  /** 锁着的那块地（本地，相对落地中心） */
  rect: { x0: number; x1: number; z0: number; z1: number };
  /** 点它的地方（世界，交互点） */
  at: THREE.Vector3;
  /** 点它时走到哪站着（世界；在导航里、挡路圆外、离 at 不到 3 米） */
  stand: [number, number];
  /** 挡路的圆（世界） */
  blocks: { x: number; z: number; r: number }[];
  setOpen(open: boolean): void;
  /** 开着：这会儿有没有人在用 */
  setLive(live: boolean): void;
  /** 锁着：这会儿有没有人在旁边张望（想要它） */
  setTease(on: boolean): void;
  /** 张望的那个人（心情泡挂在他头上）；没有 = null */
  teaser: THREE.Object3D | null;
  update(dt: number, t: number): void;
  /** 打开的那一下：从扁到满弹一下 */
  pop(): void;
}

// ── 锁着的样子：一圈警戒带、一根锁牌桩 ───────────────────────────────────────

/** 警戒带：每 2–3 米一根短桩（橙色锥底 + 金属杆），桩顶之间黄黑相间的带子（0.36 米一段） */
function tape(ctx: Ctx, rect: Facility['rect']): THREE.Group {
  const p = new Parts();
  const H = 0.86;
  const pts: [number, number][] = [];
  const edge = (ax: number, az: number, bx: number, bz: number) => {
    const L = Math.hypot(bx - ax, bz - az);
    const n = Math.max(1, Math.round(L / 2.6));
    for (let i = 0; i < n; i++) pts.push([ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n]);
  };
  const { x0, x1, z0, z1 } = rect;
  edge(x0, z0, x1, z0);
  edge(x1, z0, x1, z1);
  edge(x1, z1, x0, z1);
  edge(x0, z1, x0, z0);
  for (const [x, z] of pts) {
    p.box('toolOrange', 0.36, 0.14, 0.36, x, 0.07, z);
    p.box('metal', 0.12, H, 0.12, x, H / 2, z);
  }
  const SEG = 0.36;
  for (let i = 0; i < pts.length; i++) {
    const [ax, az] = pts[i];
    const [bx, bz] = pts[(i + 1) % pts.length];
    const L = Math.hypot(bx - ax, bz - az);
    const ry = Math.atan2(-(bz - az), bx - ax);
    const n = Math.max(1, Math.round(L / SEG));
    for (let k = 0; k < n; k++) {
      const t0 = k / n;
      const t1 = (k + 1) / n;
      const cx = ax + (bx - ax) * ((t0 + t1) / 2);
      const cz = az + (bz - az) * ((t0 + t1) / 2);
      const sag = Math.sin(((t0 + t1) / 2) * Math.PI) * T;
      p.box(k % 2 ? 'ironwork' : 'flowerYellow', L / n + 0.01, 0.14, 0.04, cx, H - 0.1 - sag, cz, ry, FLAT);
    }
  }
  const g = new THREE.Group();
  g.name = 's3:tape';
  p.build(ctx, g);
  return g;
}

const iconTex = new Map<string, THREE.Texture>();
/** 奶油底板上画几个图标（图片，不写字）：锁牌、市政厅窗口上的证书牌 */
function iconBoardTexture(icons: string[]): THREE.Texture {
  const id = icons.join('+');
  const hit = iconTex.get(id);
  if (hit) return hit;
  const sp = icons.map((i) => spriteCanvas(iconSpriteOf(i), i, true));
  const W = 2 + sp.reduce((a, c) => a + c.width + 1, 0) + 1;
  const H = Math.max(...sp.map((c) => c.height)) + 4;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  g.fillStyle = '#fff0c4';
  g.fillRect(0, 0, W, H);
  g.fillStyle = '#2c2848';
  g.fillRect(0, 0, W, 1);
  g.fillRect(0, H - 1, W, 1);
  g.fillRect(0, 0, 1, H);
  g.fillRect(W - 1, 0, 1, H);
  let x = 2;
  for (const s of sp) {
    g.drawImage(s, x, Math.round((H - s.height) / 2));
    x += s.width + 1;
  }
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.colorSpace = THREE.NoColorSpace;
  iconTex.set(id, t);
  return t;
}

/** 一块图标牌（平面，朝镜头斜一点）：px = 每个图标像素多少米 */
export function iconBoard(ctx: Ctx, icons: string[], px = 0.045): THREE.Group {
  const grp = new THREE.Group();
  const tex = iconBoardTexture(icons);
  const img = tex.image as HTMLCanvasElement;
  const w = img.width * px;
  const h = img.height * px;
  const board = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    ctx.mats.toon(0xffffff, { map: tex, lightUp: 0.9, bands: [0.05, 0.3], edge: 0.2, convex: 0 }),
  );
  board.rotation.x = -0.35;
  board.castShadow = true;
  grp.add(board);
  const back = new Parts();
  back.box('timber', w + 0.1, h + 0.1, 0.06, 0, 0, -0.05);
  const bg = new THREE.Group();
  back.build(ctx, bg);
  bg.rotation.x = board.rotation.x;
  grp.add(bg);
  return grp;
}

/** 锁牌桩：一根木桩 + 牌子（锁 + 这把钥匙的种类） */
function lockSign(ctx: Ctx, kindIcon: string, x: number, z: number): THREE.Group {
  const grp = new THREE.Group();
  grp.name = 's3:sign';
  const p = new Parts();
  p.box('timber', 0.18, 1.3, 0.18, 0, 0.65, 0);
  p.build(ctx, grp);
  const b = iconBoard(ctx, ['s3-lock', kindIcon]);
  b.position.set(0, 1.62, 0.1);
  grp.add(b);
  grp.position.set(x, 0, z);
  return grp;
}

// ── 人 ────────────────────────────────────────────────────────────────────────

type Rig = THREE.Object3D & {
  userData: {
    pose?: (name: string, phase?: number) => void;
    update?: (dt: number) => void;
    setProp?: (p: string | null) => void;
    setSeat?: (h: number | null, foot?: number) => void;
    lookAt?: (p: THREE.Vector3 | null) => void;
  };
};

export function person(ctx: Ctx, kind: 'kid' | 'player' | 'coach', v: number): Rig {
  const c = { ...ctx, variant: v } as unknown as BaseCtx;
  return (kind === 'kid' ? kidRig(c) : kind === 'coach' ? coachRig(c) : playerRig(c)) as Rig;
}

export function pose(o: Rig, name: string, prop?: string | null) {
  if (prop !== undefined) o.userData.setProp?.(prop);
  o.userData.pose?.(name);
}

const place = (o: THREE.Object3D, x: number, z: number, ry = 0) => {
  o.position.set(x, 0, z);
  o.rotation.y = ry;
  return o;
};

// ── 组装 ──────────────────────────────────────────────────────────────────────

interface Built {
  closed: THREE.Group;
  open: THREE.Group;
  /** 开着、到点才出现的（人） */
  live: THREE.Group;
  /** 锁着、到点在旁边张望的人 */
  tease?: THREE.Object3D;
  update?(dt: number, t: number): void;
}

function wrap(
  ctx: Ctx,
  name: string,
  x: number,
  z: number,
  rect: Facility['rect'],
  kindIcon: string,
  b: Built,
  at: [number, number],
  stand: [number, number],
  blocks: [number, number, number][],
): Facility {
  const root = new THREE.Group();
  root.name = `s3:${name}`;
  root.position.set(x, 0, z);
  const lockG = new THREE.Group();
  lockG.add(tape(ctx, rect), lockSign(ctx, kindIcon, rect.x1 - 0.6, rect.z1 + 0.5));
  const teaseG = new THREE.Group();
  if (b.tease) teaseG.add(b.tease);
  root.add(b.closed, b.open, b.live, lockG, teaseG);
  const updaters: ((dt: number) => void)[] = [];
  for (const g of [b.live, teaseG])
    for (const o of g.children) {
      const u = (o as Rig).userData.update;
      if (u) updaters.push(u);
    }
  let popT = -1;
  let open = false;
  let live = false;
  let tease = false;
  const apply = () => {
    b.closed.visible = !open;
    b.open.visible = open;
    lockG.visible = !open;
    b.live.visible = open && live;
    teaseG.visible = !open && tease;
  };
  apply();
  ctx.mats.prepare(root, { cast: true, receive: true });
  return {
    root,
    x,
    z,
    rect,
    at: new THREE.Vector3(x + at[0], 0, z + at[1]),
    stand: [x + stand[0], z + stand[1]],
    blocks: blocks.map(([bx, bz, r]) => ({ x: x + bx, z: z + bz, r })),
    teaser: b.tease ?? null,
    setOpen(v) {
      if (v === open) return;
      open = v;
      apply();
    },
    setLive(v) {
      if (v === live) return;
      live = v;
      apply();
    },
    setTease(v) {
      if (v === tease) return;
      tease = v;
      apply();
    },
    update(dt, t) {
      if (popT >= 0) {
        popT += dt;
        const k = Math.min(1, popT / 0.55);
        const s = k < 1 ? 1 - Math.cos(k * Math.PI * 2.5) * (1 - k) * 0.35 : 1;
        b.open.scale.set(1, Math.max(0.05, k < 0.25 ? k * 4 : s), 1);
        if (k >= 1) {
          popT = -1;
          b.open.scale.set(1, 1, 1);
        }
      }
      if (!(open && live) && !(!open && tease)) return;
      for (const u of updaters) u(dt);
      b.update?.(dt, t);
    },
    pop() {
      popT = 0;
    },
  };
}

// ── 每样东西 ──────────────────────────────────────────────────────────────────

/** 器材间（场地主管）：红瓦小屋。关着 = 门洞罩着篷布、绑绳；开着 = 门敞开、球车、球筐、工具架摆出来，灯控箱亮；白天一个会员在门口挑球 */
export function shed(ctx: Ctx, x: number, z: number): Facility {
  const W = 3.4;
  const D = 2.6;
  const H = 2.5;
  const shell = new THREE.Group();
  {
    const p = new Parts();
    p.box('adobe', W, H, D, 0, H / 2, 0, 0, { lightUp: 0.35 });
    p.box('timber', 1.6, 2.15, 0.1, 0, 1.07, D / 2 + 0.02);
    for (const s of [-1, 1]) {
      const g = new THREE.BoxGeometry(W + 0.5, 0.2, D / 2 + 0.5);
      g.rotateX(s * 0.5);
      g.translate(0, H + 0.45, s * (D / 4 + 0.1));
      p.add('tile', g);
    }
    p.box('tile', W + 0.5, 0.24, 0.32, 0, H + 0.82, 0);
    p.box('metal', 0.5, 0.7, 0.22, W / 2 + 0.12, 1.5, 0.4);
    p.build(ctx, shell);
  }
  const closed = new THREE.Group();
  {
    const p = new Parts();
    p.box('woodWeathered', 1.4, 2.0, 0.1, 0, 1.0, D / 2 + 0.08);
    tarp(p, 1.7, 2.1, 0.3, 0, D / 2 + 0.25);
    p.box('ironwork', 0.3, 0.14, 0.04, W / 2 + 0.12, 1.62, 0.52);
    p.build(ctx, closed);
  }
  const open = new THREE.Group();
  {
    const p = new Parts();
    p.box('ironwork', 1.4, 2.0, 0.06, 0, 1.0, D / 2 - 0.02);
    const door = new THREE.BoxGeometry(1.4, 2.0, 0.1);
    door.translate(-0.7, 0, 0);
    door.rotateY(1.75);
    door.translate(0.7, 1.0, D / 2 + 0.08);
    p.add('woodWeathered', door);
    p.box('flowerYellow', 0.3, 0.14, 0.04, W / 2 + 0.12, 1.62, 0.52, 0, GLOW);
    p.build(ctx, open);
    open.add(place(ballCart(ctx as unknown as BaseCtx), -1.0, D / 2 + 1.0, 0.5));
    open.add(place(ballHopper({ ...ctx, variant: 1 } as unknown as BaseCtx), -1.9, D / 2 + 0.5));
    open.add(place(toolRack(ctx as unknown as BaseCtx), 3.2, 0.3));
  }
  const live = new THREE.Group();
  live.add(place(person(ctx, 'player', 2), -0.2, D / 2 + 1.5, -2.4));
  pose(live.children[0] as Rig, 'pickup', 'racket');
  const b: Built = { closed, open, live };
  const f = wrap(
    ctx,
    'shed',
    x,
    z,
    { x0: -2.4, x1: 4.6, z0: -1.8, z1: 2.9 },
    's3-did',
    b,
    [0, 2.0],
    [0.6, 3.4],
    [
      [0, 0, 2.0],
      [3.2, 0.2, 1.2],
    ],
  );
  f.root.add(shell);
  return f;
}

/** 会员日的帐篷（会员日）：关着 = 一捆杆子 + 一卷条纹篷布盖着、绑绳；开着 = 红白条纹的人字顶帐篷、白布长桌、一串三角旗；办会员日那天有蛋糕和人 */
export function tent(ctx: Ctx, x: number, z: number): Facility & { setParty(on: boolean): void } {
  const closed = new THREE.Group();
  {
    const p = new Parts();
    for (let i = 0; i < 3; i++) p.box('metal', 3.4, 0.12, 0.12, 0.2, 0.08 + i * 0.12, -0.6 + i * 0.05);
    tarp(p, 2.2, 0.8, 1.1, 0.2, 0.4);
    p.build(ctx, closed);
  }
  const open = new THREE.Group();
  {
    const p = new Parts();
    const S = 2.0;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.box('metal', 0.14, 2.3, 0.14, sx * S, 1.15, sz * S);
    // 人字顶：两坡，每坡 8 条红白相间（沿 x 0.5 米一条）
    for (const s of [-1, 1]) {
      for (let i = 0; i < 8; i++) {
        const g = new THREE.BoxGeometry(0.52, 0.1, S * 1.25);
        g.translate(-S + 0.25 + i * 0.5, 0, (s * S * 1.25) / 2);
        g.rotateX(s * 0.42);
        g.translate(0, 2.75, 0);
        p.add(i % 2 ? 'clothWhite' : 'clothRed', g);
      }
    }
    // 垂边（朝镜头），波浪：一高一低
    for (let i = 0; i < 8; i++)
      p.box(i % 2 ? 'clothWhite' : 'clothRed', 0.5, i % 2 ? 0.26 : 0.36, 0.06, -S + 0.25 + i * 0.5, 2.25, S + 0.4);
    p.box('flowerYellow', 0.22, 0.4, 0.22, 0, 3.35, 0);
    // 长桌 + 白布
    p.box('timber', 2.6, 0.08, 0.9, 0, 0.78, 0.2);
    p.box('clothWhite', 2.7, 0.5, 0.96, 0, 0.58, 0.2);
    // 三角旗（从帐篷角拉到一根旗杆）
    p.box('timber', 0.12, 2.6, 0.12, S + 1.6, 1.3, S + 0.6);
    for (let i = 0; i < 5; i++) {
      const tx = S + (i + 0.5) * 0.32;
      p.box(
        (['flowerRed', 'flowerYellow', 'clothTeal', 'clothWhite', 'flowerRed'] as Key[])[i],
        0.2,
        0.22,
        0.04,
        tx,
        2.2 - i * 0.03,
        S + 0.4 + i * 0.04,
        0,
        FLAT,
      );
    }
    p.build(ctx, open);
  }
  const live = new THREE.Group();
  {
    const p = new Parts();
    p.box('clothWhite', 0.5, 0.3, 0.5, -0.5, 0.97, 0.2);
    p.box('flowerRed', 0.52, 0.08, 0.52, -0.5, 1.13, 0.2);
    p.box('flowerYellow', 0.24, 0.36, 0.24, 0.6, 1.0, 0.1);
    p.build(ctx, live);
    const a = place(person(ctx, 'player', 0), -1.5, 2.9, 0.6);
    pose(a as Rig, 'clap', null);
    const c = place(person(ctx, 'player', 3), 1.4, 3.0, -0.7);
    pose(c as Rig, 'idle', null);
    const k = place(person(ctx, 'kid', 2), 0.1, 3.3, 3.1);
    pose(k as Rig, 'idle', null);
    live.add(a, c, k);
  }
  const b: Built = { closed, open, live };
  const f = wrap(
    ctx,
    'tent',
    x,
    z,
    { x0: -2.6, x1: 2.6, z0: -2.4, z1: 2.6 },
    's3-did',
    b,
    [0, 1.4],
    [0, 3.6],
    [[0, 0.2, 1.4]],
  );
  return { ...f, setParty: (on) => f.setLive(on) };
}

/** 日落吧（酒牌）：关着 = 吧台前卷帘拉下、后面酒架的卷帘只拉了一半（看得见下面一排酒瓶）、凳子倒扣；傍晚有个会员在吧台前张望。
 *  开着 = 卷帘拉起、三排酒、高脚凳、两根杆子挂一串灯（夜里亮）；17–22 点酒保 + 两个客人 */
export function bar(ctx: Ctx, x: number, z: number): Facility & { lamps: THREE.Object3D } {
  const shell = new THREE.Group();
  {
    const p = new Parts();
    p.box('wood', 3.2, 1.05, 0.7, 0, 0.525, 0.3);
    p.box('timber', 3.4, 0.1, 0.9, 0, 1.1, 0.3);
    p.box('timber', 2.8, 1.9, 0.35, 0, 0.95, -0.9);
    for (const s of [-1, 1]) p.box('timber', 0.16, 3.0, 0.16, s * 1.9, 1.5, -1.2);
    // 最下面一排酒瓶一直在（关着时从半开的卷帘下面看得见）
    for (let i = 0; i < 7; i++)
      p.box(
        (['jug', 'pot', 'clothTeal', 'flowerYellow'] as Key[])[i % 4],
        0.16,
        0.32,
        0.14,
        -1.2 + i * 0.4,
        0.55,
        -0.66,
        0,
        FLAT,
      );
    p.build(ctx, shell);
  }
  const closed = new THREE.Group();
  {
    const p = new Parts();
    p.box('metal', 3.3, 1.0, 0.06, 0, 0.55, 0.78);
    p.box('metal', 2.9, 1.05, 0.06, 0, 1.4, -0.7);
    for (const sx of [-1, 0, 1]) {
      p.box('ironwork', 0.36, 0.08, 0.36, sx * 0.9, 1.2, 0.3);
      p.box('ironwork', 0.08, 0.5, 0.08, sx * 0.9, 1.45, 0.3);
    }
    tarp(p, 0.9, 0.5, 0.6, 1.0, 1.4);
    p.build(ctx, closed);
  }
  const open = new THREE.Group();
  {
    const p = new Parts();
    for (let row = 1; row < 3; row++)
      for (let i = 0; i < 7; i++) {
        const key = (['jug', 'pot', 'clothTeal', 'flowerYellow'] as Key[])[(i + row) % 4];
        p.box(key, 0.16, 0.32, 0.14, -1.2 + i * 0.4, 0.55 + row * 0.55, -0.66, 0, FLAT);
      }
    for (const sx of [-1, 0, 1]) {
      p.box('ironwork', 0.08, 0.7, 0.08, sx * 0.9, 0.35, 1.15);
      p.box('fabric', 0.4, 0.1, 0.4, sx * 0.9, 0.74, 1.15);
    }
    p.box('ironwork', 3.8, 0.05, 0.05, 0, 2.85, -1.2);
    p.build(ctx, open);
  }
  const live = new THREE.Group();
  {
    const tender = place(person(ctx, 'player', 1), 0.3, -0.35);
    pose(tender as Rig, 'idle', null);
    const g1 = place(person(ctx, 'player', 2), -0.9, 1.3, Math.PI);
    (g1 as Rig).userData.setSeat?.(0.74, 0);
    pose(g1 as Rig, 'sip', 'cup');
    const g2 = place(person(ctx, 'player', 0), 0.9, 1.3, Math.PI);
    (g2 as Rig).userData.setSeat?.(0.74, 0);
    pose(g2 as Rig, 'sit', null);
    live.add(tender, g1, g2);
  }
  const tease = place(person(ctx, 'player', 3), -0.4, 1.9, Math.PI);
  pose(tease as Rig, 'idle', null);
  const bulbs: THREE.Mesh[] = [];
  const lamps = new THREE.Group();
  {
    const bulbMat = ctx.mats.toon(0xffe9a8, { lightUp: 1, bands: [0, 0.05], edge: 0.2, convex: 0 });
    const offMat = ctx.mat('clothWhite');
    for (let i = 0; i < 7; i++) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.18, 0.16), offMat);
      m.position.set(-1.6 + i * (3.2 / 6), 2.7 - Math.sin((i / 6) * Math.PI) * 0.25, -1.2);
      bulbs.push(m);
      lamps.add(m);
    }
    lamps.userData.night = {
      setOn(on: boolean) {
        for (const m of bulbs) m.material = on && lamps.parent?.visible ? bulbMat : offMat;
      },
      pool: () => [x, z + 0.3, lamps.parent?.visible ? 4.5 : 0, 3] as [number, number, number, number],
    };
    open.add(lamps);
  }
  const b: Built = { closed, open, live, tease };
  const f = wrap(
    ctx,
    'bar',
    x,
    z,
    { x0: -2.4, x1: 2.4, z0: -1.7, z1: 2.4 },
    's3-cert',
    b,
    [0, 1.7],
    [0.9, 3.2],
    [[0, -0.4, 1.9]],
  );
  f.root.add(shell);
  return { ...f, lamps };
}

/** 赛事台（裁判证）：关着 = 报名桌和签表板盖着篷布；开着 = 报名桌 + 签表板 + 奖杯，白天一个裁判坐镇、一个球员来报名 */
export function refDesk(ctx: Ctx, x: number, z: number): Facility {
  const closed = new THREE.Group();
  {
    const p = new Parts();
    tarp(p, 2.3, 0.9, 1.0, 0, 0.3);
    tarp(p, 2.6, 1.9, 0.2, 0, -0.6);
    p.build(ctx, closed);
  }
  const open = new THREE.Group();
  {
    const p = new Parts();
    p.box('timber', 2.2, 0.08, 0.9, 0, 0.78, 0.3);
    p.box('counter', 2.3, 0.6, 0.95, 0, 0.45, 0.3);
    p.box('timber', 0.12, 1.8, 0.12, -1.3, 0.9, -0.6);
    p.box('timber', 0.12, 1.8, 0.12, 1.3, 0.9, -0.6);
    p.box('signPaint', 2.5, 1.2, 0.08, 0, 1.3, -0.6, 0, FLAT);
    for (let i = 0; i < 4; i++) p.box('counter', 0.5, 0.09, 0.04, -0.85, 1.75 - i * 0.28, -0.54);
    for (let i = 0; i < 4; i++) p.box('counter', 0.5, 0.09, 0.04, 0.85, 1.75 - i * 0.28, -0.54);
    for (let i = 0; i < 2; i++) p.box('counter', 0.4, 0.09, 0.04, -0.4, 1.61 - i * 0.56, -0.54);
    for (let i = 0; i < 2; i++) p.box('counter', 0.4, 0.09, 0.04, 0.4, 1.61 - i * 0.56, -0.54);
    p.box('flowerYellow', 0.3, 0.09, 0.04, 0, 1.33, -0.54);
    p.box('flowerYellow', 0.3, 0.32, 0.3, 0.6, 1.0, 0.3, 0, GLOW);
    p.box('flowerYellow', 0.14, 0.18, 0.14, 0.6, 1.24, 0.3, 0, GLOW);
    p.box('flowerYellow', 0.42, 0.1, 0.42, 0.6, 1.36, 0.3, 0, GLOW);
    p.box('clothWhite', 0.5, 0.12, 0.36, -0.5, 0.88, 0.35);
    p.build(ctx, open);
  }
  const live = new THREE.Group();
  {
    const ump = place(person(ctx, 'coach', 0), -0.4, -0.25);
    (ump as Rig).userData.setSeat?.(0.5, 0);
    pose(ump as Rig, 'sit', null);
    const pl = place(person(ctx, 'player', 1), 0.3, 1.4, Math.PI);
    pose(pl as Rig, 'idle', 'racket');
    live.add(ump, pl);
  }
  const b: Built = { closed, open, live };
  return wrap(
    ctx,
    'ref',
    x,
    z,
    { x0: -1.9, x1: 1.9, z0: -1.2, z1: 1.9 },
    's3-cert',
    b,
    [0, 1.2],
    [-2.4, 1.7],
    [[0, 0, 1.4]],
  );
}

const posterTex = new Map<string, THREE.Texture>();
/** 广告的像素画（不写字，逐像素画，不用抗锯齿的圆）：天、太阳、两棵棕榈、红土色场地、一颗大网球 + 球拍 */
function poster(kind: 'ad' | 'blank'): THREE.Texture {
  const hit = posterTex.get(kind);
  if (hit) return hit;
  const W = 40;
  const H = 19;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  const px = (x: number, y: number, col: string) => {
    g.fillStyle = col;
    g.fillRect(x, y, 1, 1);
  };
  const disc = (cx: number, cy: number, r: number, col: string) => {
    for (let y = -r; y <= r; y++)
      for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r + r * 0.6) px(cx + x, cy + y, col);
  };
  if (kind === 'blank') {
    g.fillStyle = '#e8dcc0';
    g.fillRect(0, 0, W, H);
    g.fillStyle = '#d2c3a4';
    for (let i = 0; i < 6; i++) g.fillRect((i * 13 + 3) % (W - 6), (i * 7 + 2) % (H - 3), 6, 2);
  } else {
    g.fillStyle = '#8fd0e6';
    g.fillRect(0, 0, W, 12);
    g.fillStyle = '#ffe4a0';
    g.fillRect(0, 0, W, 3);
    disc(33, 5, 3, '#ffc85a');
    g.fillStyle = '#d4683e';
    g.fillRect(0, 12, W, 7);
    g.fillStyle = '#fff0c4';
    g.fillRect(2, 14, W - 4, 1);
    g.fillRect(W / 2, 12, 1, 7);
    g.fillStyle = '#3f8a52';
    for (const x0 of [3, 36]) {
      g.fillRect(x0, 6, 1, 6);
      g.fillRect(x0 - 2, 4, 5, 2);
      g.fillRect(x0 - 3, 5, 1, 1);
      g.fillRect(x0 + 3, 5, 1, 1);
    }
    disc(17, 8, 5, '#dff07a');
    for (let y = -4; y <= 4; y++) {
      px(14 + Math.round(Math.abs(y) * 0.35), 8 + y, '#fffbe8');
      px(20 - Math.round(Math.abs(y) * 0.35), 8 + y, '#fffbe8');
    }
    // 球拍（斜在球右下）
    g.fillStyle = '#2c2848';
    for (let i = 0; i < 6; i++) g.fillRect(24 + i, 13 - i, 1, 1);
    disc(28, 8, 2, '#2c2848');
    px(28, 8, '#fff0c4');
    g.fillStyle = '#2c2848';
    g.fillRect(0, 0, W, 1);
    g.fillRect(0, H - 1, W, 1);
    g.fillRect(0, 0, 1, H);
    g.fillRect(W - 1, 0, 1, H);
  }
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.colorSpace = THREE.NoColorSpace;
  posterTex.set(kind, t);
  return t;
}

/** 车道边的广告牌（认识总编）：两根木柱一块大牌。关着 = 旧空板（褪色纸痕）盖一半篷布；钥匙到手 = 干净的空板；登了广告 = 贴上画 */
export function billboard(ctx: Ctx, x: number, z: number): Facility & { setAd(on: boolean): void } {
  const shell = new THREE.Group();
  {
    const p = new Parts();
    for (const s of [-1, 1]) p.box('timber', 0.3, 4.4, 0.3, s * 2.2, 2.2, -0.1);
    p.box('timber', 5.4, 0.2, 0.4, 0, 4.5, -0.05);
    p.box('timber', 5.2, 2.6, 0.12, 0, 3.0, -0.12);
    p.build(ctx, shell);
  }
  const face = (kind: 'ad' | 'blank') => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(5.0, 2.4),
      ctx.mats.toon(0xffffff, { map: poster(kind), lightUp: 0.9, bands: [0.05, 0.3], edge: 0.2, convex: 0 }),
    );
    m.position.set(0, 3.0, -0.05);
    m.castShadow = true;
    return m;
  };
  const closed = new THREE.Group();
  closed.add(face('blank'));
  {
    const p = new Parts();
    p.box('toolOrange', 2.6, 2.5, 0.08, 1.2, 3.0, 0.0, 0, TARP);
    p.box('wood', 2.7, 0.08, 0.1, 1.2, 3.6, 0.06);
    p.box('wood', 2.7, 0.08, 0.1, 1.2, 2.4, 0.06);
    p.build(ctx, closed);
  }
  const open = new THREE.Group();
  const clean = new THREE.Mesh(new THREE.PlaneGeometry(5.0, 2.4), ctx.mat('signPaint', FLAT));
  clean.position.set(0, 3.0, -0.05);
  open.add(clean);
  const ad = face('ad');
  ad.position.z += 0.01;
  ad.visible = false;
  open.add(ad);
  const live = new THREE.Group();
  const b: Built = { closed, open, live };
  const f = wrap(
    ctx,
    'billboard',
    x,
    z,
    { x0: -2.8, x1: 2.8, z0: -0.9, z1: 1.0 },
    's3-who',
    b,
    [0, 1.2],
    [0, 2.2],
    [
      [-2.2, -0.1, 0.4],
      [2.2, -0.1, 0.4],
    ],
  );
  f.root.add(shell);
  return { ...f, setAd: (on) => (ad.visible = on) };
}

/** 青训角（认识校队教练）：一块小场。关着 = 网卷着盖篷布；工作日下午一个孩子扒在警戒带边上看。开着 = 矮网 + 锥桶 + 一筐球；工作日下午两个孩子 + 教练 */
export function junior(ctx: Ctx, x: number, z: number): Facility {
  const W = 9;
  const D = 4.6;
  const shell = new THREE.Group();
  {
    const p = new Parts();
    p.box('court', W, 0.04, D, 0, 0.02, 0, 0, { lightUp: 0, bands: [0.1, 0.5] });
    const L = 0.1;
    p.box('line', W, 0.05, L, 0, 0.03, -D / 2 + L / 2);
    p.box('line', W, 0.05, L, 0, 0.03, D / 2 - L / 2);
    p.box('line', L, 0.05, D, -W / 2 + L / 2, 0.03, 0);
    p.box('line', L, 0.05, D, W / 2 - L / 2, 0.03, 0);
    p.box('line', W * 0.6, 0.05, L, 0, 0.03, 0);
    p.build(ctx, shell);
  }
  const closed = new THREE.Group();
  {
    const p = new Parts();
    tarp(p, 1.6, 0.6, 1.2, 0, 0);
    p.build(ctx, closed);
  }
  const open = new THREE.Group();
  {
    const p = new Parts();
    for (const s of [-1, 1]) p.box('metal', 0.1, 0.8, 0.1, 0, 0.4, s * (D / 2 + 0.1));
    p.box('net', 0.05, 0.62, D, 0, 0.42, 0, 0, { lightUp: 0.3 });
    p.box('netTape', 0.08, 0.1, D, 0, 0.76, 0);
    for (const [cx, cz] of [
      [-3, -1.2],
      [-2, 0.9],
      [2.6, -1.0],
      [3.4, 1.2],
    ])
      p.box('toolOrange', 0.24, 0.3, 0.24, cx, 0.15, cz);
    p.build(ctx, open);
    open.add(place(ballHopper({ ...ctx, variant: 1 } as unknown as BaseCtx), -W / 2 - 0.6, -D / 2 + 0.6));
  }
  const live = new THREE.Group();
  {
    const k1 = place(person(ctx, 'kid', 0), -2.6, 0.3, Math.PI / 2);
    pose(k1 as Rig, 'forehand', 'racket');
    const k2 = place(person(ctx, 'kid', 1), 2.8, -0.4, -Math.PI / 2);
    pose(k2 as Rig, 'backhand', 'racket');
    const co = place(person(ctx, 'coach', 0), 0.6, D / 2 + 0.9, Math.PI);
    pose(co as Rig, 'idle', null);
    live.add(k1, k2, co);
  }
  const tease = place(person(ctx, 'kid', 2), 1.5, D / 2 + 1.2, Math.PI);
  pose(tease as Rig, 'idle', 'racket');
  const b: Built = { closed, open, live, tease };
  return wrap(
    ctx,
    'junior',
    x,
    z,
    { x0: -W / 2 - 1.2, x1: W / 2 + 0.6, z0: -D / 2 - 0.6, z1: D / 2 + 0.6 },
    's3-who',
    b,
    [0, D / 2 + 1.0],
    [-1.4, D / 2 + 1.8],
    [],
  );
}

/** 1994 年的老记分牌（戴尔信你）：一块俱乐部蓝的大木牌，盖着篷布；开着 = 揭开，奶油色的 9-4，顶上一盏灯；白天两个老会员站着看 */
export function oldBoard(ctx: Ctx, x: number, z: number): Facility {
  const shell = new THREE.Group();
  {
    const p = new Parts();
    for (const s of [-1, 1]) p.box('timber', 0.24, 2.9, 0.24, s * 1.4, 1.45, 0);
    p.build(ctx, shell);
  }
  const closed = new THREE.Group();
  {
    const p = new Parts();
    tarp(p, 2.9, 1.7, 0.3, 0, 0.05);
    // 篷布底下露出一角蓝牌和一个数字（想看看是什么）
    p.box('counter', 0.5, 0.4, 0.14, -1.1, 1.35, 0.05);
    p.box('signPaint', 0.13, 0.26, 0.04, -1.15, 1.35, 0.13, 0, FLAT);
    p.build(ctx, closed);
  }
  const open = new THREE.Group();
  {
    const p = new Parts();
    p.box('counter', 2.9, 1.5, 0.16, 0, 2.05, 0);
    p.box('timber', 3.1, 0.14, 0.24, 0, 2.86, 0);
    const C = 0.13;
    const digit = (rows: string[], ox: number) => {
      rows.forEach((r, j) => {
        for (let i = 0; i < r.length; i++)
          if (r[i] === '#') p.box('signPaint', C, C, 0.04, ox + i * C, 2.5 - j * C, 0.1, 0, FLAT);
      });
    };
    digit(['###', '#.#', '###', '..#', '..#', '###'], -0.95);
    digit(['#.#', '#.#', '###', '..#', '..#', '..#'], 0.55);
    p.box('signPaint', 0.3, C, 0.04, 0, 2.18, 0.1, 0, FLAT);
    p.box('ironwork', 0.12, 0.3, 0.12, 0, 3.05, 0.1);
    p.box('flowerYellow', 0.3, 0.14, 0.26, 0, 3.2, 0.2, 0, GLOW);
    p.build(ctx, open);
  }
  const live = new THREE.Group();
  {
    const a = place(person(ctx, 'player', 2), -0.6, 1.8, Math.PI);
    pose(a as Rig, 'idle', null);
    const c = place(person(ctx, 'coach', 0), 0.7, 1.9, Math.PI + 0.3);
    pose(c as Rig, 'idle', null);
    live.add(a, c);
  }
  const b: Built = { closed, open, live };
  return wrap(
    ctx,
    'oldboard',
    x,
    z,
    { x0: -2.0, x1: 2.0, z0: -0.8, z1: 1.3 },
    's3-who',
    b,
    [0, 1.2],
    [-1.2, 2.4],
    [
      [-1.4, 0, 0.3],
      [1.4, 0, 0.3],
    ],
  );
}

/** 对墙（看过对墙的孩子）：一面土坯矮墙（6 × 3 米），朝镜头一面刷着白网线。关着 = 墙脚堆沙、墙面盖篷布；开着 = 白线刷新；黄昏那个孩子来对墙打 */
export function wall(ctx: Ctx, x: number, z: number): Facility {
  const W = 6;
  const shell = new THREE.Group();
  {
    const p = new Parts();
    p.box('adobe', W, 3.0, 0.45, 0, 1.5, 0, 0, { lightUp: 0.45 });
    p.box('tile', W + 0.2, 0.18, 0.55, 0, 3.05, 0);
    p.build(ctx, shell);
  }
  const closed = new THREE.Group();
  {
    const p = new Parts();
    p.box('sandHigh', 2.4, 0.4, 0.9, -1.2, 0.2, 0.6);
    p.box('toolOrange', 3.2, 2.4, 0.06, 1.2, 1.7, 0.26, 0, TARP);
    p.box('wood', 3.3, 0.08, 0.1, 1.2, 2.6, 0.3);
    p.build(ctx, closed);
  }
  const open = new THREE.Group();
  {
    const p = new Parts();
    p.box('clothWhite', W - 0.3, 0.16, 0.06, 0, 0.92, 0.26, 0, GLOW);
    p.box('clothWhite', 0.16, 0.9, 0.06, -1.5, 1.5, 0.26, 0, GLOW);
    p.box('clothWhite', 0.16, 0.9, 0.06, 1.5, 1.5, 0.26, 0, GLOW);
    // 墙头一盏探出来的灯：黄昏以后照着墙面和打球的孩子（daylight 的夜灯）
    p.box('ironwork', 0.1, 0.1, 0.9, 2.4, 3.2, 0.4);
    p.build(ctx, open);
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.2, 0.3), ctx.mat('clothWhite'));
    lamp.position.set(2.4, 3.1, 0.9);
    const on = ctx.mats.toon(0xffe9a8, { lightUp: 1, bands: [0, 0.05], edge: 0.2, convex: 0 });
    const off = lamp.material;
    lamp.userData.night = {
      setOn(v: boolean) {
        lamp.material = v && open.visible ? on : off;
      },
      pool: () => [x + 1.2, z + 2.2, open.visible ? 5.5 : 0, 3.4] as [number, number, number, number],
    };
    open.add(lamp);
  }
  const live = new THREE.Group();
  const k = place(person(ctx, 'kid', 2), 0.4, 3.0, Math.PI);
  pose(k as Rig, 'forehand', 'racket');
  live.add(k);
  const ball = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.18), ctx.mat('ball', { lightUp: 0.6 }));
  const b: Built = {
    closed,
    open,
    live,
    update(_dt, t) {
      const ph = (t / 1.1) % 1;
      const k2 = ph < 0.5 ? ph * 2 : 2 - ph * 2;
      ball.position.set(0.15, 0.7 + 0.4 * Math.sin(k2 * Math.PI), 0.4 + k2 * 2.2);
    },
  };
  const f = wrap(
    ctx,
    'wall',
    x,
    z,
    { x0: -3.4, x1: 3.4, z0: -0.6, z1: 3.8 },
    's3-been',
    b,
    [0, 2.2],
    [-1.6, 4.6],
    [
      [-2, 0, 0.5],
      [0, 0, 0.5],
      [2, 0, 0.5],
    ],
  );
  f.root.add(shell);
  live.add(ball);
  return f;
}

/** 对墙打球的孩子 + 一颗来回的球（山谷的公园里用：他就在那儿，进度环挂他头上） */
export function wallKid(ctx: Ctx): { root: THREE.Group; kid: THREE.Object3D; update(dt: number, t: number): void } {
  const root = new THREE.Group();
  root.name = 's3:park-kid';
  const k = person(ctx, 'kid', 2);
  pose(k, 'forehand', 'racket');
  k.rotation.y = Math.PI;
  const ball = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.18), ctx.mat('ball', { lightUp: 0.6 }));
  root.add(k, ball);
  ctx.mats.prepare(root, { cast: true, receive: true });
  return {
    root,
    kid: k,
    update(dt, t) {
      k.userData.update?.(dt);
      const ph = (t / 1.1) % 1;
      const k2 = ph < 0.5 ? ph * 2 : 2 - ph * 2;
      // 孩子在 z = 0，墙在 −7.6（球往北飞到墙再回来）
      ball.position.set(0.15, 0.7 + 0.6 * Math.sin(k2 * Math.PI), -0.4 - k2 * 7.0);
    },
  };
}

/**
 * 发球机（场地主管开出来的新动作：总监从器材间推出去，放到一片场边，会员排着队练）。推车握法（cart）：推把在 −z，机身朝 +z。
 * 0.7 × 1.1 × 1.0 米：俱乐部蓝的机身、四个小轮、顶上一筐荧光球、前面一个出球口。
 */
export function ballMachine(ctx: Ctx): THREE.Group {
  const g = new THREE.Group();
  g.name = 's3:machine';
  const p = new Parts();
  p.box('counter', 0.62, 0.42, 0.78, 0, 0.42, 0.05);
  p.box('ironwork', 0.18, 0.16, 0.2, 0, 0.5, 0.52);
  for (const sx of [-0.28, 0.28]) for (const sz of [-0.25, 0.35]) p.box('ironwork', 0.1, 0.2, 0.2, sx, 0.1, sz);
  p.box('metal', 0.66, 0.08, 0.82, 0, 0.66, 0.05);
  p.box('metal', 0.6, 0.3, 0.06, 0, 0.82, -0.33);
  p.box('metal', 0.6, 0.3, 0.06, 0, 0.82, 0.43);
  p.box('ball', 0.5, 0.2, 0.62, 0, 0.82, 0.05, 0, { lightUp: 0.6 });
  for (const sx of [-0.2, 0.2]) p.box('metal', 0.06, 0.5, 0.06, sx, 0.72, -0.55);
  p.box('ironwork', 0.5, 0.07, 0.07, 0, 0.92, -0.72);
  p.build(ctx, g);
  ctx.mats.prepare(g, { cast: true, receive: true });
  g.userData.grip = { at: [-0.18, 0.92, -0.72], at2: [0.18, 0.92, -0.72], axis: [0, 0, 1], up: [0, 1, 0], cart: true };
  return g;
}

/** 发球机前面练球的会员（发球机放好以后，9–18 点）：朝着机器正手 */
export function machineUser(ctx: Ctx): THREE.Group {
  const g = new THREE.Group();
  g.name = 's3:machine-user';
  const m = place(person(ctx, 'player', 3), 0, 0, Math.PI);
  pose(m as Rig, 'forehand', 'racket');
  g.add(m);
  ctx.mats.prepare(g, { cast: true, receive: true });
  g.userData.update = (dt: number) => (m as Rig).userData.update?.(dt);
  return g;
}

/** 清晨的长椅 + 戴尔（替身：演员表里的戴尔不在旁边时才出来）：他从西边走过来，坐下 */
export function daleBench(ctx: Ctx): {
  root: THREE.Group;
  dale: THREE.Object3D;
  /** 0..1：0 = 刚出现在 3 米外，1 = 坐好了 */
  set(k: number): void;
  update(dt: number): void;
} {
  const root = new THREE.Group();
  root.name = 's3:dale-bench';
  root.add(benchAsset(ctx as unknown as BaseCtx));
  const dale = person(ctx, 'coach', 0);
  root.add(dale);
  ctx.mats.prepare(root, { cast: true, receive: true });
  let state = -1;
  return {
    root,
    dale,
    set(k) {
      if (k < 1) {
        dale.position.set(-3 * (1 - k) - 0.45, 0, 0.45);
        dale.rotation.y = Math.PI / 2;
        if (state !== 0) {
          state = 0;
          (dale as Rig).userData.setSeat?.(null);
          pose(dale as Rig, 'walk', null);
        }
      } else {
        dale.position.set(-0.45, 0, 0.08);
        dale.rotation.y = 0;
        if (state !== 1) {
          state = 1;
          (dale as Rig).userData.setSeat?.(0.52);
          pose(dale as Rig, 'sit', null);
        }
      }
    },
    update(dt) {
      (dale as Rig).userData.update?.(dt);
    },
  };
}
