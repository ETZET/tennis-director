// S3 钥匙的演出：给自己加进场景的物件一个资产上下文（AssetCtx，按俱乐部的调色板 + 当前配色方案建材质）。
// GameHost 没有给 ctx（要的口子报给了 lead）；这里先从场景里一个现成的色阶材质身上取回共用的 uniform（时间天气、云影、风），
// 用它们另建一套材质，这样加进来的东西跟着日夜、天气变，和场景一家。取不到就用中性的（正午、晴）。
import * as THREE from 'three';
import type { AssetCtx, DayUniforms, SharedUniforms } from '../../clubsite/render/ctx';
import { PAL, type Pal } from '../../clubsite/render/palette';
import { schemeById, schemeMats, schemeOpts } from '../../clubsite/render/palettes';
import { createDayUniforms, createMats, type ToonOpts } from '../../clubsite/render/toon';
import type { GameHost } from './host';

const DAY_KEYS: (keyof DayUniforms)[] = [
  'uDayLit',
  'uDayMid',
  'uDayDark',
  'uSunK',
  'uDayLift',
  'uCloudCut',
  'uLamps',
  'uLampK',
  'uLampCol',
  'uDaySat',
];

type U = { value: unknown };

/** 从场景里一个色阶材质的 onBeforeCompile 里取回它用的 uniform（同一份对象，日夜跟着变） */
function stealUniforms(scene: THREE.Scene): { u: SharedUniforms; texel: () => number } | null {
  let src: THREE.MeshToonMaterial | null = null;
  scene.traverse((o) => {
    if (src) return;
    const m = (o as THREE.Mesh).material as THREE.Material | undefined;
    if (m && (m as THREE.MeshToonMaterial).isMeshToonMaterial && typeof m.onBeforeCompile === 'function') {
      src = m as THREE.MeshToonMaterial;
    }
  });
  if (!src) return null;
  const fake = {
    uniforms: {} as Record<string, U>,
    vertexShader: 'void main() {\n}',
    fragmentShader: 'void main() {\n}',
  };
  try {
    (src as THREE.MeshToonMaterial).onBeforeCompile(
      fake as unknown as THREE.WebGLProgramParametersWithUniforms,
      null as unknown as THREE.WebGLRenderer,
    );
  } catch {
    return null;
  }
  const f = fake.uniforms;
  if (!f.uDayLit || !f.uTime || !f.uTexel) return null;
  const day = {} as Record<string, U>;
  for (const k of DAY_KEYS) day[k] = f[k];
  const u = {
    uTime: f.uTime,
    uWind: f.uWind,
    uGust: f.uGust,
    uClouds: f.uClouds,
    uCloudVel: f.uCloudVel,
    uCloudStrength: f.uCloudStrength,
    day,
  } as unknown as SharedUniforms;
  const texU = f.uTexel;
  return { u, texel: () => texU.value as number };
}

function neutral(): { u: SharedUniforms; texel: () => number } {
  const u: SharedUniforms = {
    uTime: { value: 0 },
    uWind: { value: new THREE.Vector2(0, 0) },
    uGust: { value: 0 },
    uClouds: { value: Array.from({ length: 8 }, () => new THREE.Vector4()) },
    uCloudVel: { value: new THREE.Vector2() },
    uCloudStrength: { value: 0 },
    day: createDayUniforms(),
  };
  return { u, texel: () => 0.09 };
}

let rngSeed = 0x5eed;
/** 演出用的随机流（只决定画面；不进游戏状态） */
function rngFactory(seed: number) {
  return (stream: string) => {
    let h = seed >>> 0;
    for (let i = 0; i < stream.length; i++) h = Math.imul(h ^ stream.charCodeAt(i), 0x85ebca6b) >>> 0;
    let a = h;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
}

/** 钥匙演出的资产上下文（俱乐部调色板 + ?pal= 的配色方案） */
export function keysCtx(host: GameHost): AssetCtx<Pal> {
  const got = stealUniforms(host.scene) ?? neutral();
  const mats0 = createMats(got.u, got.texel);
  const scheme = schemeById(host.params.get('pal'));
  const opts = (key: keyof Pal, extra?: ToonOpts): ToonOpts => {
    const sw = PAL[key];
    const o: ToonOpts = {
      ramp: sw.ramp,
      edge: sw.edge,
      convex: sw.convex,
      tones: sw.tones,
      ...(sw.opts ?? {}),
      ...extra,
    };
    return scheme ? schemeOpts(scheme, key, o) : o;
  };
  const mats = scheme ? schemeMats(scheme, mats0) : mats0;
  return {
    mats,
    pal: PAL,
    mat: (key, extra) => mats0.toon(0xffffff, opts(key, extra)),
    rng: rngFactory(rngSeed++),
    uniforms: got.u,
    layers: { FX: 1 },
    texel: 0.09,
    variant: 0,
    params: new URLSearchParams(),
  };
}
