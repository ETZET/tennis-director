// S8 听证会（大脚怪 S 档，docs/lab/2026-11-26-stier/rally.md）在山谷里的布景：子代理 RALLY 的目录。
// - 市政厅大厅的听证会布置：店内（interiors/v2/cityhall.ts）平时那一版是加载时烘死的；听证会那晚这里把平时那间
//   （烘好的 'valley:interior:cityhall' + 窗口上的"…"气泡）藏起来，换一间听证会的。资产照 cityhall.ts 的听证会那一套（复制摆法，不改它），
//   但**掉了个头**（第 1 轮评判：观众背对镜头认不出人）：观众席在北边、面朝镜头；讲台在中间；委员台在南边（门里面），背对镜头。
//   左边三排给你的人（演出模块用 host.makePerson 建，从门口走进来坐下），右边三排坐反对的街坊（这里烘好，种子随机的素衣服）。
//   三位委员不烘：演出模块让他们举手表决。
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
/** 三排椅子（z，北 → 南；面朝南 = 朝镜头）、左右两块的中心 x、一排 5 个、间距 */
const ROWS = [3.0, 4.2, 5.4];
const BLOCK_X = { friends: 5.0, neighbors: 11.0 };
const PER_ROW = 5;
const SEAT_DX = 0.66;
const SEAT_H = 0.48;
/** 讲台在 z 7.4（说话的一面朝北），总监站在它北边 z 6.85、面朝南（朝委员、朝镜头） */
const PODIUM_AT: [number, number] = [8, 7.4];
const PODIUM_STAND: [number, number] = [8, 6.75];
/** 委员台：原点 z 8.6、掉头（正面朝北），委员坐在它南边 z 10.15、背对镜头 */
const DAIS_Z = 8.6;
const COMMITTEE_Z = 10.15;
const COMMITTEE_X = [5.8, 8, 10.2];
/** 证人站出来说话的地方（过道，讲台西边一点，面朝镜头） */
const SPEAK_AT: [number, number] = [6.75, 6.45];
/** 从门口走到座位：进门 → 绕委员台西边 → 前排前面 → 座位（局部坐标） */
const DOOR: [number, number] = [8, 11.6];
const LANE: [number, number][] = [
  [8, 11.3],
  [3.6, 11.2],
  [2.8, 9.6],
  [3.0, 6.4],
];

interface Place {
  id: string;
  x: number;
  z: number;
  rot?: number;
  v?: number;
}
/** 照 interiors/v2/cityhall.ts 的听证会那一套资产，掉了个头摆 */
const HEARING_PLACES: Place[] = [
  { id: 'in2-cityhall-floor', x: W / 2, z: 0 },
  { id: 'in2-cityhall-north-wall', x: W / 2, z: 0 },
  ...WIN.map((x, i) => ({ id: 'in2-cityhall-window', x, z: 0, v: 10 + i })),
  { id: 'in2-cityhall-plant', x: 0.8, z: 0.8 },
  { id: 'in2-cityhall-plant', x: 15.2, z: 0.8 },
  { id: 'in2-cityhall-plant', x: 15.2, z: 11.2 },
  { id: 'in2-cityhall-dais', x: 8, z: DAIS_Z, rot: Math.PI },
  { id: 'in2-cityhall-flag', x: 1.0, z: 2.6, v: 0 },
  { id: 'in2-cityhall-flag', x: 15.0, z: 2.6, v: 1 },
  { id: 'in2-cityhall-podium', x: PODIUM_AT[0], z: PODIUM_AT[1] },
  ...ROWS.flatMap((z) => [
    { id: 'in2-cityhall-chairs', x: BLOCK_X.friends, z, v: 5 },
    { id: 'in2-cityhall-chairs', x: BLOCK_X.neighbors, z, v: 5 },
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

/** 座位：前排（南边、离镜头近）先坐，靠过道的先坐（左块从东往西、右块从西往东） */
function seats(block: 'friends' | 'neighbors'): [number, number][] {
  const out: [number, number][] = [];
  for (const z of [...ROWS].reverse())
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
      else if (o.name === 'in2-kit-bubble' || o.name.startsWith('in2-kit-tag:')) {
        o.getWorldPosition(p);
        if (p.x > ox - 1 && p.x < ox + W + 1 && p.z > oz - 1 && p.z < oz + 13) dayRoom?.push(o);
      }
    });
    return dayRoom;
  };

  let hearing: THREE.Group | null = null;
  let key = '';
  const leaveRng = d.rng('s8:hall:leave');
  let lastSeats: HallSeats | null = null;
  const hall: RallyHall = {
    origin: [ox, oz],
    podium: at(...PODIUM_STAND),
    speakAt: at(...SPEAK_AT),
    door: at(...DOOR),
    lane: LANE.map(([x, z]) => at(x, z)),
    inside: (x, z) => x >= ox - 1 && x <= ox + W + 1 && z >= oz - 1 && z <= oz + (def?.d ?? 12) + 1,
    blockers: () => [
      ...[5.0, 6.5, 8, 9.5, 11].map((x) => ({ x: ox + x, z: oz + DAIS_Z + 0.9, r: 0.95 })),
      { x: ox + PODIUM_AT[0], z: oz + PODIUM_AT[1], r: 0.45 },
    ],
    view: (hearingOn) =>
      hearingOn
        ? // 横屏：南边只到讲台南边一点（委员只露后脑勺），北边到后墙——镜头被夹到观众席和讲台中间，上排的头不切
          { x0: ox - 1, x1: ox + W + 1, z0: oz - 0.6, z1: oz + 8.4 }
        : { x0: ox - 1, x1: ox + W + 1, z0: oz - 5, z1: oz + (def?.d ?? 12) + 1.5 },
    makeNeighbor() {
      const rnd = leaveRng;
      const pick = <T>(arr: readonly T[]) => arr[Math.floor(rnd() * arr.length) % arr.length];
      const o = person(
        look({
          skin: pick(SKINS),
          hair: pick(HAIRS),
          hairStyle: pick(STYLES),
          shirt: pick(DULL),
          bottom: pick(['navy', 'khaki', 'gray', 'charcoal'] as const),
          longSleeves: rnd() < 0.5,
        }),
        0,
        0,
        0,
        SEAT_H,
      );
      d.asset(o, 'none');
      o.traverse((m) => {
        m.castShadow = false;
      });
      return o;
    },
    setHearing(on, cfg) {
      const day = findDay();
      if (!on) {
        for (const o of day) o.visible = true;
        if (hearing) hearing.visible = false;
        return null;
      }
      for (const o of day) o.visible = false;
      const nNeighbors = Math.min(PER_ROW * ROWS.length, cfg?.neighbors ?? 6);
      const k = String(nNeighbors);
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
            0,
            SEAT_H,
          ),
        );
      const room = bake(objs, 's8:hearing-room');
      room.position.set(ox, 0, oz);
      // 三位委员（不烘：举手表决）：坐在委员台南边、背对镜头
      const committee = COMMITTEE_X.map((x, i) =>
        person(
          look({
            skin: SKINS[i * 2],
            hair: HAIRS[i + 4],
            hairStyle: i === 1 ? 'bald' : 'short',
            shirt: 'navy',
            longSleeves: true,
            eyes: i === 1 ? 'glasses' : undefined,
          }),
          ox + x,
          oz + COMMITTEE_Z,
          Math.PI,
          0.68,
        ),
      );
      hearing = new THREE.Group();
      hearing.name = 's8:hearing';
      hearing.add(room, ...committee);
      d.asset(hearing, 'none');
      hearing.traverse((o) => {
        o.castShadow = false;
      });
      lastSeats = {
        friends: seats('friends').map(([x, z]) => at(x, z)),
        neighbors: seats('neighbors').map(([x, z]) => at(x, z)),
        committee,
        seatH: SEAT_H,
      };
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
