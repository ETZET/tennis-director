// clubgame：整个游戏的入口（页面 clubvista.html）。一个页面、两个"世界"，同一时刻只有一个在台上：
//   - 俱乐部 = 分图（clubvista/world.ts 的 mountVista：到达、中心球场、歇脚、练习场、喷泉广场、会所、球场街、青训场、果岭……），
//     图和图之间走出口 → 圆形转场；
//   - 小镇 = 山谷（valley/town.ts 的 mountValley，gate 模式）：棕榈泉的小镇、市政、公园、学校，能走能开车；俱乐部那块是大门 +
//     门外的停车场，围墙里只是远景。
// 第五轮（2026-11-28，town）：到达图南边的公交站 / 停车场（出口 to: 'town'，entry 'bus' / 'car'）→ 圆形转场 → 小镇（坐公交落在主街的
// 公交站棚前；开车落在大门外的车道上、人在车里）。小镇里走到大门（开车开到门前）→ 回到达（停车场边）；走进主街的公交站棚 → 坐公交回到达
// （候车亭边）。设计和量的数：docs/lab/2026-11-07-3d-pixel/clubvista.md「第五轮 · town：俱乐部 ↔ 小镇」。
//
// 怎么同住一页（第三轮合图时"内场"的做法，内场这一版删了，换成小镇）：两个世界各有自己的画布（#c / #cw）、画面管线、总监、导航、
// 像素界面、人物界面（都是 clubsite 的同一套代码，各挂一份）。不在台上的那个不走步、不画（画布和界面 visibility: hidden）。
// 状态共用：演员表的状态（钱、好感、记忆、游戏时钟）放在同一个盒子里（clubsite/castui 的 createCastStore）；时刻和天气（clubsite/daylight）
// 换世界的那一刻抄过去；小镇里时间照样走（天光是主钟，每步 reconcileClock 对一次表，同分图）。
// 小镇第一次去才加载、才建（动态 import，在转场的黑幕里）；之后留着，来回只是换台。
//
// URL：clubvista 的那些照旧（map、at、hour、debug=1……）；world=town 开局直接在小镇（截图 / 调试；town=bus|car 怎么来的，默认 car）；
// ?asset=<id> = clubvista 的资产画廊。
// 调试：window.__game（world()、toTown(how)、toVista(how, mode)、map、vista、town()、iris）。
//
// 第 1 波（大脚怪 S 档，docs/lab/2026-11-26-stier/port-vista.md）：游戏层（clubwalk/game 的 mountGame）挂在分图上（host-vista.ts）：
// 一个钟（分图的天光，1 现实秒 = 1 游戏分钟）、一本账（右上的钱 = 俱乐部的账，两个世界的像素界面都读它）、一份存档（游戏存档 + 演员表的盒子一起存）。
// 小镇里游戏层的钟、账、存档接着走（stepAway）。window.__game 是一个对象：上面这些 + 游戏层的 s()、hour()、emit、host、kit、integ……
// ?gamereset=1 = 新开一局（游戏存档和演员表一起清）。
import '../clubsite/render/colors';
import * as THREE from 'three';
import { reconcileClock } from '../clubsite/cast';
import { createCastStore } from '../clubsite/castui';
import { createIris, createWaySigns, type WaySign, type WaySigns } from '../clubsite/hud';
import { MAPS } from '../clubvista/maps';
import { mapName } from '../clubvista/text';
import { mountVista } from '../clubvista/world';
import type { ValleyApi } from '../valley/town';
import { CLINIC_MAPS, createVistaGame } from './host-vista';
import { createTownMap } from './townmap';
import { createTravel } from './travel';
import { createWorldMap } from './worldmap';

type World = 'vista' | 'town';
type How = 'bus' | 'car';

/**
 * 到达图去小镇的出口。food 代理在 map-arrive.ts 里做正式的（to: 'town'，entry 'bus' / 'car'，回来的 entries fromTownBus / fromTownCar）；
 * 那边还没有的时候这里先补一份临时的（站牌下 / 停车场开口），链路先通。
 */
function ensureTownExits() {
  const arrive = MAPS.find((m) => m.id === 'arrive');
  if (!arrive) return;
  if (!arrive.exits.some((e) => e.to === 'town')) {
    arrive.exits.push(
      { to: 'town', entry: 'bus', at: [9.9, 39.4], r: 1.2 },
      { to: 'town', entry: 'car', at: [27.2, 40.2], r: 1.6 },
    );
  }
  arrive.entries.fromTownBus ??= { at: [10.8, 37.4], yaw: Math.PI };
  arrive.entries.fromTownCar ??= { at: [21, 37.4], yaw: Math.PI };
}

function mountGame() {
  const params = new URLSearchParams(location.search);
  // 一份存档：新开一局（?gamereset=1）连演员表一起清
  if (params.get('gamereset') === '1') params.set('castreset', '1');
  // 游戏只在门诊三张图里玩（clinic.md"游戏流程 demo 的范围"）：开局、读档都站在门诊楼 1F 的 start（?map= 照旧能看别的图）
  if (!params.has('map')) params.set('map', 'clinic');
  const store = createCastStore(params);
  let active: World = 'vista';
  ensureTownExits();

  // ── 界面分层：两个世界都往 body 上挂界面，记下谁挂的，不在台上的那一层藏起来 ──
  const owned: Record<World, Set<HTMLElement>> = { vista: new Set(), town: new Set() };
  /** 现在往 body 上挂东西的是谁（null = 共用的：换世界的转场、小地图、加载牌） */
  let tagging: World | null = null;
  const cVista = document.getElementById('c') as HTMLCanvasElement;
  const cTown = document.getElementById('cw') as HTMLCanvasElement;
  for (const id of ['labels', 'info', 'palsel']) {
    const e = document.getElementById(id);
    if (e) owned.vista.add(e);
  }
  for (const id of ['place', 'minimap', 'perf', 'pxsel']) {
    const e = document.getElementById(id);
    if (e) owned.town.add(e);
  }
  const obs = new MutationObserver((recs) => collect(recs));
  function collect(recs: MutationRecord[]) {
    if (!tagging) return;
    for (const r of recs)
      for (const n of r.addedNodes)
        if (n instanceof HTMLElement && n !== cVista && n !== cTown && n.parentElement === document.body) {
          owned[tagging].add(n);
          n.classList.toggle('world-off', tagging !== active);
        }
  }
  obs.observe(document.body, { childList: true });
  /** 以 who 的名义挂界面（同步的一段）；之后回到"在台上的那个" */
  function as<T>(who: World | null, fn: () => T): T {
    collect(obs.takeRecords());
    tagging = who;
    try {
      return fn();
    } finally {
      collect(obs.takeRecords());
      tagging = active;
    }
  }
  function show(w: World) {
    active = w;
    tagging = w;
    cVista.style.visibility = w === 'vista' ? 'visible' : 'hidden';
    cTown.style.visibility = w === 'town' ? 'visible' : 'hidden';
    for (const k of ['vista', 'town'] as const) for (const e of owned[k]) e.classList.toggle('world-off', k !== w);
    if (casts[w]) win.__cast = casts[w];
  }
  /** 两个世界各挂了一份人物界面（window.__cast 是后挂的那份）：按世界记下，__cast 跟着在台上的走 */
  type CastDebug = { close(): void };
  const win = window as unknown as { __cast?: CastDebug };
  const casts: Partial<Record<World, CastDebug>> = {};

  // ── 共用的：小地图（俱乐部那张 / 小镇那张）、换世界的转场、加载牌 ──
  const head = new THREE.Vector3();
  let town: ValleyApi | null = null;
  const { clubMap, townMap, iris, travel } = as(null, () => {
    const clubMap = createWorldMap(() => vista.cur());
    const townMap = createTownMap({
      where: () => {
        const p = town?.walk.director.position;
        return p ? { x: p.x, z: p.z } : null;
      },
      place: () => town?.place() ?? '',
      cars: () => town?.cars() ?? [],
      locked: () => town?.vnav.locked ?? new Set<string>(),
      marks: () => town?.marks() ?? null,
    });
    const iris = createIris({
      center: () => {
        if (active === 'town' && town) {
          head.copy(town.walk.director.position);
          head.y += 1;
          return town.walk.play.project(head, innerWidth, innerHeight);
        }
        return vista.headOnScreen();
      },
    });
    const travel = createTravel();
    return { clubMap, townMap, iris, travel };
  });
  /** 右下的地图键：在哪个世界就开哪张 */
  const mapOf = () => (active === 'town' ? townMap : clubMap);
  const mapButton = { onTap: () => mapOf().toggle(), pressed: () => mapOf().isOpen() };
  // 门诊的 demo 先不出地图键（门诊第 2 轮：俱乐部那张还是旧的 12 格分图，和门诊楼对不上；?map= 别的图照旧有）
  const clinicDemo = CLINIC_MAPS.includes(params.get('map') ?? '');

  // ── 游戏层（大脚怪 S 档）：挂在分图上，小镇借它的钟、账、存档 ──
  let townMod: typeof import('../valley/town') | null = null;
  const vg = createVistaGame({
    params,
    store,
    world: () => active,
    townAnchors: () => townMod?.townAnchors() ?? null,
  });

  // ── 分图 ──
  const vista = as('vista', () =>
    mountVista({
      params,
      active: () => active === 'vista',
      castStore: store,
      ...(clinicDemo ? {} : { mapButton }),
      outer: (to, entry) => {
        if (to === 'town') void toTown(entry === 'car' ? 'car' : 'bus');
        // 门诊正门出去 = 回家睡觉（clinic/index.ts 接）
        else if (to === 'home') vg.outer(to, entry);
      },
      ...vg.hooks,
    }),
  );
  const gm = as('vista', () => vg.mount(vista));
  casts.vista = win.__cast;
  show('vista');

  // ── 小镇：第一次去才加载、才建 ──
  const townParams = new URLSearchParams(params);
  // 分图自己的参数（开局站哪、看哪、预热、哪张图）不带给小镇
  for (const k of ['at', 'look', 'warm', 'walk', 'route', 'map', 'castreset', 'pal', 'zoom']) townParams.delete(k);
  // 演员表的秒表关掉：天光是主钟（同分图），每步对表
  townParams.set('castspeed', '1e-9');
  let switching = false;
  // ── 小镇里回俱乐部的两个口（大门、公交停靠处）的小路牌：同分图的出口，9 米以内冒一个往外指的小箭头；刚落地站的地方附近不出 ──
  let townWays: WaySigns | null = null;
  let townLanded: { x: number; z: number } | null = null;
  const wayAt = new THREE.Vector3();
  function placeTownWays() {
    if (!town || !townWays) return;
    const p = town.walk.director.position;
    if (switching) {
      townWays.set([]);
      return;
    }
    if (townLanded && Math.hypot(p.x - townLanded.x, p.z - townLanded.z) > 3) townLanded = null;
    const list: WaySign[] = [];
    for (const e of town.exits()) {
      if (Math.hypot(p.x - e.x, p.z - e.z) > 9) continue;
      if (townLanded && Math.hypot(townLanded.x - e.x, townLanded.z - e.z) < 9) continue;
      const s = town.walk.play.project(wayAt.set(e.x, 0, e.z), innerWidth, innerHeight);
      list.push({ x: s.x, y: s.y, text: mapName('arrive'), place: 'arrive' });
    }
    townWays.set(list);
  }
  /** 第一次加载、建小镇花了多久（毫秒；文档里记的数） */
  const timing: { importMs?: number; buildMs?: number; heapBefore?: number; heapAfter?: number } = {};
  const heap = () => (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize;
  async function ensureTown() {
    if (town) return;
    // 让黑幕上的车先画出来一帧，再占主线程（建小镇的几秒里车停在半路）
    await new Promise((r) => setTimeout(r, 60));
    timing.heapBefore = heap();
    const t0 = performance.now();
    const m = await import('../valley/town');
    townMod = m;
    const t1 = performance.now();
    timing.importMs = Math.round(t1 - t0);
    as('town', () => {
      m.mountValley(
        {
          params: townParams,
          gate: true,
          canvas: cTown,
          active: () => active === 'town',
          castStore: store,
          mapButton,
          pixelHud: true,
          // 大脚怪 S 档的游戏层（clubwalk/game）先不挂进小镇：第 1 波挂进分图、小镇借分图那一份（docs/lab/2026-11-26-stier/port-vista.md）
          game: false,
          hudHint: false,
          start: m.GATE_OUT,
          // 一本账：右上的钱 = 分图那边游戏层的账
          money: () => vg.cash(),
          // 小镇里的人和分图里一样大（valley 自己默认拉近到 0.75；?townzoom= 改）
          townZoom: Number(params.get('townzoom') ?? 1),
          leave: (how, mode) => void toVista(how === 'bus' ? 'bus' : mode === 'walk' ? 'gate' : 'car'),
          step: (dt) => {
            if (!town || active !== 'town') return;
            const r = reconcileClock(store.state, town.walk.day.total);
            if (r.state !== store.state) store.state = r.state;
            if (r.total !== town.walk.day.total) town.walk.day.total = r.total;
            // 游戏层的钟、账、存档接着走（小镇的天光抄给分图的天光）
            vg.stepAway(dt, town.walk.day);
            placeTownWays();
          },
        },
        (api) => {
          town = api;
          // 小镇的配色（valley 的午后金光）正午整屏饱和 ≈ 0.33、分图 ≈ 0.40：小镇这边乘一点，进镇不像换了一款游戏
          api.walk.day.satMul = Number(params.get('townsat') ?? 1.22);
        },
      );
    });
    timing.buildMs = Math.round(performance.now() - t1);
    timing.heapAfter = heap();
    casts.town = win.__cast;
    townWays = as('town', () => createWaySigns());
    console.info(`clubgame: 小镇 加载 ${timing.importMs} ms、建 ${timing.buildMs} ms`);
  }
  /** 黑幕上车开一会儿（第四轮：不写去哪，看车就知道怎么去的），开完收起 */
  async function ride(ms: number) {
    await new Promise((r) => setTimeout(r, ms));
    travel.stop();
  }
  /** 时刻、天气跟过去（两个世界各有一个 daylight） */
  type Day = ReturnType<typeof mountVista>['day'];
  function carryDay(from: Day, to: Day) {
    to.total = from.total;
    // 钟走多快也跟过去（游戏层：1 现实秒 = 1 游戏分钟）
    to.speed = from.speed;
    to.setWeather(from.weather);
  }
  function closePanels() {
    clubMap.close();
    townMap.close();
    casts.vista?.close();
    casts.town?.close();
    vista.hud?.peek(null);
    town?.walk.hud?.peek(null);
  }
  /** 去小镇：坐公交（落在主街的公交站棚前）/ 开车（落在大门外的车道上，人在车里） */
  async function toTown(how: How, withIris = true) {
    if (switching || active === 'town') return;
    switching = true;
    closePanels();
    const swap = async () => {
      travel.start(how, 1);
      await ensureTown();
      const t = town as ValleyApi;
      carryDay(vista.day, t.walk.day);
      const m = await import('../valley/town');
      if (how === 'car') t.arriveByCar(m.GATE_CAR[0], m.GATE_CAR[1], Math.PI / 2);
      else t.arriveByBus();
      show('town');
      vg.worldChanged('town');
      gm?.save();
      const lp = t.walk.director.position;
      townLanded = { x: lp.x, z: lp.z };
      if (withIris) await ride(how === 'bus' ? 1000 : 700);
      else travel.stop();
    };
    if (withIris) await iris.run(swap);
    else await swap();
    switching = false;
  }
  /** 回俱乐部：走进大门 / 开车到门前（到达图的停车场边）/ 坐公交（到达图的候车亭边） */
  async function toVista(how: 'gate' | 'car' | 'bus') {
    if (switching || active === 'vista' || !town) return;
    switching = true;
    closePanels();
    const t = town;
    await iris.run(async () => {
      // 走进大门：门就在跟前，黑一下就到，不开车
      if (how !== 'gate') travel.start(how, -1);
      carryDay(t.walk.day, vista.day);
      show('vista');
      vista.enter('arrive', how === 'bus' ? 'fromTownBus' : 'fromTownCar');
      gm?.save();
      await ride(how === 'gate' ? 350 : how === 'bus' ? 1000 : 700);
    });
    switching = false;
  }

  if (params.get('world') === 'town') void toTown(params.get('town') === 'bus' ? 'bus' : 'car', false);
  // 闲着的时候先把小镇的代码拿下来（不建）：第一次转场少等一会儿
  else setTimeout(() => void import('../valley/town'), 8000);

  // 调试钩子：一个 window.__game —— 游戏层（mountGame 先写的 s()、hour()、emit、host、kit、integ……）+ 两个世界的
  const g0 = ((window as unknown as { __game?: Record<string, unknown> }).__game ?? {}) as Record<string, unknown>;
  Object.assign(window, {
    __castOf: (w: World) => casts[w],
    __game: Object.assign(g0, {
      /** 跳到今天的某个时刻（小时）：拨在台上那个世界的天光（游戏层每步跟它） */
      hour: (h: number) => (active === 'town' && town ? town.walk.day : vista.day).setHour(h),
      /** 镜头远近（一屏短边多少米；null = 撤掉）：同 host.camera */
      camera: (m: number | null, reason = 'debug') => vista.camera(m, reason),
      world: () => active,
      where: () => (active === 'town' ? 'town' : vista.cur()),
      busy: () => switching || iris.busy(),
      toTown,
      toVista,
      map: () => mapOf(),
      iris,
      vista,
      town: () => town,
      timing,
      /** 演员表的状态（钱、好感、记忆、时钟：两个世界共用的那一份） */
      state: () => store.state,
      /** 两个世界的时刻（小时，从第 0 天 0 点起） */
      clock: () => ({ vista: vista.day.total, town: town?.walk.day.total ?? null }),
    }),
  });
}

// 不用 URLSearchParams：单文件打包（single-file.sh）把第一个 URLSearchParams(location.search) 换成带默认查询串的
if (/[?&]asset=/.test(location.search)) void import('../clubvista/gallery');
else {
  mountGame();
  // 门诊新几幕的调试入口（?stagedemo=xray|surgery|build|lesson|tablet，clinic/stage-demo.ts）
  if (/[?&]stagedemo=/.test(location.search)) void import('./clinic/stage-demo').then((m) => m.mountStageDemo());
}
