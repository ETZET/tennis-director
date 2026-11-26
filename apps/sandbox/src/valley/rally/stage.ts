// S8 听证会（大脚怪 S 档，docs/lab/2026-11-26-stier/rally.md）在山谷里的布景：子代理 RALLY 的目录。
// - 市政厅大厅的听证会布置：店内（interiors/v2/cityhall.ts）是按 ?event=hearing 在加载时烘死的，平时那一版；
//   听证会那晚这里把平时那间（烘好的 'valley:interior:cityhall' + 窗口上的"…"气泡）藏起来，换一间听证会的：
//   摆法照 cityhall.ts 的 HEARING（复制过来，不改它）—— 窗口卷帘、委员台、两面旗、讲台、三排椅子；
//   左边三排坐的是**你交过的人**（演员表里的长相），右边是反对的街坊（种子随机的长相）。
//   作证的人（live 个）不烘：演出模块让他站起来、转身说话、再坐下。
// - "夜场灯"院子牌（大门口一摞、牌位上立一块）：新画的小件，材质照 material-spec（朝南的牌面落中档：SIGN_FACE）。
// valley/main.ts 把 rallyDetail 排进 DETAILS（拿到资产上下文），ready 以后 setRallyStage(createRallyStage(...))。
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { CastLook } from '../../clubsite/cast/types';
import { player } from '../../clubsite/people';
import { createDresser } from '../../clubsite/people/dress';
import type { BaseCtx } from '../../clubsite/render/ctx';
import { box } from '../../clubsite/render/geo';
import type { ToonOpts } from '../../clubsite/render/toon';
import type { HallSeats, RallyHall, RallyStage, TownFolk } from '../../clubwalk/game/rally-stage';
import { ASSETS as IN2 } from '../assets/in2/cityhall';
import type { Detail, DetailCtx } from '../build';
import type { AssetCtx } from '../ctx';
import { INTERIORS } from '../interiors/all';
import { ORIGIN } from '../interiors/index';
import { SPOTS as PAPER_V1 } from '../interiors/paper';
import type { PalKey } from '../palette';
import { SIGN_FACE } from '../palette';

/** 资产上下文：rallyDetail 在 buildValley 里拿到（底下不缩的那层） */
let D: DetailCtx | null = null;
export const rallyDetail: Detail = (d) => {
  D = d.raw ?? d;
};

const HALL = 'cityhall' as const;
const W = 16;
const WIN = [3.6, 8, 12.4];
/** 三排椅子（z）、左右两块的中心 x、一排 5 个、间距 */
const ROWS = [7.0, 8.2, 9.4];
const BLOCK_X = { friends: 4.9, neighbors: 11.1 };
const PER_ROW = 5;
const SEAT_DX = 0.66;
const SEAT_H = 0.48;
/** 讲台：台子在 z 5.4（面朝北），总监站 z 5.95 */
const PODIUM_STAND: [number, number] = [8, 5.95];

interface Place {
  id: string;
  x: number;
  z: number;
  rot?: number;
  v?: number;
}
/** 照 interiors/v2/cityhall.ts 的 PLACES + PLACES_HEARING（听证会那一版） */
const HEARING_PLACES: Place[] = [
  { id: 'in2-cityhall-floor', x: W / 2, z: 0 },
  { id: 'in2-cityhall-north-wall', x: W / 2, z: 0 },
  ...WIN.map((x, i) => ({ id: 'in2-cityhall-window', x, z: 0, v: 10 + i })),
  { id: 'in2-cityhall-notice', x: 2.6, z: 6.4, v: 1 },
  { id: 'in2-cityhall-plant', x: 0.8, z: 0.8 },
  { id: 'in2-cityhall-plant', x: 15.2, z: 0.8 },
  { id: 'in2-cityhall-plant', x: 5.6, z: 11.2 },
  { id: 'in2-cityhall-dais', x: 8, z: 4.0 },
  { id: 'in2-cityhall-flag', x: 3.9, z: 2.6, v: 0 },
  { id: 'in2-cityhall-flag', x: 12.1, z: 2.6, v: 1 },
  { id: 'in2-cityhall-podium', x: 8, z: 5.4, rot: Math.PI },
  ...ROWS.flatMap((z) => [
    { id: 'in2-cityhall-chairs', x: BLOCK_X.friends, z, rot: Math.PI, v: 5 },
    { id: 'in2-cityhall-chairs', x: BLOCK_X.neighbors, z, rot: Math.PI, v: 5 },
  ]),
];

const look = (o: Partial<CastLook>): CastLook => ({
  body: 'adult',
  skin: 'light',
  hair: 'brown',
  hairStyle: 'short',
  shirt: 'white',
  bottom: 'charcoal',
  bottomKind: 'pants',
  shoes: 'black',
  ...o,
});
const SKINS = ['pale', 'light', 'tan', 'olive', 'brown', 'deep'] as const;
const HAIRS = ['black', 'darkBrown', 'brown', 'auburn', 'blonde', 'gray', 'white'] as const;
const STYLES = ['short', 'ponytail', 'bun', 'bob', 'curly', 'buzz', 'long'] as const;
/** 反对的街坊穿得素一点（灰、卡其、藏青），和你的人（各穿各的）分得开 */
const DULL = ['gray', 'khaki', 'navy', 'charcoal', 'white'] as const;

/** 座位：front row first，靠过道的先坐（左块从东往西、右块从西往东） */
function seats(block: 'friends' | 'neighbors'): [number, number][] {
  const out: [number, number][] = [];
  for (const z of ROWS)
    for (let k = 0; k < PER_ROW; k++) {
      const i = block === 'friends' ? PER_ROW - 1 - k : k;
      out.push([BLOCK_X[block] + (i - 2) * SEAT_DX, z]);
    }
  return out;
}

/** 资产的材质按（键, 参数）只建一份（整间按材质合并） */
function sharedMats(base: AssetCtx): AssetCtx {
  const cache = new Map<string, ReturnType<AssetCtx['mat']>>();
  return {
    ...base,
    mat(key: PalKey, extra?: ToonOpts) {
      const k = `${key}|${JSON.stringify(extra ?? null)}`;
      let m = cache.get(k);
      if (!m) {
        m = base.mat(key, extra);
        cache.set(k, m);
      }
      return m;
    },
  };
}

/** 一组摆好的东西按材质烘成静态网格（同 cityhall.ts 的 bake） */
function bake(objs: THREE.Object3D[], name: string): THREE.Group {
  const by = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const shown = (o: THREE.Object3D | null): boolean => !o || (o.visible && shown(o.parent));
  for (const obj of objs) {
    obj.updateMatrixWorld(true);
    obj.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || Array.isArray(m.material) || !shown(m)) return;
      const g = m.geometry.clone().applyMatrix4(m.matrixWorld);
      for (const a of Object.keys(g.attributes)) if (a !== 'position' && a !== 'normal') g.deleteAttribute(a);
      g.morphAttributes = {};
      by.set(m.material, [...(by.get(m.material) ?? []), g.index ? g.toNonIndexed() : g]);
    });
  }
  const room = new THREE.Group();
  room.name = name;
  for (const [mat, geos] of by) {
    const g = mergeGeometries(geos);
    if (!g) continue;
    const mesh = new THREE.Mesh(g, mat);
    mesh.castShadow = false;
    mesh.userData.noCast = true;
    room.add(mesh);
  }
  return room;
}

/**
 * 一块"夜场灯"院子牌：两根木桩 + 俱乐部蓝框的奶油牌面（往后仰 20°，45° 俯视下牌面不被压扁）+ 一盏亮着的灯杆 + 一个网球 + 两道"字"线（不写字）。
 * 宽 1.24、高 1.5 米：比人矮一截、在画面里一眼看得出"这儿立了块牌子"。
 */
function buildSign(a: AssetCtx): THREE.Object3D {
  const g = new THREE.Group();
  g.name = 's8:sign';
  const wood = a.mat('wood', { convex: 0.4, edge: 0.4 });
  const frame = a.mat('counter', { ...SIGN_FACE, edge: 0.5 });
  const face = a.mat('signPaint', { ...SIGN_FACE, edge: 0.2 });
  const ink = a.mat('ironwork', { ...SIGN_FACE, edge: 0.2 });
  const glow = a.mat('flowerYellow', { ...SIGN_FACE, edge: 0.1 });
  const ball = a.mat('ball', { ...SIGN_FACE, edge: 0.2 });
  // 桩：两根方木（插进地里）
  for (const x of [-0.42, 0.42]) g.add(new THREE.Mesh(box(0.09, 1.0, 0.09, x, 0, 0), wood));
  // 牌（往后仰）：蓝框 1.24 × 0.84，奶油面 1.08 × 0.68
  const board = new THREE.Group();
  board.position.set(0, 0.62, 0.05);
  board.rotation.x = -0.35;
  g.add(board);
  const put = (m: THREE.Material, geo: THREE.BufferGeometry) => board.add(new THREE.Mesh(geo, m));
  put(frame, box(1.24, 0.84, 0.06, 0, 0, 0));
  put(face, box(1.08, 0.68, 0.02, 0, 0.08, 0.035));
  // 左半：灯杆（墨）+ 灯头 + 往下的暖黄光（两级台阶的梯形）
  put(ink, box(0.06, 0.5, 0.015, -0.34, 0.12, 0.05));
  put(ink, box(0.22, 0.05, 0.015, -0.26, 0.6, 0.05));
  put(glow, box(0.16, 0.07, 0.012, -0.2, 0.52, 0.05));
  put(glow, box(0.26, 0.08, 0.012, -0.18, 0.42, 0.048));
  // 右半：网球（黄绿圆片）
  board.add(new THREE.Mesh(new THREE.CircleGeometry(0.13, 12).translate(0.27, 0.45, 0.05), ball));
  // 底下两道墨线（字的位置，不写字）
  put(ink, box(0.66, 0.05, 0.012, 0.08, 0.24, 0.05));
  put(ink, box(0.42, 0.05, 0.012, -0.04, 0.15, 0.05));
  return g;
}

/** 一摞牌子：靠着一个小木架，最多 5 块；userData.setCount(n) */
function buildStack(a: AssetCtx): THREE.Object3D {
  const g = new THREE.Group();
  g.name = 's8:stack';
  const wood = a.mat('wood', { convex: 0.4, edge: 0.4 });
  // 木架：两根横木 + 两只脚
  g.add(new THREE.Mesh(box(1.5, 0.08, 0.1, 0, 0.9, -0.42), wood));
  for (const x of [-0.7, 0.7]) g.add(new THREE.Mesh(box(0.09, 1.0, 0.09, x, 0, -0.42), wood));
  const boards: THREE.Object3D[] = [];
  for (let i = 0; i < 5; i++) {
    const s = buildSign(a);
    s.position.set((i - 2) * 0.1, 0, 0.1 - i * 0.09);
    s.rotation.x = -0.22;
    s.rotation.y = (i - 2) * 0.06;
    g.add(s);
    boards.push(s);
  }
  g.userData.setCount = (n: number) => {
    // 前面的先拿走：留后面的 n 块
    boards.forEach((b, i) => {
      b.visible = i >= 5 - n;
    });
  };
  return g;
}

export function createRallyStage(scene: THREE.Scene): RallyStage | null {
  const d = D;
  if (!d) return null;
  const actx = sharedMats(d.actx);
  const [ox, oz] = ORIGIN[HALL];
  const def = INTERIORS.find((x) => x.id === HALL);
  const at = (x: number, z: number): [number, number] => [x + ox, z + oz];
  const dresser = createDresser({ mats: actx.mats as Parameters<typeof createDresser>[0]['mats'], scheme: null });

  const person = (l: CastLook, x: number, z: number, face: number, seat: number | null) => {
    const o = player({ ...actx, variant: 0 } as unknown as BaseCtx);
    dresser.dress(o, l);
    const ud = o.userData;
    ud.setProp?.(null);
    if (seat === null) {
      ud.setSeat?.(null);
      ud.pose?.('idle', 0.3);
    } else {
      ud.setSeat?.(seat);
      ud.pose?.('sit', 0.25);
    }
    o.position.set(x, 0, z);
    o.rotation.y = face;
    return o;
  };

  // ── 平时的那间（烘好的）+ 窗口上的气泡：第一次要换的时候找 ──
  let dayRoom: THREE.Object3D[] | null = null;
  const findDay = () => {
    if (dayRoom) return dayRoom;
    dayRoom = [];
    const p = new THREE.Vector3();
    scene.traverse((o) => {
      if (o.name === 'valley:interior:cityhall') dayRoom?.push(o);
      else if (o.name === 'in2-kit-bubble') {
        o.getWorldPosition(p);
        if (p.x > ox - 1 && p.x < ox + W + 1 && p.z > oz - 1 && p.z < oz + 13) dayRoom?.push(o);
      }
    });
    return dayRoom;
  };

  let hearing: THREE.Group | null = null;
  let key = '';
  let lastSeats: HallSeats | null = null;
  const hall: RallyHall = {
    origin: [ox, oz],
    podium: at(...PODIUM_STAND),
    inside: (x, z) => x >= ox - 1 && x <= ox + W + 1 && z >= oz - 1 && z <= oz + (def?.d ?? 12) + 3,
    setHearing(on, cfg) {
      const day = findDay();
      if (!on) {
        for (const o of day) o.visible = true;
        if (hearing) hearing.visible = false;
        return null;
      }
      for (const o of day) o.visible = false;
      const friends = cfg?.friends ?? [];
      const nNeighbors = Math.min(PER_ROW * ROWS.length, cfg?.neighbors ?? 6);
      const k = JSON.stringify([friends, nNeighbors, cfg?.live ?? 0]);
      if (hearing && k === key && lastSeats) {
        hearing.visible = true;
        return lastSeats;
      }
      key = k;
      if (hearing) {
        hearing.removeFromParent();
        hearing.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
      }
      const objs: THREE.Object3D[] = [];
      for (const p of HEARING_PLACES) {
        const f = IN2[p.id];
        if (!f) continue;
        const obj = f({ ...actx, variant: p.v ?? 0 });
        obj.position.set(p.x, 0, p.z);
        obj.rotation.y = p.rot ?? 0;
        objs.push(obj);
      }
      // 委员三位（同 cityhall.ts）
      for (const [i, x] of [5.8, 8, 10.2].entries())
        objs.push(
          person(
            look({
              skin: SKINS[i * 2],
              hair: HAIRS[i + 4],
              hairStyle: i === 1 ? 'bald' : 'short',
              shirt: 'navy',
              longSleeves: true,
              eyes: i === 1 ? 'glasses' : undefined,
            }),
            x,
            2.45,
            0,
            0.68,
          ),
        );
      const fs = seats('friends').slice(0, friends.length);
      const nLive = Math.min(cfg?.live ?? 0, fs.length);
      const live: THREE.Object3D[] = [];
      friends.forEach((l, i) => {
        if (!fs[i]) return;
        const o = person(l, fs[i][0], fs[i][1], Math.PI, SEAT_H);
        if (i < nLive) {
          o.position.x += ox;
          o.position.z += oz;
          live.push(o);
        } else objs.push(o);
      });
      const ns = seats('neighbors').slice(0, nNeighbors);
      const rnd = d.rng('s8:hall:neighbors');
      const pick = <T>(arr: readonly T[]) => arr[Math.floor(rnd() * arr.length) % arr.length];
      for (const [x, z] of ns)
        objs.push(
          person(
            look({
              skin: pick(SKINS),
              hair: pick(HAIRS),
              hairStyle: pick(STYLES),
              shirt: pick(DULL),
              bottom: pick(['navy', 'khaki', 'gray', 'charcoal'] as const),
              longSleeves: rnd() < 0.5,
              eyes: rnd() < 0.3 ? 'glasses' : undefined,
            }),
            x,
            z,
            Math.PI,
            SEAT_H,
          ),
        );
      const room = bake(objs, 's8:hearing-room');
      room.position.set(ox, 0, oz);
      hearing = new THREE.Group();
      hearing.name = 's8:hearing';
      hearing.add(room, ...live);
      d.asset(hearing, 'none');
      hearing.traverse((o) => {
        o.castShadow = false;
      });
      lastSeats = { friends: fs.map(([x, z]) => at(x, z)), neighbors: ns.map(([x, z]) => at(x, z)), live };
      return lastSeats;
    },
  };

  // 镇上能找来签名的：店里能说话、不是窗口 / 机器 / 告示的那几个（餐馆的食客、服务员，报社前台……）
  const townFolk: TownFolk[] = [];
  let noticeDesk: [number, number] | null = null;
  const folkName = (shop: string, label: string) =>
    /点单/.test(label)
      ? `${shop}服务员`
      : /前台/.test(label)
        ? `${shop}前台`
        : /总编/.test(label)
          ? '总编'
          : `${shop}的客人`;
  for (const def2 of INTERIORS) {
    const [px, pz] = ORIGIN[def2.id];
    (def2.talk ?? []).forEach((t, i) => {
      if (def2.id === 'paper' && /广告/.test(t.label)) noticeDesk = [px + t.x, pz + t.z];
      if (/告示|取号|窗口|许可|审批|书记|机|架|柜|货|菜单|账|存|贷|看|广告|总编/.test(t.label)) return;
      townFolk.push({ id: `town:${def2.id}:${i}`, name: folkName(def2.name, t.label), at: [px + t.x, pz + t.z] });
    });
    // 第一版报社（默认）没有 talk：登广告在总编桌前，前台的接待员能签名
    if (def2.id === 'paper' && !def2.talk?.length) {
      noticeDesk = [px + PAPER_V1.editorDesk.at[0], pz + PAPER_V1.editorDesk.at[1]];
      townFolk.push({
        id: 'town:paper:front',
        name: '报社前台',
        at: [px + PAPER_V1.receptionist.at[0], pz + PAPER_V1.receptionist.at[1]],
      });
    }
  }

  return {
    hall: def ? hall : null,
    townFolk,
    noticeDesk,
    makeSign: () => buildSign(actx),
    makeStack: () => buildStack(actx),
    add(obj) {
      d.asset(obj, 'none');
    },
  };
}
