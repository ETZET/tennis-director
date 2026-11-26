// S3 钥匙在镇上（只在山谷 valley.html 里挂；host.hasTown）：
//   市政厅 1 号窗口（窗口上挂一块证书牌，一进门箭头就指着它）"办证"：挑一张证 → 代价卡（钱、要等几小时、那几小时哪些岗位的高峰会空着、估计少挣多少）
//     → "等着办"（圆形转场、钟往前拨；17 点前办不完的不收）或"明天取"（今天交钱，明天再跑一趟来取）。
//   报社总编、学校的校队教练：第一回见面托你一件小事（黄昏拍张喷泉 / 买桶新球），办好了交给他，隔天再去一趟 = 认识了。
//   日出公园：黄昏那个孩子真的在对墙打球（下雨不来），站定、面向他看一会儿（进度环挂在他头上）。
//   离开俱乐部一趟回来：一张"你不在的时候"卡 —— 哪些岗位的高峰没人顶、少挣多少（准则 5：那几个高峰就是 0，不另外扣）。
// 只调 clubsite/game/s3-keys 的命令；数都在那里算。
import * as THREE from 'three';
import { POST_NAME } from '../../clubsite/game/s1-shift';
import {
  apply,
  awayCost,
  been,
  buyBalls,
  canWait,
  HALL_OPEN,
  has,
  holding,
  KEY_OF,
  KEYS,
  type KeyId,
  meet,
  pendingOf,
  pickup,
  readyToPick,
  settleAway,
  wanted,
} from '../../clubsite/game/s3-keys';
import { OPEN_MIN, type PostId } from '../../clubsite/game/types';
import type { GameHost } from './host';
import { iconBoard, wallKid } from './keys-props';
import type { Ring } from './keys-ring';

const TXT = {
  hall: '办证',
  pick: '取证',
  closed: '市政厅 9–17 点办公',
  allDone: '证都办齐了',
  cash: '钱不够',
  late: '17 点前办不完',
  wait: (h: number) => `等 ${h} 小时`,
  empty: (p: string) => `${p}高峰空着`,
  later: '明天取 = 再跑一趟',
  goWait: '等着办',
  goLater: '明天取',
  no: '算了',
  editor: '和总编聊聊',
  coach: '和教练聊聊',
  photo: '交照片',
  balls: '交新球',
  buy: '买一桶新球',
  notYet: (x: string) => `还没带${x}`,
  kidLate: '他黄昏才来 · 17–20 点',
  kidRain: '下雨天他不来',
  kidWatch: '看他打球',
  awayTitle: '你不在的时候',
  calm: '你不在 · 俱乐部没出事',
  less: (n: number) => `少挣 ${n}`,
  tomorrowPaper: '明天见报，明天再来',
  tomorrowCoach: '明天来看孩子们练',
  comeTomorrow: '明天再来',
};

/** 岗位的图标（"你不在的时候"卡、代价卡） */
export const POST_ICON: Record<PostId, string> = {
  valet: 'key',
  desk: 'talk',
  clay: 'broom',
  pickle: 'wrench',
  plaza: 'drop',
  stadium: 'ball',
  courts: 'ball',
  food: 'box',
};

const V = (p: [number, number] | null | undefined, y = 0) => (p ? new THREE.Vector3(p[0], y, p[1]) : null);
/** 第一版报社店内（默认 ?inv=1）没有说话的点：总编桌前（interiors/paper.ts 的编辑桌 (15.8, 4.8)，店的原点 (3000, 0)） */
const PAPER_V1_EDITOR: [number, number] = [3015.8, 6.4];
/** 俱乐部这一块（含车道、停车场、高尔夫）：出了这里 = 不在俱乐部 */
const inClub = (x: number, z: number) => x > -85 && x < 125 && z > -65 && z < 95;

export function mountTown(host: GameHost, o: { deferStamp(on: boolean): void; ring: Ring }): void {
  if (!host.hasTown) return;
  const g = host.game;
  const { play, kit, hud, day } = host;
  const ctx = host.assetCtx();

  // ── 市政厅：1 号窗口（办赛许可那个窗口，talk1）；窗口上挂一块证书牌 ──
  const hallAt = V(host.anchor('town.cityhall.talk1') ?? host.anchor('town.cityhall.in'), 0);
  if (hallAt) {
    const sign = iconBoard(ctx, ['s3-cert'], 0.06);
    sign.position.set(hallAt.x, 2.7, hallAt.z - 1.4);
    host.scene.add(sign);
    play.add({
      id: 's3:hall',
      at: () => hallAt,
      stand: () => [hallAt.x, hallAt.z + 0.9],
      radius: 2.2,
      priority: 7,
      label: () => (readyToPick(g).length ? TXT.pick : TXT.hall),
      autoUse: false,
      onUse: () => void hallFlow(),
    });
    // 一进市政厅：箭头指着 1 号窗口
    let inHall = false;
    host.onStep(() => {
      const d = Math.hypot(host.director.position.x - hallAt.x, host.director.position.z - hallAt.z);
      const now = d < 14;
      if (now && !inHall && d > 2.5) o.ring.point(hallAt.x, hallAt.z, 's3-cert', 2.4, 30);
      inHall = now;
    });
  }

  async function hallFlow() {
    const m = g.s.clock.minute;
    if (m < HALL_OPEN[0] || m >= HALL_OPEN[1]) {
      hud.pop(TXT.closed, null, 2.4);
      return;
    }
    if (readyToPick(g).length) {
      o.deferStamp(true);
      pickup(g);
      o.deferStamp(false);
      return;
    }
    const pend = pendingOf(g);
    const certs = KEYS.filter((k) => k.kind === 'cert' && !has(g, k.id) && !pend[k.id]);
    if (!certs.length) {
      hud.pop(TXT.allDone, null, 2);
      return;
    }
    let pick = certs[0].id as string;
    if (certs.length > 1) {
      const r = await kit.wheel(
        host.director,
        certs.map((c) => ({ id: c.id, icon: c.icon, label: c.name })),
      );
      if (!r?.length) return;
      pick = r[0];
    }
    const def = KEY_OF[pick];
    const hours = def.hours ?? 0;
    const okWait = canWait(g, pick);
    const lines = awayCost(g, m, m + hours * 60).slice(0, 2);
    const btn = await kit.card({
      icon: def.icon,
      title: def.name,
      rows: [
        { icon: 's3-lock', text: def.lock },
        { icon: 's3-hours', text: okWait ? TXT.wait(hours) : TXT.late },
        ...(okWait
          ? lines.map((l) => ({ icon: POST_ICON[l.post], text: TXT.empty(POST_NAME[l.post]), value: TXT.less(l.loss) }))
          : []),
        { icon: 's3-cert', text: TXT.later },
      ],
      buttons: [
        { id: 'no', label: TXT.no },
        {
          id: 'later',
          label: TXT.goLater,
          icon: 's3-cert',
          gives: [
            { icon: 'coin', value: -(def.fee ?? 0) },
            { icon: 'risk', value: '再跑一趟' },
          ],
        },
        ...(okWait
          ? [
              {
                id: 'wait',
                label: TXT.goWait,
                primary: true,
                icon: 's3-hours',
                gives: [
                  { icon: 'coin', value: -(def.fee ?? 0) },
                  { icon: 'clock', value: `${hours}小时` },
                  { icon: 'director', value: '不在' },
                ],
              },
            ]
          : []),
      ],
    });
    if (btn !== 'wait' && btn !== 'later') return;
    o.deferStamp(true);
    const r = apply(g, pick, btn);
    if (!r.ok) {
      o.deferStamp(false);
      hud.pop(r.reason === 'cash' ? TXT.cash : r.reason === 'late' ? TXT.late : TXT.closed, null, 2.2);
      return;
    }
    if (r.mode === 'wait') {
      // 花掉的时间：圆形转场，日钟往前拨（这几小时俱乐部没人管：回去时"你不在的时候"卡算）
      await hud.iris.run(() => {
        day.total += r.hours;
      });
    } else {
      kit.float(host.director, `${TXT.goLater}`, 'plain', 's3-cert');
    }
    o.deferStamp(false);
  }

  // ── 报社总编、学校教练：见面托事 → 办好 → 交差 ──
  const meetAt = (key: 'editor' | 'coach', at: THREE.Vector3 | null, radius: number) => {
    if (!at) return;
    const def = KEY_OF[key];
    const task = def.task;
    if (!task) return;
    const itemName = task.item === 'photo' ? '照片' : '新球';
    play.add({
      id: `s3:meet:${key}`,
      at: () => at,
      radius,
      priority: 7,
      label: () =>
        has(g, key)
          ? ''
          : holding(g, task.item)
            ? task.item === 'photo'
              ? TXT.photo
              : TXT.balls
            : key === 'editor'
              ? TXT.editor
              : TXT.coach,
      autoUse: false,
      onUse: () => {
        const r = meet(g, key);
        if (r.stage === 'asked')
          void kit.card({
            icon: 's3-who',
            title: task.who,
            rows: [{ icon: task.item === 'photo' ? 's3-camera' : 'ball', text: task.ask }],
            sec: 4.5,
          });
        else if (r.stage === 'waiting') hud.pop(TXT.notYet(itemName), task.item === 'photo' ? null : 'ball', 2.2);
        else if (r.stage === 'handed')
          void kit.card({
            icon: 's3-who',
            title: task.who,
            rows: [{ icon: 's3-hours', text: task.item === 'photo' ? TXT.tomorrowPaper : TXT.tomorrowCoach }],
            sec: 4,
          });
        else if (r.stage === 'tomorrow') hud.pop(TXT.comeTomorrow, null, 2.2);
      },
    });
  };
  const editorAt = host.anchor('town.paper.talk0') ?? (host.anchor('town.paper.in') ? PAPER_V1_EDITOR : null);
  meetAt('editor', V(editorAt), 2.0);
  // 教练：同一个人身上 valley 的 POI 也有"聊聊"（半径 4）；这里半径 4.3、优先级高，站在他跟前按到的就是这个
  meetAt('coach', V(host.anchor('town.school_coach')), 4.3);

  // ── 体育用品店：买一桶新球（教练托的） ──
  const shopAt = V(host.anchor('town.sports.talk0') ?? host.anchor('town.sports.in'));
  if (shopAt) {
    play.add({
      id: 's3:balls',
      at: () => shopAt,
      radius: 3,
      priority: 7,
      label: () => (wanted(g, 'balls') ? TXT.buy : ''),
      autoUse: false,
      onUse: () => {
        const r = buyBalls(g);
        if (!r.ok) hud.pop(r.reason === 'cash' ? TXT.cash : '', null, 2);
        else kit.float(host.director, '-60', 'loss', 'ball');
      },
    });
  }

  // ── 公园对墙的孩子：黄昏真的在那儿打球；站在旁边看一会儿 ──
  const kidPoi = host.anchor('town.kid');
  if (kidPoi) {
    // 孩子站在旗子点的西南 (−1.8, +2.5)，墙在北边 7.6 米（valley 的 PK_W：kidX 823.8 / kidZ −419，墙 z −427）
    const kx = kidPoi[0] - 1.8;
    const kz = kidPoi[1] + 2.5;
    const kid = wallKid(ctx);
    kid.root.position.set(kx, 0, kz);
    kid.root.visible = false;
    host.scene.add(kid.root);
    const head = new THREE.Vector3();
    const ringAt = () => head.set(kx, kid.root.position.y + 2.0, kz);
    const kidAt = new THREE.Vector3(kx, 0, kz);
    let watch = 0;
    let warned = -1;
    let t = 0;
    let groundY: number | null = null;
    const ray = new THREE.Raycaster();
    const mine = (o: THREE.Object3D | null): boolean => {
      for (let p = o; p; p = p.parent) if (p.name.startsWith('s3:') || p === host.director) return true;
      return false;
    };
    const groundAt = (x: number, z: number): number | null => {
      ray.set(new THREE.Vector3(x, 15, z), new THREE.Vector3(0, -1, 0));
      ray.far = 30;
      const hit = ray
        .intersectObjects(host.scene.children, true)
        .find((h) => (h.object as THREE.Mesh).isMesh && h.object.visible && !mine(h.object) && h.point.y < 8);
      return hit ? hit.point.y : null;
    };
    const present = () => {
      const def = KEY_OF.kid;
      const m = g.s.clock.minute;
      return !!def.window && m >= def.window[0] && m < def.window[1] && host.day.current !== 'rain' && !has(g, 'kid');
    };
    play.add({
      id: 's3:kid',
      at: () => kidAt,
      stand: () => [kx + 2.2, kz + 1.6],
      radius: 4,
      priority: 3,
      label: () => (has(g, 'kid') ? '' : TXT.kidWatch),
      autoUse: false,
      onUse: () => {
        if (present()) {
          if (!been(g, 'kid')) hud.pop(TXT.kidLate, null, 2.4);
        } else hud.pop(host.day.current === 'rain' ? TXT.kidRain : TXT.kidLate, null, 2.4);
      },
    });
    host.onFrame((dt) => {
      if (!kid.root.visible) return;
      t += dt;
      kid.update(dt, t);
    });
    host.onStep((dt) => {
      const on = present();
      kid.root.visible = on;
      const dp = host.director.position;
      const d = Math.hypot(dp.x - kx, dp.z - kz);
      // 孩子的高度：公园是一块抬起来的台地（导航的高度不认它）—— 第一次在附近时往下打一条射线，落在画出来的地面上
      if (on && groundY == null && d < 60) groundY = groundAt(kx, kz);
      if (on) kid.root.position.y = groundY ?? play.nav.height(kx, kz) ?? 0;
      if (has(g, 'kid')) {
        if (watch) kit.ring('s3:kid', null);
        watch = 0;
        return;
      }
      // 站定（不在走）、脸朝着孩子（±60°）才算在看；走过去的路上不算
      const st = play.state();
      const fx = Math.sin(st.yaw);
      const fz = Math.cos(st.yaw);
      const facing = d > 0.1 && (fx * (kx - dp.x) + fz * (kz - dp.z)) / d > 0.5;
      const still = st.speed < 0.2;
      if (d < 7 && on && still && facing) {
        watch += dt;
        kit.ring('s3:kid', ringAt, Math.min(1, watch / 4), 's3-been');
        if (watch >= 4) {
          kit.ring('s3:kid', null);
          been(g, 'kid');
        }
      } else {
        if (watch && !(d < 7 && on)) {
          kit.ring('s3:kid', null);
          watch = 0;
        }
        if (d < 6 && !on && warned !== g.s.clock.day) {
          warned = g.s.clock.day;
          hud.pop(host.day.current === 'rain' ? TXT.kidRain : TXT.kidLate, null, 2.4);
        }
      }
    });
  }

  // ── 不在俱乐部：出去的时刻记下，回来时结算（那几个高峰就是 0，不另外罚；收盘卡上一行注明"总监在镇上"），弹"你不在的时候"卡 ──
  let away: { day: number; minute: number } | null = null;
  host.onStep(() => {
    const p = host.director.position;
    const here = inClub(p.x, p.z);
    if (!here && !away) away = { day: g.s.clock.day, minute: g.s.clock.minute };
    else if (here && away) {
      const from = away.day === g.s.clock.day ? away.minute : OPEN_MIN;
      away = null;
      const r = settleAway(g, from, g.s.clock.minute);
      if (!r.lines.length) {
        hud.pop(TXT.calm, null, 2.2);
        return;
      }
      void kit.card({
        icon: 's3-hours',
        title: TXT.awayTitle,
        rows: [
          ...r.lines
            .slice(0, 3)
            .map((l) => ({ icon: POST_ICON[l.post], text: TXT.empty(POST_NAME[l.post]), value: TXT.less(l.loss) })),
        ],
        sec: 7,
      });
    }
  });
}

export type { KeyId };
