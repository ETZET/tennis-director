// S6 演出用的人和材质：来穿线台的会员用 host.makePerson（按演员表换好装、材质和总监一套、跟着日夜走），小物件用 host.assetCtx 的色阶材质。
// 人按 "位置:谁" 复用（同一个人下次来还是那个对象），不越建越多。
import type * as THREE from 'three';
import type { Pal } from '../../clubsite/render/palette';
import type { Mats, ToonOpts } from '../../clubsite/render/toon';
import type { GameHost } from './host';

export interface ClinicKit {
  /** 演员表里这个人的 Q 版人（拿着网球拍）；slot 区分窗口前的和场上的；建不出来 = null */
  person(id: string, slot: string): THREE.Object3D | null;
  /** 调色板名字 → 色阶材质 */
  mat(key: keyof Pal, extra?: ToonOpts): THREE.Material;
  mats: Mats;
}

export function createClinicKit(host: GameHost): ClinicKit | null {
  let ctx: ReturnType<GameHost['assetCtx']>;
  try {
    ctx = host.assetCtx(0);
  } catch (e) {
    console.warn('[s6] no assetCtx', e);
    return null;
  }
  const pool = new Map<string, THREE.Object3D>();
  return {
    mats: ctx.mats,
    mat: (key, extra) => ctx.mat(key, extra),
    person(id, slot) {
      const k = `${slot}:${id}`;
      let obj = pool.get(k);
      if (!obj) {
        try {
          obj = host.makePerson(id, 'adult');
        } catch (e) {
          console.warn('[s6] makePerson', e);
          return null;
        }
        obj.name = `s6:visitor:${k}`;
        pool.set(k, obj);
      }
      obj.rotation.set(0, 0, 0);
      obj.userData.setProp?.('racket');
      obj.userData.pose?.('idle', 0);
      return obj;
    },
  };
}
