// S3 钥匙是"你已经是谁"。子代理 KEYS 负责（只改自己名下的文件，见 docs/lab/2026-11-26-stier/README.md「分工」；说明在 keys.md）。
// 演出：俱乐部里 8 样锁着的东西（keys-props.ts）—— 盖着暖色篷布、拉警戒带、插一块锁牌；到点有人在旁边张望（头上常驻一个想要的小图标）。
// 点它 = 拇指区一张卡讲要哪把钥匙。拿到钥匙（事件 s3/key）= 盖章 + 那样东西弹开（在画面外就有箭头指过去），到点有人来用。
// 开出来的新动作：器材间 → 推发球机去会员场 / 练习场；会员日 → 总监在帐篷主持一个钟头；广告牌 → 登广告（越登越不灵）。
// 俱乐部里的小事：黄昏给总编拍喷泉、清晨戴尔坐在中心球场南边的长椅上（陪他坐一会儿，进度环挂在两个人头上）。
// 镇上的事在 keys-town.ts（只在山谷里）。数都在 clubsite/game/s3-keys.ts 里算；这里只演、只调命令。
import * as THREE from 'three';
import {
  AD_DAYS,
  AD_FEE,
  adRunning,
  barOpenToday,
  dawnWithDale,
  deployMachine,
  fetch,
  has,
  holdMemberDay,
  hostMemberDay,
  isWeekday,
  KEY_OF,
  KEYS,
  type KeyDef,
  type KeyId,
  type MachineCourt,
  MEMBER_DAY_FEE,
  MEMBER_DAY_HOST,
  MEMBER_DAY_WEATHER,
  machineToday,
  memberDayHosted,
  memberDayNext,
  memberDayToday,
  PHOTO_WIN,
  photoNow,
  placeAd,
  readyToPick,
  wanted,
} from '../../clubsite/game/s3-keys';
import type { GameHost } from './host';
import './keys-icons';
import { KIND_ICON } from './keys-icons';
import {
  ballMachine,
  bar,
  billboard,
  daleBench,
  type Facility,
  junior,
  machineUser,
  oldBoard,
  refDesk,
  shed,
  tent,
  wall,
} from './keys-props';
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
  photoWhen: '要黄昏的喷泉',
  dale: '陪戴尔坐坐',
  daleSat: '戴尔讲了 1994 年那场球',
  /** 好感还不够时走近长椅：戴尔只点个头 */
  daleNod: '早。你忙你的吧',
  barOff: '今晚吧台不开',
  host: '在帐篷主持 1 小时',
  hostAway: '会员日没人主持',
  hosted: '主持完了',
  machine: '放发球机',
  machineDone: '会员排着队练',
};
const fmt = (m: number) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;

/**
 * 俱乐部里每把钥匙锁着的东西放哪（世界坐标，米；空沙地上，不压步道和别的场景的活）。
 * 广告牌在广场东边：开局（大门里的长廊）往上看就看得见。赛事台、老记分牌挨着东边的南北步道（x 33.6–36），从哪边点都走得到。
 */
const SPOT: Record<KeyId, [number, number]> = {
  editor: [55, -19.5],
  grounds: [-25, 44.5],
  liquor: [-14, 44.5],
  memberday: [50, 43],
  dale: [40.5, 46.5],
  referee: [39.5, 38.5],
  coach: [-53, 29],
  kid: [-44, 42],
};
/** 喷泉南边：给总编拍照的地方 */
const PHOTO: [number, number] = [44, -12.8];
/** 中心球场南边、长廊北沿：清晨戴尔扫完台阶坐的长椅（朝南） */
const DALE_BENCH: [number, number] = [6, -9.9];
const DALE_STAND: [number, number] = [6.9, -7.6];
/** 发球机能推去的两片场：放下的点（场外的步道上）、机器在场上的位置、练球的会员站哪 */
const COURT_SPOT: Record<
  MachineCourt,
  { drop: [number, number]; at: [number, number]; user: [number, number]; ry: number }
> = {
  member: { drop: [-4.5, 34.3], at: [-4.5, 29.5], user: [-11.5, 29.5], ry: -Math.PI / 2 },
  practice: { drop: [29.5, 15.5], at: [29.5, 10.5], user: [22.5, 10.5], ry: -Math.PI / 2 },
};

/** 镇上去哪拿（山谷里的点） */
const TOWN_SPOT: Partial<Record<KeyId, string>> = {
  liquor: 'town.cityhall',
  referee: 'town.cityhall',
  editor: 'town.paper',
  coach: 'town.school_coach',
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

  // ── 锁着的东西：点它 = 一张卡讲要哪种钥匙、它打开什么（一句人话，不写数、不写进度：review-2 第 0 条）──
  const lockCard = (def: KeyDef) => {
    const rows = [
      { icon: KIND_ICON[def.kind], text: def.how },
      { icon: 's3-gain', text: def.gain },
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
      radius: 3.4,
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

  // ── 黄昏给总编拍喷泉 ──
  const photoAt = new THREE.Vector3(PHOTO[0], 1, PHOTO[1]);
  play.add({
    id: 's3:photo',
    at: () => photoAt,
    radius: 3,
    priority: 5,
    label: () => (wanted(g, 'photo') ? TXT.photo : ''),
    autoUse: true,
    onUse: () => {
      if (!photoNow(g)) {
        hud.pop(TXT.photoWhen, null, 2.6);
        return;
      }
      if (!fetch(g, 'photo')) return;
      play.busy({ dur: 0.8, pose: 'idle' });
      kit.float(photoAt.clone().setY(2.4), '📷', 'gain', 's3-camera');
      hud.pop(TXT.photoDone, null, 2.4);
    },
  });

  // ── 清晨的长椅：戴尔走过来坐下；好感够了，陪他坐一会儿（两个人头上一起涨进度环）──
  const bench = daleBench(ctx);
  bench.root.position.set(DALE_BENCH[0], 0, DALE_BENCH[1]);
  bench.root.visible = false;
  host.scene.add(bench.root);
  const daleHead = new THREE.Vector3();
  let sitting = -1;
  let daleNod = 0;
  const daleSeated = () => {
    const w = KEY_OF.dale.window;
    const m = g.s.clock.minute;
    return !!w && m >= w[0] + 8 && m < w[1] && bench.root.visible;
  };
  play.add({
    id: 's3:dale',
    at: () => daleHead.set(DALE_BENCH[0], 1, DALE_BENCH[1]),
    stand: () => DALE_STAND,
    radius: 3.6,
    priority: 5,
    label: () =>
      !has(g, 'dale') && sitting < 0 && daleSeated() && favorOf('dale') >= (KEY_OF.dale.favor?.at ?? 8) ? TXT.dale : '',
    autoUse: true,
    onUse: () => {
      sitting = 0;
      play.busy({ dur: 6.2, pose: 'idle' });
    },
  });

  // ── 广告：越登越不灵（卡上不写每天多来多少、新不新鲜：来的人多了少了，玩家自己看） ──
  async function adFlow() {
    const btn = await kit.card({
      icon: 's3-news',
      title: TXT.ad,
      rows: [{ icon: 's3-hours', text: TXT.days(AD_DAYS) }],
      buttons: [
        { id: 'no', label: '算了' },
        { id: 'go', label: '登', primary: true, gives: [{ icon: 'coin', value: -AD_FEE }] },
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

  // ── 会员日：总监上午在帐篷主持一个钟头；来多少人看天气、看有没有登广告 ——
  //    卡上不估来多少人、不提示天气和广告（天色、来的人少，玩家自己看）；那晚吧台不开是定死的事，写一句、不写钱。
  const weatherK = () => MEMBER_DAY_WEATHER[host.day.current] ?? 1;
  /** 今天会员日开张时的天（收盘时据此让莉莉说破"会员日要看天"） */
  let mdOpened: { day: number; k: number } | null = null;
  async function memberFlow() {
    const k = weatherK();
    const btn = await kit.card({
      icon: 's3-tent',
      title: TXT.memberDay,
      rows: [{ icon: 's3-hours', text: TXT.host }, ...(has(g, 'liquor') ? [{ icon: 's3-bar', text: TXT.barOff }] : [])],
      buttons: [
        { id: 'no', label: '算了' },
        {
          id: 'go',
          label: '开',
          primary: true,
          gives: [
            { icon: 'coin', value: -MEMBER_DAY_FEE },
            { icon: 'clock', value: '1小时' },
            { icon: 'director', value: '主持' },
          ],
        },
      ],
    });
    if (btn !== 'go') return;
    const r = holdMemberDay(g, k);
    if (!r.ok)
      hud.pop(r.reason === 'cash' ? TXT.cash : r.reason === 'late' ? TXT.late : TXT.soon(memberDayNext(g)), null, 2.2);
    else {
      mdOpened = { day: g.s.clock.day, k };
      tentF.setParty(true);
      tentF.pop();
      kit.float(tentF.at.clone().setY(3), `-${MEMBER_DAY_FEE}`, 'loss');
      hud.pop(TXT.host, null, 2.4);
    }
  }

  // ── 发球机：场地主管开了以后，从器材间推出去，放到会员场或练习场边 ──
  const userCourt = machineUser(ctx);
  const parked = ballMachine(ctx);
  userCourt.visible = parked.visible = false;
  host.scene.add(userCourt, parked);
  let machineItem: ReturnType<typeof play.addItem> | null = null;
  const shedSpot: [number, number] = [fac.grounds.stand[0] + 1.6, fac.grounds.stand[1] - 0.4];
  const spawnMachine = () => {
    if (machineItem && machineItem.where !== 'gone') return;
    machineItem = play.addItem({
      id: 's3-machine',
      name: '发球机',
      obj: ballMachine(ctx),
      radius: 1.3,
      carryPose: 'push',
      carrySpeed: 2.0,
      droppable: true,
    });
    machineItem.place(shedSpot[0], shedSpot[1], Math.PI);
  };
  for (const court of ['member', 'practice'] as MachineCourt[]) {
    const c = COURT_SPOT[court];
    const at = new THREE.Vector3(c.drop[0], 0.6, c.drop[1]);
    play.add({
      id: `s3:machine:${court}`,
      at: () => at,
      radius: 2.6,
      priority: 6,
      accepts: (item) => item.id === 's3-machine',
      putLabel: TXT.machine,
      onPutDown: (item) => {
        if (!deployMachine(g, court)) return;
        item.remove();
        machineItem = null;
        kit.float(at.clone().setY(2), TXT.machineDone, 'gain', 'ball');
      },
    });
  }
  const showMachine = () => {
    const court = machineToday(g);
    const h = g.s.clock.minute / 60;
    parked.visible = !!court;
    userCourt.visible = !!court && h >= 9 && h < 18;
    if (court) {
      const c = COURT_SPOT[court];
      parked.position.set(c.at[0], 0, c.at[1]);
      parked.rotation.y = c.ry;
      userCourt.position.set(c.user[0], 0, c.user[1]);
      userCourt.rotation.y = c.ry;
    } else if (has(g, 'grounds')) spawnMachine();
  };

  // ── 钥匙串 ──
  //    "去哪拿"的箭头只给明说过的事（证书的窗口、托付的事、俱乐部里锁着的东西）；该靠发现的（清晨长椅上的戴尔、公园对墙的孩子）
  //    不给箭头，只有传闻（review-2 第 0 条"探索不给箭头"）
  const ring = mountRing(host, {
    favor: favorOf,
    whereToGet(def) {
      if (def.id === 'dale' || def.id === 'kid') return null;
      const town = TOWN_SPOT[def.id];
      if (def.id === 'editor' && wanted(g, 'photo')) return PHOTO; // 下一步：黄昏去喷泉边拍照
      if (town)
        return host.hasTown
          ? def.id === 'coach' && wanted(g, 'balls')
            ? (host.anchor('town.sports') ?? host.anchor(town))
            : host.anchor(town)
          : null;
      return fac[def.id].stand;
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
    if (key === 'grounds') spawnMachine();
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

  // ── 每步：主持会员日、陪戴尔；每半秒：到点有人用、锁着的有人张望 ──
  let acc = 0;
  let lastMin = g.s.clock.minute;
  host.onStep((dt) => {
    const m = g.s.clock.minute;
    const dm = Math.max(0, Math.min(5, m - lastMin));
    lastMin = m;
    // 会员日：总监在帐篷 7 米内才算主持（头上一个钟的进度环）；走开了帐篷上挂一个"总监"小图标
    if (memberDayToday(g) && memberDayHosted(g) < MEMBER_DAY_HOST) {
      const near = Math.hypot(host.director.position.x - tentF.x, host.director.position.z - tentF.z) < 7;
      if (near) {
        const done = hostMemberDay(g, dm);
        kit.ring('s3:host', done ? null : host.director, memberDayHosted(g) / MEMBER_DAY_HOST, 'clock');
        host.attention.mark('s3:host', null);
        if (done) hud.pop(TXT.hosted, null, 2);
      } else {
        kit.ring('s3:host', null);
        const far = Math.hypot(host.director.position.x - tentF.x, host.director.position.z - tentF.z) > 150;
        host.attention.mark('s3:host', far ? null : tentF.at.clone().setY(3.4), 'director', {
          tone: 'loss',
          priority: 10,
        });
      }
    } else {
      kit.ring('s3:host', null);
      host.attention.mark('s3:host', null);
    }
    // 陪戴尔：6 秒，两个人头上一起涨
    if (sitting >= 0) {
      sitting += dt;
      const k = Math.min(1, sitting / 6);
      kit.ring('s3:dale:a', host.director, k, 's3-heart');
      kit.ring('s3:dale:b', bench.dale, k, 's3-heart');
      if (k >= 1) {
        sitting = -1;
        kit.ring('s3:dale:a', null);
        kit.ring('s3:dale:b', null);
        const r = dawnWithDale(g, favorOf('dale'));
        if (r.ok) {
          hud.pop(TXT.daleSat, null, 2.4);
          host.cast?.learn('dale', 'bench', '天刚亮爱在长椅上坐着');
        }
      }
    }
    acc += dt;
    if (acc < 0.5) return;
    acc = 0;
    const h = m / 60;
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
    // 锁着的：有人张望，头上常驻一个想要的小图标
    const tb = !has(g, 'liquor') && h >= 17 && h < 21;
    const tj = !has(g, 'coach') && wd && h >= 14 && h < 18;
    fac.liquor.setTease(tb);
    fac.coach.setTease(tj);
    const nearF = (f: Facility) => Math.hypot(host.director.position.x - f.x, host.director.position.z - f.z) < 40;
    host.attention.mark('s3:tease:bar', tb && nearF(fac.liquor) ? fac.liquor.teaser : null, 'cup');
    host.attention.mark('s3:tease:jr', tj && nearF(fac.coach) ? fac.coach.teaser : null, 'ball');
    // 清晨的戴尔：6:00 从西边走过来，6:08 坐下；演员表里的戴尔就在旁边时不出替身
    const w = KEY_OF.dale.window;
    const real = host.cast?.objOf('dale');
    const realNear = !!real && Math.hypot(real.position.x - DALE_BENCH[0], real.position.z - DALE_BENCH[1]) < 20;
    const dawn = !!w && m >= w[0] && m < w[1] && !has(g, 'dale') && !realNear;
    bench.root.visible = dawn || sitting >= 0;
    if (dawn) bench.set(Math.min(1, (m - (w?.[0] ?? 0)) / 8));
    // 还不够熟就走近长椅：戴尔只点个头说一句（不写差多少好感；人物卡上记下"熟了才肯多聊"）
    if (
      dawn &&
      sitting < 0 &&
      daleSeated() &&
      favorOf('dale') < (KEY_OF.dale.favor?.at ?? 8) &&
      daleNod !== g.s.clock.day &&
      Math.hypot(host.director.position.x - DALE_BENCH[0], host.director.position.z - DALE_BENCH[1]) < 4
    ) {
      daleNod = g.s.clock.day;
      // 游戏模式里 play.say 的气泡不画（.play-bubbles 被像素 HUD 盖掉）：用上方那行字，带他的名字
      hud.pop(`${host.cast?.nameOf('dale') ?? 'Dale'}：${TXT.daleNod}`, null, 3.2);
      host.cast?.learn('dale', 'heart', '熟了才肯多聊');
    }
    showMachine();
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
    if (bench.root.visible) bench.update(dt);
    if (userCourt.visible) (userCourt.userData.update as (dt: number) => void)(dt);
    ring.frame();
  });

  // ── 会员日收盘：第一次碰上坏天 / 没主持满，前台的莉莉记下这条规律（人物卡第二层；日志那句"因为……"由纯层写） ──
  g.on('core/day-end', () => {
    if (!mdOpened || mdOpened.day !== g.s.clock.day) return;
    if (mdOpened.k < 1) host.cast?.learn('lily', 'rain', '会员日碰上坏天，人来得少');
    if (memberDayHosted(g) < MEMBER_DAY_HOST) host.cast?.learn('lily', 'director', '会员日总监得在帐篷');
    mdOpened = null;
  });

  // ── 今天的传闻（INTEG host.rumors）：一句人话、不写数、不指路；挑一条跟现在的处境有关的 ──
  const nm = (id: string) => host.cast?.nameOf(id) ?? id;
  const tellRumor = () => {
    const day = g.s.clock.day;
    const lines: { line: string; who?: string }[] = [];
    if (!has(g, 'dale')) lines.push({ line: `${nm('dale')}天不亮就到球场了`, who: 'dale' });
    else lines.push({ line: '老记分牌那儿总有人站着看' });
    if (host.hasTown) {
      if (!has(g, 'kid')) lines.push({ line: '公园有个孩子天天对墙打' });
      if (wanted(g, 'photo')) lines.push({ line: '总编还惦记那张喷泉照片' });
      if (wanted(g, 'balls')) lines.push({ line: '学校那边孩子们没球打了' });
      if (readyToPick(g).length) lines.push({ line: '市政厅说你的证办好了' });
    }
    if (!has(g, 'liquor')) lines.push({ line: '傍晚老有会员想喝一杯' });
    else if (barOpenToday(g)) lines.push({ line: '昨晚日落吧挺热闹' });
    if (has(g, 'memberday') && !memberDayToday(g) && memberDayNext(g) <= day)
      lines.push({ line: '会员们问哪天办会员日', who: 'lily' });
    if (has(g, 'coach') && isWeekday(day)) lines.push({ line: '青训角的孩子又多了一个' });
    if (has(g, 'grounds') && !machineToday(g)) lines.push({ line: '有会员问发球机在哪' });
    const r = g.rng('s3:rumor');
    const pick = lines[Math.floor(r() * lines.length)];
    if (pick) host.rumors.offer({ f: 's3', line: pick.line, who: pick.who });
  };
  tellRumor(); // 开局那天没有天亮事件，挂上时报一次
  g.on('core/dawn', tellRumor);

  // 调试钩子（场景脚本用）
  (window as unknown as Record<string, unknown>).__keys = {
    fac,
    ring,
    spot: SPOT,
    photo: PHOTO,
    photoWin: PHOTO_WIN.map(fmt),
    daleStand: DALE_STAND,
    courts: COURT_SPOT,
    shedSpot,
    open: (focus?: string) => ring.open(focus),
    close: () => ring.close(),
    tap: (id: string) => play.get(id)?.onUse?.(play as never),
  };
}
