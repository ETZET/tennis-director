// 大脚怪 S 档的游戏层（clubwalk/game 的 mountGame）挂进整个游戏（第 1 波，docs/lab/2026-11-26-stier/port-vista.md）：
// 九张分图 + 餐车院子 + 会所三层（clubvista 的 mountVista）是游戏层的家；小镇（valley/town.ts）借它的钟、账、存档。
//
//   一个钟：分图的天光是主钟，游戏层每步 setClock（1 现实秒 = 1 游戏分钟，day.speed 60）；读档时游戏存档为准，演员表的钟跟上。
//           在小镇里：小镇的天光在走，每步抄给分图的天光再推游戏层（钟、账、存档接着走；来访、传闻等回到分图再放）。
//   一本账：右上的钱 = 俱乐部的账 g.s.cash（分图、小镇两个像素界面都读它）；main 的活（拎行李、换水、收杯子……）和"找你的人"给的钱
//           走 g.earn('core', 'chore.<活>' …) + host.chore(kind)（S2 数熟练），收盘进发票。演员表的钱只剩总监的零用钱（请客、送礼）。
//   一份存档：游戏存档（td.game.v1）存的那一刻演员表的共用盒子（td-cast-v1，好感、记忆）一起存；离开页面也存。
//   GameHost：region() 分图上还没有台面模块（第 3 波）= null；anchor('<图>:<站位>')（MapDef.spots）、老名字是别名（ALIAS）、
//             'town.*'（小镇）；只在总监现在那张图 / 那个世界上给坐标。onMap = 换图 / 换世界。makePerson / assetCtx 用分图的 Kit。
//   找你的人（main life 的 seeksOfDay）→ 来访队列（host.visits）：头顶 "!" 一次一个、点他 = 接上（好感、小费）+ 开他的人物卡。
// 第 1 波只挂公共设施（presenters: []）：九个玩法的演出模块往 clubwalk 的世界坐标上建东西，第 3 波逐条搬。
import { setClock as setCastClock } from '../clubsite/cast';
import type { CastStore } from '../clubsite/castui';
import { saveState } from '../clubsite/castui/save';
import type { Daylight } from '../clubsite/daylight';
import { VISTA_FEATURES } from '../clubsite/game';
import type { ChoreKind } from '../clubsite/game/types';
import { createDresser } from '../clubsite/people/dress';
import type { AssetCtx } from '../clubsite/render/ctx';
import { attachRooms } from '../clubvista/rooms';
import type { VistaApi, VistaHooks } from '../clubvista/world';
import { type GameMount, mountGame } from '../clubwalk/game/mount';
import { presentClinic } from './clinic';
import { type LifeGate, presentFront } from './front';

/** clubwalk 的老锚点名 → 分图的 '<图>:<站位>'（玩法搬过来以前的对照；搬的时候各自改成图 + 站位） */
export const ALIAS: Record<string, string> = {
  gate: 'arrive:bridge',
  'valet.podium': 'arrive:valet-booth',
  desk: 'arrive:desk',
  'pickle.1': 'street:court:pickle-a',
  'pickle.2': 'street:court:pickle-b',
  'pickle.gate': 'street:paddle-queue',
  'clay.near': 'street:watch-clay',
  'clay.far': 'street:clay-drag',
  'courts.member': 'academy:court:member',
  'courts.junior.w': 'academy:drill-cones',
  'courts.junior.e': 'academy:youth-cart',
  stadium: 'court:court:center',
  plaza: 'plaza:fountain-watch',
  food: 'food:supply',
  pool: 'oasis:pool-rim-s',
  clubhouse: 'lobby:wait-bench',
};

/** main 的活（life-text 的键）→ 游戏层的活（S2 数熟练）。没有对应的（收银、锁保险柜……）只记钱 */
const CHORE_OF: Record<string, ChoreKind> = {
  luggageDone: 'valet.bag',
  greetDone: 'desk.checkin',
  cupDone: 'food.tray',
  trayDone: 'food.tray',
  netDone: 'stadium.net',
  sweepDone: 'stadium.sand',
  waterDone: 'water.refill',
  towelDone: 'towel.cart',
  hopperDone: 'courts.balls',
  ballsDone: 'courts.balls',
  machineDone: 'courts.machine',
  binDone: 'food.trash',
  stockDone: 'food.stock',
  boxesDone: 'food.stock',
  tacoDone: 'food.serve',
};
/** 发票上那一行（演出层的字，demo 先中文） */
const LINE_OF: Record<string, string> = {
  luggageDone: '帮客人拎行李',
  greetDone: '接驳车迎客',
  cupDone: '收空杯',
  trayDone: '送回托盘',
  netDone: '赛前摇网',
  sweepDone: '扫底线',
  waterDone: '换冰水',
  towelDone: '补毛巾车',
  hopperDone: '补球筐',
  ballsDone: '捡球',
  machineDone: '给发球机补球',
  binDone: '倒垃圾',
  stockDone: '给餐车补货',
  boxesDone: '货箱上架',
  tacoDone: '帮餐车出餐',
  tillDone: '站收银台',
  safeDone: '钱袋进保险柜',
  umbrellaDone: '撑露台的伞',
  gymTowelDone: '脏毛巾送洗',
  rackDone: '器械归位',
  treadmillDone: '修跑步机',
  seek_reception: '接待来客的小费',
  seek_complaint: '听完投诉',
  seek_booking: '约场的订金',
};

type V2 = [number, number];
type World = 'vista' | 'town';

/** 好感的图标（门诊楼里不飘） */
const FAVOR_ICONS: ReadonlySet<string> = new Set(['heart', 'heartOff', 'heartHalf']);

/** 门诊楼的三张图（游戏流程 demo 只在这三张里玩） */
export const CLINIC_MAPS: readonly string[] = ['clinic', 'clinic2f', 'yard'];

export interface VistaGame {
  /** 交给 mountVista 的口子（mountVista 之前拿） */
  hooks: Pick<VistaHooks, 'step' | 'frame' | 'money' | 'earn' | 'seekBubbles' | 'lifeClosed' | 'luggage'>;
  /** 分图建好以后挂游戏层（?game=0、没有像素界面 = 不挂，返回 null） */
  mount(vista: VistaApi): GameMount | null;
  gm(): GameMount | null;
  /** 在小镇里每个模拟步：小镇的天光抄给分图的天光，钟、账、存档接着走 */
  stepAway(dt: number, townDay: Daylight): void;
  /** 换世界了（toTown / toVista）：host.onMap 回调 */
  worldChanged(w: World): void;
  /** 俱乐部的账（右上的钱）；游戏层没挂 = null */
  cash(): number | null;
  /** 分图的出口通到图外（hooks.outer）：门诊正门 { to: 'home' } = 回家睡觉；接上了返回 true */
  outer(to: string, entry: string): boolean;
}

export function createVistaGame(o: {
  params: URLSearchParams;
  store: CastStore;
  /** 现在在台上的世界 */
  world(): World;
  /** 小镇的锚点（小镇的代码加载了才有） */
  townAnchors(): Record<string, V2> | null;
}): VistaGame {
  const { params, store } = o;
  let gm: GameMount | null = null;
  let vista: VistaApi | null = null;
  const mapFns = new Set<(id: string) => void>();
  let seekT = 0;
  /** 推进来访队列的找你的人：演员表 id → 来访 id */
  const seekVisits = new Map<string, string>();
  /** 玩法要 life 让开的（前台一班：柜台前的队、拎行李）；玩法挂上时填 */
  let lifeGate: LifeGate = {};
  /** 门诊正门出去 = 回家睡觉（clinic/index.ts 挂上时登记） */
  const homeFns = new Set<(entry: string) => void>();
  /**
   * 门诊的 demo（开局在门诊楼，main 没给别的 ?map= 时就是）：不挂前台一班的演出（门诊第 2 轮：前台玩法的台词
   * "算了，我自己签"串进门诊的说话框）；纯层的 FRONT 照跑，没人演就没人说
   */
  const clinicDemo = CLINIC_MAPS.includes(params.get('map') ?? '');

  /** 锚点 → 在哪张图、本图坐标（世界坐标 = 本图 + ox） */
  function resolve(name: string): { map: string; at: V2 | null } | null {
    const n = ALIAS[name] ?? name;
    if (n.startsWith('town.')) {
      const p = o.townAnchors()?.[n];
      return { map: 'town', at: p ?? null };
    }
    const i = n.indexOf(':');
    if (i < 0 || !vista) return null;
    const mapId = n.slice(0, i);
    const rest = n.slice(i + 1);
    const b = vista.built.find((m) => m.def.id === mapId);
    if (!b) return null;
    let at: V2 | null = null;
    if (rest.startsWith('court:')) {
      const c = b.def.courts.find((k) => k.id === rest.slice(6));
      if (c) at = [(c.x0 + c.x1) / 2, (c.z0 + c.z1) / 2];
    } else {
      const sp = b.def.spots?.find((s) => s.id === rest);
      if (sp) at = [sp.at[0], sp.at[1]];
      else {
        const pr = b.def.props.find((p) => p.a === rest || p.a === `${mapId}:${rest}`);
        if (pr) at = [pr.x, pr.z];
      }
    }
    if (!at) return null;
    return { map: mapId, at: [at[0] + b.ox, at[1]] };
  }
  const here = () => (o.world() === 'town' ? 'town' : (vista?.cur() ?? 'arrive'));

  const hooks: VistaGame['hooks'] = {
    seekBubbles: false,
    // 门诊楼：候诊椅（wait-1…6，rest）归游戏层的病人坐，闲人不坐上去
    lifeClosed: (m, k) => (m === 'clinic' && k === 'sit') || (lifeGate.closed?.(m, k) ?? false),
    luggage: (m) => lifeGate.luggage?.(m) ?? true,
    money: () => (gm ? gm.game.s.cash : null),
    earn(key, money) {
      // 门诊的 demo：钱只从门诊来（SIM-2 的价钱表按"开局 300、一位 100–300"算的）。分图 life 的杂活（拎行李、收杯子……）不进账
      if (!gm || clinicDemo) return;
      gm.game.earn('core', `chore.${key}`, LINE_OF[key] ?? key, money);
      const kind = CHORE_OF[key];
      if (kind) gm.host.chore(kind);
    },
    step(dt) {
      if (!gm || !vista) return;
      gm.step(dt);
      seekT -= dt;
      if (seekT <= 0) {
        seekT = 0.5;
        syncSeekers();
      }
    },
    frame(dt) {
      gm?.frame(dt);
    },
  };

  /** main 的"找你的人"→ 来访队列：每个人推一次（他还在找、还没接上）；接上了 / 过点走了 → 撤掉 */
  function syncSeekers() {
    const v = vista;
    const g = gm;
    // 门诊的 demo：没有"找你的人"（他们给小费、订金，钱的节奏会乱；"!" 也只给门诊里的人）
    if (!v?.life || !g || clinicDemo) return;
    const now = v.life.seekers();
    const ids = new Set(now.map((k) => k.id));
    for (const [cid, vid] of seekVisits)
      if (!ids.has(cid)) {
        g.host.visits.cancel(vid);
        seekVisits.delete(cid);
      }
    for (const k of now) {
      if (seekVisits.has(k.id)) continue;
      const vid = `core:seek:${k.id}`;
      seekVisits.set(k.id, vid);
      g.host.visits.push({
        id: vid,
        who: k.id,
        f: 'core',
        icon: '!',
        expires: Math.max(1, k.until - g.game.s.clock.minute),
        open: () => {
          v.life?.meetSeeker(k.id);
          rawOpen?.(k.id);
        },
      });
    }
  }
  /** 演员表的人物卡（mountGame 把 cast.open 包成"出圆环"之前那份） */
  let rawOpen: ((id: string) => void) | null = null;

  return {
    hooks,
    gm: () => gm,
    cash: () => (gm ? gm.game.s.cash : null),
    outer(to, entry) {
      if (to !== 'home' || !homeFns.size) return false;
      for (const fn of homeFns) fn(entry);
      return true;
    },
    worldChanged(w) {
      const id = w === 'town' ? 'town' : (vista?.cur() ?? 'arrive');
      for (const fn of mapFns) fn(id);
    },
    stepAway(dt, townDay) {
      if (!gm || !vista) return;
      vista.day.total = townDay.total;
      gm.step(dt, true);
    },
    mount(v) {
      vista = v;
      const hud = v.hud;
      if (!v.play || !hud || params.get('game') === '0') return null;
      const canvas = document.getElementById('c') as HTMLCanvasElement;
      // 门诊楼里不飘好感数（第 0 条 / 门诊第 3 轮 judge-r2："♥ −0.3"、钱下面"小人头 + 心 + −0.3"那一串）：好感照旧在演员表里记，
      // 靠脸和话演。别的数（金币、小钟）照旧；一行里只剩没有数的图标 = 整行不出
      const rawGain = hud.gain.bind(hud);
      // 调试（场景脚本）：真画出来的那几行（图标 + 字），最近 200 行
      const gainLog: { icon: string; text: string }[][] = [];
      (window as unknown as Record<string, unknown>).__gainLog = gainLog;
      const show: typeof rawGain = (items, who, at) => {
        gainLog.push(items.map((it) => ({ icon: String(it.icon), text: it.text })));
        if (gainLog.length > 200) gainLog.shift();
        rawGain(items, who, at);
      };
      hud.gain = (items, who, at) => {
        if (!clinicDemo && !CLINIC_MAPS.includes(here())) return show(items, who, at);
        const keep = items.filter((it) => !FAVOR_ICONS.has(String(it.icon)));
        if (keep.length === items.length) return show(items, who, at);
        if (!keep.some((it) => it.text)) return;
        show(keep, who, at);
      };
      rawOpen = v.cast ? v.cast.open.bind(v.cast) : null;
      const dresser = (() => {
        try {
          return createDresser({
            mats: v.kit.mats as Parameters<typeof createDresser>[0]['mats'],
            scheme: v.scheme ?? null,
          });
        } catch {
          return null;
        }
      })();
      v.onMap((id) => {
        for (const fn of mapFns) fn(id);
      });
      // 门诊楼的房间切换（clubvista/rooms.ts）：接上建好的分图，之后 setRoom / setFloor2 换摆件
      attachRooms(v);
      gm = mountGame({
        play: v.play,
        hud,
        canvas,
        cast: v.cast,
        day: v.day,
        scene: v.scene,
        director: v.director,
        params,
        assetCtx: (variant = 0) => v.kit.ctxFor(variant) as unknown as AssetCtx,
        makePerson(id, kind = 'adult') {
          const obj = v.kit.makeAsset(kind === 'kid' ? 'kid' : 'player', 0).obj;
          const p = id ? v.cast?.person(id) : undefined;
          if (p && dresser) dresser.dress(obj, p.look);
          // 记上他是谁：演员表扫场景时见到没有 castId 的人会把他绑成一个随机客人、再换一身衣服
          // （门诊的病人名字牌、人物卡就成了别人）。记上了 = 演员表认得他是这个人，不换装
          if (p) {
            obj.userData.castId = p.id;
            obj.userData.castDressed = p.id;
          }
          return obj;
        },
        // 分图上还没有台面模块（第 3 波：clubgame/stage/）
        region: () => null,
        regionIds: () => [],
        hasTown: true,
        // 第 3 波起逐条挂玩法：球员门诊（取代 S6 穿线台，CLINIC-PLAY）、前台一班（到达图的露天前台，DESK-VISTA）
        presenters: [
          presentClinic(v, { onHome: (fn) => homeFns.add(fn) }),
          ...(clinicDemo
            ? []
            : [
                presentFront(v, (gt) => {
                  lifeGate = gt;
                }),
              ]),
        ],
        // 门诊楼里收盘不弹满屏发票（clinic.md 第 3 节：前台一句话 + 支票那一叠的厚度，clinic/index.ts 演）
        settleCard: () => !CLINIC_MAPS.includes(here()),
        anchor(name) {
          const r = resolve(name);
          return r?.at && r.map === here() ? r.at : null;
        },
        anchorMap: (name) => resolve(name)?.map ?? null,
        map: here,
        onMap(fn) {
          mapFns.add(fn);
          return () => mapFns.delete(fn);
        },
        // 游戏存档是主钟：读档 / 新开一局拨好日钟以后，演员表的钟跟上（往回拨也跟）
        clockSet(total) {
          const day = Math.floor(total / 24) + 1;
          store.state = setCastClock(store.state, day, (total - (day - 1) * 24) * 60);
        },
        save: () => saveState(store.state),
        // 镜头远近：分图的 camera（小镇的镜头自己定）
        camera: (m, reason) => v.camera(m, reason),
        // 专门的一幕（INTEG-4）：借分图那条管线的渲染器，开着时分图不画
        stage: { pipe: v.pipe, drawOver: (fn) => v.drawOver(fn) },
        // 分图里 S6 穿线台换成球员门诊（clubwalk.html 照旧九个）
        features: VISTA_FEATURES,
      });
      return gm;
    },
  };
}
