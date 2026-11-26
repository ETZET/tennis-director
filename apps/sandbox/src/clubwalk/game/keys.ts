// S3 钥匙是"你已经是谁"。子代理 KEYS 负责（只改自己名下的文件，见 docs/lab/2026-11-26-stier/README.md「分工」；说明在 keys.md）。
// 演出：俱乐部里 8 样锁着的东西（keys-props.ts）—— 盖着篷布、拉警戒带、插一块锁牌；到点有人在旁边张望（想要它）。点它 = 拇指区一张卡讲要哪把钥匙。
// 拿到钥匙（事件 s3/key）= 盖章（kit.stamp）+ 那样东西弹开（在画面外就有箭头指过去），到点有人来用。右下角钥匙串（keys-ring.ts）看"我有哪些、还差什么"。
// 俱乐部里的小事：给总编拍照（喷泉边）、清晨陪戴尔坐坐（中心球场南边）。镇上的事在 keys-town.ts（只在山谷里）。
// 数都在 clubsite/game/s3-keys.ts 里算；这里只演、只调命令。
import * as THREE from 'three';
import {
  AD_DAYS,
  AD_FEE,
  adRunning,
  barOpenToday,
  dawnWithDale,
  fetch,
  has,
  holdMemberDay,
  INCOME,
  isWeekday,
  KEY_OF,
  KEYS,
  type KeyDef,
  type KeyId,
  MEMBER_DAY_FEE,
  memberDayNext,
  memberDayToday,
  placeAd,
  progress,
  wanted,
} from '../../clubsite/game/s3-keys';
import type { GameHost } from './host';
import './keys-icons';
import { KIND_ICON } from './keys-icons';
import { bar, billboard, type Facility, junior, oldBoard, refDesk, shed, tent, wall } from './keys-props';
import { mountRing } from './keys-ring';
import { mountTown } from './keys-town';

const TXT = {
  look: '要钥匙',
  ad: '登广告',
  memberDay: '办会员日',
  got: (n: string) => `钥匙 · ${n}`,
  adRunning: '广告还在登',
  soon: (d: number) => `下回第 ${d} 天`,
  late: '会员日要上午开',
  cash: '钱不够',
  town: '要去镇上',
  days: (n: number) => `${n} 天`,
  photo: '拍照',
  photoDone: '拍好了 · 带给总编',
  dale: '陪戴尔坐坐',
  thirsty: '想喝一杯……',
  peek: '我也想打！',
  barOff: '今晚吧台不开',
};

/**
 * 俱乐部里每把钥匙锁着的东西放哪（世界坐标，米；空沙地上，不压步道和别的场景的活）。
 * 广告牌跨在北停车场去大门的人行道上：开局（代客那儿）往上看就看得见。
 */
const SPOT: Record<KeyId, [number, number]> = {
  editor: [63, -22],
  grounds: [-25, 44.5],
  liquor: [-14, 44.5],
  memberday: [49, 43],
  dale: [41.5, 46],
  referee: [55, 38.5],
  coach: [-53, 29],
  kid: [-44, 42],
};
/** 喷泉南边：给总编拍照的地方 */
const PHOTO: [number, number] = [44, -12.8];
/** 中心球场南边的长廊：清晨戴尔扫完台阶坐的地方 */
const DALE_DAWN: [number, number] = [0, -7.2];

/** 镇上去哪拿（山谷里的点） */
const TOWN_SPOT: Partial<Record<KeyId, string>> = {
  liquor: 'town.cityhall',
  referee: 'town.cityhall',
  editor: 'town.paper',
  coach: 'town.school_coach',
  kid: 'town.kid',
};

export function presentKeys(host: GameHost): void {
  const g = host.game;
  const { play, kit, hud } = host;
  const ctx = host.assetCtx();

  // ── 8 样东西 ──
  const tentF = tent(ctx, ...SPOT.memberday);
  const barF = bar(ctx, ...SPOT.liquor);
  const board = billboard(ctx, ...SPOT.editor);
  const fac: Record<KeyId, Facility> = {
    grounds: shed(ctx, ...SPOT.grounds),
    memberday: tentF,
    liquor: barF,
    referee: refDesk(ctx, ...SPOT.referee),
    editor: board,
    coach: junior(ctx, ...SPOT.coach),
    dale: oldBoard(ctx, ...SPOT.dale),
    kid: wall(ctx, ...SPOT.kid),
  };
  const group = new THREE.Group();
  group.name = 's3:keys';
  for (const k of KEYS) {
    const f = fac[k.id];
    f.setOpen(has(g, k.id));
    group.add(f.root);
  }
  host.scene.add(group);
  host.day.rescanLamps();
  const blocks = KEYS.flatMap((k) => fac[k.id].blocks);
  play.addBlocker(() => blocks);

  const favorOf = (who: string) => host.cast?.favor(who) ?? 0;

  // ── 锁着的东西：点它 = 一张卡讲要哪把钥匙、换来什么 ──
  const lockCard = (def: KeyDef) => {
    const p = progress(g, def.id, def.favor ? favorOf(def.favor.who) : undefined);
    const rows = [
      { icon: KIND_ICON[def.kind], text: def.how },
      { icon: 's3-gain', text: def.gain },
      ...(p.of > 1 ? [{ icon: 's3-ring', text: `${p.done}/${p.of}` }] : []),
      ...(def.town && !host.hasTown ? [{ icon: 's3-town', text: TXT.town }] : []),
    ];
    void kit.card({ icon: 's3-lock', title: def.lock, rows, sec: 4 });
  };

  for (const def of KEYS) {
    const f = fac[def.id];
    const at = f.at.clone().setY(1.0);
    play.add({
      id: `s3:f:${def.id}`,
      at: () => at,
      stand: () => f.stand,
      radius: 3.2,
      priority: 1,
      label: () => {
        if (!has(g, def.id)) return TXT.look;
        if (def.id === 'editor' && !adRunning(g)) return TXT.ad;
        if (def.id === 'memberday' && !memberDayToday(g)) return TXT.memberDay;
        return '';
      },
      autoUse: true,
      onUse: () => {
        if (!has(g, def.id)) return lockCard(def);
        if (def.id === 'editor') void adFlow();
        else if (def.id === 'memberday') void memberFlow();
      },
    });
  }

  // ── 俱乐部里的小事：给总编拍照、清晨陪戴尔 ──
  const photoAt = new THREE.Vector3(PHOTO[0], 1, PHOTO[1]);
  play.add({
    id: 's3:photo',
    at: () => photoAt,
    radius: 3,
    priority: 5,
    label: () => (wanted(g, 'photo') ? TXT.photo : ''),
    autoUse: true,
    onUse: () => {
      if (!fetch(g, 'photo')) return;
      play.busy({ dur: 0.8, pose: 'idle' });
      kit.float(photoAt.clone().setY(2.4), '📷', 'gain', 's3-camera');
      hud.pop(TXT.photoDone, null, 2.4);
    },
  });
  const daleAt = new THREE.Vector3(DALE_DAWN[0], 1, DALE_DAWN[1]);
  const dawnNow = () => {
    const w = KEY_OF.dale.window;
    const m = g.s.clock.minute;
    return !!w && m >= w[0] && m < w[1];
  };
  play.add({
    id: 's3:dale',
    at: () => daleAt,
    radius: 3,
    priority: 5,
    label: () => (!has(g, 'dale') && favorOf('dale') >= (KEY_OF.dale.favor?.at ?? 8) && dawnNow() ? TXT.dale : ''),
    autoUse: true,
    onUse: () => {
      const r = dawnWithDale(g, favorOf('dale'));
      if (r.ok) play.busy({ dur: 1.6, pose: 'idle' });
    },
  });

  async function adFlow() {
    const btn = await kit.card({
      icon: 's3-news',
      title: TXT.ad,
      rows: [
        { icon: 's3-hours', text: TXT.days(AD_DAYS) },
        { icon: 's3-gain', text: `每天 +${INCOME.ad}` },
      ],
      coins: -AD_FEE,
      buttons: [
        { id: 'no', label: '算了' },
        { id: 'go', label: '登', primary: true },
      ],
    });
    if (btn !== 'go') return;
    const r = placeAd(g);
    if (!r.ok) hud.pop(r.reason === 'cash' ? TXT.cash : TXT.adRunning, null, 2);
    else {
      board.setAd(true);
      board.pop();
      kit.float(board.at.clone().setY(4.6), `-${AD_FEE}`, 'loss');
    }
  }

  async function memberFlow() {
    const btn = await kit.card({
      icon: 's3-tent',
      title: TXT.memberDay,
      rows: [
        { icon: 's3-hours', text: '今天一整天' },
        { icon: 's3-gain', text: `收盘 +${INCOME.memberDay}` },
        ...(has(g, 'liquor') ? [{ icon: 's3-bar', text: TXT.barOff, value: -INCOME.liquor }] : []),
      ],
      coins: -MEMBER_DAY_FEE,
      buttons: [
        { id: 'no', label: '算了' },
        { id: 'go', label: '开', primary: true },
      ],
    });
    if (btn !== 'go') return;
    const r = holdMemberDay(g);
    if (!r.ok)
      hud.pop(r.reason === 'cash' ? TXT.cash : r.reason === 'late' ? TXT.late : TXT.soon(memberDayNext(g)), null, 2.2);
    else {
      tentF.setParty(true);
      tentF.pop();
      kit.float(tentF.at.clone().setY(3), `-${MEMBER_DAY_FEE}`, 'loss');
    }
  }

  // ── 钥匙串 ──
  const ring = mountRing(host, {
    favor: favorOf,
    whereToGet(def) {
      const town = TOWN_SPOT[def.id];
      if (def.id === 'editor' && wanted(g, 'photo')) return PHOTO; // 下一步：去喷泉边拍照
      if (town)
        return host.hasTown
          ? def.id === 'coach' && wanted(g, 'balls')
            ? (host.anchor('town.sports') ?? host.anchor(town))
            : host.anchor(town)
          : null;
      if (def.favor) {
        if (favorOf(def.favor.who) >= def.favor.at) return DALE_DAWN;
        const o = host.cast?.objOf(def.favor.who);
        if (o) return [o.position.x, o.position.z];
      }
      const f = fac[def.id];
      return f.stand;
    },
  });

  // ── 拿到钥匙：盖章 + 那样东西弹开；不在画面里就有箭头指过去 ──
  let defer = false;
  const queued: KeyId[] = [];
  const celebrate = (key: KeyId) => {
    const def = KEY_OF[key];
    const f = fac[key];
    f.setOpen(true);
    f.pop();
    kit.stamp(def.icon, TXT.got(def.name));
    kit.float(f.at.clone().setY(2.6), '🔑', 'gain', 's3-ring');
    const p = play.project(f.at, window.innerWidth, window.innerHeight);
    const onScreen = p.x > 0 && p.x < window.innerWidth && p.y > 0 && p.y < window.innerHeight;
    const far = Math.hypot(host.director.position.x - f.x, host.director.position.z - f.z);
    if (!onScreen && far < 120) ring.point(f.stand[0], f.stand[1], def.icon);
  };
  g.on('s3/key', (ev) => {
    const key = ev.data?.key as KeyId;
    if (!KEY_OF[key]) return;
    if (defer) queued.push(key);
    else celebrate(key);
  });

  mountTown(host, {
    ring,
    deferStamp(on) {
      defer = on;
      if (!on) while (queued.length) celebrate(queued.shift() as KeyId);
    },
  });

  // ── 到点：开着的有人用；锁着的有人张望 ──
  let acc = 0;
  let teaseBar = false;
  let teaseJr = false;
  host.onStep((dt) => {
    acc += dt;
    if (acc < 0.5) return;
    acc = 0;
    const h = g.s.clock.minute / 60;
    const wd = isWeekday(g.s.clock.day);
    const rain = host.day.current === 'rain';
    fac.grounds.setLive(h >= 8 && h < 18);
    fac.referee.setLive(h >= 9 && h < 17);
    fac.dale.setLive(h >= 8 && h < 18);
    fac.liquor.setLive(barOpenToday(g) && h >= 17 && h < 22);
    fac.coach.setLive(wd && h >= 14 && h < 18);
    fac.kid.setLive(!rain && h >= 17 && h < 20);
    tentF.setParty(memberDayToday(g) && h >= 8 && h < 20);
    board.setAd(adRunning(g));
    const tb = !has(g, 'liquor') && h >= 17 && h < 21;
    const tj = !has(g, 'coach') && wd && h >= 14 && h < 18;
    fac.liquor.setTease(tb);
    fac.coach.setTease(tj);
    if (tb !== teaseBar) {
      teaseBar = tb;
      play.bubble('s3:tease:bar', tb ? fac.liquor.teaser : null, TXT.thirsty);
    }
    if (tj !== teaseJr) {
      teaseJr = tj;
      play.bubble('s3:tease:jr', tj ? fac.coach.teaser : null, TXT.peek);
    }
  });
  let t = 0;
  host.onFrame((dt) => {
    t += dt;
    const dx = host.director.position.x;
    const dz = host.director.position.z;
    for (const k of KEYS) {
      const f = fac[k.id];
      if (Math.hypot(f.x - dx, f.z - dz) < 45) f.update(dt, t);
    }
    ring.frame();
  });

  // 调试钩子（场景脚本用）
  (window as unknown as Record<string, unknown>).__keys = {
    fac,
    ring,
    spot: SPOT,
    photo: PHOTO,
    daleDawn: DALE_DAWN,
    open: (focus?: string) => ring.open(focus),
    close: () => ring.close(),
    tap: (id: string) => play.get(id)?.onUse?.(play as never),
  };
}
