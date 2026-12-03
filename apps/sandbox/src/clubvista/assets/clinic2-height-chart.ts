// 门诊 · 诊室（一楼）的身高尺 + 体重秤（病人站的地方）：贴墙一条灰蓝框的身高尺（奶白的底，每 2 行一道短刻度、每 6 行一道长刻度，
// 东边一根钢滑轨），滑轨上一块橙色的小横板（量头顶的那块，往 +z 伸出来）；尺子前面（+z）0.3 米地上一台方的体重秤：
// 灰蓝的秤身、浅灰的踏面上两只奶白的脚印（像素画），踏面最前面一行是一块小小的青色读数窗。
// 尺 0.5 × 2.0 × 0.1 米（5.6 × 22 × 1.1 设计纹素），秤 0.5 × 0.08 × 0.58 米（5.6 × 0.9 × 6.4：脚印 + 读数窗要整行，比 0.45 略大）；整件 0.5 × 2.0 × 0.97 米（原点 = 整件底面中心）。
// 变体：无。钩子：userData.slider（橙色横板那一组 Group，position.y 可以挪：量身高时滑下来，默认在 1.58 米）。三角形 106。
import type * as THREE from 'three';
import type { AssetCtx } from '../ctx';
import { FACE, kit, TOP } from './clinic-kit';

/** 一只脚印（左脚，从上往下 = 从 −z 往 +z：脚趾在后、脚跟朝镜头） */
const FOOT_L = ['.#', '##', '#.'];
const FOOT_R = ['#.', '##', '.#'];

export function build(ctx: AssetCtx): THREE.Object3D {
  const k = kit(ctx);
  const R = k.R;
  const frame = k.m('clothBlue', [0x8a96c0, 0x646ea0, 0x363a68], { ...FACE, edge: 0.45 });
  const back = k.m('clothWhite', [0xf2ecdc, 0xd4cec8, 0x86829e], { ...FACE, edge: 0.2 });
  const tick = k.m('ironwork', [0x4c4c78, 0x3c3c66, 0x282844], { ...FACE, edge: 0, convex: 0 });
  const rail = k.m('metal', [0xc8cee0, 0x9aa0bc, 0x4e5280], { ...FACE, edge: 0.3 });
  const slide = k.m('toolOrange', [0xffa860, 0xe07c40, 0x8a4a50], { ...FACE, edge: 0.45 });
  const body = k.m('clothBlue', [0x8a96c0, 0x646ea0, 0x363a68], { ...FACE, edge: 0.45 });
  // 秤的踏面、脚印不接投影：尺子 2 米高、太阳在后面，影子会把整台秤盖成一块暗的
  const deck = k.m('metal', [0x9298b4, 0x787e9e, 0x464a78], { ...TOP, edge: 0.4, noShadowReceive: true });
  const foot = k.m('clothWhite', [0xfaf4e4, 0xe0dcd8, 0x9a96b0], { ...TOP, edge: 0, convex: 0, noShadowReceive: true });
  const lcd = k.glow('clothTeal', 0x7cdcc8);

  // 身高尺：背后贴墙（z −5.4 … −4.3），灰蓝框 + 奶白底 + 东边钢滑轨
  const zc = -4.85;
  const H = 22;
  k.box(frame, 5.6, H, 1.1, 0, 0, zc);
  k.face(back, 3.4, H - 2 * R, -0.6, R, zc + 0.56);
  k.box(rail, 1, H - 1, 1.4, 2, 0.5, zc + 0.2);
  // 刻度：从底往上每 2 行一道（短 1.2），每 6 行一道长的（2.4）；都是 1 行高，贴着西边框
  const rows = Math.floor((H - 2 * R) / R);
  for (let j = 2; j < rows; j += 2) {
    const long = j % 6 === 0;
    const w = long ? 2.4 : 1.2;
    k.face(tick, w, R, -2.3 + w / 2, R + j * R, zc + 0.58);
  }
  // 滑块：橙色小横板，往 +z 伸出 3 纹素（量头顶）
  const root0 = k.done('chart');
  const sk = kit(ctx);
  sk.box(slide, 1.6, R, 1.6, 2, 0, zc + 0.9);
  sk.box(slide, 4.4, 0.6, 3.2, 0.2, R - 0.6, zc + 2.2);
  const sliderGroup = sk.done('slider');
  sliderGroup.position.y = 17.6 * k.T;
  root0.add(sliderGroup);

  // 体重秤：尺子前面空 0.3 米（3.3 纹素，秤中心 z +2.2），秤身灰蓝 + 浅灰踏面 + 两只脚印 + 前面一块青色小读数窗
  const fk = kit(ctx);
  const zs = 2.2;
  fk.box(body, 5.6, 0.6, 6.4, 0, 0, zs);
  fk.box(deck, 5, 0.3, 5.8, 0, 0.6, zs);
  // 读数窗：踏面最前面一行（深框 + 青色亮条）
  fk.flat(tick, 2.4, R, 0, 0.92, zs + 2.9 - R / 2);
  fk.flat(lcd, 1.4, R * 0.8, 0, 0.94, zs + 2.9 - R / 2);
  // 脚印：每格 1 纹素 × 1 屏幕行（地面上 z 方向 R 纹素 = 1 行），左右两只各 2 × 3，中间空 1 纹素
  const cell = (rowsArr: string[], x0: number) =>
    rowsArr.forEach((row, j) => {
      for (let i = 0; i < row.length; i++)
        if (row[i] === '#') fk.flat(foot, 1, R, x0 + i + 0.5, 0.92, zs - 2.8 + R / 2 + j * R);
    });
  cell(FOOT_L, -2.5);
  cell(FOOT_R, 0.5);
  const scale = fk.done('scale');
  root0.add(scale);
  root0.name = 'clinic2-height-chart';
  root0.userData.slider = sliderGroup;
  return root0;
}
