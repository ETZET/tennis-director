// 门诊楼的"房间槽"（MAP，2026-12-01；docs/lab/2026-12-01-clinic-demo/README.md 的 rooms.ts 接口）：空房间、建好的房间各摆什么。
// 只是数据（Prop 列表），不碰画面：map-clinic.ts / map-clinic2f.ts 拿它摆开局的样子（空屋 + 待建牌、楼梯口封着），
// rooms.ts 运行时拿它换摆件。房间里属于槽的摆件都登记在 ROOM_OF 里（摆件对象 → 槽的 key），换的时候按这个找、按房间的矩形清挡路。
//
// 一间槽 = 一块矩形（墙里面，本图坐标）+ 门在南墙上的哪儿；所有摆法都按矩形算（北墙根、正中、门边），三间槽一个摆法。
// 45° 俯角：南墙（隔墙，门诊楼里切到 0.6 米，见 CLINIC_CUT）挡住它北边 0.6 米宽的一条地，东西都摆在北边。
//
// 第 2 轮（lead 美术意见）：门诊楼三张图共用的"墙轻一点、地静一点"也放这里（只是 Plate / Strip 数据的改写，不碰 house-kit，别的图不受影响）：
//   clinicWalls：house-kit 的隔墙 1.3 米 → 0.6 米（7 米镜头下一屏三条灰紫带子太抢眼），墙头的梅紫切口换浅一档的暖灰；
//   tileSeams：大块地砖的缝（1.8 米一格的细线），地面本身换成几乎没有纹理的浅色（碎石纹太碎）。
import type { Plate, Prop, Spot, Strip, V2 } from './mapdef';
import type { Pal } from './palette';

export type SlotKey = 'a' | 'b' | 'c';
/** 空屋 / 施工中 / 影像室 / 手术室 / 小厨房（做「吃的保守药」）/ 安静室（让脑子吵的病人关一会儿）；1F 两间空屋三选二：xray、kitchen、quiet */
export type RoomKind = 'empty' | 'building' | 'xray' | 'surgery' | 'kitchen' | 'quiet';

export interface RoomSlot {
  /** 在哪张图 */
  map: 'clinic' | 'clinic2f';
  /** 墙里面的矩形 */
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  /** 南墙上的门洞中心 x（门牌立在门西边的墙头上） */
  doorX: number;
  /** 南墙的 z（隔墙北沿） */
  wallZ: number;
}

/** house-kit 的隔墙高度（CUT_H；这里不 import，免得 rooms.ts → house-kit 绕一圈） */
const HOUSE_CUT = 1.3;
/**
 * 门诊楼的隔墙高度：0.6 米（house-kit 的 1.3 米在 7 米镜头下是一条条很重的带子；第 2 轮 0.9 米评判还嫌重 ——
 * MAP-3 压到 0.6：一道细墙头框住屋子，看得见隔壁）
 */
export const CLINIC_CUT = 0.6;
const CUT = CLINIC_CUT;
/** 墙头（切口）的颜色：浅一档的暖灰（原来的 wallCut 是梅紫，一屏三条太抢） */
const WALL_TOP: keyof Pal = 'kerb';
/** 矮墙的面：浅冷灰（palette.ts 的 clinicWall），比地暗一档、比家具亮 */
const WALL_FACE: keyof Pal = 'clinicWall';

/** 门诊楼的墙：隔墙（1.3 米的）降到 0.9 米，所有墙头换浅色。别的图不经过这里 */
export function clinicWalls(plates: Plate[]): Plate[] {
  return plates.map((p) => {
    if (p.top !== 'wallCut') return p;
    const h = Math.abs(p.h - HOUSE_CUT) < 1e-6 ? CLINIC_CUT : p.h;
    // 矮墙（隔墙、南墙脚、楼梯栏墙）的面换浅冷灰（MAP-3）；2.6 米的外墙照旧白灰泥
    return { ...p, top: WALL_TOP, h, wall: h <= HOUSE_CUT ? WALL_FACE : p.wall };
  });
}

/**
 * 大块地砖的缝：矩形里每 step 米一道细线（东西向、南北向各一组），颜色 mat（比地面深半档）。
 * 线宽 0.045 米（7 米镜头下 ≈ 2 屏幕像素；再细在低分辨率下会断）。家具盖住的地方照画（被挡住就看不见）。
 * 带子只在两头取地面高度（build.ts 的 stripGeo）：矩形必须整块是同一高度的地，两头往里收 0.05 米，不然一头落在墙头上，线就斜着翘上去
 */
export function tileSeams(
  id: string,
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  step: number,
  mat: keyof Pal,
): Strip[] {
  const out: Strip[] = [];
  const w = 0.045;
  const lift = 0.016;
  const e = 0.05;
  for (let x = x0 + step, i = 0; x < x1 - 0.2; x += step, i++)
    out.push({
      id: `${id}-x${i}`,
      pts: [
        [x, z0 + e],
        [x, z1 - e],
      ],
      w,
      mat,
      el: 'none',
      lift,
    });
  for (let z = z0 + step, i = 0; z < z1 - 0.2; z += step, i++)
    out.push({
      id: `${id}-z${i}`,
      pts: [
        [x0 + e, z],
        [x1 - e, z],
      ],
      w,
      mat,
      el: 'none',
      lift,
    });
  return out;
}

/**
 * 门诊楼公共区（走廊、大堂、楼梯厅、2F 家属厅）的地（ART-3，用户 2026-12-01 定）：单色奶油 + 很淡的缝（clinicSeam，三档各暗 2 个亮度）。
 * 第 2 轮的 1.8 米奶油 + 薄荷棋盘在大堂一屏占 45–60%，比人、叫号牌、机器都抢眼（judge-r2 评判 B 第 1 条）；薄荷只留在候诊区的地毯上（rug）。
 */
export const CLINIC_FLOOR: keyof Pal = 'clinicCream';
/** 奶油地砖的缝 */
export const CLINIC_SEAM: keyof Pal = 'clinicSeam';
/** 地砖的边长（米）：7 米镜头下一块 ≈ 100 屏幕像素 */
export const TILE_STEP = 1.8;
/** 楼梯踏步：同公共区的奶油（第 2 轮是薄荷格的颜色） */
export const CLINIC_TREAD: keyof Pal = 'clinicCream';

/**
 * 公共区的缝：矩形里按世界坐标对齐的 step 米一道（几块相邻的矩形 —— 走廊、大堂、楼梯厅 —— 拼起来缝是连着的）。
 * 同 tileSeams 的线宽、抬高；矩形边上 0.3 米以内不画（贴着墙的一道看起来像墙脚线）
 */
export function floorSeams(
  id: string,
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  mat: keyof Pal = CLINIC_SEAM,
  step = TILE_STEP,
): Strip[] {
  const out: Strip[] = [];
  const w = 0.045;
  const lift = 0.016;
  const e = 0.05;
  for (let i = Math.ceil(x0 / step); i * step < x1; i++) {
    const x = i * step;
    if (x - x0 < 0.3 || x1 - x < 0.3) continue;
    out.push({
      id: `${id}-x${i}`,
      pts: [
        [x, z0 + e],
        [x, z1 - e],
      ],
      w,
      mat,
      el: 'none',
      lift,
    });
  }
  for (let j = Math.ceil(z0 / step); j * step < z1; j++) {
    const z = j * step;
    if (z - z0 < 0.3 || z1 - z < 0.3) continue;
    out.push({
      id: `${id}-z${j}`,
      pts: [
        [x0 + e, z],
        [x1 - e, z],
      ],
      w,
      mat,
      el: 'none',
      lift,
    });
  }
  return out;
}

/**
 * 候诊区的地毯（ART-3）：薄荷一块 + 一圈深边（edge 米宽），铺在候诊椅下面 —— 一件东西（"这里是等的地方"），不是地面的花纹。
 * 两层薄板：深边整块 0.014、里面薄荷 0.018（盖在公共区的地 0 上，椅子腿照样站在 0 上，看起来是压在地毯上）
 */
export function rug(id: string, x0: number, z0: number, x1: number, z1: number, edge = 0.22): Plate[] {
  const base = { el: 'none' as const, wall: 'none' as const, smooth: 0 };
  return [
    {
      ...base,
      id: `${id}-edge`,
      pts: [
        [x0, z0],
        [x1, z0],
        [x1, z1],
        [x0, z1],
      ],
      h: 0.014,
      top: 'clinicRugEdge',
    },
    {
      ...base,
      id: `${id}-in`,
      pts: [
        [x0 + edge, z0 + edge],
        [x1 - edge, z0 + edge],
        [x1 - edge, z1 - edge],
        [x0 + edge, z1 - edge],
      ],
      h: 0.018,
      top: 'clinicRug',
    },
  ];
}
const PI = Math.PI;

/** 门牌的变体（assets/clinic2-plaque.ts）：0 诊室 1 体能 2 理疗 3 穿线 4 器材库 5 影像 6 手术 7 恢复 8 楼梯 9 待建 10 前台 11 后院 12 小厨房 13 安静室 */
export const PLAQUE = {
  exam: 0,
  fitness: 1,
  physio: 2,
  stringer: 3,
  store: 4,
  xray: 5,
  surgery: 6,
  recover: 7,
  stairs: 8,
  pending: 9,
  desk: 10,
  yard: 11,
  kitchen: 12,
  quiet: 13,
} as const;

const PLAQUE_OF: Record<RoomKind, number> = {
  empty: PLAQUE.pending,
  building: PLAQUE.pending,
  xray: PLAQUE.xray,
  surgery: PLAQUE.surgery,
  kitchen: PLAQUE.kitchen,
  quiet: PLAQUE.quiet,
};

/** 门牌：立在南墙（隔墙）墙头上、门洞西边，朝镜头 */
export const plaque = (x: number, wallZ: number, v: number): Prop => ({
  a: 'clinic2-plaque',
  x,
  z: wallZ + 0.15,
  y: CUT,
  v,
  block: false,
});

/** 摆件 → 属于哪间槽（'a' / 'b' / 'c'）或楼梯口（'stairs'） */
export const ROOM_OF = new WeakMap<Prop, string>();
const tag = (key: string, ps: Prop[]) => {
  for (const p of ps) ROOM_OF.set(p, key);
  return ps;
};

/** 一间槽在某种房间时的摆件（本图坐标） */
export function roomProps(key: SlotKey, s: RoomSlot, kind: RoomKind): Prop[] {
  const cx = (s.x0 + s.x1) / 2;
  const door = plaque(s.doorX - 1.25, s.wallZ, PLAQUE_OF[kind]);
  const ps: Prop[] = [door];
  if (kind === 'empty') {
    // 空屋：正中一块"待建"画架牌（玩家要点的），西北角一垛没拆的纸箱、东北角一辆手推车 —— 屋里别的什么都没有
    ps.push(
      { a: 'clinic2-build-sign', x: cx, z: s.z0 + 2.4 },
      { a: 'house:shop-box-stack', x: s.x0 + 0.95, z: s.z0 + 0.75, s: 0.7 },
      { a: 'house:shop-hand-truck', x: s.x1 - 0.6, z: s.z0 + 0.5, r: -0.3 },
    );
  } else if (kind === 'building') {
    // 施工：北墙根一座脚手架（塑料布挂着），门里一道路障，西北角一垛纸箱
    ps.push(
      { a: 'clinic2-scaffold', x: cx + 0.6, z: s.z0 + 0.7 },
      { a: 'clinic2-barrier', x: cx - 0.4, z: s.z0 + 3.1, r: 0.15 },
      { a: 'house:shop-box-stack', x: s.x0 + 0.95, z: s.z0 + 0.75, s: 0.7 },
    );
  } else if (kind === 'xray') {
    // 影像室：正中一张 X 光床（长边南北），北头立柱的 X 光机把球管伸到床上方；东边一张控制台朝镜头；西墙一架铅衣（用毛巾架代）
    const xr = xrayLayout(s);
    ps.push(
      { a: 'clinic2-xray-bed', x: xr.bed[0], z: xr.bed[1] },
      // 机器的横臂沿 +x 伸（资产画师定的：沿 z 在 45° 下缩成一根图腾柱）：立柱在床西边外、球管在床中线胸口上方
      { a: 'clinic2-xray', x: xr.machine[0], z: xr.machine[1], block: 'box' },
      { a: 'clinic2-xray-panel', x: xr.panel[0], z: xr.panel[1] },
      { a: 'clinic-towel-rack', x: s.x0 + 0.3, z: s.z0 + 2.0, r: PI / 2 },
    );
  } else if (kind === 'kitchen') {
    // 小厨房：北墙一整面料理台（西段小灶、中段一盘香蕉 + 一摞饼干 + 一壶柠檬水、东段水槽，台上方挂锅），东北角一台小冰箱；
    // 屋中间一张小圆桌 + 一张高凳（病人坐着吃，脸朝镜头）
    const kt = kitchenLayout(s);
    ps.push(
      { a: 'clinic2-kitchen', x: cx - 0.7, z: s.z0 + 0.4 },
      { a: 'clinic2-fridge', x: s.x1 - 0.6, z: s.z0 + 0.4 },
      { a: 'patio-table', x: kt.use[0], z: kt.use[1] + 0.65 },
      { a: 'lobby:bar-stool', x: kt.use[0], z: kt.use[1], block: false },
      { a: 'pot', x: s.x0 + 0.5, z: s.z0 + 0.5, s: 0.7 },
    );
  } else if (kind === 'quiet') {
    // 安静室：北墙贴一整面吸音棉，墙根一张矮软沙发（病人坐着闭眼），沙发边一盏暗的小落地灯，西边一只懒人豆袋，地上一块地毯
    const qt = quietLayout(s);
    ps.push(
      { a: 'clinic2-quiet', x: cx, z: s.z0 + 0.1, block: false },
      { a: 'lobby:rug', x: qt.use[0], z: qt.use[1] + 0.9, y: 0.02, s: 0.55, block: false },
      { a: 'clinic2-beanbag', x: qt.use[0], z: qt.use[1] - 0.15, v: 1 },
      { a: 'clinic2-dim-lamp', x: qt.use[0] + 1.3, z: s.z0 + 0.6 },
      { a: 'clinic2-beanbag', x: s.x0 + 1.1, z: s.z0 + 2.2 },
    );
  } else {
    // 手术室：正中手术台（长边南北），西北一盏落地无影灯把灯头伸到台子上方；东边心率监视器 + 器械台
    const sg = surgeryLayout(s);
    ps.push(
      { a: 'clinic2-surgery-table', x: sg.table[0], z: sg.table[1] },
      { a: 'clinic2-surgery-lamp', x: sg.lamp[0], z: sg.lamp[1] },
      { a: 'clinic2-instrument-tray', x: sg.tray[0], z: sg.tray[1] },
      { a: 'clinic-hr-monitor', x: sg.table[0] + 1.6, z: s.z0 + 0.5 },
      { a: 'house:up-basin', x: s.x0 + 0.9, z: s.z0 + 0.3 },
    );
  }
  return tag(key, ps);
}

/** 影像室的站位：床、机器（总监站在机器边）、控制台 */
export function xrayLayout(s: RoomSlot): { bed: V2; machine: V2; panel: V2 } {
  const cx = (s.x0 + s.x1) / 2;
  return { bed: [cx - 0.3, s.z0 + 2.0], machine: [cx - 0.9, s.z0 + 1.55], panel: [s.x1 - 1.2, s.z0 + 1.1] };
}

/** 小厨房：病人坐的高凳 */
export function kitchenLayout(s: RoomSlot): { use: V2 } {
  const cx = (s.x0 + s.x1) / 2;
  return { use: [cx + 0.4, s.z0 + 2.2] };
}

/** 安静室：病人坐的沙发 */
export function quietLayout(s: RoomSlot): { use: V2 } {
  const cx = (s.x0 + s.x1) / 2;
  return { use: [cx, s.z0 + 1.05] };
}

/** 建成以后病人站 / 坐的位置（锚点 `slot-<槽>-use`；影像室的就是 X 光床）。空屋、施工中没有（= null，rooms.ts 把这个锚点拿掉） */
export function useSpot(key: SlotKey, s: RoomSlot, kind: RoomKind): Spot | null {
  const id = `slot-${key}-use`;
  if (kind === 'xray') {
    const xr = xrayLayout(s);
    return { id, kind: 'work', at: [xr.bed[0], xr.bed[1] + 0.3], yaw: 0, seat: 0.75, note: `槽 ${key} 影像室：X 光床` };
  }
  if (kind === 'kitchen')
    return { id, kind: 'work', at: kitchenLayout(s).use, yaw: 0, seat: 0.75, note: `槽 ${key} 小厨房：高凳（坐着吃）` };
  if (kind === 'quiet')
    return {
      id,
      kind: 'work',
      at: quietLayout(s).use,
      yaw: 0,
      seat: 0.4,
      note: `槽 ${key} 安静室：软沙发（坐着闭眼）`,
    };
  if (kind === 'surgery')
    return { id, kind: 'work', at: surgeryLayout(s).table, yaw: 0, note: `槽 ${key} 手术室：手术台` };
  return null;
}

/** 手术室的站位：台子、灯、器械台 */
export function surgeryLayout(s: RoomSlot): { table: V2; lamp: V2; tray: V2 } {
  const cx = (s.x0 + s.x1) / 2;
  return { table: [cx, s.z0 + 2.2], lamp: [cx - 1.5, s.z0 + 1.0], tray: [cx + 1.3, s.z0 + 3.1] };
}

/** 影像室的锚点（xray-machine / xray-bed / xray-panel）：建在哪间槽就指到哪 */
export function xraySpots(s: RoomSlot): Spot[] {
  const xr = xrayLayout(s);
  return [
    {
      id: 'xray-machine',
      kind: 'work',
      at: [xr.bed[0] + 0.95, xr.bed[1] + 0.2],
      yaw: -PI / 2,
      note: '影像室：X 光机边（总监对准球管）',
    },
    {
      id: 'xray-bed',
      kind: 'work',
      at: [xr.bed[0], xr.bed[1] + 0.3],
      yaw: 0,
      note: '影像室：X 光床（病人躺 / 坐，座高 0.75）',
    },
    {
      id: 'xray-panel',
      kind: 'work',
      at: [xr.panel[0], xr.panel[1] + 0.85],
      yaw: PI,
      note: '影像室：控制台前（拧电压、摇杆、红钮）',
    },
  ];
}

/** 楼梯口封着时的路障（setFloor2(false)）：横在楼梯脚下 */
export function stairBarrier(at: V2): Prop[] {
  return tag('stairs', [{ a: 'clinic2-barrier', x: at[0], z: at[1] }]);
}
