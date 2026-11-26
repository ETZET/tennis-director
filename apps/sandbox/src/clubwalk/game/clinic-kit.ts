// S6 演出用的"自己的一套材质"：建来穿线台的会员（clubsite/people 的 Q 版人，按演员表换装）和几件小物件（拍子、锥桶、卡住的球……）。
//
// GameHost 没有给材质（mats）、共享 uniform 和换装器（dresser）——walk.ts 自己有一套（dirKit），没交出来。这里的临时办法：
// 从场景里总监身上的色阶材质"借"出共享 uniform（调一次它的 onBeforeCompile，读出塞进去的 uTime / 云影 / 日光三档 / 纹素……），
// 再用同一份 uniform 建自己的 Mats —— 这样建出来的人和物件跟着日夜、天气、云影走，和场景里的人一个调子。
// 要 lead 给的口子（报告里写了）：host.makePerson(personId) 或 host.mats / host.dresser。有了就把这个文件换掉。
import type * as THREE from 'three';
import { CAST } from '../../clubsite/cast';
import { player as clubPlayer } from '../../clubsite/people';
import { createDresser, type Dresser } from '../../clubsite/people/dress';
import type { BaseCtx, DayUniforms, SharedUniforms } from '../../clubsite/render/ctx';
import { rngFactory } from '../../clubsite/render/noise';
import { PAL, type Pal } from '../../clubsite/render/palette';
import { schemeById, schemeMats, schemeOpts } from '../../clubsite/render/palettes';
import { createDayUniforms, createMats, type Mats, type ToonOpts } from '../../clubsite/render/toon';

export interface ClinicKit {
  /**
   * 按演员表的人给一个 Q 版人（拿着网球拍，换好装）；slot 相同的复用同一个对象（换装器能反复换），不越建越多。建不出来 = null
   */
  person(id: string, slot: string): THREE.Object3D | null;
  /** 调色板名字 → 色阶材质 */
  mat(key: keyof Pal, extra?: ToonOpts): THREE.Material;
  mats: Mats;
}

type FakeShader = { uniforms: Record<string, { value: unknown }>; vertexShader: string; fragmentShader: string };

/** 从一个已经建好的色阶材质里读出共享 uniform（同一份对象，不是拷贝） */
function shareFrom(root: THREE.Object3D): { u: SharedUniforms; texel: () => number } | null {
  let mat: THREE.Material | null = null;
  root.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.Material | undefined;
    if (
      !mat &&
      m &&
      !Array.isArray(m) &&
      typeof m.onBeforeCompile === 'function' &&
      m.customProgramCacheKey?.().startsWith('ramp-v2')
    )
      mat = m;
  });
  if (!mat) return null;
  const sh: FakeShader = { uniforms: {}, vertexShader: 'void main() {\n}', fragmentShader: 'void main() {\n}' };
  try {
    (mat as THREE.Material).onBeforeCompile(sh as never, undefined as never);
  } catch {
    return null;
  }
  const U = sh.uniforms;
  if (!U.uTime || !U.uClouds || !U.uTexel) return null;
  const day = {} as Record<string, unknown>;
  for (const k of Object.keys(createDayUniforms())) if (U[k]) day[k] = U[k];
  const u = {
    uTime: U.uTime,
    uWind: U.uWind,
    uGust: U.uGust,
    uClouds: U.uClouds,
    uCloudVel: U.uCloudVel,
    uCloudStrength: U.uCloudStrength,
    day: day as unknown as DayUniforms,
  } as SharedUniforms;
  const tx = U.uTexel as { value: number };
  return { u, texel: () => tx.value };
}

export function createClinicKit(director: THREE.Object3D, params: URLSearchParams): ClinicKit | null {
  const shared = shareFrom(director);
  if (!shared) {
    console.warn('[s6] 借不到共享 uniform，不建会员和物件');
    return null;
  }
  const num = (k: string, d: number) => (params.has(k) ? Number(params.get(k)) : d);
  const PX0 = num('px', 1);
  const designTexel = (num('zoom', (0.09 * PX0) / 2) * 2) / PX0;
  const scheme = schemeById(params.get('pal'));
  const mats = createMats(shared.u, shared.texel);
  const palOpts = (key: keyof Pal, extra?: ToonOpts): ToonOpts => {
    const sw = PAL[key] as {
      ramp: ToonOpts['ramp'];
      edge?: number;
      convex?: number;
      tones?: ToonOpts['tones'];
      opts?: ToonOpts;
    };
    const o: ToonOpts = {
      ramp: sw.ramp,
      edge: sw.edge,
      convex: sw.convex,
      tones: sw.tones,
      ...(sw.opts ?? {}),
      ...extra,
    };
    return scheme ? schemeOpts(scheme, key as never, o) : o;
  };
  const ctx = {
    mats: scheme ? schemeMats(scheme, mats) : mats,
    pal: PAL,
    mat: (key: keyof Pal, extra?: ToonOpts) => mats.toon(0xffffff, palOpts(key, extra)),
    rng: rngFactory(26),
    uniforms: shared.u,
    layers: { FX: 1 },
    texel: designTexel,
    params,
    variant: 0,
  };
  let dresser: Dresser | null = null;
  try {
    dresser = createDresser({ mats, scheme: scheme ?? null });
  } catch (e) {
    console.warn('[s6] no dresser', e);
  }
  const pool = new Map<string, THREE.Object3D>();
  return {
    mats,
    mat: (key, extra) => ctx.mat(key, extra),
    person(id, slot) {
      const p = CAST.get(id);
      if (!p) return null;
      let obj = pool.get(slot);
      if (!obj) {
        obj = clubPlayer(ctx as unknown as BaseCtx);
        pool.set(slot, obj);
      }
      try {
        dresser?.dress(obj, p.look);
      } catch (e) {
        console.warn('[s6] dress', e);
      }
      obj.userData.setProp?.('racket');
      obj.userData.pose?.('idle', 0);
      obj.name = `s6:visitor:${id}`;
      return obj;
    },
  };
}
