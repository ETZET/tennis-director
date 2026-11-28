// S8 听证会的 3D 布景口子：演出模块（rally.ts）要的东西（市政厅大厅的听证会布置、坐在大厅里的人、牌子）
// 由山谷（valley/rally/stage.ts，有山谷的资产上下文和市政厅店内的资产）建好登记进来。clubwalk 本身没有镇子，这里就是 null。
// 子代理 RALLY 负责。
import type * as THREE from 'three';

export interface HallSeats {
  /** 你的人坐哪（世界坐标）：前排、靠过道的先坐；一共 15 个座 */
  friends: [number, number][];
  /** 街坊那边的 15 个座（世界坐标，前排靠过道的先坐）：前 cfg.neighbors 个烘好坐着人，后面的空着（演出模块可以放会离席的人） */
  neighbors: [number, number][];
  /** 三位委员（没烘：userData.pose / setSeat，clubsite/people）：举手表决 */
  committee: THREE.Object3D[];
  /** 座面高 */
  seatH: number;
}

export interface RallyHall {
  /** 店内的西北角（世界坐标） */
  origin: [number, number];
  /** 讲台后面总监站的地方（世界坐标；面朝南 = 朝镜头） */
  podium: [number, number];
  /** 证人站出来说话的地方（世界坐标，面朝镜头） */
  speakAt: [number, number];
  /** 门里（进来的人从这儿出现） */
  door: [number, number];
  /** 从门口到座位前面的路（世界坐标，几段折线）；最后一段之后直走到座位 */
  lane: [number, number][];
  /** 总监在大厅里 */
  inside(x: number, z: number): boolean;
  /** 听证会布置开着时挡路的（委员台、讲台）：play.addBlocker 用 */
  blockers(): { x: number; z: number; r: number }[];
  /** 镜头的取景框（世界坐标）：hearing = 开会时往北收（横屏不切掉上排观众）；否则 = 平时店里的那个 */
  view?(hearing: boolean): { x0: number; x1: number; z0: number; z1: number };
  /** 建一个会离席的街坊（素衣服，同烘好的那几个；没烘、已经按山谷的规矩准备好材质；自己 scene.add、摆姿势） */
  makeNeighbor?(): THREE.Object3D;
  /** 听证会布置：开（同样的街坊数再调不重建）/ 关（回到平时的办事大厅） */
  setHearing(on: boolean, cfg?: { neighbors: number }): HallSeats | null;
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
