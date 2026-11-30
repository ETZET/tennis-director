// 动作搬到世界里（INTEG-3，review-3 第二节第 10 条；说明：docs/lab/2026-11-26-stier/integ3.md）的游戏层：
//   host.handoff(src)      拖东西到人身上：src.icon = 像素 HUD 的图标 id（手指下面跟着的那个小图标）；能收的人默认 = 总监附近、看得见的演员表的人
//                          （+ host.handTargets 登记的：前台排队的客人这种不在演员表里的）。静场时只放行发起者的（src.id 以 'reason:' 开头）。
//   host.handTargets(fn)   多登记一批能收的人
// 手势（工具在地上的按 / 滑 / 画）、点东西直接开始都在 clubsite/play（play.toolGesture / Interactable.tapToUse / onTap / TapRoute.reach）。
// 示范（?gesture=1）：前台柜台上那叠毛巾按住拖到客人身上 = 递过去（integ3-demo.ts）；红土的三样工具在 clubclay/play.ts。
import * as THREE from 'three';
import type { CastMount } from '../../clubsite/castui';
import { iconSpriteOf } from '../../clubsite/hud/icons';
import { hudScale } from '../../clubsite/hud/scale';
import { pixelCanvas, spriteCanvas } from '../../clubsite/hud/sprite';
import type { HandSource, HandTarget, Play } from '../../clubsite/play';

/** 游戏层登记的起点：ghost 换成像素图标 */
export type HostHandSource = Omit<HandSource, 'ghost'> & { icon: string };

export interface HandMount {
  handoff(src: HostHandSource): () => void;
  handTargets(fn: (thing: string) => readonly HandTarget[]): () => void;
  debug(): { sources: string[]; given: { thing: string; to: string }[] };
}

/** 默认能收的人：离总监这么近（米）以内的演员表的人 */
const NEAR = 14;

export function createHandoff(o: { play: Play; cast: CastMount | null; hushed(): string | null }): HandMount {
  const { play, cast } = o;
  const ids: string[] = [];
  const given: { thing: string; to: string }[] = [];
  const me = new THREE.Vector3();
  const at = new THREE.Vector3();
  // 演员表的人（附近、看得见）
  if (cast)
    play.handoff.targets(() => {
      play.director.getWorldPosition(me);
      const out: HandTarget[] = [];
      for (const b of cast.bound()) {
        if (!b.obj.visible || !b.obj.parent) continue;
        b.obj.getWorldPosition(at);
        if (Math.hypot(at.x - me.x, at.z - me.z) <= NEAR) out.push({ id: b.id, obj: b.obj });
      }
      return out;
    });
  const ghostOf = (icon: string) => () =>
    pixelCanvas(spriteCanvas(iconSpriteOf(icon), `kit-${icon}`, true), hudScale() * 1.25);
  return {
    handoff(src) {
      const { icon, ...rest } = src;
      const full: HandSource = {
        ...rest,
        ghost: ghostOf(icon),
        // 静场时：只放行发起者的
        can: (s) => {
          const h = o.hushed();
          if (h && !src.id.startsWith(`${h}:`)) return false;
          return src.can?.(s) ?? true;
        },
        give: (to, p) => {
          const r = src.give(to, p);
          if (r !== false) given.push({ thing: src.thing, to: to.id });
          return r;
        },
      };
      ids.push(src.id);
      const off = play.handoff.source(full);
      return () => {
        off();
        const i = ids.indexOf(src.id);
        if (i >= 0) ids.splice(i, 1);
      };
    },
    handTargets: (fn) => play.handoff.targets(fn),
    debug: () => ({ sources: [...ids], given: given.slice(-10) }),
  };
}
