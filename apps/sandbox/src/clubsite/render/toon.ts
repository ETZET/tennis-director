// 渲染核心（clubsite/render）：所有 club* 场景和 desert3d-v2 共用这一份（原来 desert3d-v2、clubfront、clubdesk 各有一份一样的拷贝）。
// 色阶材质（池塘研究的配方，docs/lab/2026-11-07-3d-pixel/lessons.md）：
// 还是 MeshToonMaterial（贴图、顶点色、实例色、蒙皮、alphaMap、透明都照旧能用，部件的 onBeforeCompile 也照旧能接），
// 只是把最后的光照整段换掉：
// - 光照只算一个数 l = dot(N, 太阳) + 噪声 → 三档：亮 / 中 / 暗；投影（PCF 取阈值，阈值按竖向笔触抖）压到暗档，
//   云影（layout.ts CLOUDS 手摆的几团，硬边 + 一纹素棋盘抖动）把亮档压到中档；
// - 三档颜色：给了 ramp 就用手挑的三色；没给就从本色自动推：中、暗两档色相往靛蓝转（暖色经品红、绿色经青），变暗、略降饱和；
// - 不用环境光/半球光（它们把暗档拉灰）；颜色管理关掉，调色板原值输出；
// - 法线 pass 的孪生材质把描边强度（edge、convex）写进 alpha；
// - 风摆：顶点里按高度平方偏移，法线 pass 和投影深度材质同步摆。
// - 材质规范 v2（docs/lab/2026-11-07-3d-pixel/material-spec.md，用法见 ASSETS.md「材质规范 v2」）：
//   给了 elem 的材质，表面由"元素"组成（石块、岩层、板条、叶团、沙纹……），每个元素在本档的三色（本色 / 高一级 / 低一级）
//   里挑一个，外加缝色和亮边色（Tones）；进投影 = 整套换暗档那套，进云影 = 亮档整套换中档那套，纹理都还在。
//   元素坐标是屏幕纹素（跟世界锚定），噪声一律按纹素中心取。不给 elem 的材质和以前完全一样。
import * as THREE from 'three';
import type { DayUniforms, SharedUniforms } from './ctx';

type Hex = THREE.ColorRepresentation;
type C3 = [Hex, Hex, Hex];

/**
 * 元素调色板（材质规范）：每档 [本色, 高一级, 低一级]，外加每档的缝色、亮边色。
 * 顺序跟 palette 一样是 **[亮, 中, 暗]**。暗档色相偏冷（往靛紫/青），不是亮档乘系数。不给就从 ramp 推（autoTones）。
 */
export interface Tones {
  bands: [C3, C3, C3];
  seam: C3;
  hi: C3;
}

/** 元素图案（各 kind 的参数含义见 ASSETS.md「材质规范 v2」的表） */
export type ElemKind =
  | 'none'
  | 'stones'
  | 'strata'
  | 'planks'
  | 'leaves'
  | 'blades'
  | 'ripples'
  | 'pebbles'
  | 'paint'
  | 'treads'
  | 'drift'
  | 'water'
  | 'dash';

export interface Elem {
  kind: ElemKind;
  /** 元素坐标：screen = 屏幕纹素（跟世界锚定，地面/静物默认）；wall = 墙的 uv（米：x 沿墙、y 离墙顶多深）；local = 跟着物件原点走（会动的东西） */
  space?: 'screen' | 'wall' | 'local';
  /** 元素尺寸（纹素，宽 × 高），各 kind 解释不同 */
  size?: [number, number];
  /** 缝宽（纹素）；0 = 没有缝 */
  seam?: number;
  /** 上沿亮边：有亮边的元素占多少（0..1）；墙是"缝下面那行"，灌木/叶团约 0.15，石板路 1 */
  hi?: number;
  /** "撒"的细节（沙纹、草叶、脚印、擦痕）的密度：斑块之间从 [0] 变到 [1]（规范第 10 条：≈ 0.01 → 0.25～0.3） */
  density?: [number, number];
  /** 斑块尺度（米），默认 3 */
  patch?: number;
  /** 低频深浅斑块的量 0..1（沙地的深沙斑、浅沙斑） */
  mottle?: number;
  /** 叠加的碎石（2 暗 + 1 亮的小石子）每 7×5 纹素格的概率 */
  pebbles?: number;
  /** 强调色 [亮, 中, 暗]：碎石、岩壁上淌下来的沙、泡沫间隙的水色…… */
  accent?: C3;
  /** 各 kind 自己的参数（见表） */
  p?: [number, number, number, number];
  q?: [number, number, number, number];
  /** 几何体带 aElem（vec4）顶点属性：墙 = [露出的高度（米）]，水 = [到北岸的距离, 到岸的距离]（米） */
  attr?: boolean;
  seed?: number;
  /**
   * 元素对比（留白，redo-calm.md）：[深浅变体留多少, 缝和亮边留多少, 投影（暗档）里缝和亮边留多少]，0..1，
   * 按档往本色收（只动对比，不动色相）。第三个不给 = 第二个。不给 = 原样。
   * 大面积的地面（沙、铺地、停车场）用它把"每块都有纹理"压成"大块安静、近看才有"；影子里的缝最显眼，单独再收。
   */
  contrast?: [number, number] | [number, number, number];
  /**
   * 投影毛边的倍数（乘全局 uFur），不给 = 1。铺地、沥青这类硬地面的影子边该是干净的（参考：马路上的车影），
   * 沙、草地上留一点毛边。
   */
  fur?: number;
  /**
   * 大元素（第三轮，redo-fix.md）：亮档里稀疏、低对比的一团团（只在受光面，影子和云影里不画 —— 影子保持安静）。
   * 叠在本来的图案上面：草地 = 一团团草丛（上半高一级、下沿一行低一级）+ 零星两三点小花（flower 色）；
   * 沙地（ridge）= 一道道长的沙纹（一行亮边 + 下面一行低一级，两头收尖）。
   * density 每格的概率，size 一团的宽（纹素，格子 = 1.8 倍），flowers 有花的团占多少，flower 花色（不给 = 亮边色）
   */
  clumps?: { density: number; size: number; flowers?: number; flower?: Hex; ridge?: boolean };
}

export interface ToonOpts {
  /** 风摆幅度（米，风强 1、阵风 0.5 时顶端的偏移）；0 或不填就不摆 */
  sway?: number;
  /** 摆动的参考高度（本地坐标 y）：y = swayH 处达到 sway，往下按平方衰减 */
  swayH?: number;
  vertexColors?: boolean;
  map?: THREE.Texture;
  alphaMap?: THREE.Texture;
  alphaTest?: number;
  side?: THREE.Side;
  /** 自发光（灯泡、余烬）：直接加在结果上 */
  emissive?: THREE.ColorRepresentation;
  /**
   * 手挑的三档 [亮, 中, 暗]。给了它，color 参数被忽略（当白色）；贴图/顶点色/实例色仍然乘在上面（当作明暗/细节）。
   * 不给：从本色自动推中、暗两档（冷色相偏移）。
   */
  ramp?: [THREE.ColorRepresentation, THREE.ColorRepresentation, THREE.ColorRepresentation];
  /** 档位阈值 [暗|中, 中|亮]（l = dot(N, 光)），默认 [0.1, 0.5] */
  bands?: [number, number];
  /** 档位交界的噪声幅度（树冠 0.3～0.4 → 竖向"毛"；默认 0） */
  noise?: number;
  /** 描边强度 0..1（深度轮廓压暗；> 0.2 的物件上沿提亮）。默认 0.6；地面、沙地 0.05～0.1 */
  edge?: number;
  /** 法线凸边高光强度 0..1。默认 0.5；石头、木箱 0.8～1，地面 0～0.1 */
  convex?: number;
  /** 明暗用的光往正上方偏多少（0..1，树冠 0.4）；投影仍按真太阳 */
  lightUp?: number;
  /** 球面法线：法线 = normalize(本地位置 - 这个点)（树冠、灌木团、圆石头）。true = 本地原点 */
  sphereNormals?: boolean | [number, number, number];
  /** 不接收投影（很薄的东西、浮在空中的东西） */
  noShadowReceive?: boolean;
  /** 投影毛边的倍数（乘全局 uFur，再乘 elem.fur），不给 = 1。平涂的硬地面（匹克球场、看台）用它让影子边干净 */
  fur?: number;
  /** 材质规范 v2：元素图案（不给 = 以前的三档平涂） */
  elem?: Elem;
  /** 元素调色板；不给就从 ramp 推（autoTones）。只在有 elem 时起作用 */
  tones?: Tones;
  /** 元素取 [高一级, 低一级] 的比例（其余本色），默认 [0.28, 0.24] */
  toneW?: [number, number];
  /**
   * 焦点 0..1（总监的草帽这类"一眼要找到"的东西）：少吃多少时间和天气 —— 阴雨天不被压到中档、不降饱和，
   * 清晨傍晚夜里的颜色乘子往"同亮度的中性色再提一截"收（夜里草帽还是暖黄，只是暗一点）。不给 = 0（和以前一样）。
   */
  focus?: number;
}

/** 每个 kind 的默认参数 */
const ELEM_DEFAULTS: Record<ElemKind, Partial<Elem>> = {
  none: {},
  stones: { size: [9, 6], seam: 0.75, hi: 1 },
  strata: { space: 'wall', size: [11, 5], hi: 0.5, q: [9, 18, 0, 0] },
  planks: { space: 'local', seam: 1, hi: 1, p: [1, 0, 0, 0.25], q: [1, 0, 0, 0] },
  leaves: { size: [2.4, 2.4], hi: 0.15 },
  blades: { density: [0.01, 0.3] },
  ripples: { size: [11, 4], density: [0.02, 0.3], patch: 3.5, mottle: 0.5 },
  pebbles: { size: [10, 6], seam: 0.6, density: [0, 0.12], pebbles: 0.05 },
  paint: { size: [26, 16], density: [0, 0.04], patch: 4 },
  treads: { size: [6, 14] },
  drift: { size: [9, 3], density: [0, 0.3], p: [0.92, 0.4, 0, 0] },
  water: { attr: true },
  dash: { size: [5, 2] },
};

/**
 * 没给 tones 的材质从 [亮, 中, 暗] 推一套：高一级 = 往上一档挪 30%（亮档往白 12%），低一级 = 往下一档挪 30%
 * （暗档往"× (0.78, 0.8, 0.92)"的冷暗），缝 = 冷暗（亮档往本色回 30%），亮边 = 往上一档挪 55%（亮档往白 25%）。
 */
export function autoTones(ramp: [Hex, Hex, Hex]): Tones {
  const [L, M, D] = ramp.map((h) => new THREE.Color(h));
  const white = new THREE.Color(0xfff8ee);
  const cold = D.clone().multiply(new THREE.Color(0.78, 0.8, 0.92));
  const mix = (a: THREE.Color, b: THREE.Color, t: number) => a.clone().lerp(b, t).getHex();
  return {
    bands: [
      [L.getHex(), mix(L, white, 0.12), mix(L, M, 0.3)],
      [M.getHex(), mix(M, L, 0.3), mix(M, D, 0.3)],
      [D.getHex(), mix(D, M, 0.3), mix(D, cold, 0.3)],
    ],
    seam: [mix(cold, L, 0.3), mix(cold, M, 0.15), cold.getHex()],
    hi: [mix(L, white, 0.25), mix(M, L, 0.55), mix(D, M, 0.55)],
  };
}

/** Elem.contrast：每档的高/低一级往本色收到 k[0]，缝、亮边收到 k[1]（暗档收到 k[2]）（色相不变，只是差变小） */
function calmTones(t: Tones, k: [number, number] | [number, number, number]): Tones {
  const mix = (a: Hex, b: Hex, f: number) => new THREE.Color(a).lerp(new THREE.Color(b), f).getHex();
  const ks = (i: number) => (i === 2 ? (k[2] ?? k[1]) : k[1]);
  const bands = t.bands.map((b) => [b[0], mix(b[0], b[1], k[0]), mix(b[0], b[2], k[0])]) as Tones['bands'];
  return {
    bands,
    seam: t.seam.map((c, i) => mix(t.bands[i][0], c, ks(i))) as C3,
    hi: t.hi.map((c, i) => mix(t.bands[i][0], c, ks(i))) as C3,
  };
}

export interface Mats {
  /** 色阶材质（同色同参数会复用同一个实例） */
  toon(color: THREE.ColorRepresentation, opts?: ToonOpts): THREE.MeshToonMaterial;
  /** 给一棵对象树收尾：投影/受影开关、风摆物体的深度材质。每个部件 build 完调用一次 */
  prepare(root: THREE.Object3D, opts?: { cast?: boolean; receive?: boolean }): void;
  /** 旧接口保留（三档渐变图）；新材质不用它 */
  gradient: THREE.Texture;
  /** 全局开关（A/B 用）：shadowHard 1 投影取阈值，fur 影子毛边幅度，noiseK 档位噪声倍数，lightModel 0 色阶 / 1 等比变暗 */
  globals: {
    uFur: { value: number };
    uShadowHard: { value: number };
    /** 投影方式：0 照旧；1 不画投影；2 软投影 —— 投影里只降到中档（室内顶灯：影子是一块浅的，不是深色剪影） */
    uCastMode: { value: number };
    uNoiseK: { value: number };
    uLightModel: { value: number };
  };
}

/** 描边的法线 pass 用：取 mesh 对应的法线材质 */
export function normalMatOf(m: THREE.Material | undefined): THREE.Material | undefined {
  return m?.userData.normalMat as THREE.Material | undefined;
}

/** 几何体工具：把法线改成从 center（默认包围球心）指向顶点 —— 合并好的一团团树冠请对每一团单独调用，再合并 */
export function blobNormals(g: THREE.BufferGeometry, center?: THREE.Vector3): THREE.BufferGeometry {
  if (!center) {
    g.computeBoundingSphere();
    center = g.boundingSphere!.center;
  }
  const p = g.getAttribute('position');
  let n = g.getAttribute('normal') as THREE.BufferAttribute | undefined;
  if (!n) {
    n = new THREE.BufferAttribute(new Float32Array(p.count * 3), 3);
    g.setAttribute('normal', n);
  }
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).sub(center).normalize();
    n.setXYZ(i, v.x, v.y, v.z);
  }
  n.needsUpdate = true;
  return g;
}

/** 描边强度打包进法线 RT 的 alpha：高 4 位 edge，低 4 位 convex */
export function packEdge(edge: number, convex: number): number {
  const e = Math.round(THREE.MathUtils.clamp(edge, 0, 1) * 15);
  const c = Math.round(THREE.MathUtils.clamp(convex, 0, 1) * 15);
  return (e * 16 + c) / 255;
}

/** 云影最多几团椭圆（SharedUniforms.uClouds 的长度）；飘到 x ±CLOUD_W/2 绕回来（米） */
export const CLOUD_N = 8;
export const CLOUD_W = 96;
/** 灯光圈最多几个（DayUniforms.uLamps 的长度）：clubsite/daylight 每帧挑离镜头最近的这么多盏 */
export const LAMP_N = 16;

/** 中性的时间天气 uniform（正午、晴、关灯）：乘子全是 1，画面和没有时间系统时一样 */
export function createDayUniforms(): DayUniforms {
  return {
    uDayLit: { value: new THREE.Vector3(1, 1, 1) },
    uDayMid: { value: new THREE.Vector3(1, 1, 1) },
    uDayDark: { value: new THREE.Vector3(1, 1, 1) },
    uSunK: { value: 1 },
    uDayLift: { value: 0 },
    uCloudCut: { value: 1 },
    uLamps: { value: Array.from({ length: LAMP_N }, () => new THREE.Vector4(0, 0, 0, 0)) },
    uLampC: { value: Array.from({ length: LAMP_N }, () => new THREE.Vector4(0.76, 0.72, 0.56, 1)) },
    uLampK: { value: 0 },
    uLampCol: { value: new THREE.Vector3(0.76, 0.72, 0.56) },
    uDaySat: { value: 1 },
    uDayFur: { value: 1 },
    uWet: { value: 0 },
    uWetCol: { value: new THREE.Vector3(0.6, 0.66, 0.74) },
    uDustK: { value: 0 },
  };
}

const SWAY_VERT_DECL = /* glsl */ `
uniform float uTime;
uniform vec2 uWind;
uniform float uGust;
uniform float uSway;
uniform float uSwayH;
uniform vec3 uSphereC;
uniform float uSphere;
varying vec2 vCloudXZ;
varying vec3 vWorldP;
#ifdef ELEM
  varying vec3 vElemP;
  varying vec3 vElemL;
  varying vec2 vElemUv;
  #ifdef ELEM_ATTR
    attribute vec4 aElem;
    varying vec4 vElemA;
  #endif
#endif
`;

const SPHERE_NORMAL = /* glsl */ `
#include <beginnormal_vertex>
if (uSphere > 0.5) objectNormal = normalize(position - uSphereC);
`;

const SWAY_VERT = /* glsl */ `
#include <begin_vertex>
{
  mat4 mI = modelMatrix;
  #ifdef USE_INSTANCING
    mI = modelMatrix * instanceMatrix;
  #endif
  #ifdef ELEM
    // 元素图案取风摆之前的位置：图案跟着几何体走，不在叶子上"游"
    vElemP = (mI * vec4(transformed, 1.0)).xyz;
    #ifdef ELEM_LOCAL
      vElemP -= (mI * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
    #endif
    vElemL = position;
    vElemUv = uv;
    #ifdef ELEM_ATTR
      vElemA = aElem;
    #endif
  #endif
  if (uSway > 0.0) {
    vec3 base = (mI * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
    float h = max(transformed.y, 0.0) / uSwayH;
    float k = h * h * uSway * (0.6 + 0.8 * uGust);
    float ph = dot(base.xz, vec2(0.37, 0.23));
    float wv = 0.75 + 0.5 * sin(uTime * 2.3 + ph) + 0.25 * sin(uTime * 3.7 + ph * 1.7);
    vec3 off = vec3(uWind.x, 0.0, uWind.y) * k * wv;
    transformed += inverse(mat3(mI)) * off;
  }
  vWorldP = (mI * vec4(transformed, 1.0)).xyz;
  vCloudXZ = vWorldP.xz;
}
`;

const RAMP_FRAG_DECL = /* glsl */ `
uniform vec4 uClouds[CLOUD_N];
uniform vec2 uCloudVel;
uniform float uCloudStrength;
uniform float uTime;
uniform vec3 uRampLit;
uniform vec3 uRampMid;
uniform vec3 uRampDark;
uniform float uHasRamp;
uniform vec2 uBands;
uniform float uNoise;
uniform float uLightUp;
uniform float uTexel;
uniform float uFur;
uniform float uFurK;
uniform float uShadowHard;
uniform float uCastMode;
uniform float uNoiseK;
uniform float uLightModel;
uniform float uNoRecv;
// 时间和天气（clubsite/daylight）
uniform vec3 uDayLit;
uniform vec3 uDayMid;
uniform vec3 uDayDark;
uniform float uSunK;
uniform float uDayLift;
uniform float uCloudCut;
uniform vec4 uLamps[LAMP_N];
uniform vec4 uLampC[LAMP_N];
uniform float uLampK;
uniform vec3 uLampCol;
uniform float uDaySat;
uniform float uDayFur;
uniform float uWet;
uniform vec2 uWind;
uniform float uDustK;
uniform vec3 uWetCol;
uniform float uFocus;
uniform float uGround;
varying vec2 vCloudXZ;
varying vec3 vWorldP;
float rhash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float cvn(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(rhash12(i), rhash12(i + vec2(1.0, 0.0)), f.x), mix(rhash12(i + vec2(0.0, 1.0)), rhash12(i + vec2(1.0, 1.0)), f.x), f.y);
}
// 云影（手摆，见 layout.ts CLOUDS）：几团椭圆的并集，边用低频噪声扰成云的样子（噪声跟着云走，形状不变），整体沿 x 慢慢飘、
// 每 CLOUD_W 米绕回来（飘的方向只有 x：云只在北台和低地两条带里走，永远不上球场）。返回"归一化半径"，< 1 = 云影里。
float cloudR(vec2 xz) {
  vec2 q = xz - uCloudVel * uTime;
  q.x = mod(q.x + CLOUD_W * 0.5, CLOUD_W) - CLOUD_W * 0.5;
  float r = 9.0;
  for (int i = 0; i < CLOUD_N; i++) {
    vec4 c = uClouds[i];
    if (c.z <= 0.0) continue;
    r = min(r, length((q - c.xy) / c.zw));
  }
  return r + (cvn(q * 0.32 + 3.7) - 0.5) * 0.8 + (cvn(q * 0.85 + 11.1) - 0.5) * 0.25;
}
// 4×4 有序抖动（Bayer）0..1：投影淡出淡入、灯光圈边上用（像素画的过渡，不是随机噪点）
float bayer4(vec2 p) {
  vec2 q = mod(p, 4.0);
  int i = int(q.x) + int(q.y) * 4;
  float m[16] = float[16](0.0, 8.0, 2.0, 10.0, 12.0, 4.0, 14.0, 6.0, 3.0, 11.0, 1.0, 9.0, 15.0, 7.0, 13.0, 5.0);
  return (m[i] + 0.5) / 16.0;
}
// 灯光场（第三轮）：每盏灯一个抛物线的光斑 强度 × (1 − d²/r²)，几盏加起来 —— 挨着的灯合成一片（球场四盏灯照亮整片场地，
// 不是四个圆）；高过灯的东西不算。返回 (按强度加权的灯色, 光的总量)。一盏强度 1 的灯：总量 0.7 以上 = 圈心（原来的 55% 半径）
vec4 lampField(vec3 p) {
  vec4 acc = vec4(0.0);
  for (int i = 0; i < LAMP_N; i++) {
    vec4 L = uLamps[i];
    if (L.z <= 0.0 || p.y > L.w) continue;
    vec2 d = (p.xz - L.xy) / L.z;
    float w = uLampC[i].a * max(0.0, 1.0 - dot(d, d));
    acc += vec4(uLampC[i].rgb * w, w);
  }
  return acc;
}
float rhash13(vec3 p3) { p3 = fract(p3 * 0.1031); p3 += dot(p3, p3.zyx + 31.32); return fract((p3.x + p3.y) * p3.z); }
vec3 rgb2hsv(vec3 c) {
  vec4 K = vec4(0.0, -1.0 / 3.0, 2.0 / 3.0, -1.0);
  vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g));
  vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r));
  float d = q.x - min(q.w, q.y);
  return vec3(abs(q.z + (q.w - q.y) / (6.0 * d + 1e-10)), d / (q.x + 1e-10), q.x);
}
vec3 hsv2rgb(vec3 c) {
  vec3 p = abs(fract(c.xxx + vec3(1.0, 2.0 / 3.0, 1.0 / 3.0)) * 6.0 - 3.0);
  return c.z * mix(vec3(1.0), clamp(p - 1.0, 0.0, 1.0), c.y);
}
// 冷色相偏移：色相往靛蓝（0.65）转 k（暖色走品红那边、绿色走青那边，最多转 maxShift），明度 × v，饱和 × s；再往靛色混一点
vec3 coolShade(vec3 c, float k, float v, float s) {
  vec3 h = rgb2hsv(c);
  float d = 0.65 - h.x;
  d -= floor(d + 0.5);
  h.x = fract(h.x + clamp(d * k, -0.06, 0.15));
  h.y = clamp(h.y * s, 0.0, 1.0);
  h.z *= v;
  // 再往一个固定的暗靛紫混一点（暗档 ~25%、中档 ~8%）：沙子的影子成了偏紫的赭色，草成了青绿
  return mix(hsv2rgb(h), vec3(0.3, 0.28, 0.48), 0.55 * k);
}
`;

// ———— 材质规范 v2：元素库（只编进带 elem 的材质） ————
// 元素 = vec2(id 哈希 0..1, 是否是缝)。颜色：缝 → 本档缝色；上沿（屏幕上一个纹素是缝或别的元素）→ 本档亮边色；
// 否则按 id 在本档三色里挑。band 0 暗、1 中、2 亮；uTone[band*3 + k]，k 0 本色、1 高一级、2 低一级。
const ELEM_FRAG_DECL = /* glsl */ `
#ifdef ELEM
uniform vec3 uTone[9];
uniform vec3 uSeamC[3];
uniform vec3 uHiC[3];
uniform vec3 uElX[3];
uniform vec2 uToneW;
uniform vec4 uElA;   // size.x, size.y, seam, hi
uniform vec4 uElB;   // density lo, density hi, patch（米）, mottle
uniform vec4 uElP;
uniform vec4 uElQ;
uniform float uElPeb;
uniform float uElSeed;
uniform float uElFur;
uniform vec4 uElC;   // clumps：density, size, flowers, ridge
uniform vec3 uElFl;
varying vec3 vElemP;
varying vec3 vElemL;
varying vec2 vElemUv;
#ifdef ELEM_ATTR
  varying vec4 vElemA;
#endif
float eh(vec2 p) { return rhash12(p + vec2(uElSeed * 17.31, uElSeed * 5.17)); }
float evn(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(eh(i), eh(i + vec2(1.0, 0.0)), f.x), mix(eh(i + vec2(0.0, 1.0)), eh(i + vec2(1.0, 1.0)), f.x), f.y);
}
float efbm(vec2 p) { return 0.5 * evn(p) + 0.3 * evn(p * 2.03 + 7.1) + 0.2 * evn(p * 4.1 + 3.3); }
// Voronoi：(到最近点距离, 到次近点距离 − 最近距离 ≈ 离缝多远, 元素 id 哈希)
vec3 evoro(vec2 p) {
  vec2 n = floor(p); vec2 f = fract(p);
  float d1 = 8.0, d2 = 8.0; vec2 id = vec2(0.0);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 g = vec2(float(i), float(j));
    vec2 o = vec2(eh(n + g), eh(n + g + 19.19)) * 0.8 + 0.1;
    float d = length(g + o - f);
    if (d < d1) { d2 = d1; d1 = d; id = n + g; } else if (d < d2) { d2 = d; }
  }
  return vec3(d1, d2 - d1, eh(id + 3.7));
}
vec3 eTone(int b, int k) { return uTone[b * 3 + k]; }
vec3 eToneOf(int b, float h) {
  float t = fract(h * 13.37 + 0.21);
  return t < uToneW.x ? uTone[b * 3 + 1] : (t < uToneW.x + uToneW.y ? uTone[b * 3 + 2] : uTone[b * 3]);
}
vec2 eVoroEl(vec2 p, vec2 cell, float seam) {
  vec3 v = evoro(p / cell);
  return vec2(v.z, v.y * min(cell.x, cell.y) < seam ? 1.0 : 0.0);
}
vec3 eElemCol(vec2 cur, vec2 up, int b) {
  if (cur.y > 0.5) return uSeamC[b];
  if (up.y > 0.5 || abs(up.x - cur.x) > 1e-5) return uHiC[b];
  return eToneOf(b, cur.x);
}
// 屏幕纹素坐标（y 朝上，跟世界锚定）。相机按纹素对齐，片元中心落在整数或半整数上，+0.25 两种都取得稳
vec2 eScr(vec3 p) { return floor((mat3(viewMatrix) * p).xy / uTexel + 0.25); }
// 竖直 1 米在屏幕上是多少纹素行 / 纹素（俯角 45° 时 0.707）
float eRpm() { return (mat3(viewMatrix) * vec3(0.0, 1.0, 0.0)).y; }
// 水平地面上往屏幕下挪一行对应的世界 xz（yaw 0、俯角 45° 时 = (0, 1.414 纹素)）
vec2 eDn() {
  mat3 V = mat3(viewMatrix);
  vec2 U = vec2(V[0][1], V[2][1]);
  return -U / max(dot(U, U), 1e-3) * uTexel;
}
vec2 eTexW(vec2 xz) { return (floor(xz / uTexel) + 0.5) * uTexel; }

// 沙纹：每 size.y 行一行候选，每行按 size.x 纹素分段，段里一条 3～(size.x−1) 纹素的暗划（缝色），上面一行短一点的亮划（亮边色）
vec3 eRipples(int b, vec2 p, float dens, vec3 c) {
  float R = uElA.y;
  // 沙纹一起缓缓起伏（−1..1 行）：一段段横划连起来是一条条平行的弯线，不是一格格的短横
  float wv = floor(1.4 * sin(p.x * 0.21) * sin(p.x * 0.047 + 1.3) + 0.5);
  float y = p.y - wv;
  float r = floor(y / R);
  float gy = y - r * R;
  float seg = uElA.x;
  float sx = p.x + eh(vec2(r, 9.0)) * 40.0;
  float si = floor(sx / seg);
  float gx = sx - si * seg;
  float h = eh(vec2(si, r) + 1.0);
  float len = 3.0 + floor(h * (seg - 4.0));
  float st = floor(eh(vec2(si, r) + 3.0) * (seg - len));
  if (eh(vec2(si, r) + 5.0) < dens) {
    if (gy < 0.5 && gx >= st && gx < st + len) c = uSeamC[b];
    else if (gy > 0.5 && gy < 1.5 && gx >= st + 1.0 && gx < st + len - 1.0 + step(0.5, h)) c = uHiC[b];
  }
  return c;
}
// 碎石：每 7×5 纹素一格，概率 k：两纹素强调色（石身）+ 上面一纹素亮边
vec3 ePebbles(int b, vec2 p, float k, vec3 c) {
  vec2 cs = vec2(7.0, 5.0);
  vec2 cell = floor(p / cs);
  if (eh(cell + 43.0) >= k) return c;
  vec2 o = floor(vec2(eh(cell + 41.0), eh(cell + 42.0)) * (cs - vec2(2.0, 1.0)));
  vec2 d = p - cell * cs - o;
  if (d.y == 0.0 && (d.x == 0.0 || d.x == 1.0)) c = uElX[b];
  else if (d.y == 1.0 && d.x == (eh(cell + 44.0) < 0.5 ? 0.0 : 1.0)) c = uHiC[b];
  return c;
}

vec3 elemShade(int b, vec3 Nw) {
  vec2 p = eScr(vElemP);
  vec2 pUp = p + vec2(0.0, 1.0);
  #ifdef ELEM_WALL
    // 墙：uv（米）→ 屏幕纹素（x 沿墙，y 朝上，0 = 墙顶）；上一个纹素用 dFdy（弯墙、斜墙都对）
    vec2 e = vec2(vElemUv.x, -vElemUv.y * eRpm()) / uTexel;
    vec2 eU = e + dFdy(e);
    p = floor(e);
    pUp = floor(eU);
  #endif
  // 纹素中心的世界 xz（斑块噪声用，保证一纹素一个颜色）
  vec2 wq = eTexW(vElemP.xz);
  float pd = smoothstep(0.42, 0.72, efbm(wq / max(uElB.z, 0.1) + 3.1));
  float dens = mix(uElB.x, uElB.y, pd);
  vec3 c = eTone(b, 0);

  #if defined(ELEM_STONES)
    // 石块（Voronoi，size 纹素），每块自己的深浅，缝 seam 纹素；hi = 有上沿亮边的石块比例
    vec2 cur = eVoroEl(p, uElA.xy, uElA.z);
    vec2 up = eVoroEl(pUp, uElA.xy, uElA.z);
    if (eh(vec2(cur.x * 91.0, 3.0)) >= uElA.w) up = vec2(cur.x, 0.0);
    c = eElemCol(cur, up, b);

  #elif defined(ELEM_STRATA)
    // 沉积岩层（墙）：一层 size.y ± 1 行，层与层之间一行缝（偶尔断），每层里是宽 size.x 左右的石块（竖缝八成有）。
    // 每块石头自己一个深浅：按"高一级 → 本色 → 低一级"轮着取（层只挪起点，三成的块跳一格），相邻两块几乎总是不一样
    // （第二轮审查：整层一个色 → 远看一条暗带，石块读不出来）；缝下面那行（hi 的比例）= 这块石头的"上一级"
    // （低 → 本、本 → 高、高 → 亮边色）：每块石头上沿一条斜光，不是全墙一样的亮线。
    // 墙顶第一行是唇下的暗线；成簇的列往下淌 1～3 行沙（强调色）。矮墙（露出 < q.x 行）= 实心一条 + 暗线 + 淌沙。
    float ex = p.x;
    float ry = -p.y - 1.0; // 离墙顶第几行（0 = 第一行）
    float expo = 1e4;
    #ifdef ELEM_ATTR
      expo = vElemA.x * eRpm() / uTexel;
    #endif
    if (expo < uElQ.x) {
      c = eTone(b, 0);
    } else {
      float wob = floor((evn(vec2(ex * 0.045, 1.3)) - 0.5) * 3.0 + 0.5);
      float y = ry + wob - 1.0;
      float cs = 0.0;
      float ch = uElA.y;
      float ci = 0.0;
      for (int k = 0; k < 24; k++) {
        ch = uElA.y + floor(eh(vec2(float(k), 5.0)) * 3.0) - 1.0;
        ci = float(k);
        if (y < cs + ch) break;
        cs += ch;
      }
      float gy = y - cs;
      float w = uElA.x * (0.75 + 0.6 * eh(vec2(ci, 7.0)));
      float sx = ex + eh(vec2(ci, 8.0)) * 37.0;
      float bi = floor(sx / w);
      float gx = sx - bi * w;
      float bid = eh(vec2(bi, ci) + 11.0);
      float kk = mod(bi + floor(eh(vec2(ci, 12.0)) * 3.0) + step(bid, 0.3), 3.0);
      int kb = kk < 0.5 ? 1 : (kk < 1.5 ? 0 : 2);
      c = eTone(b, kb);
      vec3 topC = kb == 2 ? eTone(b, 0) : (kb == 0 ? eTone(b, 1) : uHiC[b]);
      bool seamRow = gy >= ch - 1.0 && evn(vec2(ex * 0.16, ci * 3.1)) > 0.2;
      bool joint = gx < 1.0 && eh(vec2(bi, ci) + 13.0) < 0.8;
      bool prevSeam = ci > 0.5 && evn(vec2(ex * 0.16, (ci - 1.0) * 3.1)) > 0.2;
      if (seamRow || joint) c = uSeamC[b];
      else if (gy < 1.0 && gy >= 0.0 && prevSeam && eh(vec2(bi, ci) + 14.0) < uElA.w) c = topC;
    }
    if (ry < 1.0) c = uSeamC[b];
    // 淌下来的沙：只在高墙上（露出 ≥ q.y 行；矮墙上挂东西 = 一排梳齿），成簇的列，1～3 行
    if (expo >= uElQ.y && evn(vec2(ex * 0.22, 2.0)) > 0.62 && eh(vec2(ex, 3.0)) < 0.45 && ry < 1.0 + floor(eh(vec2(ex, 4.0)) * 3.0))
      c = uElX[b];

  #elif defined(ELEM_PLANKS)
    // 板条：沿本地轴 p.xyz 每 p.w 米一块板；缝 seam 纹素，缝后一纹素顺着板的亮条（每 5 纹素一段，22% 断开）；q.x = 物件缩放
    float sk = uElQ.x > 0.0 ? uElQ.x : 1.0;
    float a = dot(vElemL, uElP.xyz) / uElP.w;
    float id = floor(a);
    float f = fract(a) * uElP.w * sk / uTexel;
    float along = dot(vElemL, vec3(1.0) - abs(uElP.xyz)) * sk / uTexel;
    if (f < uElA.z) c = uSeamC[b];
    else if (f < uElA.z + 1.0 && uElA.w > 0.0 && eh(vec2(id, floor(along / 5.0))) > 0.22) c = uHiC[b];
    else c = eToneOf(b, eh(vec2(id, 11.0)));

  #elif defined(ELEM_LEAVES)
    // 叶团：屏幕上 size.x 纹素的 Voronoi 格，每团一个元素；hi 比例的团画上沿亮边（全画 = 一条条横线）
    vec2 lo = vec2(floor(vElemP.y * 0.5) * 3.7);
    vec3 lv = evoro(p / uElA.x + lo);
    vec3 lu = evoro(pUp / uElA.x + lo);
    c = eToneOf(b, lv.z);
    if (abs(lu.z - lv.z) > 1e-5 && eh(vec2(lv.z * 97.0, 2.0)) < uElA.w) c = uHiC[b];

  #elif defined(ELEM_BLADES)
    // 草叶：竖向 1 × 2～4 纹素的亮划，疏密按斑块
    float blen = 2.0 + step(0.6, eh(vec2(p.x, 3.0))) + step(0.85, eh(vec2(p.x, 4.0)));
    vec2 cell = vec2(p.x, floor((p.y + eh(vec2(p.x, 1.0)) * 3.0) / blen));
    if (eh(cell + 17.0) < dens) c = uHiC[b];

  #elif defined(ELEM_RIPPLES)
    // 沙地：大块安静的本色 + 低频深/浅沙斑（mottle）+ 按斑块疏密的沙纹 + 零星碎石。
    // 深沙斑 = 矮沙丘朝镜头的背风坡：上沿（屏幕上一行已经不在斑里）一纹素亮边 = 迎光的丘顶，断续（约七成）
    if (uElB.w > 0.0) {
      float th = 0.74 - 0.18 * uElB.w;
      float m = efbm(wq * 0.21 + 7.7);
      if (m > th) {
        c = eTone(b, 2);
        float mu = efbm(eTexW(vElemP.xz - eDn()) * 0.21 + 7.7);
        if (mu <= th && evn(vec2(p.x * 0.19, 5.0)) > 0.3) c = uHiC[b];
      } else if (efbm(wq * 0.17 + 21.3) > th + 0.03) c = eTone(b, 1);
    }
    // 投影里（暗档）沙纹段的密度 20% → 50%（亮档 1.5% → 42%）：大块紫影里没有丘顶亮边、深浅斑也弱，
    // 只靠沙纹撑纹理；斑块之间照样 2.5 倍疏密（第二轮审查：大片紫影是平的）
    // p.xy > 0：投影里的密度自己给（留白：影子里也几乎是平的，redo-calm.md）
    float shD = uElP.y > 0.0 ? mix(uElP.x, uElP.y, pd) : mix(0.2, max(uElB.y + 0.08, 0.2), pd);
    c = eRipples(b, p, b == 0 ? shD : dens, c);

  #elif defined(ELEM_PEBBLES)
    // 踩实的土路：有机形状的深浅土团（fbm 两道阈值，块约 size 纹素）、只在少数地方有龟裂（Voronoi 缝，seam 纹素）、
    // 脚印（成对的 2×1 压痕）、嵌着的碎石（pebbles）
    float pt = efbm(wq / (uElA.xy * uTexel) + 2.3);
    c = pt > 0.6 ? eTone(b, 1) : (pt < 0.42 ? eTone(b, 2) : eTone(b, 0));
    vec2 cur = eVoroEl(p, uElA.xy * 0.8, uElA.z);
    if (cur.y > 0.5 && efbm(wq * 0.45 + 5.0) > 0.6) c = uSeamC[b];
    vec2 fs = vec2(11.0, 8.0);
    vec2 fc = floor(p / fs);
    if (eh(fc + 51.0) < dens) {
      vec2 o = floor(vec2(eh(fc + 52.0), eh(fc + 53.0)) * vec2(5.0, 4.0));
      vec2 d = p - fc * fs - o;
      if ((d.y == 0.0 && d.x >= 0.0 && d.x < 2.0) || (d.y == 2.0 && d.x >= 3.0 && d.x < 5.0)) c = eTone(b, 2) * 0.94;
    }

  #elif defined(ELEM_PAINT)
    // 硬地丙烯：一片片有机形状（fbm 按纹素中心取、两道阈值，块约 size 纹素）的轻微深浅 + 很少的擦痕（每 3 行一行候选，2～5 纹素，缝色）
    float pt = efbm(wq / (uElA.xy * uTexel) + 4.1);
    c = pt > 0.6 ? eTone(b, 1) : (pt < 0.4 ? eTone(b, 2) : eTone(b, 0));
    if (mod(p.y, 3.0) < 0.5) {
      float r = floor(p.y / 3.0);
      float sx = p.x + eh(vec2(r, 9.0)) * 40.0;
      float si = floor(sx / 14.0);
      float gx = sx - si * 14.0;
      if (eh(vec2(si, r) + 5.0) < dens && gx < 2.0 + floor(eh(vec2(si, r)) * 4.0)) c = uSeamC[b];
    }

  #elif defined(ELEM_TREADS)
    // 台阶（池塘 KIND_STAIRS）：p = (顶端 x, z, 朝下的方向 / 每级长)，q = (级数, 顶面高, 每级高, -)，size = 石条长 min/max（纹素）
    // 踏面：每级分几段石条，前沿一行长短不一的磨亮条（越往下越多），前后两行高一级；立面：最上面一行暗线 + 暗档石条
    float rpm = eRpm();
    bool tread = Nw.y > 0.5;
    float spos = dot(vElemP.xz - uElP.xy, uElP.zw) - (tread ? 0.0 : 0.02);
    float st = floor(spos);
    float k01 = clamp(st / max(uElQ.x - 1.0, 1.0), 0.0, 1.0);
    float w = uElA.x + floor(eh(vec2(st, 1.0)) * (uElA.y - uElA.x + 1.0));
    float sx = p.x + eh(vec2(st, 4.0)) * 31.0;
    float si = floor(sx / w);
    float gx = sx - si * w;
    float id = eh(vec2(si, st) + 8.0);
    if (tread) {
      vec2 dn = eDn(); // 地面上往屏幕下挪一行
      bool front = floor(dot(vElemP.xz + dn - uElP.xy, uElP.zw)) > st;
      bool back = floor(dot(vElemP.xz - dn - uElP.xy, uElP.zw)) < st;
      float a0 = floor(eh(vec2(si, st) + 2.0) * w * 0.5);
      float al = 3.0 + floor(eh(vec2(si, st) + 5.0) * max(w * 0.8 - 3.0, 0.0));
      bool streak = front && eh(vec2(si, st) + 6.0) < mix(0.25, 0.6, k01) && gx >= a0 && gx < a0 + al;
      if (gx < 1.0 && !streak && eh(vec2(si, st) + 7.0) < 0.55) c = uSeamC[b];
      else if (streak) {
        vec3 hi = mix(eTone(b, 1), uHiC[b], mix(0.55, 1.0, smoothstep(0.25, 0.6, k01)));
        c = (gx == a0 || gx == a0 + al - 1.0) ? mix(hi, eTone(b, 1), 0.45) : hi;
      } else if (front || back) c = eTone(b, 1);
      else {
        float t = fract(id * 13.37 + 0.21);
        c = t < mix(0.45, 0.2, k01) ? eTone(b, 2) : (t > mix(0.82, 0.62, k01) ? eTone(b, 1) : eTone(b, 0));
      }
    } else {
      float topY = uElQ.y - uElQ.z * (st + 1.0);
      float rr = floor((topY - vElemP.y) * rpm / uTexel);
      if (rr < 1.0 || (gx < 1.0 && eh(vec2(si, st) + 9.0) < 0.4)) c = uSeamC[b];
      else c = eh(vec2(si, st) + 31.0) < 0.7 ? eTone(b, 0) : eToneOf(b, eh(vec2(si, st) + 32.0));
    }

  #elif defined(ELEM_DRIFT)
    // 场上的积沙：迎风坡（法线朝 p.xy 的反方向）上有沙纹（密度 density[1]），背风脚下一圈暗边（alphaMap 的 b 通道）
    if (dot(Nw.xz, normalize(uElP.xy)) < -0.03) c = eRipples(b, p, uElB.y, c);
    #ifdef USE_ALPHAMAP
      if (texture2D(alphaMap, vAlphaMapUv).b > 0.5) c = uSeamC[b];
    #endif

  #elif defined(ELEM_WATER)
    // 水面（池塘 water.ts 的配方）：底色 + 横向拉长的斑块（高一级/低一级）+ 北岸脚下的天光亮带（亮边色）+ 中间深处（缝色）
    float nd = 9.0;
    float sd = 9.0;
    #ifdef ELEM_ATTR
      nd = vElemA.x;
      sd = vElemA.y;
    #endif
    float bl = efbm(vec2(wq.x * 0.8, wq.y * 1.5) + vec2(uTime * 0.03, uTime * 0.01)) + (eh(p) - 0.5) * 0.05;
    float bnd = smoothstep(2.0, 0.25, nd) * 0.75 + (bl - 0.5) * 0.9;
    if (bnd > 0.6) c = uHiC[b];
    else if (bnd > 0.4 || bl > 0.64) c = eTone(b, 1);
    else if (sd > 1.4 && bl < 0.36) c = uSeamC[b];
    else if (bl < 0.47) c = eTone(b, 2);

  #elif defined(ELEM_DASH)
    // 虚线（泡沫圈）：每行按 size.x 纹素分段，段头 1～size.y 纹素是空（强调色，比如水色）
    float sx = p.x + eh(vec2(p.y, 4.0)) * 30.0;
    float si = floor(sx / uElA.x);
    float gx = sx - si * uElA.x;
    if (gx < 1.0 + floor(eh(vec2(si, p.y)) * uElA.y)) c = uElX[b];
  #endif

  if (uElPeb > 0.0) c = ePebbles(b, p, uElPeb * (0.35 + 1.3 * pd), c);
  // 大元素（Elem.clumps）：只在亮档。屏幕纹素格（1.8 × size），每格按概率放一团，团心在格里随机挪
  if (uElC.x > 0.0 && b == 2) {
    float G = floor(uElC.y * 1.8);
    vec2 gc = floor(p / G);
    for (int j = 0; j <= 1; j++) for (int i = 0; i <= 1; i++) {
      vec2 g = gc - vec2(float(i), float(j));
      if (eh(g + 61.0) >= uElC.x * (0.5 + pd)) continue;
      vec2 o = g * G + floor(vec2(eh(g + 62.0), eh(g + 63.0)) * G);
      vec2 d = p - o;
      float rx = uElC.y * (0.35 + 0.3 * eh(g + 64.0));
      if (uElC.w > 0.5) {
        // 沙纹：长 2.8 × rx，一行亮边 + 下面一行低一级
        // 弧：中间高两头低（每 9 纹素落一行），像风吹出来的一道沙脊
        float sl = -floor(abs(d.x) / 9.0) + (eh(g + 65.0) < 0.5 ? 0.0 : floor(d.x / 18.0));
        float L = rx * 1.4;
        // 一组 3 道（每道往下 3 行、短一截）：一小片风吹出来的沙纹田
        for (int r = 0; r < 3; r++) {
          float Lr = L * (1.0 - 0.22 * float(r)) - float(r) * 2.0;
          if (abs(d.x - float(r) * 2.0) >= Lr) continue;
          float dy = d.y - sl + float(r) * 3.0;
          if (dy == 0.0) c = abs(d.x - float(r) * 2.0) < Lr - 2.0 ? uHiC[b] : eTone(b, 1);
          else if (dy == -1.0 && abs(d.x - float(r) * 2.0) < Lr - 1.0) c = eTone(b, 2);
        }
      } else {
        // 草丛：扁圆（高 = 宽 × 0.45），边上按纹素哈希毛一下；身子略深、上沿一行亮边色带草尖（隔列冒一纹素）、
        // 最下两行低一级（团有体积）
        float ry = max(2.0, floor(rx * 0.45));
        float jag = (eh(p + 66.0) - 0.5) * 0.45;
        float q = (d.x * d.x) / (rx * rx) + (d.y * d.y) / (ry * ry) + jag;
        float tip = (eh(vec2(p.x, g.y) + 69.0) < 0.5) ? 1.0 : 0.0;
        float qT = (d.x * d.x) / (rx * rx) + ((d.y - 1.0 - tip) * (d.y - 1.0 - tip)) / (ry * ry);
        if (q < 1.0) {
          // 身子：本色往低一级挪 55%（一团比草皮深一点，像参考里的草丛），上沿亮边、下沿低一级
          c = mix(eTone(b, 0), eTone(b, 2), 0.55);
          // 团里的草叶更密：竖的 2 纹素一划（上亮边、下低一级），约四成的列
          float bc = floor((p.y + floor(eh(vec2(p.x, 71.0)) * 2.0)) / 2.0);
          if (eh(vec2(p.x, bc) + 70.0) < 0.6) c = mod(p.y + floor(eh(vec2(p.x, 71.0)) * 2.0), 2.0) > 0.5 ? uHiC[b] : eTone(b, 2);
          float qU = (d.x * d.x) / (rx * rx) + ((d.y + 1.0) * (d.y + 1.0)) / (ry * ry) + jag;
          float qU2 = (d.x * d.x) / (rx * rx) + ((d.y + 2.0) * (d.y + 2.0)) / (ry * ry) + jag;
          if (d.y < 0.0 && (qU >= 1.0 || (ry > 3.0 && qU2 >= 1.0))) c = eTone(b, 2);
          else if (d.y >= 0.0 && qT >= 1.0) c = uHiC[b];
          // 花：有花的团上两三点（团的上半，1 纹素）
          if (eh(g + 67.0) < uElC.z && d.y >= 0.0 && eh(p + 68.0) < 0.12) c = uElFl;
        } else if (d.y > 0.0 && qT < 1.0 && tip > 0.5) c = uHiC[b];
      }
    }
  }
  return c;
}
#endif
`;

const RAMP_OUT = /* glsl */ `
{
  // 光：取第一个平行光（太阳），视空间
  vec3 Ls = vec3(0.0, 1.0, 0.0);
  vec3 sunCol = vec3(1.0);
  #if NUM_DIR_LIGHTS > 0
    Ls = directionalLights[0].direction;
    sunCol = directionalLights[0].color;
  #endif
  vec3 upV = normalize((viewMatrix * vec4(0.0, 1.0, 0.35, 0.0)).xyz);
  vec3 Ld = normalize(mix(Ls, upV, uLightUp));
  // 太阳低的时候着色的光往上抬（顶面还是亮档）；投影照真太阳
  if (uDayLift > 0.0) Ld = normalize(Ld + normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz) * uDayLift);
  vec3 Nn = normalize(normal);
  float l = dot(Nn, Ld);
  // 档位交界噪声：竖向笔触（x、z 每纹素，y 每三纹素）
  float nz = rhash13(floor(vWorldP * vec3(1.0, 0.34, 1.0) / uTexel)) - 0.5;
  #ifdef ELEM_LEAVES
    // 叶团：档位交界按叶团（屏幕 Voronoi 格）走，一小团一小团地切开亮/中/暗
    {
      vec2 lp = eScr(vElemP);
      vec3 lv = evoro(lp / uElA.x + vec2(floor(vElemP.y * 0.5) * 3.7));
      nz = (lv.z - 0.5) * 0.85 + (eh(lp + 0.5) - 0.5) * 0.3;
    }
  #endif
  l += nz * uNoise * uNoiseK;
  float band = l < uBands.x ? 0.0 : (l < uBands.y ? 1.0 : 2.0);
  // 投影：PCF 后取阈值，阈值按竖向笔触抖（影子边缘带"毛"）
  float sh = 1.0;
  #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
    if (receiveShadow && uNoRecv < 0.5 && abs(uCastMode - 1.0) > 0.5) {
      DirectionalLightShadow s0 = directionalLightShadows[0];
      float v = getShadow(directionalShadowMap[0], s0.shadowMapSize, 1.0, s0.shadowBias, s0.shadowRadius, vDirectionalShadowCoord[0]);
      float fur = rhash12(vec2(floor(vWorldP.x / uTexel), floor(vWorldP.z / uTexel / 2.0)) + 5.0) - 0.5;
      #ifdef ELEM
        fur *= uElFur;
      #endif
      sh = uShadowHard > 0.5 ? step(0.5 + fur * uFur * uFurK * uDayFur, v) : v;
    }
  #endif
  // 投影：直射光弱的时候（太阳换月亮、阴雨天）按有序抖动稀掉，uSunK = 1 和以前一样
  vec2 scrT = floor((mat3(viewMatrix) * vWorldP).xy / uTexel + 0.25);
  float bandN = band;
  // 第三轮：直射光弱的时候（太阳换月亮、晴转阴）投影不再按 4×4 网点稀掉（傍晚橙地上一片深紫的网点，强边缘很高），
  // 而是分三段整片换档：直射 > 0.6 暗档（照旧）、0.25～0.6 整片中档（像云影，亮 → 中只差一档）、< 0.25 没有投影。
  if (sh < 0.5) {
    if (uCastMode > 1.5) band = min(band, 1.0);
    else if (uSunK > 0.6) band = 0.0;
    else if (uSunK > 0.25) band = min(band, 1.0);
  }
  // 云影（池塘的教训：手摆、硬边、纹理在里面接着走）：亮档整档换成中档那套颜色（元素、缝、亮边照画），
  // 边上最多一纹素的棋盘抖动；只压亮档（侧面、投影本来就不吃直射光）。亮 → 中只差 35～40 个亮度，不出强边缘。
  // uCloudCut：1 = 手摆的云；> 1 云团更胖（多云）；≥ 50 = 满天（阴天：亮档全压到中档，连没开云影的地图也压）
  if (band > 1.5 && uCloudCut >= 50.0 && uFocus < 0.5) band = 1.0;
  // 飘云绕回的那道缝（cloudR 里 q.x 每 CLOUD_W 米折回去一次）：缝两边 cr 跳一大截，fwidth(cr) 跟着变大 →
  // 原来缝上一整列都走下面的棋盘抖动 = 一条 1 纹素的蓝灰点线，跟着云慢慢飘（2026-11-22 valley 路面上的南北细线）。缝上不抖。
  // 按位置判（离折回点 2 纹素以内），不用导数：多一个 fwidth 会改掉投影边上那圈棋盘（分支里的导数本来就没定义，编译一变就变）
  float cloudQm = mod(vCloudXZ.x - uCloudVel.x * uTime + CLOUD_W * 0.5, CLOUD_W);
  bool cloudSeam = cloudQm < uTexel * 2.0 || cloudQm > CLOUD_W - uTexel * 2.0;
  if (uCloudStrength > 0.0 && band > 1.5 && uFocus < 0.5) {
    float cr = cloudR(vCloudXZ);
    if (cr < uCloudCut) band = 1.0;
    else if (cr - fwidth(cr) < uCloudCut) {
      if (!cloudSeam && mod(scrT.x + scrT.y, 2.0) < 0.5) band = 1.0;
    }
  }

  vec3 base = diffuseColor.rgb;
  vec3 lit, mid, dark;
  if (uHasRamp > 0.5) {
    lit = uRampLit * base;
    mid = uRampMid * base;
    dark = uRampDark * base;
  } else {
    lit = base;
    mid = coolShade(base, 0.15, 0.84, 0.9);
    dark = coolShade(base, 0.45, 0.6, 0.85);
  }
  if (uLightModel > 0.5) {
    mid = base * 0.78;
    dark = base * 0.55;
  }
  // 灯光圈（夜里、阴雨天）：圈心 55% 升到亮档，外圈至少中档；边上一纹素棋盘抖动；颜色换灯光的暖色
  // 第三轮：灯光场（几盏灯加起来）；圈心里朝上、朝灯的面升亮档，背光面和影子里是中档（灯下的东西还有体积、人脚下还有影子）；
  // 两道边都按 4×4 有序抖动过渡（光越缓、过渡带越宽）
  float lampIn = 0.0;
  vec3 lampCol = uLampCol;
  if (uLampK > 0.0) {
    vec4 lf = lampField(vWorldP);
    // 白天阴雨天灯只开一点（uLampK 0.1～0.3，灯面也还没亮）：没有光斑；天黑（灯面亮了，uLampK > 0.35）才照地
    lf.a *= clamp((uLampK - 0.3) / 0.35, 0.0, 1.0);
    if (lf.a > 0.0) {
      float dth = (bayer4(scrT) - 0.5) * 0.2;
      if (lf.a > 0.7 + dth) { band = (sh < 0.5 || bandN < 0.5) ? 1.0 : 2.0; lampIn = 2.0; }
      else if (lf.a > 0.2 + dth) lampIn = 1.0;
      if (lampIn > 0.5) lampCol = lf.rgb / lf.a;
      // 光场的结构（第 2 轮评判：整片一样亮，读不出灯在哪）：两盏以上叠起来的地方（灯塔脚下、场心）是满的，
      // 只吃一盏的地方暗 12%，交界按有序抖动
      if (lampIn > 1.5 && lf.a < 1.25 + dth * 2.0) lampCol *= 0.88;
    }
  }
  vec3 col = band > 1.5 ? lit : (band > 0.5 ? mid : dark);
  #ifdef ELEM
    // 元素：本档三色 + 缝 + 亮边（投影已经把 band 压到 0、云影压到 1：整套换那一档的颜色，纹理照样在）
    col = elemShade(int(band + 0.5), inverseTransformDirection(Nn, viewMatrix)) * base;
  #endif
  // 雨天的积水、风沙天贴地走的沙（第三轮，便宜的版本）：只画在"地面"材质（描边 ≤ 0.15 的大面）朝上的面上，水面不画。
  // 积水 = 低频噪声圈出来的一摊摊（跟世界锚定、按纹素取），里面换成天色（灯光圈里映灯色），北沿一纹素更亮（反光的边）；
  // 沙 = 一行行 1 纹素高的短线顺风滑过去（按阵风的斑块时密时疏）。
  float wetK = 0.0;
  float dustHit = 0.0;
  #ifndef ELEM_WATER
  if (uGround > 0.5 && (uWet > 0.0 || uDustK > 0.0) && inverseTransformDirection(Nn, viewMatrix).y > 0.92) {
    vec2 wp = (floor(vWorldP.xz / uTexel) + 0.5) * uTexel;
    if (uWet > 0.0) {
      // 一摊摊小水洼（约 1～2 米，占地面一成上下），不是大片
      float thr = 1.0 - 0.21 * uWet;
      float pn = cvn(wp * 0.55 + 17.3) * 0.75 + cvn(wp * 1.6 + 4.1) * 0.25;
      if (pn > thr) {
        vec2 wn = wp - vec2(0.0, uTexel * 1.5);
        float pu = cvn(wn * 0.55 + 17.3) * 0.75 + cvn(wn * 1.6 + 4.1) * 0.25;
        wetK = pu > thr ? 1.0 : 2.0;
      }
    }
    if (uDustK > 0.0) {
      float dir = uWind.x < 0.0 ? -1.0 : 1.0;
      float row = scrT.y;
      float qx = scrT.x - dir * floor(uTime * (11.0 + 7.0 * rhash12(vec2(row, 9.0)))) + rhash12(vec2(row, 3.0)) * 64.0;
      float ci = floor(qx / 26.0);
      float gust = cvn(wp * 0.11 - vec2(dir * uTime * 0.9, 0.0));
      if (rhash12(vec2(ci, row)) < 0.16 * uDustK * (0.25 + 1.5 * gust * gust)
          && fract(qx / 26.0) < 0.2 + 0.35 * rhash12(vec2(row, ci + 7.0))) dustHit = 1.0;
    }
  }
  #endif
  // 太阳色（日出日落偏暖、夜里偏暗）：只影响亮档，按最大分量归一
  float sm = max(max(sunCol.r, sunCol.g), max(sunCol.b, 1e-3));
  if (band > 1.5 && lampIn < 0.5) col *= mix(vec3(1.0), sunCol / sm, 0.35);
  // 时间：三档各乘各的（自发光的东西 —— 开着的灯面、机器的指示灯 —— 不跟着变暗）；灯光圈里换灯光色
  vec3 dayM = band > 1.5 ? uDayLit : (band > 0.5 ? uDayMid : uDayDark);
  // 圈心（亮档）整个换灯色；外圈（中档）只往灯色混 55%：夜色还在、只是暖一点亮一点（全换成灯色，草地外圈是一圈黄绿）
  // lampIn 2 = 圈心（亮面亮档、背光面中档，都整个换灯色），1 = 外圈（档位不动，夜色往灯色混 40%：夜里的冷色提亮一点、
  // 偏中性，不经过褐色 —— 第 1 轮评判：琥珀 × 0.66 混在草和沙上是一圈脏褐）
  // 圈心留两成夜色（草上全换琥珀 = 一块艳黄绿，第 2 轮主代理 / 评判）
  if (lampIn > 1.5) dayM = mix(dayM, lampCol * (band > 1.5 ? 1.0 : 0.66), uLampK * 0.8);
  else if (lampIn > 0.5) dayM = mix(dayM, lampCol * (band > 1.5 ? 1.0 : 0.8), uLampK * 0.4);
  // 焦点（草帽）：乘子往"中性、提亮一截"收 —— 夜里、阴雨天还是原来的色相，只暗一点
  if (uFocus > 0.0) {
    float dl = dot(dayM, vec3(0.2126, 0.7152, 0.0722));
    // 中性、至少 0.72（夜里乘子 ≈ 0.45 时草帽还是暖黄，不被染成蓝灰）
    dayM = mix(dayM, vec3(max(mix(dl, 1.0, 0.45), 0.72)) * mix(vec3(1.0), dayM / max(dl, 1e-3), 0.12), uFocus);
    // 夜里（灯开着）焦点再往暖偏一点：草帽在靛蓝的夜里还是暖黄（第 2 轮评判：夜里饱和 0.28 太弱）
    dayM *= mix(vec3(1.0), vec3(1.1, 1.0, 0.8), uFocus * uLampK);
  }
  float glow = step(1e-3, dot(totalEmissiveRadiance, vec3(1.0)));
  col *= mix(dayM, vec3(1.0), glow);
  float sat = mix(uDaySat, 1.0, max(max(glow, min(lampIn, 1.0) * uLampK * 0.35), uFocus));
  if (sat != 1.0) col = mix(vec3(dot(col, vec3(0.2126, 0.7152, 0.0722))), col, sat);
  // 水洼：往天色混 35%（湿地面映一点天），北沿一纹素混 65%（反光的边）
  if (wetK > 0.5) col = mix(col, lampIn > 0.5 ? mix(uWetCol, lampCol, 0.6 * uLampK) : uWetCol, wetK > 1.5 ? 0.65 : 0.35);
  if (dustHit > 0.5) col = mix(col, vec3(0.96, 0.84, 0.64) * uDayLit, 0.5);
  col += totalEmissiveRadiance;
  gl_FragColor = vec4(col, diffuseColor.a);
}
`;

function patchVertex(
  shader: THREE.WebGLProgramParametersWithUniforms,
  u: SharedUniforms,
  sway: number,
  swayH: number,
  sphere: [number, number, number] | null,
) {
  shader.uniforms.uTime = u.uTime;
  shader.uniforms.uWind = u.uWind;
  shader.uniforms.uGust = u.uGust;
  shader.uniforms.uSway = { value: sway };
  shader.uniforms.uSwayH = { value: swayH };
  shader.uniforms.uSphere = { value: sphere ? 1 : 0 };
  shader.uniforms.uSphereC = { value: new THREE.Vector3(...(sphere ?? [0, 0, 0])) };
  let vs = shader.vertexShader.replace('#include <begin_vertex>', SWAY_VERT);
  if (vs.includes('#include <beginnormal_vertex>')) vs = vs.replace('#include <beginnormal_vertex>', SPHERE_NORMAL);
  shader.vertexShader = SWAY_VERT_DECL + vs;
}

/** 材质缓存键里 elem/tones 那一段 */
function elemKey(o: ToonOpts): string | null {
  if (!o.elem || o.elem.kind === 'none') return null;
  const hex = (c: Hex) => new THREE.Color(c).getHex();
  const t = o.tones;
  return JSON.stringify([
    o.elem,
    o.elem.accent?.map(hex),
    t ? [t.bands.map((b) => b.map(hex)), t.seam.map(hex), t.hi.map(hex)] : null,
    o.toneW,
  ]);
}

/** elem → defines + uniforms（tones 从 [亮, 中, 暗] 翻成 shader 里的 band 0 暗 … 2 亮） */
function elemSetup(
  o: ToonOpts,
  ramp: [THREE.Color, THREE.Color, THREE.Color] | undefined,
  color: THREE.ColorRepresentation,
): { defines: Record<string, string>; uniforms: Record<string, { value: unknown }> } | null {
  if (!o.elem || o.elem.kind === 'none') return null;
  const e: Elem = { ...ELEM_DEFAULTS[o.elem.kind], ...o.elem };
  const r: [Hex, Hex, Hex] = ramp
    ? [ramp[0], ramp[1], ramp[2]]
    : (() => {
        const c = new THREE.Color(color);
        return [c, c.clone().multiplyScalar(0.8), c.clone().multiplyScalar(0.6)];
      })();
  const t0 = o.tones ?? autoTones(r);
  const col = (h: Hex) => new THREE.Color(h);
  const t: Tones = e.contrast ? calmTones(t0, e.contrast) : t0;
  const byBand = <T>(a: [T, T, T]) => [a[2], a[1], a[0]];
  const defines: Record<string, string> = { ELEM: '', [`ELEM_${e.kind.toUpperCase()}`]: '' };
  const space = e.space ?? 'screen';
  if (space === 'wall') defines.ELEM_WALL = '';
  if (space === 'local') defines.ELEM_LOCAL = '';
  if (e.attr) defines.ELEM_ATTR = '';
  const size = e.size ?? [8, 6];
  return {
    defines,
    uniforms: {
      uTone: { value: byBand(t.bands).flatMap((b) => b.map(col)) },
      uSeamC: { value: byBand(t.seam).map(col) },
      uHiC: { value: byBand(t.hi).map(col) },
      uElX: { value: byBand(e.accent ?? t.seam).map(col) },
      uToneW: { value: new THREE.Vector2(...(o.toneW ?? [0.28, 0.24])) },
      uElA: { value: new THREE.Vector4(size[0], size[1], e.seam ?? 0, e.hi ?? 0) },
      uElB: {
        value: new THREE.Vector4(e.density?.[0] ?? 0, e.density?.[1] ?? 0, e.patch ?? 3, e.mottle ?? 0),
      },
      uElP: { value: new THREE.Vector4(...(e.p ?? [0, 0, 0, 0])) },
      uElQ: { value: new THREE.Vector4(...(e.q ?? [0, 0, 0, 0])) },
      uElPeb: { value: e.pebbles ?? 0 },
      uElSeed: { value: e.seed ?? 0 },
      uElFur: { value: e.fur ?? 1 },
      uElC: {
        value: new THREE.Vector4(
          e.clumps?.density ?? 0,
          e.clumps?.size ?? 10,
          e.clumps?.flowers ?? 0,
          e.clumps?.ridge ? 1 : 0,
        ),
      },
      uElFl: { value: col(e.clumps?.flower ?? t.hi[0]) },
    },
  };
}

function makeGradient(): THREE.DataTexture {
  const levels = [70, 70, 150, 150, 255, 255];
  const data = new Uint8Array(levels.length * 4);
  for (let i = 0; i < levels.length; i++) data.set([levels[i], levels[i], levels[i], 255], i * 4);
  const tex = new THREE.DataTexture(data, levels.length, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

export function createMats(u: SharedUniforms, texelMeters: () => number): Mats {
  const gradient = makeGradient();
  // 时间天气：场景没给就补一份中性的（挂回 u 上，同一份 uniforms 建的几套材质、clubsite/daylight 都拿到同一份）
  u.day ??= createDayUniforms();
  const day = u.day;
  const cache = new Map<string, THREE.MeshToonMaterial>();
  const globals: Mats['globals'] = {
    uFur: { value: 0.8 },
    uShadowHard: { value: 1 },
    uCastMode: { value: 0 },
    uNoiseK: { value: 1 },
    uLightModel: { value: 0 },
  };
  const uTexel = { value: texelMeters() };
  // 缩放会变纹素大小：每帧开头由 main 调 texelMeters 刷新
  Object.defineProperty(uTexel, 'value', { get: texelMeters });

  const toon: Mats['toon'] = (color, opts = {}) => {
    const sway = opts.sway ?? 0;
    const swayH = opts.swayH ?? 1;
    const sphere: [number, number, number] | null =
      opts.sphereNormals === true ? [0, 0, 0] : Array.isArray(opts.sphereNormals) ? opts.sphereNormals : null;
    const ramp = opts.ramp?.map((c) => new THREE.Color(c)) as [THREE.Color, THREE.Color, THREE.Color] | undefined;
    const edge = opts.edge ?? 0.6;
    const convex = opts.convex ?? 0.5;
    const key =
      opts.map || opts.alphaMap
        ? null
        : JSON.stringify([
            new THREE.Color(color).getHex(),
            sway,
            swayH,
            !!opts.vertexColors,
            opts.alphaTest,
            opts.side,
            opts.emissive,
            ramp?.map((c) => c.getHex()),
            opts.bands,
            opts.noise,
            edge,
            convex,
            opts.lightUp,
            sphere,
            opts.noShadowReceive,
            opts.fur,
            opts.focus,
            elemKey(opts),
          ]);
    if (key && cache.has(key)) return cache.get(key)!;

    // 颜色管理关了：sRGB 贴图不让 GPU 再解码，原值就是调色板
    for (const t of [opts.map, opts.alphaMap]) {
      if (t && t.colorSpace === THREE.SRGBColorSpace) {
        t.colorSpace = THREE.NoColorSpace;
        t.needsUpdate = true;
      }
    }

    const m = new THREE.MeshToonMaterial({
      color: ramp ? 0xffffff : color,
      gradientMap: gradient,
      vertexColors: !!opts.vertexColors,
      map: opts.map ?? null,
      alphaMap: opts.alphaMap ?? null,
      alphaTest: opts.alphaTest ?? 0,
      side: opts.side ?? THREE.FrontSide,
      emissive: opts.emissive ?? 0x000000,
    });
    m.onBeforeCompile = (shader) => {
      patchVertex(shader, u, sway, swayH, sphere);
      Object.assign(shader.uniforms, {
        uClouds: u.uClouds,
        uCloudVel: u.uCloudVel,
        uCloudStrength: u.uCloudStrength,
        ...day,
        uRampLit: { value: ramp?.[0] ?? new THREE.Color(1, 1, 1) },
        uRampMid: { value: ramp?.[1] ?? new THREE.Color(1, 1, 1) },
        uRampDark: { value: ramp?.[2] ?? new THREE.Color(1, 1, 1) },
        uHasRamp: { value: ramp ? 1 : 0 },
        uBands: { value: new THREE.Vector2(...(opts.bands ?? [0.1, 0.5])) },
        uNoise: { value: opts.noise ?? 0 },
        uLightUp: { value: opts.lightUp ?? 0 },
        uTexel,
        uNoRecv: { value: opts.noShadowReceive ? 1 : 0 },
        uFurK: { value: opts.fur ?? 1 },
        uFocus: { value: opts.focus ?? 0 },
        uGround: { value: edge <= 0.15 ? 1 : 0 },
        ...globals,
      });
      if (el) Object.assign(shader.uniforms, el.uniforms);
      shader.fragmentShader =
        `#define CLOUD_N ${CLOUD_N}\n#define CLOUD_W ${CLOUD_W.toFixed(1)}\n#define LAMP_N ${LAMP_N}\n` +
        RAMP_FRAG_DECL +
        shader.fragmentShader
          .replace('void main() {', `${ELEM_FRAG_DECL}\nvoid main() {`)
          .replace('#include <opaque_fragment>', RAMP_OUT);
    };
    const el = elemSetup(opts, ramp, color);
    // MeshToonMaterial 运行时有 defines（{ TOON: '' }），类型里没写
    const md = m as THREE.MeshToonMaterial & { defines?: Record<string, string> };
    if (el) md.defines = { ...md.defines, ...el.defines };
    m.customProgramCacheKey = () => `ramp-v2${el ? `:${Object.keys(el.defines).join(',')}` : ''}`;

    // 法线 pass：同样的形变；alpha = 描边强度（法线材质不支持 alphaMap：镂空卡片请放 FX 图层）
    const nm = new THREE.MeshNormalMaterial({ side: opts.side ?? THREE.FrontSide });
    nm.opacity = packEdge(edge, convex);
    // 不透明的 NormalBlending 材质会被 three 编译成 OPAQUE（alpha 强制为 1），描边强度就丢了；NoBlending 才能把 alpha 写进法线 RT
    nm.blending = THREE.NoBlending;
    nm.onBeforeCompile = (shader) => patchVertex(shader, u, sway, swayH, sphere);
    nm.customProgramCacheKey = () => 'normal-ramp';
    m.userData.normalMat = nm;

    if (sway > 0 || opts.alphaMap) {
      const dm = new THREE.MeshDepthMaterial({
        depthPacking: THREE.RGBADepthPacking,
        alphaMap: opts.alphaMap ?? null,
        alphaTest: opts.alphaTest ?? 0,
        side: opts.side ?? THREE.FrontSide,
      });
      dm.onBeforeCompile = (shader) => patchVertex(shader, u, sway, swayH, null);
      dm.customProgramCacheKey = () => 'depth-sway';
      m.userData.depthMat = dm;
    }
    if (key) cache.set(key, m);
    return m;
  };

  const prepare: Mats['prepare'] = (root, opts = {}) => {
    root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = opts.cast ?? true;
      mesh.receiveShadow = opts.receive ?? true;
      const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
      const dm = mat?.userData.depthMat as THREE.Material | undefined;
      if (dm) mesh.customDepthMaterial = dm;
    });
  };

  return { toon, prepare, gradient, globals };
}
