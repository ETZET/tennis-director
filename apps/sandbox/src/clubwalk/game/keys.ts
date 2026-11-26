// S3 钥匙是"你已经是谁"。子代理 KEYS 负责（只改自己名下的文件，见 docs/lab/2026-11-26-stier/README.md「分工」；说明在 keys.md）。
// 演出：俱乐部里 8 样锁着的东西（keys-props.ts）—— 暗、空、拉警戒带、插一块锁牌；点它 = 拇指区一张卡讲要哪把钥匙。
// 拿到钥匙（事件 s3/key）= 盖章（kit.stamp）+ 那样东西弹开、到点有人来用。右下角钥匙串（keys-ring.ts）看"我有哪些、还差什么"。
// 镇上的事在 keys-town.ts（只在山谷里）。数都在 clubsite/game/s3-keys.ts 里算；这里只演、只调命令。
import * as THREE from 'three';
import {
  AD_DAYS,
  AD_FEE,
  adRunning,
  favorSeen,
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
} from '../../clubsite/game/s3-keys';
import type { GameHost } from './host';
import { keysCtx } from './keys-ctx';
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
};

/** 俱乐部里每把钥匙锁着的东西放哪（世界坐标，米；都在空沙地 / 草坪上，不压步道和别的场景的活） */
const SPOT: Record<KeyId, [number, number]> = {
  grounds: [-25, 44.5],
  memberday: [49, 43],
  liquor: [52, 30],
  referee: [41.5, 30.5],
  editor: [93, -8.5],
  coach: [-53, 29],
  dale: [42.5, 45.5],
  kid: [-44, 42],
};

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
  const ctx = keysCtx(host);

  // ── 8 样东西 ──
  const fac = {} as Record<KeyId, Facility>;
  const [sx, sz] = SPOT.grounds;
  fac.grounds = shed(ctx, sx, sz);
  const tentF = tent(ctx, ...SPOT.memberday);
  fac.memberday = tentF;
  const barF = bar(ctx, ...SPOT.liquor);
  fac.liquor = barF;
  fac.referee = refDesk(ctx, ...SPOT.referee);
  const board = billboard(ctx, ...SPOT.editor);
  fac.editor = board;
  fac.coach = junior(ctx, ...SPOT.coach);
  fac.dale = oldBoard(ctx, ...SPOT.dale);
  fac.kid = wall(ctx, ...SPOT.kid);
  const group = new THREE.Group();
  group.name = 's3:keys';
  for (const k of KEYS) {
    const f = fac[k.id];
    f.setOpen(has(g, k.id));
    group.add(f.root);
  }
  host.scene.add(group);
  host.day.rescanLamps();
  // 挡路（东西不让人穿过去）
  const blocks = KEYS.flatMap((k) => fac[k.id].blocks);
  play.addBlocker(() => blocks);

  const favorOf = (who: string) => host.cast?.favor(who) ?? 0;

  // ── 锁着的东西：点它 = 一张卡讲要哪把钥匙 ──
  const lockCard = (def: KeyDef) => {
    const p = progress(g, def.id, def.favor ? favorOf(def.favor.who) : undefined);
    const rows = [
      { icon: KIND_ICON[def.kind], text: def.how },
      ...(p.of > 1 ? [{ icon: 's3-ring', text: `${p.done}/${p.of}` }] : []),
      ...(def.town && !host.hasTown ? [{ icon: 'map', text: TXT.town }] : []),
    ];
    void kit.card({ icon: 's3-lock', title: def.lock, rows, sec: 4 });
  };

  for (const def of KEYS) {
    const f = fac[def.id];
    const at = f.at.clone().setY(1.0);
    play.add({
      id: `s3:f:${def.id}`,
      at: () => at,
      radius: 2.4,
      priority: 1,
      label: () => {
        if (!has(g, def.id)) return TXT.look;
        if (def.id === 'editor' && !adRunning(g)) return TXT.ad;
        if (def.id === 'memberday' && !memberDayToday(g)) return TXT.memberDay;
        return '';
      },
      autoUse: false,
      onUse: () => {
        if (!has(g, def.id)) return lockCard(def);
        if (def.id === 'editor') void adFlow();
        else if (def.id === 'memberday') void memberFlow();
      },
    });
  }

  async function adFlow() {
    const btn = await kit.card({
      icon: 's3-news',
      title: TXT.ad,
      rows: [
        { icon: 's3-hours', text: TXT.days(AD_DAYS) },
        { icon: 'roster', text: `每天 +${INCOME.ad}` },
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
        { icon: 'roster', text: `收盘 +${INCOME.memberDay}` },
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

  // ── 拿到钥匙：盖章 + 那样东西弹开 ──
  let defer = false;
  const queued: KeyId[] = [];
  const celebrate = (key: KeyId) => {
    const def = KEY_OF[key];
    const f = fac[key];
    f.setOpen(true);
    f.pop();
    kit.stamp(def.icon, TXT.got(def.name));
    kit.float(f.at.clone().setY(2.6), '🔑', 'gain', 's3-ring');
  };
  g.on('s3/key', (ev) => {
    const key = ev.data?.key as KeyId;
    if (!KEY_OF[key]) return;
    if (defer) queued.push(key);
    else celebrate(key);
  });

  // ── 钥匙串 ──
  const ring = mountRing(host, {
    favor: favorOf,
    whereToGet(def) {
      const town = TOWN_SPOT[def.id];
      if (town) {
        if (host.hasTown) return host.anchor(town);
        return host.anchor('gate'); // 俱乐部单独的页面：指着大门（镇子在外面）
      }
      if (def.favor) {
        const o = host.cast?.objOf(def.favor.who);
        if (o) return [o.position.x, o.position.z];
      }
      const f = fac[def.id];
      return [f.at.x, f.at.z];
    },
  });

  mountTown(host, {
    deferStamp(on) {
      defer = on;
      if (!on) while (queued.length) celebrate(queued.shift() as KeyId);
    },
  });

  // ── 到点有人：吧台 17–22、青训工作日 14–18、对墙 17–20、会员日那天 8–20；广告牌 ──
  let acc = 0;
  let favorT = 0;
  host.onStep((dt) => {
    acc += dt;
    favorT += dt;
    if (favorT > 2 && host.cast && !has(g, 'dale')) {
      favorT = 0;
      favorSeen(g, 'dale', favorOf('dale'));
    }
    if (acc < 0.5) return;
    acc = 0;
    const h = g.s.clock.minute / 60;
    fac.liquor.setLive(h >= 17 && h < 22);
    fac.coach.setLive(isWeekday(g.s.clock.day) && h >= 14 && h < 18);
    fac.kid.setLive(h >= 17 && h < 20);
    tentF.setParty(memberDayToday(g) && h >= 8 && h < 20);
    board.setAd(adRunning(g));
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
    open: (focus?: string) => ring.open(focus),
    close: () => ring.close(),
    tap: (id: string) => play.get(id)?.onUse?.(play as never),
  };
}
