// S3 钥匙的 3D 物件：每把钥匙锁着俱乐部里一样东西。锁着 = 关着的样子 + 地上一块暗 + 一圈警戒带 + 一根插着锁牌的木桩；
// 拿到钥匙 = 警戒带、暗、锁牌收走，东西换成开着的样子（门开了、帐篷支起来、吧台卷帘拉上去），到点有人来用。
// 设计纹素 0.09 米（线、板缝 ≥ 1 纹素，最小厚度 2–3 纹素）；+z 朝镜头，原点 = 落地点中心。颜色只从俱乐部调色板拿。
// 演出（keys.ts）只调 setOpen / setLive / update；不决定任何数。
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { build as ballCart } from '../../clubsite/assets/ball-cart';
import { build as ballHopper } from '../../clubsite/assets/ball-hopper';
import { build as toolRack } from '../../clubsite/assets/tool-rack';
import { iconSpriteOf } from '../../clubsite/hud/icons';
import { spriteCanvas } from '../../clubsite/hud/sprite';
import { coach as coachRig, kid as kidRig, player as playerRig } from '../../clubsite/people';
import type { AssetCtx, BaseCtx } from '../../clubsite/render/ctx';
import type { Pal } from '../../clubsite/render/palette';
import type { ToonOpts } from '../../clubsite/render/toon';

type Ctx = AssetCtx<Pal>;
type Key = keyof Pal;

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

export interface Facility {
  root: THREE.Group;
  /** 世界坐标：落地中心 */
  x: number;
  z: number;
  /** 锁着的那块地（本地，相对落地中心） */
  rect: { x0: number; x1: number; z0: number; z1: number };
  /** 点它的地方（世界，交互点） */
  at: THREE.Vector3;
  /** 挡路的圆（世界） */
  blocks: { x: number; z: number; r: number }[];
  setOpen(open: boolean): void;
  /** 这会儿有没有人在用（演出按游戏钟给） */
  setLive(live: boolean): void;
  update(dt: number, t: number): void;
  /** 打开的那一下：从扁到满弹一下（秒） */
  pop(): void;
}

// ── 锁着的样子：一块暗、一圈警戒带、一根锁牌桩 ─────────────────────────────

/** 地上一块暗（FX 图层：只画颜色，不进描边；半透明靛黑） */
function darkPatch(rect: Facility['rect']): THREE.Mesh {
  const w = rect.x1 - rect.x0;
  const d = rect.z1 - rect.z0;
  const g = new THREE.PlaneGeometry(w, d);
  g.rotateX(-Math.PI / 2);
  g.translate((rect.x0 + rect.x1) / 2, 0.04, (rect.z0 + rect.z1) / 2);
  const m = new THREE.Mesh(
    g,
    new THREE.MeshBasicMaterial({ color: 0x1d1838, transparent: true, opacity: 0.34, depthWrite: false }),
  );
  m.layers.set(1);
  m.renderOrder = 2;
  m.name = 's3:dark';
  return m;
}

/** 警戒带：每 2–3 米一根短桩（橙色锥底 + 金属杆），桩顶之间黄黑相间的带子（0.36 米一段），朝镜头那边留一个缺口 */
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
      // 带子微微下垂（中段低 1 纹素）
      const sag = Math.sin(((t0 + t1) / 2) * Math.PI) * T;
      p.box(k % 2 ? 'ironwork' : 'flowerYellow', L / n + 0.01, 0.14, 0.04, cx, H - 0.1 - sag, cz, ry, FLAT);
    }
  }
  const g = new THREE.Group();
  g.name = 's3:tape';
  p.build(ctx, g);
  return g;
}

const signTex = new Map<string, THREE.Texture>();
/** 锁牌：奶油底板 + 锁 + 这把钥匙的种类图标（图片，不写字） */
function signTexture(kindIcon: string): THREE.Texture {
  const hit = signTex.get(kindIcon);
  if (hit) return hit;
  const lock = spriteCanvas(iconSpriteOf('s3-lock'), 's3-lock', true);
  const kind = spriteCanvas(iconSpriteOf(kindIcon), kindIcon, true);
  const W = 2 + lock.width + 1 + kind.width + 2;
  const H = Math.max(lock.height, kind.height) + 4;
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
  g.drawImage(lock, 2, Math.round((H - lock.height) / 2));
  g.drawImage(kind, 2 + lock.width + 1, Math.round((H - kind.height) / 2));
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.colorSpace = THREE.NoColorSpace;
  signTex.set(kindIcon, t);
  return t;
}

/** 锁牌桩：一根木桩 + 斜一点朝镜头的牌子 */
function lockSign(ctx: Ctx, kindIcon: string, x: number, z: number): THREE.Group {
  const grp = new THREE.Group();
  grp.name = 's3:sign';
  const p = new Parts();
  p.box('timber', 0.18, 1.3, 0.18, 0, 0.65, 0);
  p.build(ctx, grp);
  const tex = signTexture(kindIcon);
  const img = tex.image as HTMLCanvasElement;
  const px = 0.045;
  const w = img.width * px;
  const h = img.height * px;
  const board = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    ctx.mats.toon(0xffffff, { map: tex, lightUp: 0.9, bands: [0.05, 0.3], edge: 0.2, convex: 0 }),
  );
  board.position.set(0, 1.3 + h / 2 - 0.05, 0.1);
  board.rotation.x = -0.35;
  board.castShadow = true;
  grp.add(board);
  // 牌子背后的木板（侧面看得到厚度）
  const back = new Parts();
  back.box('timber', w + 0.1, h + 0.1, 0.06, 0, 0, 0);
  const bg = new THREE.Group();
  back.build(ctx, bg);
  bg.position.copy(board.position);
  bg.position.z -= 0.05;
  bg.rotation.x = board.rotation.x;
  grp.add(bg);
  grp.position.set(x, 0, z);
  return grp;
}

// ── 人：到点出来用 ────────────────────────────────────────────────────────────

type Rig = THREE.Object3D & {
  userData: {
    pose?: (name: string, phase?: number) => void;
    update?: (dt: number) => void;
    setProp?: (p: string | null) => void;
    setSeat?: (h: number | null, foot?: number) => void;
    lookAt?: (p: THREE.Vector3 | null) => void;
  };
};

function person(ctx: Ctx, kind: 'kid' | 'player' | 'coach', v: number): Rig {
  const c = { ...ctx, variant: v } as unknown as BaseCtx;
  const o = (kind === 'kid' ? kidRig(c) : kind === 'coach' ? coachRig(c) : playerRig(c)) as Rig;
  return o;
}

function pose(o: Rig, name: string, prop?: string | null) {
  if (prop !== undefined) o.userData.setProp?.(prop);
  o.userData.pose?.(name);
}

// ── 每样东西 ──────────────────────────────────────────────────────────────────

interface Built {
  closed: THREE.Group;
  open: THREE.Group;
  /** 到点才出现的（人、亮着的灯） */
  live: THREE.Group;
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
  blocks: [number, number, number][],
): Facility {
  const root = new THREE.Group();
  root.name = `s3:${name}`;
  root.position.set(x, 0, z);
  const lockG = new THREE.Group();
  lockG.add(darkPatch(rect), tape(ctx, rect), lockSign(ctx, kindIcon, rect.x1 - 0.6, rect.z1 + 0.5));
  root.add(b.closed, b.open, b.live, lockG);
  const updaters: ((dt: number) => void)[] = [];
  for (const o of b.live.children) {
    const u = (o as Rig).userData.update;
    if (u) updaters.push(u);
  }
  let popT = -1;
  let open = false;
  let live = false;
  const apply = () => {
    b.closed.visible = !open;
    b.open.visible = open;
    lockG.visible = !open;
    b.live.visible = open && live;
  };
  apply();
  ctx.mats.prepare(root, { cast: true, receive: true });
  // 暗块、带子的杆不投影太乱：暗块不投影
  root.traverse((o) => {
    if (o.name === 's3:dark') o.castShadow = false;
  });
  return {
    root,
    x,
    z,
    rect,
    at: new THREE.Vector3(x + at[0], 0, z + at[1]),
    blocks: blocks.map(([bx, bz, r]) => ({ x: x + bx, z: z + bz, r })),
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
      if (!root.visible || !open || !live) return;
      for (const u of updaters) u(dt);
      b.update?.(dt, t);
    },
    pop() {
      popT = 0;
    },
  };
}

/** 器材间（场地主管）：红瓦小屋。关着 = 门上挂链子和金锁；开着 = 门敞开、里面的工具架露出来、门口一辆球车、墙上灯控箱亮着 */
export function shed(ctx: Ctx, x: number, z: number): Facility {
  const W = 3.4;
  const D = 2.6;
  const H = 2.5;
  const body = new Parts();
  // 墙（土坯白墙、朝镜头那面落暗档）
  body.box('adobe', W, H, D, 0, H / 2, 0);
  // 门洞框
  body.box('timber', 1.5, 2.1, 0.08, 0, 1.05, D / 2 + 0.02);
  // 红瓦屋顶（两坡，屋脊沿 x）
  for (const s of [-1, 1]) {
    const g = new THREE.BoxGeometry(W + 0.5, 0.18, D / 2 + 0.45);
    g.rotateX(s * 0.42);
    g.translate(0, H + 0.42, s * (D / 4 + 0.12));
    body.add('tile', g);
  }
  body.box('tile', W + 0.5, 0.22, 0.3, 0, H + 0.78, 0);
  // 灯控箱（东墙外）
  body.box('metal', 0.5, 0.7, 0.22, W / 2 + 0.12, 1.5, 0.4);
  const shell = new THREE.Group();
  body.build(ctx, shell);

  const closed = new THREE.Group();
  {
    const p = new Parts();
    p.box('woodWeathered', 1.3, 2.0, 0.1, 0, 1.0, D / 2 + 0.08);
    // 链子 + 锁
    p.box('ironwork', 1.1, 0.1, 0.06, 0, 1.15, D / 2 + 0.16);
    p.box('flowerYellow', 0.24, 0.3, 0.1, 0, 0.98, D / 2 + 0.2);
    // 灯控箱暗着
    p.box('ironwork', 0.3, 0.14, 0.04, W / 2 + 0.12, 1.62, 0.52);
    p.build(ctx, closed);
  }
  const open = new THREE.Group();
  {
    const p = new Parts();
    // 门里面黑（暗）、工具架背板
    p.box('ironwork', 1.3, 2.0, 0.06, 0, 1.0, D / 2 - 0.02);
    p.box('wood', 1.1, 0.12, 0.3, 0, 1.4, D / 2 - 0.2);
    p.box('toolOrange', 0.22, 0.6, 0.2, -0.3, 1.0, D / 2 - 0.2);
    p.box('clothWhite', 0.18, 0.7, 0.16, 0.25, 0.95, D / 2 - 0.2);
    // 门扇往外开（东边铰链，转 100°）
    const door = new THREE.BoxGeometry(1.3, 2.0, 0.1);
    door.translate(-0.65, 0, 0);
    door.rotateY(1.75);
    door.translate(0.65, 1.0, D / 2 + 0.08);
    p.add('woodWeathered', door);
    // 灯控箱亮着（金色的灯）
    p.box('flowerYellow', 0.3, 0.14, 0.04, W / 2 + 0.12, 1.62, 0.52, 0, { lightUp: 1, bands: [0, 0.1] });
    p.build(ctx, open);
    const cart = ballCart(ctx as unknown as BaseCtx);
    cart.position.set(-1.0, 0, D / 2 + 1.0);
    cart.rotation.y = 0.5;
    open.add(cart);
    const hop = ballHopper({ ...ctx, variant: 1 } as unknown as BaseCtx);
    hop.position.set(-1.9, 0, D / 2 + 0.5);
    open.add(hop);
    const rack = toolRack(ctx as unknown as BaseCtx);
    rack.position.set(3.2, 0, 0.3);
    open.add(rack);
  }
  const live = new THREE.Group();
  const b: Built = { closed, open, live };
  const f = wrap(
    ctx,
    'shed',
    x,
    z,
    { x0: -2.4, x1: 4.6, z0: -1.8, z1: 2.9 },
    's3-did',
    b,
    [0, 2.4],
    [
      [0, 0, 2.1],
      [3.2, 0.2, 1.2],
    ],
  );
  f.root.add(shell);
  return f;
}

/** 会员日的帐篷（会员日）：关着 = 收起来的一捆杆子、卷着的篷布、靠着的折叠桌；开着 = 红白条纹帐篷 + 铺白布的长桌；办会员日那天桌上有蛋糕、有人 */
export function tent(ctx: Ctx, x: number, z: number): Facility & { setParty(on: boolean): void } {
  const closed = new THREE.Group();
  {
    const p = new Parts();
    for (let i = 0; i < 4; i++) p.box('metal', 3.6, 0.12, 0.12, 0.2, 0.08 + i * 0.12, -0.3 + i * 0.05, 0.04 * i);
    p.box('canvasStripe', 1.6, 0.5, 0.6, -0.6, 0.25, 0.5);
    p.box('timber', 1.8, 0.1, 0.8, 1.0, 0.45, 0.6, 0, undefined);
    p.build(ctx, closed);
  }
  const open = new THREE.Group();
  {
    const p = new Parts();
    const S = 2.0;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.box('metal', 0.12, 2.3, 0.12, sx * S, 1.15, sz * S);
    // 四坡顶（条纹布）：每片一个三角面，沿用盒子做的四片斜板
    for (let i = 0; i < 4; i++) {
      const g = new THREE.BoxGeometry(2 * S + 0.3, 0.1, S * 1.2);
      g.translate(0, 0, S * 0.55);
      g.rotateX(0.55);
      g.rotateY((i * Math.PI) / 2);
      g.translate(0, 2.55, 0);
      p.add(i % 2 ? 'canvas' : 'canvasStripe', g);
    }
    p.box('flowerYellow', 0.2, 0.3, 0.2, 0, 3.25, 0);
    // 垂边（朝镜头那条）
    p.box('canvasStripe', 2 * S + 0.3, 0.3, 0.06, 0, 2.15, S + 0.12);
    // 长桌 + 白布
    p.box('timber', 2.6, 0.08, 0.9, 0, 0.78, 0.2);
    p.box('clothWhite', 2.7, 0.5, 0.96, 0, 0.58, 0.2);
    p.build(ctx, open);
  }
  const live = new THREE.Group();
  {
    const p = new Parts();
    // 蛋糕、奖品
    p.box('clothWhite', 0.5, 0.3, 0.5, -0.5, 0.97, 0.2);
    p.box('flowerRed', 0.52, 0.08, 0.52, -0.5, 1.13, 0.2);
    p.box('flowerYellow', 0.24, 0.36, 0.24, 0.6, 1.0, 0.1);
    p.build(ctx, live);
    const a = person(ctx, 'player', 0);
    a.position.set(-1.5, 0, 2.9);
    a.rotation.y = 0.6;
    pose(a, 'idle', null);
    const c = person(ctx, 'player', 3);
    c.position.set(1.4, 0, 3.0);
    c.rotation.y = -0.7;
    pose(c, 'idle', null);
    const k = person(ctx, 'kid', 2);
    k.position.set(0.1, 0, 3.3);
    k.rotation.y = 3.1;
    pose(k, 'idle', null);
    live.add(a, c, k);
  }
  const b: Built = { closed, open, live };
  const f = wrap(ctx, 'tent', x, z, { x0: -2.6, x1: 2.6, z0: -2.4, z1: 2.6 }, 's3-did', b, [0, 1.5], [[0, 0.2, 1.4]]);
  return { ...f, setParty: (on) => f.setLive(on) };
}

/** 草坪日落吧（酒牌）：关着 = 卷帘门拉下来、高脚凳倒扣在台面上；开着 = 木吧台、后面一排酒、两根杆子挂一串灯；17–22 点有酒保和客人 */
export function bar(ctx: Ctx, x: number, z: number): Facility & { lamps: THREE.Object3D } {
  const shell = new THREE.Group();
  {
    const p = new Parts();
    p.box('wood', 3.2, 1.05, 0.7, 0, 0.525, 0.3);
    p.box('timber', 3.4, 0.1, 0.9, 0, 1.1, 0.3);
    // 后面的酒架
    p.box('timber', 2.8, 1.9, 0.35, 0, 0.95, -0.9);
    // 两根灯杆
    for (const s of [-1, 1]) p.box('timber', 0.16, 3.0, 0.16, s * 1.9, 1.5, -1.2);
    p.build(ctx, shell);
  }
  const closed = new THREE.Group();
  {
    const p = new Parts();
    // 卷帘（金属，盖住吧台正面和酒架）
    p.box('metal', 3.3, 1.0, 0.06, 0, 0.55, 0.78);
    p.box('metal', 2.9, 1.7, 0.06, 0, 1.0, -0.7);
    // 倒扣的凳子
    for (const sx of [-1, 0, 1]) {
      p.box('ironwork', 0.36, 0.08, 0.36, sx * 0.9, 1.2, 0.3);
      p.box('ironwork', 0.08, 0.5, 0.08, sx * 0.9, 1.45, 0.3);
    }
    p.build(ctx, closed);
  }
  const open = new THREE.Group();
  {
    const p = new Parts();
    // 酒瓶（三层）
    for (let row = 0; row < 3; row++)
      for (let i = 0; i < 7; i++) {
        const key: Key = (['jug', 'pot', 'clothTeal', 'flowerYellow'] as Key[])[(i + row) % 4];
        p.box(key, 0.16, 0.32, 0.14, -1.2 + i * 0.4, 0.55 + row * 0.55, -0.66);
      }
    // 高脚凳
    for (const sx of [-1, 0, 1]) {
      p.box('ironwork', 0.08, 0.7, 0.08, sx * 0.9, 0.35, 1.15);
      p.box('fabric', 0.4, 0.1, 0.4, sx * 0.9, 0.74, 1.15);
    }
    // 灯串的线
    p.box('ironwork', 3.8, 0.05, 0.05, 0, 2.85, -1.2);
    p.build(ctx, open);
  }
  const live = new THREE.Group();
  const bulbs: THREE.Mesh[] = [];
  {
    const tender = person(ctx, 'player', 1);
    tender.position.set(0.3, 0, -0.35);
    pose(tender, 'idle', null);
    const g1 = person(ctx, 'player', 2);
    g1.position.set(-0.9, 0, 1.3);
    g1.rotation.y = Math.PI;
    g1.userData.setSeat?.(0.74, 0);
    pose(g1, 'sip', 'cup');
    const g2 = person(ctx, 'player', 0);
    g2.position.set(0.9, 0, 1.3);
    g2.rotation.y = Math.PI;
    g2.userData.setSeat?.(0.74, 0);
    pose(g2, 'sit', null);
    live.add(tender, g1, g2);
  }
  // 灯泡（一直挂着；夜里由 daylight 点亮：userData.night）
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
        for (const m of bulbs) m.material = on ? bulbMat : offMat;
      },
      pool: () => [x, z + 0.3, 4.5, 3] as [number, number, number, number],
    };
    open.add(lamps);
  }
  const b: Built = { closed, open, live };
  const f = wrap(ctx, 'bar', x, z, { x0: -2.4, x1: 2.4, z0: -1.7, z1: 1.9 }, 's3-cert', b, [0, 1.6], [[0, -0.3, 1.9]]);
  f.root.add(shell);
  return { ...f, lamps };
}

/** 赛事台（裁判证）：关着 = 空桌子盖着防尘布；开着 = 报名桌 + 一块签表板（木框白板、几道"签"）+ 奖杯 */
export function refDesk(ctx: Ctx, x: number, z: number): Facility {
  const closed = new THREE.Group();
  {
    const p = new Parts();
    p.box('canvas', 2.2, 0.85, 0.9, 0, 0.42, 0.3);
    p.box('timber', 0.12, 1.8, 0.12, -1.3, 0.9, -0.6);
    p.box('timber', 0.12, 1.8, 0.12, 1.3, 0.9, -0.6);
    p.box('concrete', 2.5, 1.2, 0.08, 0, 1.3, -0.6);
    p.build(ctx, closed);
  }
  const open = new THREE.Group();
  {
    const p = new Parts();
    p.box('timber', 2.2, 0.08, 0.9, 0, 0.78, 0.3);
    p.box('counter', 2.3, 0.6, 0.95, 0, 0.45, 0.3);
    p.box('timber', 0.12, 1.8, 0.12, -1.3, 0.9, -0.6);
    p.box('timber', 0.12, 1.8, 0.12, 1.3, 0.9, -0.6);
    p.box('signPaint', 2.5, 1.2, 0.08, 0, 1.3, -0.6);
    // 签表：几道横线 + 往中间收的竖线（深蓝）
    for (let i = 0; i < 4; i++) p.box('counter', 0.5, 0.09, 0.04, -0.85, 1.75 - i * 0.28, -0.54);
    for (let i = 0; i < 4; i++) p.box('counter', 0.5, 0.09, 0.04, 0.85, 1.75 - i * 0.28, -0.54);
    for (let i = 0; i < 2; i++) p.box('counter', 0.4, 0.09, 0.04, -0.4, 1.61 - i * 0.56, -0.54);
    for (let i = 0; i < 2; i++) p.box('counter', 0.4, 0.09, 0.04, 0.4, 1.61 - i * 0.56, -0.54);
    p.box('flowerYellow', 0.3, 0.09, 0.04, 0, 1.33, -0.54);
    // 奖杯
    p.box('flowerYellow', 0.3, 0.32, 0.3, 0.6, 1.0, 0.3);
    p.box('flowerYellow', 0.14, 0.18, 0.14, 0.6, 1.24, 0.3);
    p.box('flowerYellow', 0.42, 0.1, 0.42, 0.6, 1.36, 0.3);
    // 一摞号码布
    p.box('clothWhite', 0.5, 0.12, 0.36, -0.5, 0.88, 0.35);
    p.build(ctx, open);
  }
  const live = new THREE.Group();
  const b: Built = { closed, open, live };
  return wrap(ctx, 'ref', x, z, { x0: -1.9, x1: 1.9, z0: -1.2, z1: 1.4 }, 's3-cert', b, [0, 1.3], [[0, 0, 1.4]]);
}

const posterTex = new Map<string, THREE.Texture>();
/** 广告：像素画（不写字）—— 金色太阳、一颗大网球、两棵棕榈、红土色的场地、一个往上的箭头 */
function poster(kind: 'ad' | 'blank'): THREE.Texture {
  const hit = posterTex.get(kind);
  if (hit) return hit;
  const W = 56;
  const H = 26;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  if (kind === 'blank') {
    g.fillStyle = '#d8d0bc';
    g.fillRect(0, 0, W, H);
    g.fillStyle = '#bdb3a0';
    for (let i = 0; i < 9; i++) g.fillRect((i * 13) % W, (i * 7) % H, 5, 2);
  } else {
    g.fillStyle = '#7cc6e0';
    g.fillRect(0, 0, W, H);
    g.fillStyle = '#ffe08a';
    g.fillRect(0, 0, W, 6);
    g.fillStyle = '#f6c14a';
    g.beginPath();
    g.arc(44, 7, 5, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#d46a44';
    g.fillRect(0, 18, W, 8);
    g.fillStyle = '#fff0c4';
    g.fillRect(4, 21, W - 8, 1);
    g.fillStyle = '#4a9a5a';
    for (const px of [6, 50]) {
      g.fillRect(px, 9, 2, 9);
      g.fillRect(px - 3, 7, 8, 3);
    }
    g.fillStyle = '#d8f06a';
    g.beginPath();
    g.arc(26, 12, 7, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#fff8e0';
    g.lineWidth = 1;
    g.beginPath();
    g.arc(20, 12, 5, -1, 1);
    g.stroke();
    g.beginPath();
    g.arc(32, 12, 5, Math.PI - 1, Math.PI + 1);
    g.stroke();
    g.fillStyle = '#2c2848';
    g.fillRect(0, 0, W, 1);
    g.fillRect(0, H - 1, W, 1);
  }
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.colorSpace = THREE.NoColorSpace;
  posterTex.set(kind, t);
  return t;
}

/** 大门外的广告牌（认识总编）：两根木柱一块大牌。关着 = 旧的空板子；钥匙到手 = 干净的空板；登了广告 = 贴上画 */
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
    [0, 1.4],
    [
      [-2.2, -0.1, 0.4],
      [2.2, -0.1, 0.4],
    ],
  );
  f.root.add(shell);
  return { ...f, setAd: (on) => (ad.visible = on) };
}

/** 青训角（认识校队教练）：一块小场（9 × 4.5 米，硬地蓝 + 白线）。关着 = 没有网、网卷在一边；开着 = 矮网 + 锥桶 + 一筐球；工作日下午两个孩子 + 教练 */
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
    p.box('net', 0.5, 0.4, 1.4, -W / 2 - 0.6, 0.2, 0.8);
    p.box('metal', 0.1, 0.1, 1.8, -W / 2 - 0.9, 0.05, 0.6);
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
    const hop = ballHopper({ ...ctx, variant: 1 } as unknown as BaseCtx);
    hop.position.set(-W / 2 - 0.6, 0, -D / 2 + 0.6);
    open.add(hop);
  }
  const live = new THREE.Group();
  {
    const k1 = person(ctx, 'kid', 0);
    k1.position.set(-2.6, 0, 0.3);
    k1.rotation.y = Math.PI / 2;
    pose(k1, 'forehand', 'racket');
    const k2 = person(ctx, 'kid', 1);
    k2.position.set(2.8, 0, -0.4);
    k2.rotation.y = -Math.PI / 2;
    pose(k2, 'backhand', 'racket');
    const co = person(ctx, 'coach', 0);
    co.position.set(0.6, 0, D / 2 + 0.9);
    co.rotation.y = Math.PI;
    pose(co, 'idle', null);
    live.add(k1, k2, co);
  }
  const b: Built = { closed, open, live };
  const f = wrap(
    ctx,
    'junior',
    x,
    z,
    { x0: -W / 2 - 1.2, x1: W / 2 + 0.6, z0: -D / 2 - 0.6, z1: D / 2 + 0.6 },
    's3-who',
    b,
    [0, D / 2 + 1.2],
    [],
  );
  f.root.add(shell);
  return f;
}

/** 1994 年的老记分牌（戴尔信你）：一块俱乐部蓝的大木牌立在两根木柱上，盖着防尘布；开着 = 揭开，奶油色的数字（一组 9-4），顶上一盏灯 */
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
    p.box('canvas', 3.0, 1.7, 0.3, 0, 2.0, 0.05);
    p.box('canvas', 3.1, 0.4, 0.4, 0, 1.15, 0.08);
    p.build(ctx, closed);
  }
  const open = new THREE.Group();
  {
    const p = new Parts();
    p.box('counter', 2.9, 1.5, 0.16, 0, 2.05, 0);
    p.box('timber', 3.1, 0.14, 0.24, 0, 2.86, 0);
    // 两位数字（像素字形 9、4），每格 0.12 米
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
    // 顶上的小灯
    p.box('ironwork', 0.12, 0.3, 0.12, 0, 3.05, 0.1);
    p.box('flowerYellow', 0.3, 0.14, 0.26, 0, 3.2, 0.2, 0, { lightUp: 1, bands: [0, 0.1] });
    p.build(ctx, open);
  }
  const live = new THREE.Group();
  const b: Built = { closed, open, live };
  const f = wrap(
    ctx,
    'oldboard',
    x,
    z,
    { x0: -2.0, x1: 2.0, z0: -0.8, z1: 1.2 },
    's3-who',
    b,
    [0, 1.3],
    [
      [-1.4, 0, 0.3],
      [1.4, 0, 0.3],
    ],
  );
  f.root.add(shell);
  return f;
}

/** 对墙（看过对墙的孩子）：一面土坯矮墙（6 × 3 米），朝镜头一面刷着白网线。关着 = 墙脚堆着沙、没有线；开着 = 白线刷新；黄昏那个孩子来对墙打 */
export function wall(ctx: Ctx, x: number, z: number): Facility {
  const W = 6;
  const shell = new THREE.Group();
  {
    const p = new Parts();
    p.box('adobe', W, 3.0, 0.45, 0, 1.5, 0);
    p.box('adobe', W + 0.2, 0.18, 0.55, 0, 3.05, 0);
    p.build(ctx, shell);
  }
  const closed = new THREE.Group();
  {
    const p = new Parts();
    p.box('sandHigh', 2.4, 0.4, 0.9, -1.2, 0.2, 0.6);
    p.box('sandHigh', 1.2, 0.25, 0.6, 1.6, 0.12, 0.5);
    p.build(ctx, closed);
  }
  const open = new THREE.Group();
  {
    const p = new Parts();
    p.box('clothWhite', W - 0.3, 0.13, 0.04, 0, 0.92, 0.25, 0, FLAT);
    p.box('clothWhite', 0.13, 0.9, 0.04, -1.5, 1.5, 0.25, 0, FLAT);
    p.box('clothWhite', 0.13, 0.9, 0.04, 1.5, 1.5, 0.25, 0, FLAT);
    p.build(ctx, open);
  }
  const live = new THREE.Group();
  const k = person(ctx, 'kid', 2);
  k.position.set(0.4, 0, 3.0);
  k.rotation.y = Math.PI;
  pose(k, 'forehand', 'racket');
  live.add(k);
  const ball = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.18), ctx.mat('ball', { lightUp: 0.6 }));
  live.add(ball);
  const b: Built = {
    closed,
    open,
    live,
    update(_dt, t) {
      // 球在墙和孩子之间来回（周期 = 正手一遍 1.1 秒）
      const ph = (t / 1.1) % 1;
      const k2 = ph < 0.5 ? ph * 2 : 2 - ph * 2;
      ball.position.set(0.15, 0.7 + Math.sin(ph * Math.PI * 2) * 0.25 + 0.4 * Math.sin(k2 * Math.PI), 0.4 + k2 * 2.2);
    },
  };
  const f = wrap(
    ctx,
    'wall',
    x,
    z,
    { x0: -3.4, x1: 3.4, z0: -0.6, z1: 3.6 },
    's3-been',
    b,
    [0, 2.2],
    [
      [-2, 0, 0.5],
      [0, 0, 0.5],
      [2, 0, 0.5],
    ],
  );
  f.root.add(shell);
  return f;
}
