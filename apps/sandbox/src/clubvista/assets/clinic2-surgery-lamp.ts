// 门诊 · 手术室（二楼）的无影灯（落地式，没有天花板）：一块带四只小轮的深色十字底座、一根钢立柱（立在西北角 −x −z），
// 顶上一个关节 + 一条横臂伸向 +z，臂端一根沿 x 的横梁挂两根短吊杆，各吊一只圆盘灯头：外壳是灰白的浅碗，盘面朝镜头、略朝下，
// 盘面整块奶白发光，上面斜着四个灰的小方点（灯泡之间的格）+ 中间一只灰的消毒把手，口沿一圈深一点的灰环；两只灯头一大一小。
// 读法上的取舍：俯 45° 的镜头看不见真朝下的盘面，所以灯头倾到 84°（盘面法线离竖直朝下 84°，几乎正对镜头）；
// 立柱放在西边、横梁往东挂灯头，臂朝 +z 在屏幕上会叠在立柱上，灯头挂在立柱东边才和立柱、底座分得开。
// 1.48 × 2.38 × 1.36 米（16.4 × 26.4 × 15 设计纹素；比 1.2 宽，是两只灯头并排挂在立柱东边、不叠在立柱上）。变体：无。
// 钩子：obj.userData.setOn(on)：灯头亮 / 不亮（不亮 = 灯泡换成中灰），默认亮。三角形 476。
import * as THREE from 'three';
import type { AssetCtx } from '../ctx';
import { FACE, kit, ROUND } from './clinic-kit';

/** 灯头倾角：盘面法线从竖直朝下转向 +z 的角度（> 45° 才在俯 45° 的镜头里露出盘面，越大露得越多） */
const TILT = (84 * Math.PI) / 180;

export function build(ctx: AssetCtx): THREE.Object3D {
  const k = kit(ctx);
  const base = k.m('ironwork', [0x5c5c84, 0x40406a, 0x24243e], ROUND);
  const wheel = k.m('ironwork', [0x4a4a70, 0x34345a, 0x20203a], ROUND);
  const steel = k.m('metal', [0xc0c6da, 0x9096b4, 0x4a4e7c], ROUND);
  const shell = k.m('metal', [0xc8ccdc, 0x9ca2bc, 0x50548a], { ...ROUND, edge: 0.5, convex: 0.25 });
  const plate = k.m('ironwork', [0x8a8cae, 0x6a6c94, 0x3c3e66], { ...FACE, lightUp: 1, edge: 0.2 });
  const bulbOn = k.glow('clothWhite', 0xfffaf0);
  const bulbOff = k.m('metal', [0xa4a8c0, 0x8c90ac, 0x5a5e88], { ...FACE, lightUp: 1, edge: 0 });

  // 底座：十字脚 + 四只小轮，立柱在西北角
  const xc = -5.2;
  const zc = -5;
  k.box(base, 5.6, 0.8, 1.2, xc, 0.6, zc);
  k.box(base, 1.2, 0.8, 5.6, xc, 0.6, zc);
  for (const [x, z] of [
    [-2.4, 0],
    [2.4, 0],
    [0, -2.4],
    [0, 2.4],
  ])
    k.box(wheel, 1, 0.6, 1, xc + x, 0, zc + z);
  k.cyl(steel, 1.2, 1, xc, 1.4, zc, 8);
  k.cyl(steel, 0.65, 22.8, xc, 2.4, zc, 6);
  // 立柱顶：一个关节 + 横臂伸向 +z
  k.box(steel, 2, 1.6, 2, xc, 24.8, zc);
  k.box(steel, 1.2, 1.2, 8, xc, 25, zc + 4.5);
  // 臂端：一个关节 + 沿 x 的横梁（往东）+ 两根吊杆（东边那只吊得低一点、往前一点）
  const zh = 3;
  k.box(steel, 2, 1.6, 2, xc, 24.8, zh);
  k.box(steel, 10.2, 1.2, 1.2, xc + 5.4, 25, zh);
  const h1 = -0.8;
  const h2 = 4.8;
  k.box(steel, 1, 2.4, 1, h1, 22.6, zh);
  head(h1, 19.4, zh + 0.6, 3.6);
  k.box(steel, 1, 4.6, 1, h2, 20.4, zh);
  k.box(steel, 1, 1, 2, h2, 20.4, zh + 1.4);
  head(h2, 17.6, zh + 2.6, 2.8);

  /** 一只灯头：中心 (x, y, z)，盘面半径 r；盘面朝下再往 +z 倾 TILT */
  function head(x: number, y: number, z: number, r: number) {
    const m = new THREE.Matrix4().makeRotationX(-TILT).setPosition(x, y, z);
    const put = (mat: THREE.Material, g: THREE.BufferGeometry) => k.geo(mat, g.applyMatrix4(m));
    // 外壳：浅碗（上小下大），口朝下（局部 −y），碗顶一个短接头
    put(shell, new THREE.CylinderGeometry(r * 0.5, r + 0.5, 1.6, 10).translate(0, 0.8, 0));
    put(shell, new THREE.BoxGeometry(1.4, 1, 1.4).translate(0, 2, 0));
    // 盘面：整块奶白发光（比外壳口小 0.5 = 一圈灰的口沿）
    put(bulbOn, new THREE.CylinderGeometry(r, r, 0.3, 12, 1, true).translate(0, -0.15, 0));
    put(bulbOn, new THREE.CircleGeometry(r, 12).rotateX(Math.PI / 2).translate(0, -0.3, 0));
    // 口沿：一圈深一点的灰环，把亮盘面框出来
    put(plate, new THREE.CylinderGeometry(r + 0.7, r + 0.7, 0.8, 12, 1, true).translate(0, -0.1, 0));
    // 灯泡之间的灰格：斜着四个小方点（屏幕上两行两列）+ 中间一只消毒把手（凸出来的小方块）
    const d = r * 0.5;
    for (const [sx, sz] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ])
      put(plate, new THREE.PlaneGeometry(1, 1.6).rotateX(Math.PI / 2).translate(sx * d, -0.34, sz * d));
    put(plate, new THREE.BoxGeometry(1.2, 1.2, 1.6).translate(0, -0.9, 0));
  }

  const root = k.done('clinic2-surgery-lamp');
  const bulbs = root.children.find((o) => (o as THREE.Mesh).material === bulbOn) as THREE.Mesh;
  bulbs.castShadow = false;
  root.userData.setOn = (on: boolean) => {
    bulbs.material = on ? bulbOn : bulbOff;
  };
  return root;
}
