// S8 听证会的 3D 布景口子：演出模块（rally.ts）要的东西（市政厅大厅的听证会布置、坐在大厅里的人、牌子）
// 由山谷（valley/rally/stage.ts，有山谷的资产上下文和市政厅店内的资产）建好登记进来。clubwalk 本身没有镇子，这里就是 null。
// 子代理 RALLY 负责。
import type * as THREE from 'three';
import type { CastLook } from '../../clubsite/cast/types';

export interface HallSeats {
  /** 支持的人坐哪（世界坐标，按 friends 的顺序；坐不下的不在里面） */
  friends: [number, number][];
  /** 反对的街坊坐哪 */
  neighbors: [number, number][];
  /** 前 live 个支持的人（作证的）：没烘，能站起来、转身（userData.pose / setSeat，clubsite/people） */
  live: THREE.Object3D[];
}

export interface RallyHall {
  /** 店内的西北角（世界坐标） */
  origin: [number, number];
  /** 讲台前总监站的地方（世界坐标） */
  podium: [number, number];
  /** 总监在大厅里 */
  inside(x: number, z: number): boolean;
  /** 听证会布置：开（坐上这些人；同样的人再调不重建）/ 关（回到平时的办事大厅） */
  setHearing(on: boolean, cfg?: { friends: CastLook[]; neighbors: number; live?: number }): HallSeats | null;
}

/** 镇上能找来签名的人（店里能说话的那几个：餐馆的食客、店员……） */
export interface TownFolk {
  id: string;
  name: string;
  /** 站 / 坐的地方（世界坐标） */
  at: [number, number];
}

export interface RallyStage {
  hall: RallyHall | null;
  townFolk: TownFolk[];
  /** 报社登广告的桌子（世界坐标；登公告在这儿） */
  noticeDesk: [number, number] | null;
  /** 一块"夜场灯"院子牌（原点 = 脚下，正面朝南 +z） */
  makeSign(): THREE.Object3D;
  /** 一摞靠着的牌子（大门口拿牌子的地方）：userData.setCount(n) 摆几块 */
  makeStack(): THREE.Object3D;
  /** 放进场景（材质、投影按山谷的规矩准备好） */
  add(obj: THREE.Object3D): void;
}

let stage: RallyStage | null = null;
export function setRallyStage(s: RallyStage | null): void {
  stage = s;
}
export function rallyStage(): RallyStage | null {
  return stage;
}
