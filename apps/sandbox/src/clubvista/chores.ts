// 分图里总监的活（第三轮 · 人和活，第 2 轮）。按图的数据驱动：读 MapDef.spots 的 id（world 代理填的站位）和摆件，不认图的 id——
// 别的图上只要有同名的站位 / 摆件就自动有这件活：
//   spot 'net-post-*'       拉网：比赛场（有裁判椅）赛前 50 分钟里每场一次；别的场隔 3 个钟头一次。按住动作键摇 2.4 秒
//   spot 'baseline-sweep'   拖场：比赛场两场之间（上一场打完、下一场没开始）扫一遍底线后的沙。按住扫 4 秒
//   spot 'water*'           换水：饮水桶隔 2 个钟头空一次。按住倒 2 秒
//   spot 'pool-towels'      补毛巾：隔 2.5 个钟头一次。点一下
//   spot 'taco-help'        高峰帮忙出餐（餐车院子）：午饭 11:30–13:30、晚饭 17:30–19:00 各一次，塔可车篷上竖起排队牌 → 从后门上车，按住出餐 5 秒
//   spot 'bins' + 'trash-drop'   倒垃圾：回收站隔 2.5 个钟头满一次 → 按住换袋子 2 秒，袋子到手 → 拎到墙脚的垃圾袋堆"扔垃圾"
//   spot 'tray-*' + 'tray-return' 收托盘：桌上隔一阵剩一只脏托盘 → 点一下收起来（手里一摞）→ 回收台"放回托盘"，一只 $1
//   spot 'restock-*' + 'supply'   补货：餐车隔近 3 个钟头快卖空（窗台上的货少了）→ 补货堆"装货"推上手推车 → 推到那辆车背后"补货"
//   摆件 'ball-machine'      练习场：学员打出去的球一簇簇落在场上（隔 35 分钟一簇，最多 3 簇）→ 点一簇捡起来；手里有球 → 发球机那儿"补球"
// 有活的时候，那个地方头上一个心情泡（网松了 / 场地有沙 / 水桶空了……：clubsite/hud 的图标按字挑），一眼看得出哪儿要干活。
// 干完：上方一行字 + 金币、原地冒"+$n"；钱记进演员表（clubsite/cast 的 earn）。sandbox 演出，不假装有完整的经济。
// 时间只看游戏时钟（换图回来、时钟跳了照样对）；随机只用种子哈希（球落在哪）。
import * as THREE from 'three';
import { build as buildBalls } from '../clubsite/assets/tennis-ball';
import { CAST, matchWindows } from '../clubsite/cast';
import { hashOf, mulberry32 } from '../clubsite/cast/rng';
import type { Play } from '../clubsite/play';
import type { BuiltMap, Kit } from './build';
import { type LifeTextKey, lt } from './life-text';
import type { Prop, Spot } from './mapdef';
import { CAST_SCENE } from './text';

export interface ChoreCtx {
  built: readonly BuiltMap[];
  kit: Kit;
  play: Play;
  director: THREE.Object3D;
  cur(): BuiltMap;
  clock(): { day: number; minute: number };
  /** 干完一件活：钱、上方一行字、原地冒数 */
  reward(text: LifeTextKey, money: number, at: THREE.Vector3, minutes?: number): void;
  /** 叫这张图上一个闲着的人过来，在 (x, z) 朝 yaw 摆 pose 待 sec 秒（补完发球机：有人来对着练）；没人闲着 = false */
  callOver?(
    b: BuiltMap,
    x: number,
    z: number,
    yaw: number,
    sec: number,
    pose: { pose: string; prop?: string | null },
  ): boolean;
}

interface Due {
  /** 这件活现在能不能干（返回这一轮的键；同一个键干过就不再出） */
  key(day: number, minute: number): string | null;
}

/** 隔 every 分钟出一次（从 7 点起；错过的不攒） */
const every =
  (mins: number, from = 7 * 60): Due['key'] =>
  (day, m) =>
    m < from || m >= 21 * 60 ? null : `${day}:${Math.floor((m - from) / mins)}`;

/** 隔 every 分钟出一次，但只挂 on 分钟（没人管就过去了，不攒）：餐车院子的活一次只亮一两件 */
const windowed =
  (mins: number, on: number, from = 7 * 60): Due['key'] =>
  (day, m) =>
    m < from || m >= 21 * 60 || (m - from) % mins >= on ? null : `${day}:${Math.floor((m - from) / mins)}`;

export function mountChores(o: ChoreCtx): { step(dt: number): void; debug(): unknown } {
  const { play } = o;
  const doneKeys = new Set<string>();
  const steppers: ((dt: number) => void)[] = [];
  const count: Record<string, number> = {};
  const isMatchCourt = (b: BuiltMap) =>
    b.def.props.some((p) => p.a === 'umpire-chair') && CAST_SCENE[b.def.id] === 'clubstadium';

  /** 一件站位上的活：心情泡 + 互动点（按住 hold 秒，或者点一下） */
  function spotChore(
    b: BuiltMap,
    sp: Spot,
    c: {
      id: string;
      due: Due['key'];
      ask: LifeTextKey;
      label: LifeTextKey;
      done: LifeTextKey;
      money: number;
      /** 花几分钟（游戏时间） */
      minutes: number;
      pose: string;
      hold?: number;
      prop?: string;
      /** 画面上看得出活和进度（网松着 → 越摇越紧，沙子越扫越少）：每步调，due = 有这件活，k = 干到几成（0..1） */
      show?(due: boolean, k: number): void;
    },
  ) {
    const at = new THREE.Vector3(sp.at[0] + b.ox, b.groundAt(sp.at[0], sp.at[1]) + 0.9, sp.at[1]);
    const bubbleAt = at.clone().setY(at.y + 0.4);
    const key = () => {
      const t = o.clock();
      const k = c.due(t.day, t.minute);
      return k && !doneKeys.has(`${c.id}|${k}`) ? k : null;
    };
    let progress = 0;
    const finish = () => {
      const k = key();
      if (!k) return;
      doneKeys.add(`${c.id}|${k}`);
      count[c.id] = (count[c.id] ?? 0) + 1;
      play.bubble(`chore:${c.id}`, null);
      o.reward(c.done, c.money, at, c.minutes);
    };
    const setTool = (on: boolean) => {
      if (c.prop && !play.held()) o.director.userData.setProp?.(on ? c.prop : null);
    };
    play.add({
      id: `chore:${c.id}`,
      at: () => at,
      radius: 1.8,
      stand: () => [sp.at[0] + b.ox, sp.at[1]],
      label: () => (o.cur() === b && key() ? lt(c.label) : ''),
      canUse: () => o.cur() === b && !!key() && !play.held(),
      pose: c.pose,
      holdSpeed: 0,
      autoUse: !c.hold,
      ...(c.hold
        ? {
            onHold: (dt: number) => {
              setTool(true);
              progress += dt;
              if (progress >= (c.hold as number)) {
                progress = 0;
                setTool(false);
                finish();
                return false;
              }
              return true;
            },
            onRelease: () => {
              setTool(false);
            },
          }
        : {
            onUse: (pl: Play) => pl.busy({ name: c.id, dur: 0.9, pose: c.pose, face: [at.x, at.z], mid: finish }),
          }),
    });
    let shown = false;
    let lastKey: string | null = null;
    steppers.push(() => {
      const k0 = key();
      // 新的一轮：进度清零（上一轮干到一半没干完的不带过来）
      if (k0 !== lastKey) progress = 0;
      lastKey = k0;
      if (o.cur() === b) c.show?.(!!k0, c.hold ? Math.min(1, progress / c.hold) : 0);
      const on = o.cur() === b && !!k0;
      if (on && !shown) play.bubble(`chore:${c.id}`, bubbleAt, lt(c.ask), 0);
      if (!on && shown) play.bubble(`chore:${c.id}`, null);
      shown = on;
    });
  }

  /** 网：离站位最近的那张网（摆件 'net'）。有活 = 松着垂下来，摇的时候一点点绷紧（clubsite/assets/nets 的 setTension / setCrank） */
  function netShow(b: BuiltMap, sp: Spot): ((due: boolean, k: number) => void) | undefined {
    let best: THREE.Object3D | null = null;
    let bd = 12;
    for (const pl of b.placed) {
      if (pl.prop.a !== 'net') continue;
      const d = Math.hypot(pl.prop.x - sp.at[0], pl.prop.z - sp.at[1]);
      if (d < bd) {
        bd = d;
        best = pl.obj;
      }
    }
    type NetUd = { setTension?(t: number): void; setCrank?(r: number): void };
    const found: NetUd[] = [];
    (best as THREE.Object3D | null)?.traverse((x) => {
      if (x.userData.setTension) found.push(x.userData as NetUd);
    });
    const n = found[0];
    if (!n) return undefined;
    let last = -1;
    return (due, k) => {
      const t = due ? 0.25 + 0.75 * k : 1;
      if (Math.abs(t - last) < 0.01) return;
      last = t;
      n.setTension?.(t);
      n.setCrank?.(k * 9);
    };
  }
  /** 扫场：站位前面一摊沙（场地上一块沙色的圆），越扫越小；没活的时候没有 */
  function sandShow(b: BuiltMap, sp: Spot): (due: boolean, k: number) => void {
    const g = new THREE.Group();
    g.name = 'chore-sand';
    const mat = o.kit.ctxFor(0).mat('floor');
    const yaw = sp.yaw ?? 0;
    // 站位朝向前方 1.6 米、沿着底线摊开的三块
    const cx = sp.at[0] + Math.sin(yaw) * 1.6;
    const cz = sp.at[1] + Math.cos(yaw) * 1.6;
    for (const [dx, dz, r] of [
      [0, 0, 1.1],
      [1.3, 0.2, 0.75],
      [-1.2, -0.15, 0.6],
    ]) {
      const m = new THREE.Mesh(new THREE.CircleGeometry(r, 10), mat);
      m.rotation.x = -Math.PI / 2;
      m.position.set(dx, 0, dz);
      m.receiveShadow = true;
      g.add(m);
    }
    g.position.set(cx, b.groundAt(cx, cz) + 0.03, cz);
    g.visible = false;
    b.root.add(g);
    return (due, k) => {
      g.visible = due;
      g.scale.setScalar(Math.max(0.05, 1 - k * 0.95));
    };
  }

  for (const b of o.built) {
    const id = b.def.id;
    // 摆着的饮水桶（water-station）也算一个换水的站位（附近 2 米没有 world 填的 'water' 站位时）：站在桶前 0.9 米
    const spots: Spot[] = [...(b.def.spots ?? [])];
    b.def.props.forEach((pr, i) => {
      if (pr.a !== 'water-station') return;
      if (spots.some((sp) => sp.id.startsWith('water') && Math.hypot(sp.at[0] - pr.x, sp.at[1] - pr.z) < 2)) return;
      const r = pr.r ?? 0;
      spots.push({
        id: `water-st${i}`,
        kind: 'work',
        at: [pr.x + Math.sin(r) * 0.9, pr.z + Math.cos(r) * 0.9],
        yaw: r + Math.PI,
      });
    });
    /** 这张图的活错开一点（不然每张图都在整点一起来） */
    const lag = hashOf(CAST.seed, 'lag', id) % 50;
    const match = isMatchCourt(b);
    for (const sp of spots) {
      const cid = `${id}:${sp.id}`;
      if (sp.id.startsWith('net-post'))
        spotChore(b, sp, {
          id: cid,
          due: match
            ? (day, m) => {
                const w = matchWindows(CAST.seed, day).findIndex((x) => m >= x[0] - 50 && m < x[0]);
                return w >= 0 ? `${day}:${w}` : null;
              }
            : every(180, 7 * 60 + lag),
          ask: 'netAsk',
          label: 'netLabel',
          show: netShow(b, sp),
          done: 'netDone',
          money: 3,
          minutes: 6,
          pose: 'crank',
          hold: 2.4,
        });
      else if (sp.id === 'baseline-sweep' && match)
        spotChore(b, sp, {
          id: cid,
          due: (day, m) => {
            const ws = matchWindows(CAST.seed, day);
            for (let i = 0; i < ws.length; i++) {
              const next = ws[i + 1]?.[0] ?? 21 * 60;
              if (m >= ws[i][1] && m < next - 5) return `${day}:${i}`;
            }
            return null;
          },
          ask: 'sweepAsk',
          label: 'sweepLabel',
          show: sandShow(b, sp),
          done: 'sweepDone',
          money: 4,
          minutes: 12,
          pose: 'sweep',
          hold: 4,
          prop: 'broom',
        });
      else if (sp.id === 'water' || sp.id.startsWith('water-'))
        spotChore(b, sp, {
          id: cid,
          due: every(120, 8 * 60 + lag),
          ask: 'waterAsk',
          label: 'waterLabel',
          done: 'waterDone',
          money: 2,
          minutes: 5,
          pose: 'pour',
          hold: 2,
        });
      else if (sp.id.startsWith('hopper'))
        spotChore(b, sp, {
          id: cid,
          due: every(140, 8 * 60 + 20 + lag),
          ask: 'hopperAsk',
          label: 'hopperLabel',
          done: 'hopperDone',
          money: 2,
          minutes: 4,
          pose: 'pickup',
        });
      else if (sp.id === 'taco-help') {
        // 高峰：午饭 11:30–13:30、晚饭 17:30–19:00 各一次；车篷上竖起排队牌（setRush）
        const taco = nearestPlaced(b, sp.at, (x) => !!x.userData.setRush, 4);
        spotChore(b, sp, {
          id: cid,
          due: (day, m) =>
            m >= 11 * 60 + 30 && m < 13 * 60 + 30
              ? `${day}:lunch`
              : m >= 17 * 60 + 30 && m < 19 * 60
                ? `${day}:dinner`
                : null,
          ask: 'tacoAsk',
          label: 'tacoLabel',
          show: taco ? (on) => taco.userData.setRush?.(on) : undefined,
          done: 'tacoDone',
          money: 6,
          minutes: 15,
          pose: 'feed',
          hold: 5,
        });
      } else if (sp.id === 'pool-towels')
        spotChore(b, sp, {
          id: cid,
          due: every(150, 9 * 60 + lag),
          ask: 'towelAsk',
          label: 'towelLabel',
          done: 'towelDone',
          money: 2,
          minutes: 4,
          pose: 'pickup',
        });
      else houseChore(b, sp, cid, lag);
    }

    // ── 餐车院子：倒垃圾、收托盘、补货 ──
    if (spots.some((sp) => sp.id === 'bins' || sp.id === 'tray-return' || sp.id === 'supply'))
      foodChores(b, spots, lag);

    // ── 练习场：捡球、补发球机、补球筐 ──
    const machine = b.def.props.find((p) => p.a === 'ball-machine');
    if (machine) practiceChores(b, machine, spots);
  }

  /** 站位附近摆着的某几种资产（画面信号：脏杯子、货箱、钱袋、收着的伞……） */
  function nearProps(b: BuiltMap, at: readonly [number, number], ids: readonly string[], r: number) {
    return b.placed.filter((pl) => ids.includes(pl.prop.a) && Math.hypot(pl.prop.x - at[0], pl.prop.z - at[1]) < r);
  }
  /** 有活 = 信号露着；干完 = 收起来 */
  function signShow(objs: readonly THREE.Object3D[]) {
    return (due: boolean): void => {
      for (const x of objs) x.visible = due;
    };
  }
  /**
   * 有活 = 摆着的"坏的 / 收着的"那件；干完 = 换成好的那件（同一个位置新建一件，平时藏着）：
   * 收着的伞 → 撑开的伞，亮红灯的跑步机 → 好的跑步机。
   */
  function swapShow(b: BuiltMap, pl: BuiltMap['placed'][number], good: string, keepGood: () => boolean) {
    const g = o.kit.makeAsset(good, pl.prop.v ?? 0).obj;
    g.position.copy(pl.obj.position);
    g.rotation.copy(pl.obj.rotation);
    g.scale.copy(pl.obj.scale);
    g.visible = false;
    (pl.obj.parent ?? b.root).add(g);
    return (due: boolean) => {
      pl.obj.visible = due || !keepGood();
      g.visible = !due && keepGood();
    };
  }

  /**
   * 会所三层的活（第五轮，按站位的 id 认）：
   *   'cargo-boxes'  1F 货梯厅：送来的货箱堆着 → 按住搬上货架（补货）
   *   'till' / 'kiosk-till'  1F 专卖店、便利店：收银台前有人等 → 站到台后收钱
   *   'cups-*'       2F 茶几、高脚桌上的空杯 → 收
   *   'safe'         2F：各收银台的钱袋堆在总监桌上 → 拎进保险柜（按住开柜）
   *   'umbrella'     2F 露台：热天（11～16 点）伞收着 → 按住撑开
   *   'towels-gym'   B1 毛巾台：脏毛巾筐冒尖 → 按住抱去洗衣房
   *   'rack-*'       B1 自由重量：杠铃片 / 哑铃散了 → 按住摆回去
   *   'treadmill-fix'  B1 有氧区：一台跑步机亮红灯（每天一次）→ 按住修
   * 每件活花游戏分钟（reward 把钟往前拨）。
   */
  function houseChore(b: BuiltMap, sp: Spot, cid: string, lag: number) {
    const id = sp.id;
    if (id === 'cargo-boxes') {
      spotChore(b, sp, {
        id: cid,
        due: every(150, 8 * 60 + lag),
        ask: 'boxesAsk',
        label: 'boxesLabel',
        done: 'boxesDone',
        money: 3,
        minutes: 10,
        pose: 'pickup',
        hold: 2.6,
        show: signShow(nearProps(b, sp.at, ['house:shop-box-stack'], 2.5).map((pl) => pl.obj)),
      });
    } else if (id === 'till' || id === 'kiosk-till') {
      spotChore(b, sp, {
        id: cid,
        due: every(id === 'till' ? 95 : 70, 9 * 60 + lag),
        ask: 'tillAsk',
        label: 'tillLabel',
        done: 'tillDone',
        money: id === 'till' ? 6 : 3,
        minutes: 5,
        pose: 'idle',
      });
    } else if (id.startsWith('cups-')) {
      spotChore(b, sp, {
        id: cid,
        due: every(110, 9 * 60 + 30 + lag),
        ask: 'cupAsk',
        label: 'cupTake',
        done: 'cupDone',
        money: 2,
        minutes: 2,
        pose: 'pickup',
        show: signShow(nearProps(b, sp.at, ['house:up-empty-cups'], 1.6).map((pl) => pl.obj)),
      });
    } else if (id === 'safe') {
      spotChore(b, sp, {
        id: cid,
        due: every(240, 11 * 60 + lag),
        ask: 'safeAsk',
        label: 'safeLabel',
        done: 'safeDone',
        money: 12,
        minutes: 4,
        pose: 'pickup',
        hold: 1.6,
        show: signShow(nearProps(b, sp.at, ['house:up-money-bags'], 4).map((pl) => pl.obj)),
      });
    } else if (id === 'umbrella') {
      const closed = nearProps(b, sp.at, ['house:up-umbrella-closed'], 1.6)[0];
      const hot = () => {
        const m = o.clock().minute;
        return m >= 11 * 60 && m < 16 * 60;
      };
      spotChore(b, sp, {
        id: cid,
        due: (day, m) => (m >= 11 * 60 && m < 16 * 60 ? `${day}` : null),
        ask: 'umbrellaAsk',
        label: 'umbrellaLabel',
        done: 'umbrellaDone',
        money: 2,
        minutes: 3,
        pose: 'crank',
        hold: 2,
        show: closed ? swapShow(b, closed, 'house:up-umbrella', hot) : undefined,
      });
    } else if (id === 'towels-gym') {
      spotChore(b, sp, {
        id: cid,
        due: every(120, 8 * 60 + 40 + lag),
        ask: 'gymTowelAsk',
        label: 'gymTowelLabel',
        done: 'gymTowelDone',
        money: 2,
        minutes: 6,
        pose: 'pickup',
        hold: 2,
      });
    } else if (id.startsWith('rack-')) {
      spotChore(b, sp, {
        id: cid,
        due: every(150, 9 * 60 + 10 + lag + (id === 'rack-plates' ? 0 : 35)),
        ask: 'rackAsk',
        label: 'rackLabel',
        done: 'rackDone',
        money: 2,
        minutes: 4,
        pose: 'pickup',
        hold: 2,
      });
    } else if (id === 'treadmill-fix') {
      const bad = nearProps(b, sp.at, ['house:gym-treadmill-fault'], 2)[0];
      spotChore(b, sp, {
        id: cid,
        due: (day, m) => (m >= 10 * 60 && m < 21 * 60 ? `${day}` : null),
        ask: 'treadmillAsk',
        label: 'treadmillLabel',
        done: 'treadmillDone',
        money: 5,
        minutes: 15,
        pose: 'crank',
        hold: 3,
        show: bad ? swapShow(b, bad, 'house:gym-treadmill', () => true) : undefined,
      });
    }
  }

  /**
   * 练习场的活（有发球机的图）：
   *   捡球：地上的一撮撮球（world 摆的 'practice:balls'；没有就在场地 courts[0] 上自己撒三簇）隔 35 分钟一撮回来 → 点一撮捡起来
   *   补发球机：手里有球 → 发球机那儿（站位 '*machine*'，没有就是发球机前面）点一下 → 有人拿拍子过来站到接球的地方（站位 '*hitter*'，
   *            没有就是发球机正前方 7 米），发球机隔 1.4 秒发一个球，他挥拍打回去，打 40 秒
   */
  function practiceChores(b: BuiltMap, machine: Prop, spots: readonly Spot[]) {
    const id = b.def.id;
    const ballCtx = o.kit.ctxFor(1) as unknown as Parameters<typeof buildBalls>[0];
    const mr = machine.r ?? 0;
    const hitSpot = spots.find((sp) => sp.id.includes('hitter'));
    const hit: [number, number] = hitSpot
      ? [hitSpot.at[0] + 1.3, hitSpot.at[1] - 0.6]
      : [machine.x + Math.sin(mr) * 7, machine.z + Math.cos(mr) * 7];
    const mSpot = spots.find((sp) => sp.id.includes('machine'));
    const mAt = new THREE.Vector3(machine.x + b.ox, b.groundAt(machine.x, machine.z) + 0.9, machine.z);
    const mStand: [number, number] | null = mSpot ? [mSpot.at[0] + b.ox, mSpot.at[1]] : null;

    // 一撮撮球：world 摆好的优先
    type Pile = { obj: THREE.Object3D; at: THREE.Vector3 };
    const piles: Pile[] = b.placed
      .filter((pl) => pl.prop.a === 'practice:balls')
      .map((pl) => ({
        obj: pl.obj,
        at: new THREE.Vector3(pl.prop.x + b.ox, b.groundAt(pl.prop.x, pl.prop.z) + 0.2, pl.prop.z),
      }));
    const court = b.def.courts[0];
    if (!piles.length && court) {
      const far = Math.abs(machine.z - court.z0) < Math.abs(machine.z - court.z1) ? court.z1 : court.z0;
      const mid = (court.z0 + court.z1) / 2;
      [0.25, 0.5, 0.75].forEach((k, i) => {
        const z = mid + (far - mid) * k;
        const x = court.x0 + (court.x1 - court.x0) * [0.3, 0.62, 0.45][i];
        const ball = buildBalls(ballCtx);
        const r = mulberry32(hashOf(CAST.seed, 'balls', id, i));
        // 一簇挤在一起（手机上要读成"一堆球"）：球放大 1.8 倍
        ball.userData.setBalls?.(
          Array.from({ length: 7 + Math.floor(r() * 4) }, () => [(r() - 0.5) * 0.55, (r() - 0.5) * 0.45]),
        );
        ball.scale.setScalar(1.8);
        ball.position.set(x, b.groundAt(x, z), z);
        b.root.add(ball);
        piles.push({ obj: ball, at: new THREE.Vector3(x + b.ox, ball.position.y + 0.2, z) });
      });
    }
    /** 第 i 撮这一轮该不该在地上（隔 35 分钟一轮，几撮错开；捡过的这一轮不再出） */
    const pileKey = (i: number) => {
      const t = o.clock();
      if (t.minute < 7 * 60 + 30 || t.minute >= 21 * 60) return null;
      const slot = Math.floor((t.minute - 7 * 60) / 35);
      const n = Math.max(1, piles.length);
      return slot >= i % n ? `${t.day}:${Math.floor((slot - (i % n)) / n)}` : null;
    };
    let carried = 0;
    piles.forEach((p, i) => {
      play.add({
        id: `balls:${id}:${i}`,
        at: () => p.at,
        radius: 1.6,
        label: () => (o.cur() === b && p.obj.visible ? lt('ballsLabel') : ''),
        canUse: () => o.cur() === b && p.obj.visible,
        autoUse: true,
        onUse: (pl) =>
          pl.busy({
            name: 'balls',
            dur: 0.8,
            pose: 'pickup',
            face: [p.at.x, p.at.z],
            mid: () => {
              const k = pileKey(i);
              if (k) doneKeys.add(`balls:${id}:${i}|${k}`);
              p.obj.visible = false;
              carried++;
              count.balls = (count.balls ?? 0) + 1;
              o.reward('ballsDone', 1, p.at, 3);
            },
          }),
      });
    });

    // 发球机发的那个球（地图坐标；一次只飞一个）
    const flying = buildBalls(ballCtx);
    flying.userData.setBalls?.([[0, 0.1, 0]]);
    flying.scale.setScalar(1.5);
    flying.visible = false;
    b.root.add(flying);
    let rally = 0;
    let rallyT = 0;
    const mx = machine.x;
    const mz = machine.z;
    const mh = b.groundAt(mx, mz);
    const hh = b.groundAt(hit[0], hit[1]);
    play.add({
      id: `machine:${id}`,
      at: () => mAt,
      radius: 2,
      ...(mStand ? { stand: () => mStand } : {}),
      label: () => (o.cur() === b && carried > 0 ? lt('machineLabel') : ''),
      canUse: () => o.cur() === b && carried > 0,
      autoUse: true,
      onUse: (pl) =>
        pl.busy({
          name: 'machine',
          dur: 1.1,
          pose: 'pour',
          face: [mAt.x, mAt.z],
          mid: () => {
            const n = carried;
            carried = 0;
            count.machine = (count.machine ?? 0) + 1;
            o.reward('machineDone', 2 + n, mAt, 5);
            // 补完球：有人拿着拍子过来站到接球的地方，对着发球机打
            if (
              o.callOver?.(b, hit[0], hit[1], Math.atan2(mx - hit[0], mz - hit[1]), 40, {
                pose: 'ready',
                prop: 'racket',
              })
            )
              count.practice = (count.practice ?? 0) + 1;
            rally = 46;
            rallyT = 0;
          },
        }),
    });
    /** 接球的人：站在接球点 1.5 米以内拿着拍子的 */
    function hitter(): THREE.Object3D | null {
      let best: THREE.Object3D | null = null;
      let bd = 1.5;
      for (const c of b.root.children) {
        const u = c.userData;
        if (!c.visible || !u.pose || u.prop?.() !== 'racket') continue;
        const d = Math.hypot(c.position.x - hit[0], c.position.z - hit[1]);
        if (d < bd) {
          bd = d;
          best = c;
        }
      }
      return best;
    }
    const FEED = 1.4;
    const OUT = 0.85;
    let ask = false;
    steppers.push((dt) => {
      if (o.cur() !== b) {
        // 换到别的图：这张图的记号收起来（图都叠在同一块坐标上）
        if (ask) play.bubble(`machine:${id}`, null);
        ask = false;
        return;
      }
      piles.forEach((p, i) => {
        const k = pileKey(i);
        p.obj.visible = !!k && !doneKeys.has(`balls:${id}:${i}|${k}`);
      });
      const want = carried > 0;
      if (want !== ask) play.bubble(`machine:${id}`, want ? mAt.clone().setY(mAt.y + 0.5) : null, lt('machineAsk'), 0);
      ask = want;
      // 对打：人到了才发球；球飞 OUT 秒到他面前，他挥拍，球再飞回去落在发球机那头
      if (rally <= 0) {
        flying.visible = false;
        return;
      }
      rally -= dt;
      const h = hitter();
      if (!h) {
        flying.visible = false;
        return;
      }
      rallyT += dt;
      const t = rallyT % FEED;
      const set = flying.userData.setBall as ((i: number, x: number, y: number, z: number) => void) | undefined;
      flying.visible = true;
      if (t < OUT) {
        const k = t / OUT;
        set?.(
          0,
          mx + (hit[0] - mx) * k,
          mh + 0.9 + (hh + 1 - mh - 0.9) * k + Math.sin(Math.PI * k) * 1.4,
          mz + (hit[1] - mz) * k,
        );
      } else {
        const k = Math.min(1, (t - OUT) / (FEED - OUT));
        // 打回去：朝发球机那头飞一段，越飞越低
        set?.(
          0,
          hit[0] + (mx - hit[0]) * k * 0.8,
          hh + 1 + Math.sin(Math.PI * k) * 0.9 - k * 0.9,
          hit[1] + (mz - hit[1]) * k * 0.8,
        );
      }
      // 挥拍：球到之前 0.25 秒起拍，到了以后 0.25 秒收拍
      const sw = (t - (OUT - 0.25)) / 0.5;
      if (sw >= 0 && sw <= 1) h.userData.pose?.('forehand', sw);
      else if (sw > 1 && sw < 1.2) h.userData.pose?.('ready', 0.3);
    });
  }

  /** 离 at 最近、满足 ok 的摆件（max 米以内） */
  function nearestPlaced(
    b: BuiltMap,
    at: readonly [number, number],
    ok: (x: THREE.Object3D) => boolean,
    max: number,
  ): THREE.Object3D | null {
    let best: THREE.Object3D | null = null;
    let bd = max;
    for (const pl of b.placed) {
      if (!ok(pl.obj)) continue;
      const d = Math.hypot(pl.prop.x - at[0], pl.prop.z - at[1]);
      if (d < bd) {
        bd = d;
        best = pl.obj;
      }
    }
    return best;
  }

  /**
   * 餐车院子的活（照旧小景 clubfood 的总监的活，按站位 id 认）：
   *   倒垃圾：'bins'（回收站前）满了 → 按住换袋子 → 袋子到手 → 'trash-drop'（墙脚的垃圾袋堆）扔掉
   *   收托盘：'tray-*'（桌边）桌上剩一只脏托盘 → 点一下收（手里一摞）→ 'tray-return'（回收台）放回去，一只 $1
   *   补货：'restock-*'（车背后）这辆车快卖空 → 'supply'（补货堆）装上手推车 → 推到车背后补货
   * 时间只看游戏时钟；同一轮的键干过就不再出（换图回来照样对）。
   */
  function foodChores(b: BuiltMap, spots: readonly Spot[], lag: number) {
    const id = b.def.id;
    const cur = () => o.cur() === b;
    const find = (k: string) => spots.find((sp) => sp.id === k);
    const vec = (sp: Spot, dy = 0.9) =>
      new THREE.Vector3(sp.at[0] + b.ox, b.groundAt(sp.at[0], sp.at[1]) + dy, sp.at[1]);
    const stand = (sp: Spot) => (): [number, number] => [sp.at[0] + b.ox, sp.at[1]];
    const due = (cid: string, fn: Due['key']) => {
      const t = o.clock();
      const k = fn(t.day, t.minute);
      return k && !doneKeys.has(`${cid}|${k}`) ? k : null;
    };
    const finish = (cid: string, fn: Due['key']) => {
      const k = due(cid, fn);
      if (k) doneKeys.add(`${cid}|${k}`);
      count[cid] = (count[cid] ?? 0) + 1;
    };
    let serial = 0;
    const holding = (pre: string) => {
      const h = play.held();
      return !!h && h.id.startsWith(pre);
    };
    const handEmpty = () => !play.held();

    // ── 倒垃圾 ──
    const bins = find('bins');
    const drop = find('trash-drop');
    if (bins && drop) {
      const cid = `${id}:bins`;
      const when = windowed(150, 70, 8 * 60 + 10 + lag);
      const binObj = nearestPlaced(b, bins.at, (x) => !!x.userData.setFill, 3);
      const binAt = vec(bins);
      const dropAt = vec(drop, 0.6);
      let progress = 0;
      play.add({
        id: `bins:${id}`,
        at: () => binAt,
        radius: 1.8,
        stand: stand(bins),
        label: () => (cur() && due(cid, when) && handEmpty() ? lt('binLabel') : ''),
        canUse: () => cur() && !!due(cid, when) && handEmpty(),
        pose: 'pickup',
        holdSpeed: 0,
        onHold: (dt: number) => {
          progress += dt;
          if (progress < 2) return true;
          progress = 0;
          finish(cid, when);
          const obj = o.kit.makeAsset('food:trash-bag', 0).obj;
          b.root.add(obj);
          const item = play.addItem({ id: `food-bag-${serial++}`, name: lt('bagName'), obj, droppable: false });
          play.give(item);
          return false;
        },
        onRelease: () => {
          progress = 0;
        },
      });
      play.add({
        id: `trash:${id}`,
        at: () => dropAt,
        radius: 2,
        stand: stand(drop),
        noMark: true,
        canUse: () => cur(),
        accepts: (item) => cur() && item.id.startsWith('food-bag-'),
        putLabel: lt('bagPut'),
        onPutDown: (item) => {
          if (play.held() === item) play.take();
          item.remove();
          o.reward('binDone', 3, dropAt, 8);
        },
      });
      let shown = '';
      let lastFill = -1;
      steppers.push(() => {
        const on = cur() && !!due(cid, when);
        // 满了：三只桶的盖子顶起来、露出袋子；倒完回到三四成
        if (cur() && +on !== lastFill) {
          binObj?.userData.setFill?.(on ? [1, 0.96, 1] : [0.35, 0.2, 0.45]);
          lastFill = +on;
        }
        const want = on && handEmpty() ? 'bin' : '';
        if (want === shown) return;
        play.bubble(`chore:bins:${id}`, null);
        if (want) play.bubble(`chore:bins:${id}`, binAt.clone().setY(binAt.y + 0.5), lt('binAsk'), 0);
        shown = want;
      });
    }

    // ── 收托盘 ──
    const ret = find('tray-return');
    const traySpots = spots.filter((sp) => sp.id.startsWith('tray-') && sp.id !== 'tray-return');
    if (ret && traySpots.length) {
      const retAt = vec(ret);
      let carried = 0;
      const tables = traySpots.map((sp, i) => {
        const cid = `${id}:${sp.id}`;
        const when = windowed(120, 35, 8 * 60 + 40 + i * 29 + lag);
        const table = nearestPlaced(b, sp.at, (x) => typeof x.userData.top === 'number', 2.4);
        // 脏托盘：桌面上（桌心往东 0.9 米），没活的时候藏起来
        const tray = o.kit.makeAsset('food:tray', 4).obj;
        tray.visible = false;
        if (table) {
          const p = table.position;
          tray.position.set(p.x + 0.9, p.y + (table.userData.top as number), p.z + 0.1);
          tray.rotation.y = i % 2 ? 0.3 : -0.3;
        } else tray.position.set(sp.at[0], b.groundAt(sp.at[0], sp.at[1]) + 0.76, sp.at[1] - 1);
        b.root.add(tray);
        const at = new THREE.Vector3(tray.position.x + b.ox, tray.position.y + 0.2, tray.position.z);
        play.add({
          id: `tray:${id}:${sp.id}`,
          at: () => at,
          radius: 1.7,
          stand: stand(sp),
          label: () => (cur() && tray.visible && (handEmpty() || holding('food-trays')) ? lt('trayLabel') : ''),
          canUse: () => cur() && tray.visible && (handEmpty() || holding('food-trays')),
          autoUse: true,
          onUse: (pl: Play) =>
            pl.busy({
              name: 'tray',
              dur: 0.8,
              pose: 'pickup',
              face: [at.x, at.z],
              mid: () => {
                finish(cid, when);
                tray.visible = false;
                carried++;
                if (!play.held()) {
                  const obj = o.kit.makeAsset('food:tray', 4).obj;
                  b.root.add(obj);
                  play.give(play.addItem({ id: 'food-trays', name: lt('trayName'), obj, droppable: false }));
                }
              },
            }),
        });
        return { cid, when, tray, at };
      });
      play.add({
        id: `tray-return:${id}`,
        at: () => retAt,
        radius: 2,
        stand: stand(ret),
        noMark: true,
        canUse: () => cur(),
        accepts: (item) => cur() && item.id === 'food-trays',
        putLabel: lt('trayPut'),
        onPutDown: (item) => {
          if (play.held() === item) play.take();
          item.remove();
          const n = Math.max(1, carried);
          carried = 0;
          o.reward('trayDone', n, retAt, 2 * n);
        },
      });
      const shown = new Set<string>();
      steppers.push(() => {
        for (const t of tables) {
          const on = cur() && !!due(t.cid, t.when);
          if (cur()) t.tray.visible = on;
          if (on && !shown.has(t.cid)) {
            play.bubble(`chore:${t.cid}`, t.at.clone().setY(t.at.y + 0.4), lt('trayAsk'), 0);
            shown.add(t.cid);
          } else if (!on && shown.has(t.cid)) {
            play.bubble(`chore:${t.cid}`, null);
            shown.delete(t.cid);
          }
        }
      });
    }

    // ── 补货 ──
    const supply = find('supply');
    const restocks = spots.filter((sp) => sp.id.startsWith('restock-'));
    if (supply && restocks.length) {
      const supAt = vec(supply);
      const cart = nearestPlaced(b, supply.at, (x) => !!x.userData.setLoad, 3);
      const trucks = restocks.map((sp, i) => {
        const cid = `${id}:${sp.id}`;
        const when = windowed(180, 60, 9 * 60 + i * 61 + lag);
        const truck = nearestPlaced(b, sp.at, (x) => !!x.userData.setStock, 3.2);
        const at = vec(sp);
        play.add({
          id: `restock:${id}:${sp.id}`,
          at: () => at,
          radius: 1.8,
          stand: stand(sp),
          noMark: true,
          canUse: () => cur(),
          accepts: (item) => cur() && item.id === 'food-cart' && !!due(cid, when),
          putLabel: lt('stockPut'),
          onPutDown: (item) => {
            if (play.held() === item) play.take();
            item.remove();
            finish(cid, when);
            if (cart) cart.visible = true;
            o.reward('stockDone', 3, at, 6);
          },
        });
        return { cid, when, truck, at };
      });
      const anyDue = () => trucks.some((t) => due(t.cid, t.when));
      play.add({
        id: `supply:${id}`,
        at: () => supAt,
        radius: 1.8,
        stand: stand(supply),
        label: () => (cur() && handEmpty() && anyDue() ? lt('stockTake') : ''),
        canUse: () => cur() && handEmpty() && anyDue(),
        autoUse: true,
        onUse: (pl: Play) =>
          pl.busy({
            name: 'supply',
            dur: 1,
            pose: 'pickup',
            face: [supAt.x, supAt.z],
            mid: () => {
              const obj = o.kit.makeAsset('food:hand-truck', 0).obj;
              obj.userData.setLoad?.(2);
              b.root.add(obj);
              if (cart) cart.visible = false;
              play.give(
                play.addItem({
                  id: 'food-cart',
                  name: lt('stockName'),
                  obj,
                  carryPose: 'push',
                  carrySpeed: 2.2,
                  droppable: false,
                }),
              );
            },
          }),
      });
      const shown = new Set<string>();
      steppers.push(() => {
        for (const t of trucks) {
          const on = cur() && !!due(t.cid, t.when);
          if (cur()) t.truck?.userData.setStock?.(on ? 0.15 : 1);
          if (on && !shown.has(t.cid)) {
            play.bubble(`chore:${t.cid}`, t.at.clone().setY(t.at.y + 1.6), lt('stockAsk'), 0);
            shown.add(t.cid);
          } else if (!on && shown.has(t.cid)) {
            play.bubble(`chore:${t.cid}`, null);
            shown.delete(t.cid);
          }
        }
        // 换到别的图：手推车回原位
        if (!cur() && cart && !cart.visible && !holding('food-cart')) cart.visible = true;
      });
    }
  }

  return {
    step(dt) {
      for (const f of steppers) f(dt);
    },
    debug: () => ({ count: { ...count }, done: [...doneKeys] }),
  };
}
