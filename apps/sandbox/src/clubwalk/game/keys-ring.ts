// S3 钥匙串：右下角一个常驻按钮（钥匙串图标），点开 = 拇指区一张卡：两行图块（证书 + 去过哪 / 认识谁 + 做过什么）。
// 拿到的亮、带勾；没拿到的暗，右下角一个小进度（自己干的步数：1/3、2/4）。点一个图块 = 下面一条讲它：锁着什么、打开什么（一句人话）、
// 怎么拿（证书的价钱和钟点、托付的事、干熟了哪几样），和一个"去哪拿"的按钮（关掉卡，屏幕上一个箭头 + 距离一直指着，走到跟前才消失）。
// 该靠发现的（认识戴尔、看对墙的孩子）不写好感门槛、不写时间窗、不给箭头：只有一句线索，其余靠传闻和自己去试（review-2 第 0 条）。
// 只看，不在这里办任何事（事都在场景里办）。
// 没有镇子的页面（clubwalk.html）：要去镇上的图块灰掉、角上一个小镇子，没有"去哪拿"。
import * as THREE from 'three';
import {
  has,
  holding,
  KEY_OF,
  KEYS,
  type KeyDef,
  type KeyId,
  type KeyKind,
  pendingOf,
  progress,
  readyToPick,
  wanted,
} from '../../clubsite/game/s3-keys';
import { CREAM, hex, INK } from '../../clubsite/hud/colors';
import { iconSpriteOf } from '../../clubsite/hud/icons';
import { blit, spriteCanvas } from '../../clubsite/hud/sprite';
import type { GameHost } from './host';
import { KIND_ICON } from './keys-icons';

const TXT = {
  ring: '钥匙串',
  locks: '锁着',
  town: '要去镇上',
  go: '去哪拿',
  got: '有了',
  hall: '市政厅',
  park: '公园',
  paper: '报社',
  school: '学校',
  pick: '明天来取',
  ready: '能取了',
  kind: { cert: '证书', who: '认识谁', been: '去过哪', did: '做过什么' } as Record<string, string>,
};

const CSS = `
.s3-veil{position:absolute;inset:0;pointer-events:auto}
.s3-board{position:absolute;left:50%;bottom:84px;transform:translateX(-50%);width:min(366px,94vw);pointer-events:auto;background:${hex(CREAM)};color:${hex(INK)};
  border:2px solid ${hex(INK)};border-radius:8px;box-shadow:0 3px 0 ${hex(INK)};padding:8px 10px 10px;display:flex;flex-direction:column;gap:6px;
  font:600 14px/1.2 system-ui,-apple-system,"PingFang SC",sans-serif}
.s3-hd{display:flex;align-items:center;gap:6px;font-size:15px}
.s3-hd .n{margin-left:auto;font-variant-numeric:tabular-nums}
.s3-grid{display:flex;flex-wrap:wrap;gap:8px 14px}
.s3-row{display:flex;align-items:center;gap:5px;min-height:48px}
.s3-kind{width:28px;display:flex;justify-content:center;opacity:.85}
.s3-tile{position:relative;width:48px;height:48px;box-sizing:border-box;border:2px solid ${hex(INK)};border-radius:6px;background:#fff8e0;display:flex;align-items:center;justify-content:center;padding:0}
.s3-tile.off{background:#4a4468}
.s3-tile.off canvas{filter:grayscale(1) brightness(.6) contrast(.9)}
.s3-tile.away{background:#8a8498;opacity:.7}
.s3-tile.sel{box-shadow:0 0 0 3px #f6dc84}
.s3-tile .pg{position:absolute;right:2px;bottom:1px;font-size:11px;color:${hex(CREAM)};text-shadow:1px 0 ${hex(INK)},-1px 0 ${hex(INK)},0 1px ${hex(INK)},0 -1px ${hex(INK)}}
.s3-tile .ok{position:absolute;right:-7px;top:-7px;width:18px;height:18px;border-radius:50%;background:#9ccc6a;border:2px solid ${hex(INK)};font-size:11px;line-height:14px;text-align:center;color:${hex(INK)}}
.s3-tile .pin{position:absolute;left:1px;top:1px;filter:none!important}
.s3-det{border-top:2px dashed rgba(44,40,72,.45);padding-top:7px;display:flex;gap:8px;align-items:center}
.s3-det .col{display:flex;flex-direction:column;gap:4px;min-width:0;flex:1}
.s3-det .nm{font-size:15px}
.s3-chips{display:flex;flex-wrap:wrap;gap:4px}
.s3-chip{display:inline-flex;align-items:center;gap:3px;padding:1px 5px 1px 3px;border:1px solid ${hex(INK)};border-radius:4px;font-size:12px;background:#fff8e0}
.s3-chip.ok{background:#cfe8a0}
.s3-chip.no{background:#d8d2e4;color:#4a4468}
.s3-go{min-width:64px;min-height:44px;border:2px solid ${hex(INK)};border-radius:6px;background:${hex(INK)};color:${hex(CREAM)};font:inherit;display:flex;align-items:center;justify-content:center;gap:4px;padding:0 8px}
.s3-arrow{position:absolute;width:0;height:0;pointer-events:none}
.s3-arrow>canvas{position:absolute;transform:translate(-50%,-50%)}
.s3-arrow .d{position:absolute;transform:translate(-50%,0);top:22px;white-space:nowrap;display:flex;align-items:center;gap:2px;font:600 12px system-ui,"PingFang SC",sans-serif;color:${hex(CREAM)};
  text-shadow:1px 0 ${hex(INK)},-1px 0 ${hex(INK)},0 1px ${hex(INK)},0 -1px ${hex(INK)}}
`;

export interface RingOpts {
  /** 俱乐部的人的好感（戴尔） */
  favor(who: string): number;
  /** 去哪拿：世界坐标（x, z）；null = 这个页面里去不了（没有镇子） */
  whereToGet(def: KeyDef): [number, number] | null;
}

export interface Ring {
  open(focus?: string): void;
  close(): void;
  isOpen(): boolean;
  /** 箭头指向一个世界点，走到 near 米以内才消失（最多 sec 秒）；icon = 箭头旁边的小图标 */
  point(x: number, z: number, icon?: string, near?: number, sec?: number): void;
  frame(): void;
}

const POST_ICON: Record<string, string> = {
  clay: 'broom',
  courts: 'ball',
  pickle: 'wrench',
  desk: 'talk',
  valet: 'key',
};
const POST_NAME: Record<string, string> = { clay: '红土', courts: '硬地', pickle: '匹克', desk: '前台', valet: '代客' };

export function mountRing(host: GameHost, o: RingOpts): Ring {
  if (!document.getElementById('s3-css')) {
    const st = document.createElement('style');
    st.id = 's3-css';
    st.textContent = CSS;
    document.head.appendChild(st);
  }
  const root = host.kit.root;
  const S = 2;
  const iconEl = (id: string, k = 1) => {
    const src = spriteCanvas(iconSpriteOf(id), id, true);
    const c = document.createElement('canvas');
    blit(c, src, S * k);
    c.style.width = `${src.width * S * k}px`;
    c.style.height = `${src.height * S * k}px`;
    c.style.imageRendering = 'pixelated';
    return c;
  };
  const span = (t: string, cls = '') => {
    const e = document.createElement('span');
    if (cls) e.className = cls;
    e.textContent = t;
    return e;
  };
  const chip = (icon: string | null, t: string, state: '' | 'ok' | 'no' = '') => {
    const e = document.createElement('span');
    e.className = `s3-chip${state ? ` ${state}` : ''}`;
    if (icon) e.appendChild(iconEl(icon, 0.5));
    e.appendChild(span(t));
    return e;
  };

  let veil: HTMLElement | null = null;
  let board: HTMLElement | null = null;
  let sel: KeyId | null = null;
  const g = host.game;
  const unreachable = (def: KeyDef) => def.town && !host.hasTown;

  function chipsOf(def: KeyDef): HTMLElement[] {
    const got = has(g, def.id);
    const out: HTMLElement[] = [];
    if (def.kind === 'cert') {
      const p = pendingOf(g)[def.id];
      out.push(chip('s3-cert', TXT.hall));
      out.push(chip(null, `🪙 ${def.fee}`));
      out.push(chip('s3-hours', `${def.hours} 小时`));
      if (p && !got) out.push(chip('s3-cert', readyToPick(g).includes(def.id) ? TXT.ready : TXT.pick, 'ok'));
    } else if (def.task) {
      const asked = progress(g, def.id).done >= 1;
      out.push(chip('s3-who', def.task.who, asked || got ? 'ok' : ''));
      out.push(
        chip(
          def.task.item === 'photo' ? 's3-camera' : 'ball',
          def.task.item === 'photo' ? '照片' : '新球',
          holding(g, def.task.item) || got ? 'ok' : wanted(g, def.task.item) ? '' : 'no',
        ),
      );
      out.push(chip('s3-been', def.id === 'editor' ? TXT.paper : TXT.school));
    } else if (def.favor) {
      // 好感不写数（只一颗心：拿到了是绿底）；什么时候、在哪儿见他，靠传闻和自己碰
      out.push(chip('s3-heart', '?', got ? 'ok' : ''));
    } else if (def.window) {
      out.push(chip('s3-been', TXT.park, got ? 'ok' : ''));
    } else if (def.did) {
      const tier = g.query<(k: string) => number>('s2.tier', () => 0);
      for (const grp of def.did) {
        const ok = grp.chores.some((k) => tier(k) >= 1);
        out.push(chip(POST_ICON[grp.post] ?? 'racket', `${POST_NAME[grp.post]}${ok ? ' ✓' : ''}`, ok ? 'ok' : ''));
      }
    }
    if (unreachable(def) && !got) out.push(chip('s3-town', TXT.town, 'no'));
    return out;
  }

  function render() {
    if (!board) return;
    board.replaceChildren();
    const hd = document.createElement('div');
    hd.className = 's3-hd';
    hd.append(
      iconEl('s3-ring', 0.75),
      span(TXT.ring),
      span(`${KEYS.filter((k) => has(g, k.id)).length}/${KEYS.length}`, 'n'),
    );
    board.appendChild(hd);
    const grid = document.createElement('div');
    grid.className = 's3-grid';
    board.appendChild(grid);
    for (const kind of ['cert', 'been', 'who', 'did'] as KeyKind[]) {
      const row = document.createElement('div');
      row.className = 's3-row';
      const k = document.createElement('div');
      k.className = 's3-kind';
      k.title = TXT.kind[kind];
      k.appendChild(iconEl(KIND_ICON[kind], 0.75));
      row.appendChild(k);
      for (const def of KEYS.filter((d) => d.kind === kind)) {
        const got = has(g, def.id);
        const t = document.createElement('button');
        t.type = 'button';
        t.className = `s3-tile${got ? '' : unreachable(def) ? ' off away' : ' off'}${sel === def.id ? ' sel' : ''}`;
        t.dataset.key = def.id;
        t.appendChild(iconEl(def.icon, 1));
        if (got) t.appendChild(span('✓', 'ok'));
        else {
          // 进度只数自己干的步数；好感那种（戴尔）不数
          const p = progress(g, def.id);
          if (p.of > 1 && !def.favor) t.appendChild(span(`${p.done}/${p.of}`, 'pg'));
          if (def.town) {
            const pin = iconEl(unreachable(def) ? 's3-town' : 's3-been', 0.5);
            pin.className = 'pin';
            t.appendChild(pin);
          }
        }
        t.addEventListener('pointerup', (e) => {
          e.stopPropagation();
          sel = def.id;
          render();
        });
        row.appendChild(t);
      }
      grid.appendChild(row);
    }
    const def = sel ? KEY_OF[sel] : null;
    if (def) {
      const got = has(g, def.id);
      const det = document.createElement('div');
      det.className = 's3-det';
      det.appendChild(iconEl(def.icon, 1.25));
      const col = document.createElement('div');
      col.className = 'col';
      col.appendChild(span(def.name, 'nm'));
      const lock = document.createElement('span');
      lock.className = 's3-chips';
      lock.append(
        chip(got ? 's3-ring' : 's3-lock', `${got ? TXT.got : TXT.locks} · ${def.lock}`, got ? 'ok' : ''),
        chip('s3-gain', def.gain),
      );
      col.appendChild(lock);
      const chips = document.createElement('div');
      chips.className = 's3-chips';
      chips.append(...chipsOf(def));
      col.appendChild(chips);
      det.appendChild(col);
      const where = o.whereToGet(def);
      if (where && !got) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 's3-go';
        b.appendChild(iconEl('s3-been', 0.6));
        b.appendChild(span(TXT.go));
        b.addEventListener('pointerup', (e) => {
          e.stopPropagation();
          close();
          ring.point(where[0], where[1], def.icon);
        });
        det.appendChild(b);
      }
      board.appendChild(det);
    }
  }

  function close() {
    veil?.remove();
    board?.remove();
    veil = null;
    board = null;
  }

  // ── 箭头：画面里 = 跳在它头上；画面外 = 贴着屏幕边转向它；下面一个小图标 + 距离。走到跟前才消失 ──
  let arrow: {
    el: HTMLElement;
    c: HTMLCanvasElement;
    d: HTMLElement;
    v: THREE.Vector3;
    near: number;
    until: number;
  } | null = null;
  const ARROW_KEY = 's3:arrow';
  const ARROW = {
    rows: [
      '....YY....',
      '...YYYY...',
      '..YYYYYY..',
      '.YYYYYYYY.',
      'YYYYYYYYYY',
      '...YYYY...',
      '...YYYY...',
      '...YYYY...',
      '...yyyy...',
    ],
  };

  const ring: Ring = {
    open(focus) {
      close();
      sel = (focus as KeyId) ?? sel ?? KEYS.find((k) => !has(g, k.id))?.id ?? KEYS[0].id;
      veil = document.createElement('div');
      veil.className = 's3-veil';
      veil.addEventListener('pointerup', close);
      board = document.createElement('div');
      board.className = 's3-board';
      board.addEventListener('pointerup', (e) => e.stopPropagation());
      root.append(veil, board);
      render();
    },
    close,
    isOpen: () => !!board,
    point(x, z, icon, near = 4.5, sec = 240) {
      arrow?.el.remove();
      const el = document.createElement('div');
      el.className = 's3-arrow';
      const src = spriteCanvas(ARROW, 's3-arrow', true);
      const c = document.createElement('canvas');
      blit(c, src, 3);
      c.style.width = `${src.width * 3}px`;
      c.style.height = `${src.height * 3}px`;
      const d = document.createElement('div');
      d.className = 'd';
      if (icon) d.appendChild(iconEl(icon, 0.5));
      const t = document.createElement('span');
      d.appendChild(t);
      el.append(c, d);
      root.appendChild(el);
      arrow = { el, c, d: t, v: new THREE.Vector3(x, 1.4, z), near, until: performance.now() + sec * 1000 };
      // 走注意力预算（INTEG-2）：箭头自己画（画面里跳在头上、画面外贴边），预算只决定放不放行（静场、挤的时候让位）
      host.attention.mark(ARROW_KEY, arrow.v, icon ?? 'key', { own: 'both', priority: 5 });
    },
    frame() {
      if (!arrow) return;
      const dp = host.director.position;
      const dist = Math.hypot(dp.x - arrow.v.x, dp.z - arrow.v.z);
      if (performance.now() > arrow.until || dist < arrow.near) {
        arrow.el.remove();
        arrow = null;
        host.attention.mark(ARROW_KEY, null);
        return;
      }
      arrow.el.hidden = !host.attention.shown(ARROW_KEY);
      arrow.d.textContent = `${Math.round(dist)}m`;
      const W = window.innerWidth;
      const H = window.innerHeight;
      const p = host.play.project(arrow.v, W, H);
      const M = 44;
      const inside = p.x > M && p.x < W - M && p.y > M + 60 && p.y < H - M - 90;
      let x = p.x;
      let y = p.y;
      let rot = Math.PI;
      const bob = Math.sin(performance.now() / 160) * 5;
      if (inside) {
        y = p.y - 40 + bob;
      } else {
        const cx = W / 2;
        const cy = H / 2;
        const dx = p.x - cx;
        const dy = p.y - cy;
        const k = Math.min((W / 2 - M) / Math.max(1e-3, Math.abs(dx)), (H / 2 - M - 70) / Math.max(1e-3, Math.abs(dy)));
        x = cx + dx * k;
        y = cy + dy * k;
        rot = Math.atan2(dy, dx) + Math.PI / 2;
        x -= Math.cos(rot - Math.PI / 2) * bob;
        y -= Math.sin(rot - Math.PI / 2) * bob;
      }
      arrow.el.style.left = `${x}px`;
      arrow.el.style.top = `${y}px`;
      arrow.c.style.transform = `translate(-50%,-50%) rotate(${rot}rad)`;
    },
  };

  host.hud.addButton({
    id: 's3:keys',
    icon: 's3-ring',
    label: TXT.ring,
    onTap: () => (ring.isOpen() ? close() : ring.open()),
    pressed: () => ring.isOpen(),
  });
  return ring;
}
