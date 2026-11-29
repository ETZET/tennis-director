// 小镇给大脚怪 S 档游戏层（docs/lab/2026-11-26-stier）的口子：镇上有名字的点（host.anchor 的 'town.*'）、
// S8 听证会的布景登记（rally/stage.ts）。原来写在 valley/main.ts 里，第五轮 town 把整页搬进 town.ts 以后挪到这儿。
import type * as THREE from 'three';
import { setRallyStage } from '../clubwalk/game/rally-stage';
import { INTERIORS } from './interiors/all';
import { ORIGIN } from './interiors/index';
import { POIS } from './layout';
import { createRallyStage } from './rally/stage';

export { rallyDetail } from './rally/stage';

/**
 * 镇上有名字的点（世界坐标）：每个 POI 'town.<id 去掉 p_>'；每家店里 'town.<店>.in'（店中间）、
 * 'town.<店>.talk<i>'（能说话的人）
 */
export function townAnchors(): Record<string, [number, number]> {
  const out: Record<string, [number, number]> = {};
  for (const p of POIS) out[`town.${p.id.replace(/^p_/, '')}`] = [p.x, p.z];
  for (const d of INTERIORS) {
    const [ox, oz] = ORIGIN[d.id];
    out[`town.${d.id}.in`] = [ox + d.w / 2, oz + d.d / 2];
    (d.talk ?? []).forEach((t, i) => {
      out[`town.${d.id}.talk${i}`] = [ox + t.x, oz + t.z];
    });
  }
  return out;
}

/** S8 听证会的布景（ready 里登记：rallyDetail 排在 DETAILS 最后，那时已经拿到资产上下文） */
export function registerRallyStage(scene: THREE.Scene) {
  setRallyStage(createRallyStage(scene));
}
