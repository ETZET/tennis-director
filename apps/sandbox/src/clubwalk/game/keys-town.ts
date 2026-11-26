// S3 钥匙在镇上（只在山谷 valley.html 里挂；host.hasTown）：
//   市政厅 1 号窗口"办证"：挑一张证（转盘）→ 一张卡讲代价（钱、要等几小时、俱乐部那段时间没人管）→ 办 = 圆形转场、日钟往前拨、盖章。
//   报社总编、学校的校队教练"见一面"：一天算一回，见够两回 = 认识了。
//   日出公园对墙打球的孩子：黄昏（17–20 点）站在旁边看一会儿（头顶进度环），就算"去过了"。
// 只调 clubsite/game/s3-keys 的命令；数都在那里算。
import * as THREE from 'three';
import { apply, been, HALL_OPEN, has, KEY_OF, KEYS, meet } from '../../clubsite/game/s3-keys';
import type { GameHost } from './host';

const TXT = {
  hall: '办证',
  closed: '市政厅 9–17 点办公',
  allDone: '证都办齐了',
  cash: '钱不够',
  wait: (h: number) => `等 ${h} 小时`,
  away: '俱乐部没人管',
  go: '办',
  no: '算了',
  editor: '和总编聊聊',
  coach: '和教练聊聊',
  again: '今天见过了 · 改天再来',
  met: (n: number, m: number) => `见了一回 · ${n}/${m}`,
  kidLate: '他黄昏才来 · 17–20 点',
  kidWatch: '看他打球',
};

const V = (p: [number, number] | null, y = 0) => (p ? new THREE.Vector3(p[0], y, p[1]) : null);

export function mountTown(host: GameHost, o: { deferStamp(on: boolean): void }): void {
  if (!host.hasTown) return;
  const g = host.game;
  const { play, kit, hud, day } = host;

  // ── 市政厅：1 号窗口（办赛许可那个窗口，talk1）旁边 ──
  const hallAt = V(host.anchor('town.cityhall.talk1') ?? host.anchor('town.cityhall.in'), 0);
  if (hallAt) {
    play.add({
      id: 's3:hall',
      at: () => hallAt,
      radius: 1.7,
      priority: 7,
      label: TXT.hall,
      autoUse: false,
      onUse: () => void hallFlow(),
    });
  }
  async function hallFlow() {
    const m = g.s.clock.minute;
    if (m < HALL_OPEN[0] || m >= HALL_OPEN[1]) {
      hud.pop(TXT.closed, null, 2.4);
      return;
    }
    const certs = KEYS.filter((k) => k.kind === 'cert' && !has(g, k.id));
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
    const btn = await kit.card({
      icon: def.icon,
      title: def.name,
      rows: [
        { icon: 's3-lock', text: def.lock },
        { icon: 's3-hours', text: TXT.wait(def.hours ?? 0) },
        { icon: 'roster', text: TXT.away },
      ],
      coins: -(def.fee ?? 0),
      buttons: [
        { id: 'no', label: TXT.no },
        { id: 'go', label: TXT.go, primary: true, icon: 's3-cert' },
      ],
    });
    if (btn !== 'go') return;
    o.deferStamp(true);
    const r = apply(g, pick);
    if (!r.ok) {
      o.deferStamp(false);
      hud.pop(r.reason === 'cash' ? TXT.cash : r.reason === 'closed' ? TXT.closed : TXT.allDone, null, 2.2);
      return;
    }
    // 花掉的时间：圆形转场，日钟往前拨（这几个小时俱乐部没人管；S1 等按游戏钟照常走）
    await hud.iris.run(() => {
      day.total += r.hours;
    });
    o.deferStamp(false);
  }

  // ── 报社总编、学校教练：见一面 ──
  const meetAt = (key: 'editor' | 'coach', anchors: string[], label: string) => {
    // 第二版店内（?inv=2）有总编的桌（talk0）；第一版没有说话的点，就在店中间
    const at = V(anchors.map((a) => host.anchor(a)).find((p) => !!p) ?? null);
    if (!at) return;
    play.add({
      id: `s3:meet:${key}`,
      at: () => at,
      radius: 1.8,
      priority: 7,
      label: () => (has(g, key) ? '' : label),
      autoUse: false,
      onUse: () => {
        const r = meet(g, key);
        if (r.got) return; // 拿到钥匙：盖章在 keys.ts 里
        if (r.again) hud.pop(TXT.again, null, 2.2);
        else {
          hud.pop(TXT.met(r.n, r.need), null, 2.2);
          kit.float(host.director, `${r.n}/${r.need}`, 'favor', 's3-who');
        }
      },
    });
  };
  meetAt('editor', ['town.paper.talk0', 'town.paper.in'], TXT.editor);
  meetAt('coach', ['town.school_coach'], TXT.coach);

  // ── 公园对墙的孩子：黄昏站在旁边看一会儿 ──
  const kidAt = V(host.anchor('town.kid'));
  if (kidAt) {
    const ringAt = kidAt.clone().setY(2.2);
    let watch = 0;
    let warned = -1;
    play.add({
      id: 's3:kid',
      at: () => kidAt,
      radius: 3,
      priority: 3,
      label: () => (has(g, 'kid') ? '' : TXT.kidWatch),
      autoUse: false,
      onUse: () => {
        if (!been(g, 'kid')) hud.pop(TXT.kidLate, null, 2.4);
      },
    });
    host.onStep((dt) => {
      if (has(g, 'kid')) {
        if (watch) kit.ring('s3:kid', null);
        watch = 0;
        return;
      }
      const d = Math.hypot(host.director.position.x - kidAt.x, host.director.position.z - kidAt.z);
      const def = KEY_OF.kid;
      const m = g.s.clock.minute;
      const inWin = def.window && m >= def.window[0] && m < def.window[1];
      if (d < 7 && inWin) {
        watch += dt;
        kit.ring('s3:kid', ringAt, Math.min(1, watch / 4), 's3-been');
        if (watch >= 4) {
          kit.ring('s3:kid', null);
          been(g, 'kid');
        }
      } else {
        if (watch) kit.ring('s3:kid', null);
        watch = 0;
        if (d < 5 && !inWin && warned !== g.s.clock.day) {
          warned = g.s.clock.day;
          hud.pop(TXT.kidLate, null, 2.4);
        }
      }
    });
  }
}
