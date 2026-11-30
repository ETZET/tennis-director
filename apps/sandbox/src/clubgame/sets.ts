// 专门的一幕的布景（ART-STAGE）：每一幕背后是那个房间真实的一角，不是一块平墙。
// 一个"角"= 地板 + 背后一面墙 + 从墙角朝镜头拐过来的一面侧墙（整组绕 y 转 φ：背墙右头近、左头远，墙角是最深的那一点，
// 侧墙背光落暗档 → 一眼读出是屋子的一角）。墙接投影：前面的人、机器的影子落在墙上 = 景深。
// 房间里的东西和世界里那间对得上（同一批资产、同样的颜色：clinic-space.md 的表）；近处的英雄物件另画（clubvista/assets/stage-*.ts）。
//   门诊：hall 走廊（全身像、递东西）、video 录像室、fit 体能室、string 穿线间、store 器材库
//   前台：yard 凉棚下的露台（全身像、几个站）、counter 隔着柜台往外看（柜台那一幕）
// 坐标：一幕自己的（原点在地上，+z 朝镜头）；墙角 (cx, cz)，背墙沿 (cos φ, sin φ) 往右前方走，侧墙沿 (−sin φ, cos φ) 往左前方走。
import * as THREE from 'three';
import type { Elem } from '../clubsite/render/toon';
import { COL, FACE, noCast, type Ramp, ROUND, sk, TOP, WALL } from '../clubvista/assets/stage-kit';
import type { AssetCtx } from '../clubvista/ctx';
import { EL } from '../clubvista/palette';

export interface SetDeps {
  ctx: AssetCtx;
  asset(id: string, v?: number): THREE.Object3D | null;
}

/** 墙面的元素：大块抹灰（没有缝），近看一块块深浅 */
const STUCCO: Elem = { kind: 'stones', size: [24, 12], seam: 0, hi: 0, contrast: [0.5, 0.3] };
/** 吸音板、软木：小块、浅缝 */
const QUILT: Elem = { kind: 'stones', size: [6, 6], seam: 0.5, hi: 0.3, contrast: [0.5, 0.5, 0.3] };

interface CornerSpec {
  /** 墙角在这一幕的哪（地面 x, z） */
  at: [number, number];
  /** 整个角绕 y 转多少（弧度，正 = 背墙右头往镜头这边来） */
  phi: number;
  /** 地板的材质（会所的地板，带元素） */
  floor: 'floorOak' | 'floorWood' | 'floorCool' | 'floorConcrete' | 'gymMat';
  /** 墙裙（下半截）的颜色；不给 = 整面一样 */
  dado?: Ramp;
  /** 背墙、侧墙的长度（米） */
  back?: number;
  side?: number;
  /** 墙高 */
  h?: number;
}

/** 一个角：返回 { g, wall(x, y) → 背墙上 x 米处、离地 y 米的一点（角的本地坐标）, side(z, y) } */
function corner(d: SetDeps, o: CornerSpec) {
  const k = sk(d.ctx);
  const g = new THREE.Group();
  g.name = 'set-corner';
  const L = o.back ?? 7;
  const S = o.side ?? 7;
  const H = o.h ?? 4.6;
  const floorEl =
    o.floor === 'floorOak'
      ? EL.oak
      : o.floor === 'floorWood'
        ? EL.plank
        : o.floor === 'floorCool'
          ? EL.tileCool
          : o.floor === 'floorConcrete'
            ? EL.concrete
            : undefined;
  // 近景里的地板（下半屏一大块）要比世界里更安静：缝和深浅收到三成
  const floorM = k.pal(o.floor, floorEl ? { elem: { ...floorEl, contrast: [0.22, 0.18, 0.12] } } : {});
  // 地板：从墙角往右、往前铺满（一幕的下半屏都是它）
  k.box(floorM, L + 6, 0.04, S + 6, (L + 6) / 2 - 3, -0.04, (S + 6) / 2);
  const wallM = k.pal('stucco', { ...WALL, elem: STUCCO });
  // 侧墙背光：比背墙再深一档（同一家冷紫，靠这一档读出墙角）
  const sideM = k.m('ironwork', [0x5e4a6e, 0x52405f, 0x45364f], { ...WALL, elem: STUCCO });
  // 背墙（沿 +x）、侧墙（沿 +z），厚 0.2，里面朝 +z / +x
  k.box(wallM, L, H, 0.2, L / 2, 0, -0.1);
  k.box(sideM, 0.2, H, S, -0.1, 0, S / 2);
  // 踢脚（深）+ 墙裙（下半截另一色）+ 一道木压条
  const kick = k.m('timber', [0x6a4a5a, 0x4a3450, 0x2a2038], { ...FACE, noShadowReceive: false });
  k.box(kick, L, 0.12, 0.03, L / 2, 0, 0.015);
  k.box(kick, 0.03, 0.12, S, 0.015, 0, S / 2);
  if (o.dado) {
    const dado = k.m('ironwork', o.dado, { ...WALL, edge: 0.1 });
    k.box(dado, L, 0.95, 0.02, L / 2, 0.12, 0.01);
    k.box(k.m('ironwork', o.dado, { ...WALL, bands: [0.6, 0.95] }), 0.02, 0.95, S, 0.01, 0.12, S / 2);
    const rail = k.m('wood', COL.honey, { ...FACE, noShadowReceive: false, convex: 0.4 });
    k.box(rail, L, 0.05, 0.04, L / 2, 1.07, 0.02);
    k.box(rail, 0.04, 0.05, S, 0.02, 1.07, S / 2);
  }
  // 墙角一根竖的护角条（亮边 = 角）
  k.box(k.m('ironwork', [0xc8c0d8, 0x9a92b4, 0x5a5480], FACE), 0.05, H, 0.05, 0.02, 0, 0.02);
  g.add(k.done('room'));
  g.rotation.y = -o.phi;
  g.position.set(o.at[0], 0, o.at[1]);
  /** 摆一件东西：背墙上 x 米、离墙 dz 米（贴墙 = 0）、离地 y */
  const onBack = (obj: THREE.Object3D, x: number, dz = 0, y = 0, yaw = 0) => {
    obj.position.set(x, y, dz);
    obj.rotation.y = yaw;
    g.add(obj);
    return obj;
  };
  /** 侧墙上：离墙角 z 米、离墙 dx 米，朝 +x（转 π/2 让本地 +z 朝屋里） */
  const onSide = (obj: THREE.Object3D, z: number, dx = 0, y = 0) => {
    obj.position.set(dx, y, z);
    obj.rotation.y = Math.PI / 2;
    g.add(obj);
    return obj;
  };
  return { g, k, onBack, onSide };
}

/** 一件资产（建不出来 = 空组） */
const A = (d: SetDeps, id: string, v = 0, s = 1) => {
  const o = d.asset(id, v) ?? new THREE.Group();
  o.scale.setScalar(s);
  return o;
};

// ── 墙上的小东西（近景细节：1～3 厘米一格）──────────────────────────────────────────

/** 一块软木告示板：木框、几张钉着的纸（几行墨线 / 一个图形，不写字）、彩色图钉 */
function noticeBoard(ctx: AssetCtx, w = 0.9, h = 0.6) {
  const k = sk(ctx);
  const frame = k.m('wood', COL.teak, FACE);
  const cork = k.m('wood', COL.cork, { ...FACE, elem: QUILT });
  k.box(frame, w, h, 0.03, 0, 0, 0);
  k.box(cork, w - 0.06, h - 0.06, 0.02, 0, 0.03, 0.02);
  const paper = k.m('clothWhite', COL.paper, FACE);
  const paperY = k.m('clothWhite', [0xfff0a8, 0xf0d880, 0x9a8a80], FACE);
  const ink = k.m('ironwork', COL.ink, { ...FACE, edge: 0 });
  const pins = [COL.red, COL.blue, COL.yellow, COL.green];
  const sheets: [number, number, number, number, number][] = [
    [-0.27, 0.12, 0.22, 0.3, 0],
    [0.0, 0.2, 0.2, 0.26, 1],
    [0.25, 0.08, 0.24, 0.32, 0],
    [-0.05, 0.06, 0.14, 0.1, 1],
  ];
  sheets.forEach(([x, y, sw, sh, yel], i) => {
    if (sw * 1.9 > w) return;
    k.box(yel ? paperY : paper, sw, sh, 0.006, x * (w / 0.9), y, 0.035);
    for (let r = 0; r < 4 && (r + 1) * 0.05 < sh - 0.04; r++)
      k.box(ink, sw * (r % 2 ? 0.55 : 0.75), 0.012, 0.004, x * (w / 0.9) - sw * 0.05, y + sh - 0.06 - r * 0.05, 0.04);
    k.cyl(k.m('clothRed', pins[i % pins.length], ROUND), 0.014, 0.02, x * (w / 0.9), y + sh - 0.03, 0.04, 6);
  });
  return k.done('notice');
}

/** 墙上的圆钟：奶白钟面、12 道刻度、两根针、深色边 */
function wallClock(ctx: AssetCtx, r = 0.16) {
  const k = sk(ctx);
  k.disc(k.m('ironwork', COL.black, ROUND), r, 0.04, 0, 0, 0.02, 16);
  k.disc(k.m('clothWhite', COL.paper, { ...FACE, lightUp: 0.9 }), r * 0.85, 0.01, 0, 0, 0.045, 16);
  const ink = k.m('ironwork', COL.ink, { ...FACE, edge: 0 });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const L = i % 3 ? 0.012 : 0.022;
    k.box(ink, 0.012, L, 0.004, Math.sin(a) * r * 0.72, Math.cos(a) * r * 0.72 - L / 2, 0.05);
  }
  k.geo(ink, new THREE.BoxGeometry(0.014, r * 0.5, 0.004).translate(0, r * 0.25, 0.055).rotateZ(-0.5));
  k.geo(
    k.m('clothRed', COL.red, FACE),
    new THREE.BoxGeometry(0.01, r * 0.7, 0.004).translate(0, r * 0.35, 0.058).rotateZ(2.2),
  );
  return k.done('clock');
}

/** 灭火器：红瓶、黑管、铜阀，挂在墙上的托架里 */
function extinguisher(ctx: AssetCtx) {
  const k = sk(ctx);
  const red = k.m('clothRed', COL.red, ROUND);
  k.cyl(red, 0.07, 0.42, 0, 0, 0.08, 10);
  k.cyl(k.m('brass', COL.brass, ROUND), 0.03, 0.06, 0, 0.42, 0.08, 8);
  k.box(k.m('ironwork', COL.black, FACE), 0.12, 0.025, 0.03, 0.02, 0.5, 0.08);
  k.box(k.m('ironwork', COL.black, FACE), 0.02, 0.3, 0.02, -0.075, 0.12, 0.1);
  k.box(k.m('clothWhite', COL.paper, FACE), 0.08, 0.1, 0.004, 0, 0.18, 0.15);
  k.box(k.m('ironwork', COL.steel, FACE), 0.16, 0.04, 0.06, 0, 0.0, 0.05);
  return k.done('extinguisher');
}

/** 一扇门：木门框、门板两块凹板、上半一块玻璃（亮）、铜把手 */
function door(ctx: AssetCtx, w = 0.95, h = 2.1) {
  const k = sk(ctx);
  const frame = k.m('wood', COL.honey, FACE);
  const leaf = k.m('wood', COL.teak, FACE);
  const panel = k.m('wood', [0xc08a60, 0x9a6a4a, 0x52384e], FACE);
  k.box(frame, w + 0.16, h + 0.08, 0.06, 0, 0, 0.02);
  k.box(leaf, w, h, 0.05, 0, 0, 0.04);
  k.box(k.glow('glass', 0xa8d8f0), w * 0.55, h * 0.26, 0.01, 0, h * 0.62, 0.07);
  k.box(frame, w * 0.6, 0.03, 0.02, 0, h * 0.6, 0.07);
  k.box(frame, w * 0.6, 0.03, 0.02, 0, h * 0.62 + h * 0.26, 0.07);
  k.box(panel, w * 0.62, h * 0.36, 0.01, 0, h * 0.1, 0.07);
  k.box(k.m('brass', COL.brass, ROUND), 0.1, 0.03, 0.04, w * 0.36, h * 0.47, 0.09);
  k.box(k.m('brass', COL.brass, ROUND), 0.04, 0.1, 0.02, w * 0.4, h * 0.44, 0.07);
  return k.done('door');
}

/** 吊着的长灯（发光的一条，两根吊线） */
function tubeLamp(ctx: AssetCtx, w = 1.2) {
  const k = sk(ctx);
  k.box(k.m('ironwork', COL.steel, FACE), w, 0.06, 0.14, 0, 0.03, 0);
  k.box(k.glow('glass', 0xfff4d0), w - 0.06, 0.03, 0.1, 0, 0.0, 0);
  for (const s of [-1, 1]) k.box(k.m('ironwork', COL.dark, FACE), 0.01, 0.6, 0.01, s * w * 0.4, 0.09, 0);
  return k.done('tube');
}

/** 一扇窗（外面是亮的天）：窗框、两扇、窗台；blinds = 一道道百叶 */
function windowPane(ctx: AssetCtx, w = 1.2, h = 1.1, blinds = true) {
  const k = sk(ctx);
  const frame = k.m('ironwork', [0xf0ece4, 0xc8c0d0, 0x7a74a0], FACE);
  k.box(frame, w + 0.1, h + 0.1, 0.06, 0, -0.05, 0.02);
  k.box(k.glow('glass', 0xc8ecff), w, h * 0.55, 0.01, 0, h * 0.45, 0.055);
  k.box(k.glow('glass', 0xe8f6ff), w, h * 0.45, 0.01, 0, 0, 0.055);
  k.box(frame, 0.04, h, 0.03, 0, 0, 0.06);
  k.box(frame, w + 0.2, 0.05, 0.12, 0, -0.08, 0.06);
  if (blinds) {
    const sl = k.m('clothWhite', [0xfaf6ee, 0xdcd8e4, 0x8a88b0], { ...FACE, lightUp: 0.8 });
    for (let i = 0; i < 7; i++) k.box(sl, w, 0.025, 0.02, 0, h - 0.04 - i * 0.065, 0.08);
    k.box(sl, 0.01, h * 0.5, 0.01, w * 0.42, h * 0.45, 0.09);
  }
  return k.done('window');
}

/** 地上一块斜的亮斑（窗户照进来的光）：比地板亮一档的平片，硬边 */
function sunPatch(ctx: AssetCtx, ramp: Ramp, pts: [number, number][]) {
  const k = sk(ctx);
  const v = pts.map(([x, z]) => new THREE.Vector2(x, -z));
  if (THREE.ShapeUtils.isClockWise(v)) v.reverse();
  const sh = new THREE.Shape(v);
  const geo = new THREE.ShapeGeometry(sh).rotateX(-Math.PI / 2).translate(0, 0.002, 0);
  k.geo(k.m('clothWhite', ramp, { ...TOP, edge: 0 }), geo);
  return k.done('sun');
}

// ── 门诊的房间 ──────────────────────────────────────────────────────────────────────

export type ClinicRoom = 'hall' | 'video' | 'fit' | 'string' | 'store';

/**
 * 门诊的一个角。hall：走廊（冷灰砖、墙裙、长椅、门、门牌、告示板、钟、龙舌兰）；video：录像室（橡木地、发球区、吸音板、软箱灯、
 * 录像桌、球车）；fit：体能室（蓝胶垫、窗、肋木、哑铃架、击球网、测速雷达）；string：穿线间（橡木地、线架、工作台）；
 * store：器材库（水泥地、管子、吊灯、纸箱、冰柜）
 */
export function clinicRoom(d: SetDeps, room: ClinicRoom): THREE.Group {
  const out = new THREE.Group();
  out.name = `set-${room}`;
  if (room === 'hall') {
    // 全身像的镜头近（人像 portraitView：一屏宽 1.3～1.5 米、看到地上 2.2 米高），墙上的东西都摆在人头两边、画面里：
    // 墙角在左边缘，左边一只钟、右边门牌（理疗的十字）、右边门框露半扇；人身后一条长椅、右下一盆龙舌兰
    const c = corner(d, { at: [-0.62, -1.35], phi: 0.42, floor: 'floorCool', dado: [0x7aa0a8, 0x5a7e94, 0x34486e] });
    out.add(c.g);
    c.onBack(A(d, 'bench'), 0.5, 0.32);
    // （画面上沿 15% 是界面：日钟、名牌、钱，墙上的东西都放在 1.75 米以下）
    c.onBack(wallClock(d.ctx, 0.12), 0.14, 0.03, 1.5);
    c.onBack(A(d, 'clinic-plaque', 4, 0.75), 1.12, 0.08, 1.38);
    c.onBack(door(d.ctx), 1.75, 0.0);
    c.onBack(A(d, 'pot', 0, 0.7), 1.3, 0.35);
    c.onBack(A(d, 'agave', 0, 0.4), 1.3, 0.35, 0.6);
    // 侧墙（左边缘一条暗的）：一只灭火器
    c.onSide(extinguisher(d.ctx), 0.9, 0.03, 0.5);
    out.add(runner(d.ctx));
  } else if (room === 'video') {
    const c = corner(d, { at: [-1.05, -1.9], phi: 0.38, floor: 'floorOak', back: 8 });
    out.add(c.g);
    // 背墙：一片深色吸音板（软的一格格）、墙上一台大屏（挥拍的剪影 + 时间轴）
    const k = sk(d.ctx);
    const foam = k.m('ironwork', [0x5a5a86, 0x46467a, 0x2c2c56], { ...WALL, elem: QUILT });
    k.box(foam, 2.6, 2.0, 0.06, 1.7, 0.7, 0.03);
    for (let i = 0; i < 6; i++) k.box(foam, 0.04, 2.0, 0.08, 0.5 + i * 0.48, 0.7, 0.05);
    const tv = k.done('foam');
    c.onBack(tv, 0, 0, 0);
    c.onBack(videoScreen(d.ctx), 1.75, 0.08, 1.55);
    // 录像桌（两台显示器）在右边，软箱灯在墙角，一车球
    c.onBack(A(d, 'clinic-video-desk'), 3.3, 0.45);
    c.onBack(A(d, 'clinic-softbox'), 0.45, 0.5, 0, 0.6);
    c.onSide(A(d, 'ball-cart', 0, 0.85), 2.2, 0.5);
    c.onSide(noticeBoard(d.ctx, 0.6, 0.5), 3.2, 0.03, 1.3);
    c.onSide(A(d, 'clinic-plaque', 2, 0.8), 1.0, 0.08, 1.5);
  } else if (room === 'fit') {
    const c = corner(d, { at: [-1.0, -1.7], phi: 0.4, floor: 'gymMat', back: 8 });
    out.add(c.g);
    // 背墙一扇大窗（百叶）+ 地上的光斑；肋木、哑铃架；墙角击球网；侧墙测速雷达、敏捷梯
    c.onBack(windowPane(d.ctx, 1.4, 1.2), 1.95, 0.02, 1.05);
    c.onBack(wallBars(d.ctx), 0.55, 0.0);
    c.onBack(dumbbellRack(d.ctx), 3.35, 0.25);
    c.onBack(
      sunPatch(
        d.ctx,
        [0x8ab8f0, 0x6c98dc, 0x4a68a8],
        [
          [1.2, 0.05],
          [2.7, 0.05],
          [3.3, 1.5],
          [1.8, 1.5],
        ],
      ),
      0,
      0,
      0,
    );
    c.onSide(A(d, 'clinic-radar'), 1.9, 0.55);
    c.onSide(A(d, 'clinic-plaque', 3, 0.8), 1.0, 0.08, 1.5);
    c.onBack(medBalls(d.ctx), 2.65, 0.35);
    const lad = A(d, 'clinic-ladder', 0, 0.9);
    lad.position.set(-0.2, 0.005, 1.15);
    lad.rotation.y = Math.PI / 2 - 0.3;
    out.add(lad);
  } else if (room === 'string') {
    const c = corner(d, { at: [-1.0, -1.15], phi: 0.3, floor: 'floorOak' });
    out.add(c.g);
    // 背墙：线架（洞洞板 + 线卷，世界里那件）、拍子墙；墙前一张工作台（线卷、剪子、锥子、钳子、一盒扣眼）
    c.onBack(A(d, 'clinic-string-wall'), 0.75, 0.2);
    c.onBack(racketPegs(d.ctx), 1.95, 0.02, 1.1);
    c.onBack(workbench(d.ctx), 2.1, 0.32);
    c.onSide(A(d, 'clinic-plaque', 0, 0.8), 0.9, 0.08, 1.5);
  } else {
    const c = corner(d, { at: [-1.25, -0.75], phi: 0.22, floor: 'floorConcrete', back: 8, h: 5 });
    out.add(c.g);
    // 器材库：顶上一根管子、一盏吊灯；墙角一摞纸箱、冰柜在侧墙
    c.onBack(noCast(pipes(d.ctx)), 0, 0.12, 2.75);
    c.onBack(boxStack(d.ctx, 3), 0.22, 0.25);
    out.add(storeFloor(d.ctx));
  }
  return out;
}

/** 走廊里一条长地毯（深蓝、两道边、两头一排穗），从背墙一直铺到镜头前 */
function runner(ctx: AssetCtx) {
  const k = sk(ctx);
  const rug = k.m('clothBlue', [0x5a6aa8, 0x46538c, 0x2c3462], { ...TOP, edge: 0.1 });
  const band = k.m('clothRed', [0xe08a6a, 0xb8645e, 0x6a3a58], { ...TOP, edge: 0 });
  const g = new THREE.Group();
  k.box(rug, 1.0, 0.012, 4.2, 0, 0, 0);
  for (const s of [-1, 1]) k.box(band, 0.05, 0.014, 4.1, s * 0.4, 0, 0);
  for (let i = 0; i < 12; i++) k.box(k.m('clothWhite', COL.cream, TOP), 0.03, 0.012, 0.06, -0.44 + i * 0.08, 0, 2.12);
  g.add(k.done('runner'));
  g.position.set(0.05, 0, 0.6);
  g.rotation.y = -0.12;
  return g;
}

/** 器材库地上：一道黄色的禁停线（货架前留出来的通道）、一只两级的踏凳、一辆搬运小车上两只箱子 */
function storeFloor(ctx: AssetCtx) {
  const k = sk(ctx);
  const yel = k.m('clothTeal', COL.yellow, { ...TOP, edge: 0 });
  k.box(yel, 2.6, 0.008, 0.06, 0, 0, 0.62);
  const steel = k.m('metal', COL.steel, { ...FACE, convex: 0.3, noShadowReceive: false });
  const tread = k.m('ironwork', COL.black, TOP);
  // 踏凳（左前）
  k.box(steel, 0.42, 0.04, 0.3, -1.0, 0.0, 1.1);
  k.box(tread, 0.4, 0.03, 0.16, -1.0, 0.22, 1.16);
  k.box(tread, 0.4, 0.03, 0.16, -1.0, 0.44, 1.02);
  for (const s of [-1, 1])
    k.geo(steel, new THREE.BoxGeometry(0.03, 0.5, 0.03).rotateX(0.25).translate(-1.0 + s * 0.2, 0.24, 1.08));
  // 搬运小车（右前）+ 两只纸箱
  const card = k.m('wood', [0xe8b880, 0xc08a60, 0x6a4a58], FACE);
  k.box(k.m('clothBlue', COL.blue, { ...FACE, noShadowReceive: false }), 0.5, 0.05, 0.36, 1.05, 0.06, 1.05);
  for (const x of [0.85, 1.25]) k.cyl(tread, 0.04, 0.06, x, 0, 1.05, 8);
  k.box(steel, 0.03, 0.7, 0.03, 1.29, 0.1, 0.9);
  k.cylX(steel, 0.015, 0.4, 1.06, 0.8, 0.9, 6);
  k.box(card, 0.4, 0.26, 0.3, 1.04, 0.11, 1.05);
  k.box(card, 0.32, 0.2, 0.26, 1.02, 0.37, 1.04);
  k.box(k.m('clothWhite', COL.paper, FACE), 0.12, 0.08, 0.004, 0.95, 0.2, 1.2);
  return k.done('store-floor');
}

/** 录像室墙上的大屏：深色外框、屏上一个挥拍的剪影（几格）、底下一条时间轴 + 红播放头 */
function videoScreen(ctx: AssetCtx) {
  const k = sk(ctx);
  k.box(k.m('ironwork', COL.black, FACE), 1.3, 0.78, 0.05, 0, 0, 0);
  k.box(k.glow('glass', 0x2a4a5a), 1.2, 0.68, 0.01, 0, 0.05, 0.03);
  const fig = k.glow('glass', 0x8cf0c8);
  // 剪影：头、身、拍子（斜）
  k.box(fig, 0.07, 0.07, 0.005, -0.1, 0.5, 0.04);
  k.box(fig, 0.09, 0.18, 0.005, -0.1, 0.3, 0.04);
  k.box(fig, 0.04, 0.16, 0.005, -0.14, 0.14, 0.04);
  k.box(fig, 0.04, 0.16, 0.005, -0.05, 0.14, 0.04);
  k.geo(fig, new THREE.BoxGeometry(0.03, 0.22, 0.005).rotateZ(-0.9).translate(0.04, 0.42, 0.04));
  k.geo(fig, new THREE.BoxGeometry(0.09, 0.11, 0.005).rotateZ(-0.9).translate(0.15, 0.5, 0.04));
  // 三格缩略图 + 时间轴
  for (let i = 0; i < 3; i++) k.box(k.glow('glass', 0x4a7a8a), 0.16, 0.1, 0.005, 0.32, 0.48 - i * 0.14, 0.04);
  k.box(k.glow('glass', 0x6a8a9a), 1.0, 0.015, 0.005, 0, 0.1, 0.04);
  k.box(k.glow('glass', 0xff6a5a), 0.02, 0.06, 0.005, -0.12, 0.08, 0.045);
  return k.done('screen');
}

/** 肋木（体能室墙上的木梯格） */
function wallBars(ctx: AssetCtx) {
  const k = sk(ctx);
  const wood = k.m('wood', COL.honey, { ...ROUND, noShadowReceive: false });
  for (const x of [-0.42, 0.42]) k.box(wood, 0.07, 2.4, 0.06, x, 0, 0.05);
  for (let i = 0; i < 14; i++) k.cylX(wood, 0.018, 0.84, 0, 0.16 + i * 0.16, 0.06, 6);
  return k.done('bars');
}

/** 哑铃架：两层斜板、一排哑铃（彩色的头） */
function dumbbellRack(ctx: AssetCtx) {
  const k = sk(ctx);
  const steel = k.m('metal', COL.dark, FACE);
  for (const x of [-0.5, 0.5]) k.box(steel, 0.05, 0.75, 0.4, x, 0, 0);
  k.box(steel, 1.05, 0.04, 0.3, 0, 0.35, 0.02);
  k.box(steel, 1.05, 0.04, 0.3, 0, 0.68, -0.04);
  const heads = [COL.blue, COL.yellow, COL.red, COL.green, COL.purple];
  heads.forEach((c, i) => {
    const m = k.m('clothBlue', c, ROUND);
    const x = -0.4 + i * 0.2;
    for (const [y, z] of [
      [0.42, 0.06],
      [0.75, 0.0],
    ] as const) {
      k.cylX(k.m('metal', COL.chrome, ROUND), 0.012, 0.16, x, y, z, 6);
      k.disc(m, 0.035 + i * 0.004, 0.04, x - 0.07, y, z, 8);
      k.disc(m, 0.035 + i * 0.004, 0.04, x + 0.07, y, z, 8);
    }
  });
  return k.done('dumbbells');
}

/** 两只药球 + 一块瑜伽垫卷 */
function medBalls(ctx: AssetCtx) {
  const k = sk(ctx);
  k.geo(k.m('clothRed', COL.coral, ROUND), new THREE.SphereGeometry(0.13, 10, 8).translate(0, 0.13, 0));
  k.geo(k.m('clothBlue', COL.navy, ROUND), new THREE.SphereGeometry(0.11, 10, 8).translate(0.28, 0.11, 0.08));
  k.cylX(k.m('clothTeal', COL.teal, ROUND), 0.08, 0.6, -0.1, 0.08, 0.3, 10);
  return k.done('balls');
}

/** 穿线间墙上的拍子挂钩：三把待穿的拍子（拍框 + 线床 + 握把）挂在木条上 */
function racketPegs(ctx: AssetCtx) {
  const k = sk(ctx);
  const wood = k.m('wood', COL.honey, FACE);
  k.box(wood, 1.2, 0.06, 0.04, 0, 0.9, 0.02);
  const frames = [COL.blue, COL.yellow, COL.black];
  frames.forEach((c, i) => {
    const x = -0.4 + i * 0.4;
    k.box(k.m('brass', COL.brass, ROUND), 0.02, 0.02, 0.06, x, 0.92, 0.05);
    const fm = k.m('clothTeal', c, ROUND);
    const n = 20;
    for (let j = 0; j < n; j++) {
      const a = (j / n) * Math.PI * 2;
      k.box(fm, 0.03, 0.03, 0.025, x + Math.sin(a) * 0.12, 0.6 + Math.cos(a) * 0.16, 0.06);
    }
    k.box(k.m('clothWhite', i === 2 ? COL.lime : COL.white, FACE), 0.2, 0.26, 0.004, x, 0.47, 0.055);
    k.box(fm, 0.03, 0.12, 0.025, x, 0.32, 0.06);
    k.box(k.m('clothTeal', COL.dark, FACE), 0.036, 0.2, 0.03, x, 0.12, 0.06);
  });
  return k.done('pegs');
}

/** 穿线间的工作台：木台面、两条腿、台上的线卷、剪子、锥子、钳子、扣眼盒、一卷手胶 */
function workbench(ctx: AssetCtx) {
  const k = sk(ctx);
  const top = k.m('wood', [0xf4bc78, 0xc88458, 0x664672], TOP);
  const body = k.m('wood', COL.honey, FACE);
  k.box(top, 1.6, 0.05, 0.6, 0, 0.88, 0);
  for (const x of [-0.72, 0.72]) k.box(body, 0.06, 0.88, 0.5, x, 0, 0);
  k.box(body, 1.5, 0.04, 0.5, 0, 0.18, 0);
  // 下层：两只塑料筐（扣眼、线头）
  k.box(k.m('clothBlue', COL.blue, FACE), 0.36, 0.14, 0.32, -0.4, 0.22, 0.02);
  k.box(k.m('clothRed', COL.coral, FACE), 0.36, 0.14, 0.32, 0.1, 0.22, 0.02);
  // 台面上
  const reel = (c: Ramp, x: number, z: number) => {
    k.disc(k.m('clothTeal', c, ROUND), 0.08, 0.06, x, 0.93 + 0.08, z, 12);
    k.disc(k.m('ironwork', COL.black, ROUND), 0.025, 0.065, x, 0.93 + 0.08, z, 8);
  };
  reel(COL.lime, -0.55, 0.1);
  reel(COL.orange, -0.36, 0.05);
  const steel = k.m('metal', COL.chrome, ROUND);
  // 剪刀（两片刀 + 两个红把）
  k.geo(steel, new THREE.BoxGeometry(0.18, 0.01, 0.025).rotateY(0.3).translate(-0.05, 0.935, 0.12));
  k.geo(steel, new THREE.BoxGeometry(0.18, 0.01, 0.025).rotateY(-0.1).translate(-0.05, 0.94, 0.12));
  k.cyl(k.m('clothRed', COL.red, ROUND), 0.025, 0.012, 0.06, 0.93, 0.17, 8);
  k.cyl(k.m('clothRed', COL.red, ROUND), 0.025, 0.012, 0.07, 0.93, 0.09, 8);
  // 钳子、锥子
  k.geo(
    k.m('clothBlue', COL.blue, ROUND),
    new THREE.BoxGeometry(0.12, 0.02, 0.03).rotateY(-0.4).translate(0.25, 0.94, 0.1),
  );
  k.geo(steel, new THREE.BoxGeometry(0.08, 0.015, 0.02).rotateY(-0.4).translate(0.34, 0.945, 0.06));
  k.cylX(k.m('wood', COL.wood, ROUND), 0.015, 0.09, 0.45, 0.945, 0.16, 6);
  k.cylX(steel, 0.005, 0.08, 0.54, 0.945, 0.16, 4);
  // 扣眼盒（一格格彩色）、一卷手胶、一只量尺
  k.box(k.m('clothWhite', COL.paper, TOP), 0.22, 0.04, 0.14, 0.55, 0.93, -0.12);
  const cols = [COL.red, COL.yellow, COL.blue, COL.green];
  for (const [i, c] of cols.entries()) k.box(k.m('clothTeal', c, TOP), 0.04, 0.02, 0.1, 0.47 + i * 0.055, 0.96, -0.12);
  k.cyl(k.m('clothWhite', COL.white, ROUND), 0.03, 0.12, 0.2, 0.93, -0.15, 8);
  k.cyl(k.m('clothTeal', COL.pink, ROUND), 0.031, 0.02, 0.2, 1.05, -0.15, 8);
  k.box(k.m('clothTeal', COL.yellow, TOP), 0.3, 0.008, 0.03, -0.15, 0.93, -0.18);
  return k.done('bench');
}

/** 器材库顶上的管子（两根横管 + 卡箍）和一盏吊灯 */
function pipes(ctx: AssetCtx) {
  const k = sk(ctx);
  const p = k.m('metal', [0xb8c0d8, 0x8a92b4, 0x4a5080], ROUND);
  k.cylX(p, 0.05, 8, 4, 0.55, 0.05, 10);
  k.cylX(k.m('metal', [0xd8a080, 0xb07068, 0x5a4060], ROUND), 0.035, 8, 4, 0.38, 0.06, 8);
  for (let i = 0; i < 6; i++) k.box(k.m('metal', COL.dark, FACE), 0.03, 0.26, 0.12, 0.4 + i * 1.3, 0.34, 0.05);
  const g = k.done('pipes');
  const lamp = tubeLamp(ctx, 1.3);
  lamp.position.set(2.1, -0.05, 0.9);
  g.add(lamp);
  return g;
}

/** 一摞纸箱（n 只，交错，箱面一道胶带 + 一张白标签） */
function boxStack(ctx: AssetCtx, n = 3) {
  const k = sk(ctx);
  const card = k.m('wood', [0xe8b880, 0xc08a60, 0x6a4a58], FACE);
  const tape = k.m('clothWhite', [0xf0d8a8, 0xd0b088, 0x8a7480], FACE);
  const label = k.m('clothWhite', COL.paper, FACE);
  const sizes: [number, number, number, number, number][] = [
    [0.55, 0.4, 0.45, 0, 0],
    [0.5, 0.36, 0.42, 0.04, 0.4],
    [0.42, 0.3, 0.38, -0.03, 0.76],
  ];
  sizes.slice(0, n).forEach(([w, h, dd, x, y]) => {
    k.box(card, w, h, dd, x, y, 0);
    k.box(tape, w + 0.004, 0.05, dd + 0.004, x, y + h - 0.05, 0);
    k.box(label, 0.14, 0.09, 0.004, x - w * 0.2, y + h * 0.35, dd / 2 + 0.002);
  });
  return k.done('boxes');
}
