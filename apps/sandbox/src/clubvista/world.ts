// clubvista：俱乐部拆成四张主题小图（到达 / 中心球场 / 绿洲泳池 / 练习场），每张一两屏大，图和图之间走过去 → 圆形遮罩转场。
// 照《垂钓手记》溪流地图的搭法：边缘最密、中间最空；地形 2～3 层，层间朝镜头的崖是暗带；最大的安静面（球场 / 水）在最低层；
// 主路斜着弯过画面、支路通兴趣点；每张图"入口 → 目的地 → 歇脚"。设计和自评：docs/lab/2026-11-07-3d-pixel/clubvista.md。
// URL：map=<arrive|court|oasis|practice>（开局在哪张图）、at=x,z（本图坐标，开局站哪）、look=x,z（截图：镜头对准这里，配 pause=1）、
//      px、zoom、pause=1、warm=秒、hour、weather、pal（默认 vista = 午后金光 + 冷影；golden / current / …）、ph=0（不放白模）、
//      labels=1（白模标签）、clouds=0、audit=1（能走的范围叠在画面上：绿 = 能走，红 = 挡住）。
// 调试：window.__vista（play、go(图, 入口)、step(秒)、state()）。
import '../clubsite/render/colors';
import * as THREE from 'three';
import { alignClock, isDeepNight, NIGHT_RATE, reconcileClock } from '../clubsite/cast';
import { type CastStore, createCastStore, mountCast } from '../clubsite/castui';
import { mountDaylight } from '../clubsite/daylight';
import { type DayLook, dayLook } from '../clubsite/daylight/sky';

/** 室内的固定光（lobby 等 interior 图）：正午的颜色，太阳拉高（影子短）、亮面偏暖一点，没有天气 */
const INDOOR: DayLook = {
  ...dayLook(12, 'clear', { sky: { top: 0x000000, horizon: 0x000000 } }),
  el: 72,
  az: 10,
  shadeEl: 72,
  lit: [1.0, 0.98, 0.95],
  // 室内的大面（陶土地板）不要那么艳：草帽站在上面要找得到
  sat: 0.76,
  cloudCut: 0.01,
  rain: 0,
  dust: 0,
  stars: 0,
  lamps: 0,
};

import { createWaySigns, mountPixelHud, type PixelHud, pickWays, type WayCand, type WaySign } from '../clubsite/hud';
import { type Hud, mountPlay, type Play, type Shape } from '../clubsite/play';
import { snapDelta, ViewLerp } from '../clubsite/play/smooth';
import { SCHEMES, schemeById } from '../clubsite/render/palettes';
import { mountPaletteSwitcher } from '../clubsite/render/palettes/switcher';
import { PixelPipeline } from '../clubsite/render/pipeline';
import { CLOUD_N } from '../clubsite/render/toon';
import { type BuiltMap, buildMap, createKit } from './build';
import { exitIn, interiorView, type Rect } from './cover';
import type { SharedUniforms } from './ctx';
import { clinicIndoor, vista } from './grade';
import { mountVistaLife, prepareLife, type VistaLife } from './life';
import { CLINIC_LIT, clinicIndoorLook } from './map-clinic-light';
import type { Exit } from './mapdef';
import { MAP_GAP, MAPS } from './maps';
import { SPECS } from './placeholders';
import { CAST_SCENE, mapName } from './text';

/**
 * 和别的世界同住一页的钩子（clubgame：这四张图 + clubwalk 的整座俱乐部当"内场"）。都不给 = 只有四张图。
 */
export interface VistaHooks {
  /** 查询串（默认 location.search） */
  params?: URLSearchParams;
  /** false = 这个世界现在不在台上：不走步、不画 */
  active?: () => boolean;
  /** 演员表的状态盒子（两个世界共用一份钱、好感、时钟） */
  castStore?: CastStore;
  /** 出口通到四张图以外（MapDef.exits 的 to 不是这四张，例如 'club' = 内场）：转场、换世界由外面管。不给 = 这种出口不通 */
  outer?(to: string, entry: string): void;
  /** 右下的地图图标（整个游戏的像素小地图，外面给）；不给 = 没有这个图标 */
  mapButton?: { onTap(): void; pressed(): boolean };
  // ── 游戏层（clubgame/host-vista.ts，大脚怪 S 档）挂上来的口子：都不给 = 原来的样子 ──
  /** 每个模拟步（1/60 秒；天光、人、演员表已经走过） */
  step?(dt: number): void;
  /** 每帧（画完以后；dt = 真实秒） */
  frame?(dt: number): void;
  /** 右上的钱（游戏层的账）；不给或返回 null = 演员表的钱 */
  money?(): number | null;
  /** 活和"找你的人"给的钱记到哪（游戏层的账，life.ts 的 VistaLifeOpts.earn）；不给 = 演员表 */
  earn?(key: string, money: number): void;
  /** false = 找总监的人头上不画"！"（游戏层的来访画） */
  seekBubbles?: boolean;
  /** 这张图上这种兴趣点这一刻关着（life.ts 的 VistaLifeOpts.closed；前台一班的队归游戏层） */
  lifeClosed?(map: string, kind: string): boolean;
  /** 这张图这一刻有没有"拎行李"的活（VistaLifeOpts.luggage；前台一班时并进一班） */
  luggage?(map: string): boolean;
}
export type VistaApi = ReturnType<typeof mountVista>;

export function mountVista(hooks: VistaHooks = {}) {
  const params = hooks.params ?? new URLSearchParams(location.search);
  const num = (k: string, d: number) => (params.has(k) && params.get(k) !== '' ? Number(params.get(k)) : d);
  const pair = (k: string): [number, number] | null => {
    const v = params.get(k);
    if (!v) return null;
    const [a, b] = v.split(',').map(Number);
    return Number.isFinite(a) && Number.isFinite(b) ? [a, b] : null;
  };
  const deg = Math.PI / 180;
  const palId = params.get('pal') ?? 'vista';
  const scheme = palId === 'vista' ? vista : schemeById(palId);
  const PLAY = params.get('play') !== '0';

  const canvas = document.getElementById('c') as HTMLCanvasElement;
  const labelsEl = document.getElementById('labels') as HTMLDivElement;

  const uniforms: SharedUniforms = {
    uTime: { value: 0 },
    uWind: { value: new THREE.Vector2(0.8, 0.35).normalize().multiplyScalar(num('wind', 0.4)) },
    uGust: { value: 0.5 },
    uClouds: { value: Array.from({ length: CLOUD_N }, () => new THREE.Vector4(0, 0, 0, 0)) },
    uCloudVel: { value: new THREE.Vector2(0.25, 0) },
    uCloudStrength: { value: num('clouds', 1) },
  };

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b0a12);

  const MPT = 0.09;
  const PX0 = num('px', 1);
  const zoom = num('zoom', (MPT * PX0) / 2);
  const designTexel = (zoom * 2) / PX0;
  const pipe = new PixelPipeline(canvas, {
    px: PX0,
    fxLayer: 1,
    rig: { target: new THREE.Vector3(14, 0, 30), yaw: 0, pitch: 45 * deg, metersPerTexel: zoom },
    edges: {
      depthStrength: num('dstr', scheme?.edges?.depthStrength ?? 0.48),
      normalStrength: num('nstr', scheme?.edges?.normalStrength ?? 0.6),
      topStrength: num('tstr', scheme?.edges?.topStrength ?? 0.35),
      tint: scheme?.edgeTint,
    },
  });

  // ── 太阳：画面后方偏东（影子落向左下）；阴影相机跟着总监、按阴影纹素对齐（同 clubwalk） ──
  const sun = new THREE.DirectionalLight(scheme?.sun ?? 0xfff0d8, 1);
  sun.castShadow = true;
  const SH = 36;
  const SH_MAP = 2048;
  sun.shadow.mapSize.set(SH_MAP, SH_MAP);
  Object.assign(sun.shadow.camera, { left: -SH, right: SH, top: SH, bottom: -SH, near: 1, far: 220 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.04;
  sun.shadow.radius = 4;
  scene.add(sun, sun.target);
  const SUN = { el: num('sunel', 46), az: num('sunaz', 12) };
  const sunDir = new THREE.Vector3(
    Math.sin(SUN.az * deg) * Math.cos(SUN.el * deg),
    Math.sin(SUN.el * deg),
    -Math.cos(SUN.az * deg) * Math.cos(SUN.el * deg),
  );
  const sunRight = new THREE.Vector3();
  const sunUp = new THREE.Vector3();
  const sunAt = new THREE.Vector2(36, 30);
  function aimSun(dir: THREE.Vector3) {
    sunDir.copy(dir);
    sunRight.crossVectors(new THREE.Vector3(0, 1, 0), sunDir).normalize();
    sunUp.crossVectors(sunDir, sunRight).normalize();
    placeSun(sunAt.x, sunAt.y);
  }
  function placeSun(x: number, z: number) {
    sunAt.set(x, z);
    const p = new THREE.Vector3(x, 0, z);
    const texel = (SH * 2) / SH_MAP;
    const a = Math.round(p.dot(sunRight) / texel) * texel;
    const b = Math.round(p.dot(sunUp) / texel) * texel;
    const c = p.dot(sunDir);
    const q = sunRight.clone().multiplyScalar(a).addScaledVector(sunUp, b).addScaledVector(sunDir, c);
    sun.target.position.copy(q);
    sun.position.copy(q).addScaledVector(sunDir, 100);
  }
  aimSun(sunDir.clone());

  // ── 四张图 ──
  // 门诊楼里换中性室内的配色（grade.ts 的 clinicIndoor）；?clinicpal=old = 原来的午后金光（对比用）
  const CLINIC_NEUTRAL = scheme === vista && params.get('clinicpal') !== 'old';
  const kit = createKit({
    uniforms,
    params,
    texelMeters: () => pipe.rig.metersPerTexel,
    designTexel,
    scheme,
    indoor: CLINIC_NEUTRAL ? { maps: CLINIC_LIT, scheme: clinicIndoor } : undefined,
  });
  const built: BuiltMap[] = MAPS.map((def, i) => {
    const b = buildMap(def, i * MAP_GAP, kit, params);
    b.root.visible = false;
    scene.add(b.root);
    return b;
  });
  const byId = (id: string) => built.find((b) => b.def.id === id) as BuiltMap;
  // 人和活（life.ts）：给摆着的人对上人位、从静态挡路里拿掉（他们会走）、补路过的人 —— 要在建导航以前
  const LIFE = params.get('life') !== '0';
  const prepared = LIFE ? prepareLife(built, kit) : [];
  let cur = byId(params.get('map') ?? 'arrive') ?? built[0];
  cur.root.visible = true;

  /** 世界坐标 → 哪张图 */
  /** 四张图叠在一起（MAP_GAP 0）：地面高度、能不能走都问当前这张 */
  const groundAt = (x: number, z: number) => cur.groundAt(x - cur.ox, z);

  // 总监（clubsite/people 的 director；play 管它的姿势和位置）
  const director = kit.makeAsset('director', 0).obj;
  director.name = 'slot:director';
  scene.add(director);

  function setClouds(m: BuiltMap) {
    const cl = m.def.clouds;
    for (let i = 0; i < CLOUD_N; i++) {
      const c = cl[i];
      uniforms.uClouds.value[i].set(c ? c[0] + m.ox : 0, c ? c[1] : 0, c ? c[2] : 0, c ? c[3] : 0);
    }
  }
  setClouds(cur);
  /** 室内图的镜头范围（cover.ts：整片画得到东西的矩形；地面高 0 时的画面行）；室外图 = null */
  const inners = new Map<BuiltMap, Rect | null>();
  const innerOf = (m: BuiltMap) => {
    if (!inners.has(m)) inners.set(m, interiorView(m.def));
    return inners.get(m) ?? null;
  };
  /** 出口的触发点（本图坐标）：室内图墙外的出口挪到镜头范围边上（门洞里），见 cover.ts 的 exitIn */
  const exitAt = (m: BuiltMap, ex: Exit) => exitIn(ex, innerOf(m));
  /** 横屏时室内图镜头上沿往外放多少米、镜头往北偏多少米 */
  const LAND_TOP_PAD = 2;
  const LAND_LEAN = 1.4;
  const viewOf = (m: BuiltMap) => {
    // 室内图（CAMFIX 2026-11-29）：镜头不出图边 —— 夹在画得到东西的矩形里，不往外放（外面是黑的）；比一屏还窄的方向 clampCam 自己居中。
    // 镜头跟着总监抬高（楼梯平台）时画面往北挪同样多：范围也跟着挪
    const iv = innerOf(m);
    if (iv) {
      const ty = pipe.rig.target.y;
      // 横屏（门诊第 3 轮 judge-r2）：一屏纵向只有 7 米，北墙边站着的人（诊室体重秤上的病人）头和他头上的 "!" 被夹在屏幕顶、
      // 压在日钟和钱底下点不着 —— 上沿往外放 2 米（露出一点墙外，换来顶上那一排点得着）
      const land = (canvas.clientWidth || 390) > (canvas.clientHeight || 844);
      const up = land ? LAND_TOP_PAD : 0;
      return { x0: iv.x0 + m.ox, x1: iv.x1 + m.ox, z0: iv.z0 + ty - up, z1: iv.z1 + ty };
    }
    const v = m.def.view ?? { x0: 0, x1: m.def.W, z0: 0, z1: m.def.D };
    // 室外图，近镜头（一屏 7 米）：镜头范围往外放一点，总监走到图边（出口、门口）时离画面边至少 1.6 米（横）/ 2.5 米（纵），
    // 不被"镜头不出图"夹到画面边上（夹到边上手指没地方往门那边按）。远镜头（≥ 12 米）照原来的范围。
    // 室外图的地面台面（'ground'）都铺得比 view 大一圈，放出去看到的还是这张图的地，不是黑（camfix.mjs 量过 12 点 0%）
    const near = Math.max(0, Math.min(1, (12 - camM) / 5));
    const short = Math.max(1, Math.min(canvas.clientWidth, canvas.clientHeight) || 390);
    const halfW = ((canvas.clientWidth || 390) / short) * camM * 0.5;
    const halfD = (((canvas.clientHeight || 844) / short) * camM * 0.5) / Math.sin(45 * deg);
    const px = near * Math.max(0, halfW - 1.6);
    const pz = near * Math.max(0, halfD - 2.5);
    return { x0: v.x0 + m.ox - px, x1: v.x1 + m.ox + px, z0: v.z0 - pz, z1: v.z1 + pz };
  };

  const start0 = pair('at') ?? cur.def.start.at;
  // ── 镜头远近（用户 2026-11-29 定）：平时走路拉到最近，一屏短边（竖屏 = 宽，横屏 = 高）约 7 米、跟着总监；
  //    要看整片场的活（红土一班、巡查）由玩法要：camera(米, 理由)，几个同时要取最大的，null = 撤掉自己那份；
  //    远近换的时候 0.4 秒平滑过去（按对数插值，每帧照样按纹素对齐）。?camm= 改平时的米数；?zoom= 直接给每纹素多少米（不动）
  const CAM_DEFAULT = num('camm', 7);
  const camAsk = new Map<string, number>();
  const camTarget = () => (camAsk.size ? Math.max(...camAsk.values()) : (cur.def.camMeters ?? CAM_DEFAULT));
  let camM = camTarget();
  /** 一屏短边 m 米 → 每纹素多少米 */
  const mptOf = (m: number) => (m * PX0) / Math.max(1, Math.min(canvas.clientWidth, canvas.clientHeight) || 390);
  function applyZoom() {
    pipe.rig.metersPerTexel = params.has('zoom') ? zoom : mptOf(camM);
    play?.setView(viewOf(cur));
  }
  /** 每帧：往要的远近挪（0.4 秒走完 95%） */
  function stepCam(dt: number) {
    const t = camTarget();
    if (camM === t) return;
    const k = 1 - Math.exp(-dt / 0.133);
    camM = Math.exp(Math.log(camM) + (Math.log(t) - Math.log(camM)) * k);
    if (Math.abs(camM - t) < 0.01) camM = t;
    applyZoom();
  }
  /** 要镜头多远（一屏短边多少米）；null = 撤掉 reason 这份 */
  function camera(meters: number | null, reason: string) {
    if (meters === null || !Number.isFinite(meters)) camAsk.delete(reason);
    else camAsk.set(reason, Math.max(3, meters));
  }
  /** 导航的坡道表：play 的 NavMap 拿的是这个数组本身，换图时原地换内容再 setBlocked 重建网格 */
  const ramps = [...cur.ramps];
  let play: (Play & { hud: Hud }) | null = null;
  if (PLAY) {
    play = mountPlay({
      scene,
      pipe,
      canvas,
      director,
      start: [start0[0] + cur.ox, start0[1]],
      yaw: cur.def.start.yaw,
      nav: {
        groundAt,
        bounds: { x0: -20, x1: (built.length - 1) * MAP_GAP + 48, z0: -10, z1: 70 },
        surface: (x, z) => cur.surface(x, z),
        blocked: cur.blocked,
        ramps,
        stepUp: 0.32,
      },
      camera: {
        lead: { portrait: 1.6, landscape: 0.6 },
        view: viewOf(cur),
        // 第四轮（让布局说话）：竖屏一屏只有 17 米宽，站在图边（东西两头的入口）时镜头往这张图的焦点（MapDef.shot）横着偏
        // 一点（离焦点的 40%，最多 4.5 米），进图第一眼就看得到这里是什么地方，不靠地名
        // （第 3 轮：离焦点 50%、最多 6 米。试过"离东西出口 7 米以内改往出口偏"：评判说出口帧把焦点整个推出画面、三张图又像同一处，撤了）
        lean: (x) => {
          // 横屏的室内图（门诊第 3 轮 judge-r2）：一屏纵向只有约 7 米，人多半站在北墙边的东西前（体重秤、货架）、总监从南边走过去，
          // 镜头再往南领 0.6 米，北边那个人的头和 "!" 就顶到屏幕上沿外 —— 室内图横屏时镜头反过来往北偏 1.4 米（总监在画面中间偏下）
          if (innerWidth >= innerHeight) return innerOf(cur) ? [0, -LAND_LEAN] : [0, 0];
          // 近镜头（平时 7 米）跟着总监，不往焦点偏（偏了总监就出画面）；拉远到 ≥ 12 米才偏，越远偏得越多
          const far = Math.max(0, Math.min(1, (camM - 12) / 5.5));
          if (far <= 0) return [0, 0];
          const fx = (cur.def.shot?.port[0] ?? cur.def.W / 2) + cur.ox;
          return [Math.max(-6, Math.min(6, (fx - x) * 0.5)) * far, 0];
        },
      },
    });
  } else {
    director.position.set(start0[0] + cur.ox, groundAt(start0[0] + cur.ox, start0[1]), start0[1]);
    pipe.rig.target.set(start0[0] + cur.ox, 0, start0[1]);
  }
  const look = pair('look');
  if (look) pipe.rig.target.set(look[0] + cur.ox, 0, look[1]);

  // ── 转场 ──
  function screenOf(p: THREE.Vector3): { x: number; y: number } {
    if (play) return play.project(p, canvas.clientWidth, canvas.clientHeight);
    return { x: innerWidth / 2, y: innerHeight / 2 };
  }
  const head = new THREE.Vector3();
  /** 像素界面（时间系统建好以后才建）；转场用它的圆形遮罩（clubsite/hud/iris.ts） */
  let hud: PixelHud | null = null;
  let armed = false;
  let moving = false;
  async function go(id: string, entry: string) {
    if (moving) return;
    // 通到四张图以外（内场）：外面管；没人管就当没有这个出口
    if (!built.some((b) => b.def.id === id)) {
      armed = false;
      hooks.outer?.(id, entry);
      return;
    }
    moving = true;
    // 第四轮（让布局说话）：黑幕上不再写去哪、到了也不出地名 —— 新地方自己看得出来；要看地名点日钟或小地图
    if (hud)
      await hud.iris.run(async () => {
        swapTo(id, entry);
        await new Promise((r) => setTimeout(r, 350));
      });
    else swapTo(id, entry);
    moving = false;
    crowdLabel();
  }
  /** 地点名：像素界面上沿亮一下（点日钟时由界面自己调；这里留给外面要的时候） */
  function announce() {
    if (hud) hud.place(mapName(cur.def.id));
  }
  function swapTo(id: string, entry: string) {
    const to = byId(id);
    const e = to.def.entries[entry] ?? to.def.start;
    cur.root.visible = false;
    cur = to;
    cur.root.visible = true;
    setClouds(cur);
    applyZoom();
    syncLamps();
    applyBackdrop();
    const wx = e.at[0] + cur.ox;
    const wz = e.at[1];
    if (play) {
      ramps.splice(0, ramps.length, ...cur.ramps);
      play.nav.setBlocked(cur.blocked as Shape[]);
      play.setView(viewOf(cur));
      play.teleport(wx, wz, e.yaw);
    } else {
      director.position.set(wx, groundAt(wx, wz), wz);
      pipe.rig.target.set(wx, 0, wz);
    }
    placeSun(wx, wz);
    armed = false;
    landed = { x: wx, z: wz };
    life?.enter();
    for (const fn of mapFns) fn(cur.def.id);
  }
  /** 换图的回调（游戏层的 host.onMap） */
  const mapFns = new Set<(id: string) => void>();
  // 出口的小箭头（clubsite/hud/waysign.ts）：出口那里冒一个往外指的小箭头（不写字）；走开、换图就没有。
  // 挑哪几个（CAMFIX 2026-11-29，hud/waysign-logic.ts）：近镜头（平时一屏 7 米）= 画面里看得见的出口 + 不够再补最近的一个画面外的
  // （9 米以内），同屏最多 2 个；玩法把镜头拉远（host.camera，≥ 12 米）时照旧：离出口 9 米以内的都出
  const ways = params.get('ui') !== '0' ? createWaySigns() : null;
  const WAY_R = 9;
  const wayAt = new THREE.Vector3();
  /** 刚进图站的地方：离开 3 米以前，身边那道（来的）门不出箭头（评判：一进图就亮"往回走"） */
  let landed: { x: number; z: number } | null = { x: start0[0] + cur.ox, z: start0[1] };
  function placeWays() {
    if (!ways) return;
    const cands: (WayCand & WaySign)[] = [];
    if (play && !moving) {
      const s = play.state();
      if (landed && Math.hypot(s.x - landed.x, s.z - landed.z) > 3) landed = null;
      for (const ex of cur.def.exits) {
        if (!built.some((b) => b.def.id === ex.to) && !hooks.outer) continue;
        const at = exitAt(cur, ex);
        const wx = at[0] + cur.ox;
        if (landed && Math.hypot(landed.x - wx, landed.z - at[1]) < ex.r + WAY_R) continue;
        const d = Math.hypot(s.x - wx, s.z - at[1]);
        const h = cur.groundAt(at[0], at[1]);
        wayAt.set(wx, Number.isFinite(h) ? h : s.y, at[1]);
        const p = screenOf(wayAt);
        // 剪影：出口自己给的（门诊楼的上楼 / 下楼台阶）优先；箭头方向：出口在画面里、给了 way 就用它（走进去的方向）
        const W0 = canvas.clientWidth || innerWidth;
        const H0 = canvas.clientHeight || innerHeight;
        const inView = p.x >= 0 && p.x <= W0 && p.y >= 0 && p.y <= H0;
        cands.push({
          x: p.x,
          y: p.y,
          d,
          near: d <= ex.r + WAY_R,
          text: mapName(ex.to),
          place: ex.icon ?? ex.to,
          dir: inView ? ex.way : undefined,
        });
      }
    }
    ways.set(pickWays(cands, canvas.clientWidth || innerWidth, canvas.clientHeight || innerHeight, camM >= 12));
  }
  function checkExits() {
    if (moving || !play) return;
    const s = play.state();
    const lx = s.x - cur.ox;
    const lz = s.z;
    let near = false;
    for (const ex of cur.def.exits) {
      const at = exitAt(cur, ex);
      const d = Math.hypot(lx - at[0], lz - at[1]);
      if (d < ex.r) {
        near = true;
        if (armed) {
          void go(ex.to, ex.entry);
          return;
        }
      } else if (d < ex.r + 1.5) near = true;
    }
    if (!near) armed = true;
  }

  // ── 白模标签（?labels=1） ──
  const labels: { el: HTMLDivElement; p: THREE.Vector3; m: BuiltMap }[] = [];
  if (params.get('labels') === '1')
    for (const b of built)
      for (const pl of b.placed) {
        if (pl.kind !== 'placeholder') continue;
        const el = document.createElement('div');
        el.className = 'lab placeholder';
        el.textContent = SPECS[pl.prop.a]?.name ?? pl.prop.a;
        labelsEl.appendChild(el);
        const h = SPECS[pl.prop.a]?.h ?? 1;
        labels.push({
          el,
          p: pl.obj.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, h + 0.3, 0)),
          m: b,
        });
      }
  function placeLabels() {
    if (!labels.length) return;
    for (const l of labels) {
      l.el.style.display = l.m === cur ? '' : 'none';
      if (l.m !== cur) continue;
      const s = screenOf(l.p);
      l.el.style.transform = `translate(${s.x.toFixed(0)}px, ${s.y.toFixed(0)}px) translate(-50%, -100%)`;
    }
  }

  // ── 能走的范围（?audit=1）：每 0.5 米一个点，绿 = 能站，红 = 不能（高差 / 挡路 / noWalk） ──
  if (params.get('audit') === '1' && play) {
    const nav = play.nav;
    for (const b of [cur]) {
      const pos: number[] = [];
      const col: number[] = [];
      for (let z = -4; z <= b.def.D + 2; z += 0.5)
        for (let x = -16; x <= b.def.W + 16; x += 0.5) {
          const wx = x + b.ox;
          const h = nav.clearAt(wx, z);
          const ok = h !== null && !nav.hitsBlocked(wx, z, nav.body - 0.03);
          pos.push(x, (h ?? b.groundAt(x, z)) + 0.06, z);
          col.push(ok ? 0.2 : 1, ok ? 1 : 0.15, ok ? 0.3 : 0.2);
        }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      const pts = new THREE.Points(
        g,
        new THREE.PointsMaterial({ size: 2, sizeAttenuation: false, vertexColors: true }),
      );
      pts.renderOrder = 10;
      b.root.add(pts);
    }
  }

  function resize() {
    pipe.resize(canvas.clientWidth, canvas.clientHeight, Math.min(devicePixelRatio, 3));
    applyZoom();
  }
  addEventListener('resize', resize);
  resize();

  const pxEl = document.getElementById('pxsel');
  const palEl = document.getElementById('palsel');
  if (palEl) mountPaletteSwitcher(palEl, [vista, ...SCHEMES], scheme?.id ?? 'current');
  void pxEl;
  const day = mountDaylight({
    scene,
    pipe,
    sun,
    uniforms,
    params,
    scheme,
    hud: null,
    panelOnly: true,
    placeSun: aimSun,
  });

  // ── 人物（clubsite/castui，和 clubwalk 同一套）：摆在图上的人对上演员表，点人 → 上方一行字 → 底部半屏人物卡；右下名册 ──
  // 一张图算演员表里的一个场景（CAST_SCENE：到达 = 前台、中心球场、歇脚 = 泳池、练习场 = 会员场），只认当前这张图上的人
  const lives = built.map((b) => ({
    def: { id: CAST_SCENE[b.def.id] ?? b.def.id, name: b.def.name },
    root: b.root,
    region: b,
    get visible() {
      return b === cur;
    },
  }));
  // 一个时钟（clubsite/cast/clock.ts）：天光是主钟，演员表的 day / minute 每步抄它的；演员表自己的秒表关掉（castspeed ≈ 0）
  const store: CastStore = hooks.castStore ?? createCastStore(params);
  const castParams = new URLSearchParams(params);
  castParams.set('castspeed', '1e-9');
  {
    const al = alignClock(store.state, day.total, params.has('hour'));
    store.state = al.state;
    day.total = al.total;
  }
  /** 开局在白天：夜里（22:30–5:30）时钟走快 8 倍；开局就在夜里（?hour=23 截图）不加速 */
  const nightFast = !isDeepNight(((day.total % 24) + 24) % 24) && params.get('nightfast') !== '0';
  function syncClock() {
    const r = reconcileClock(store.state, day.total);
    if (r.state !== store.state) store.state = r.state;
    if (r.total !== day.total) day.total = r.total;
  }
  const gameClock = () => ({ day: Math.floor(day.total / 24) + 1, minute: (((day.total % 24) + 24) % 24) * 60 });
  const cast =
    play && params.get('cast') !== '0'
      ? mountCast({
          scene,
          lives,
          play,
          director,
          params: castParams,
          quiet: true,
          peek: (p) => hud?.peek(p),
          focus: (a, dy) => hud?.focus(a, dy),
          mats: kit.mats,
          scheme: scheme ?? undefined,
          store,
        })
      : null;

  // ── 像素界面（clubsite/hud，和 clubwalk 同一套）：左上日钟、右上金币、右下图标、心情泡、圆形转场；调试牌 ?debug=1 ──
  if (play && params.get('ui') !== '0') {
    hud = mountPixelHud({
      play,
      canvas,
      day,
      params,
      money: cast || hooks.money ? () => hooks.money?.() ?? cast?.money() ?? null : undefined,
      placeName: () => mapName(cur.def.id),
      who: cast ? (a) => cast.whoOf(a) : undefined,
      buttons: [
        ...(hooks.mapButton ? [{ id: 'map', icon: 'map' as const, label: 'map' as const, ...hooks.mapButton }] : []),
        ...(cast
          ? [{ id: 'roster', icon: 'roster' as const, label: 'roster' as const, onTap: () => cast.openRoster() }]
          : []),
      ],
    });
  }
  // ── 人和活：人按时钟来去、总监在分图里的活、找总监的人（life.ts） ──
  const life: VistaLife | null =
    play && LIFE
      ? mountVistaLife({
          prepared,
          kit,
          play,
          director,
          cur: () => cur,
          clock: gameClock,
          state: () => store.state,
          setState: (s) => {
            store.state = s;
          },
          gain: (items, who, at) => hud?.gain(items, who, at),
          who: (id) => cast?.whoById(id) ?? null,
          autoCrowd: !params.has('crowd'),
          earn: hooks.earn ? (k, m) => hooks.earn?.(k, m) : undefined,
          seekBubbles: hooks.seekBubbles,
          closed: hooks.lifeClosed ? (m, k) => hooks.lifeClosed?.(m, k) ?? false : undefined,
          luggage: hooks.luggage ? (m) => hooks.luggage?.(m) ?? true : undefined,
        })
      : null;
  life?.enter();

  /** 室内的图（MapDef.interior）：背景换成近黑（黑底上浮着的单间），出来换回 daylight 的天色 */
  const skyBackdrop = scene.background;
  const voidBackdrop = new THREE.Color(0x0b0a12);
  /** 室内的光：门诊楼（CLINIC_LIT）跟着时刻走（map-clinic-light.ts），别的室内图是固定的 INDOOR */
  const indoorLook = () =>
    CLINIC_LIT.has(cur.def.id)
      ? clinicIndoorLook(((day.total % 24) + 24) % 24, CLINIC_NEUTRAL ? scheme?.sun : undefined)
      : INDOOR;
  let indoorT = 0;
  /**
   * 投影毛边（uFur，build.ts 默认 0.35）：门诊楼里的地是塑胶砖、木地板、胶垫，椅子是塑料 —— 影子边该是干净的台阶，
   * 不是草地那种竖向毛刺 + 散点（美术评审 2026-12-01，《Pixel Logic》p.23–29、118–126：光滑材质的档位交界不加噪声）。出了门诊楼换回来。
   */
  const furOut = kit.mats.globals.uFur.value;
  function applyBackdrop() {
    kit.mats.globals.uFur.value = CLINIC_LIT.has(cur.def.id) ? 0 : furOut;
    // 门诊楼里是顶灯的投影（2026-12-02，用户："要有室内光投影"）：光几乎从正上方来（map-clinic-light 的 el），
    // 影子是家具、人脚下一小块，只降到中档（软）；?indoorshadow=0 不画、=sun 是原来斜长的深影子
    const castQ = params.get('indoorshadow');
    kit.mats.globals.uCastMode.value = CLINIC_LIT.has(cur.def.id) ? (castQ === '0' ? 1 : castQ === 'sun' ? 0 : 2) : 0;
    scene.background = cur.def.interior ? voidBackdrop : skyBackdrop;
    // 室内图（light 代理）：不跟着时刻和天气走 —— 固定的室内光（正午偏高、偏暖一点，影子短；没有雨、沙、星星、云影）
    day.override = cur.def.interior ? indoorLook() : null;
  }
  applyBackdrop();
  /**
   * 夜里的灯只认当前这张图的：四张图叠在同一块坐标上，daylight 的 rescan 会把隐藏的图的灯（中心球场的灯杆）也找进来，
   * 别的图上就平白多出几个灯光圈。隐藏的图把 userData.night 挪到 _night 里藏着，换图时换回来。
   */
  function syncLamps() {
    for (const b of built)
      b.root.traverse((o) => {
        const u = o.userData;
        if (b === cur && u._night && !u.night) {
          u.night = u._night;
          delete u._night;
        } else if (b !== cur && u.night) {
          u.night.setOn?.(false);
          u._night = u.night;
          delete u.night;
        }
      });
    day.rescanLamps();
  }
  syncLamps();

  // ── 观众（中心球场）：右上角一个按钮切换坐满 / 空场（?crowd=empty 开局空场）；__vista.crowd(f) 同 ──
  function crowd(f?: number) {
    const st: { setFill: (f: number) => void; crowd: { fill: number } }[] = [];
    cur.root.traverse((o) => {
      if (o.userData.setFill && o.userData.crowd) st.push(o.userData as never);
    });
    if (!st.length) return null;
    const next = f ?? (st[0].crowd.fill > 0.5 ? 0 : 1);
    for (const s of st) s.setFill(next);
    return next;
  }
  const crowdBtn = document.createElement('button');
  crowdBtn.className = 'crowd-btn';
  Object.assign(crowdBtn.style, {
    position: 'fixed',
    right: '12px',
    bottom: 'max(84px, calc(env(safe-area-inset-bottom) + 76px))',
    minWidth: '44px',
    minHeight: '44px',
    padding: '0 12px',
    font: '600 13px system-ui, sans-serif',
    color: '#fff6e6',
    background: '#2c2848',
    border: '2px solid #fff6e6',
    borderRadius: '8px',
    zIndex: '20',
  });
  const crowdLabel = () => {
    let full = false;
    let any = false;
    cur.root.traverse((o) => {
      if (o.userData.setFill && o.userData.crowd) {
        any = true;
        full = o.userData.crowd.fill > 0.5;
      }
    });
    // 调试用的开关：只在调试里（?debug=1 / 连点日钟 5 下）
    crowdBtn.style.display = any && document.body.classList.contains('pxh-debug') ? '' : 'none';
    crowdBtn.textContent = full ? '观众 满' : '观众 空';
  };
  crowdBtn.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    crowd();
    crowdLabel();
  });
  document.body.appendChild(crowdBtn);
  crowdLabel();
  setInterval(crowdLabel, 500);

  const DT = 1 / 60;
  let simT = 0;
  function step(seconds: number) {
    const n = Math.round(seconds / DT);
    for (let i = 0; i < n; i++) {
      simT += DT;
      uniforms.uTime.value = simT;
      day.step(DT);
      if (nightFast && isDeepNight(((day.total % 24) + 24) % 24))
        day.total += ((NIGHT_RATE - 1) * DT * day.speed) / 3600;
      syncClock();
      uniforms.uGust.value = 0.5 + 0.35 * Math.sin(simT * 0.7) * Math.sin(simT * 0.23);
      for (const u of cur.updaters) u(DT, simT);
      // 门诊楼的室内光每半秒跟一次时刻
      if (cur.def.interior && CLINIC_LIT.has(cur.def.id) && (indoorT += DT) >= 0.5) {
        indoorT = 0;
        day.override = indoorLook();
      }
      play?.update(DT, simT);
      cast?.step(DT);
      syncClock();
      life?.step(DT);
      checkExits();
      if (play) {
        const s = play.state();
        if (Math.hypot(s.x - sunAt.x, s.z - sunAt.y) > 6) placeSun(s.x, s.z);
      }
      hooks.step?.(DT);
    }
  }
  step(num('warm', 0));
  if (look) pipe.rig.target.set(look[0] + cur.ox, 0, look[1]);
  if (play) {
    const s = play.state();
    placeSun(s.x, s.z);
  }
  if (look) placeSun(look[0] + cur.ox, look[1]);

  const paused = params.get('pause') === '1';
  /** 换一样东西画（游戏层"专门的一幕"开着时：世界照走、不画，这一帧画那一幕）；返回 false = 照常画世界 */
  let drawOverFn: ((dt: number) => boolean) | null = null;
  let last = performance.now();
  let acc = 0;
  let lerp: ViewLerp | null = null;
  function frame(now: number) {
    if (hooks.active && !hooks.active()) {
      last = now;
      requestAnimationFrame(frame);
      return;
    }
    const real = Math.min(0.1, (now - last) / 1000);
    acc += snapDelta(real);
    last = now;
    if (play && !lerp) lerp = new ViewLerp(play.director, pipe.rig, scene);
    if (!paused) {
      while (acc >= DT) {
        lerp?.mark();
        step(DT);
        acc -= DT;
      }
      lerp?.begin(acc / DT);
    }
    stepCam(real);
    // 室内图：镜头范围跟着镜头的高度挪（viewOf），每帧对一下
    if (play && innerOf(cur)) play.setView(viewOf(cur));
    day.frame();
    if (!drawOverFn?.(real)) pipe.render(scene);
    placeLabels();
    play?.hud.frame();
    cast?.frame();
    hud?.frame();
    placeWays();
    hooks.frame?.(real);
    lerp?.end();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  Object.assign(window, {
    __vista: {
      scene,
      pipe,
      play,
      built,
      go,
      step,
      cur: () => cur.def.id,
      crowd,
      life,
      clock: gameClock,
      state: () => (play ? { ...play.state(), map: cur.def.id, lx: play.state().x - cur.ox } : null),
    },
  });

  return {
    scene,
    pipe,
    play,
    director,
    day,
    cast,
    life,
    get hud() {
      return hud;
    },
    step,
    /** 现在在哪张图 */
    cur: () => cur.def.id,
    /** 不带转场直接换到某张图的某个入口（外面的转场黑屏那一刻调） */
    enter(id: string, entry: string) {
      swapTo(id, entry);
      crowdLabel();
    },
    announce,
    /** 总监的头在屏幕上哪（转场的圆心） */
    headOnScreen: () => screenOf(head.copy(director.position).setY(director.position.y + 1)),
    /** 镜头远近：一屏短边多少米（null = 撤掉 reason 这份；几个同时要取最大的） */
    camera,
    /** 现在一屏短边多少米（过渡中是中间值） */
    cameraMeters: () => camM,
    // ── 游戏层（clubgame/host-vista.ts）用 ──
    /** 九张图 + 餐车院子 + 会所三层（建好的，含站位、摆件） */
    built,
    /** 现在台上的这张图 */
    curMap: () => cur,
    /** 材质 / 资产的工具（ctxFor、makeAsset、mats） */
    kit,
    scheme,
    /**
     * 画面换成别的（游戏层"专门的一幕"，clubsite/stage）：给了 fn 以后每帧先问它，返回 true = 它画了（同一块画布、同一个渲染器），
     * 世界这一帧不画（模拟照走）；null = 撤掉
     */
    drawOver(fn: ((dt: number) => boolean) | null) {
      drawOverFn = fn;
    },
    /** 换图时回调（转场黑幕里、新图已经摆好）；返回取消函数 */
    onMap(fn: (id: string) => void) {
      mapFns.add(fn);
      return () => mapFns.delete(fn);
    },
  };
}
