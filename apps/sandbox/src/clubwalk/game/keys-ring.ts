// S3 钥匙串：右下角一个常驻按钮（钥匙串图标），点开 = 拇指区一张卡：四行（证书 / 认识谁 / 去过哪 / 做过什么），每行几把钥匙的图块。
// 拿到的亮、带勾；没拿到的暗，右下角一个小进度（1/2、7/8、2/3）。点一个图块 = 下面一条讲它：锁着什么、怎么拿（图标 + 数），
// 和一个"去哪拿"的按钮（关掉卡，屏幕边上一个箭头指过去 6 秒）。不是菜单：只看，不在这里办任何事（事都在场景里办）。
import * as THREE from 'three';
import { has, KEY_OF, KEYS, type KeyDef, type KeyId, type KIND_ORDER, progress } from '../../clubsite/game/s3-keys';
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
  dusk: '17–20 点',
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
.s3-tile.sel{box-shadow:0 0 0 3px #f6dc84}
.s3-tile .pg{position:absolute;right:2px;bottom:1px;font-size:11px;color:${hex(CREAM)};text-shadow:1px 0 ${hex(INK)},-1px 0 ${hex(INK)},0 1px ${hex(INK)},0 -1px ${hex(INK)}}
.s3-tile .ok{position:absolute;right:-7px;top:-7px;width:18px;height:18px;border-radius:50%;background:#9ccc6a;border:2px solid ${hex(INK)};font-size:11px;line-height:14px;text-align:center;color:${hex(INK)}}
.s3-tile .pin{position:absolute;left:1px;top:1px}
.s3-det{border-top:2px dashed rgba(44,40,72,.45);padding-top:7px;display:flex;gap:8px;align-items:center}
.s3-det .col{display:flex;flex-direction:column;gap:4px;min-width:0;flex:1}
.s3-det .nm{font-size:15px}
.s3-chips{display:flex;flex-wrap:wrap;gap:4px}
.s3-chip{display:inline-flex;align-items:center;gap:3px;padding:1px 5px 1px 3px;border:1px solid ${hex(INK)};border-radius:4px;font-size:12px;background:#fff8e0}
.s3-chip.ok{background:#cfe8a0}
.s3-go{min-width:64px;min-height:44px;border:2px solid ${hex(INK)};border-radius:6px;background:${hex(INK)};color:${hex(CREAM)};font:inherit;display:flex;align-items:center;justify-content:center;gap:4px;padding:0 8px}
.s3-arrow{position:absolute;width:0;height:0;pointer-events:none}
.s3-arrow canvas{position:absolute;transform:translate(-50%,-50%)}
`;

export interface RingOpts {
  /** 俱乐部的人的好感（戴尔） */
  favor(who: string): number;
  /** 去哪拿：世界坐标（x, z）；null = 不知道 */
  whereToGet(def: KeyDef): [number, number] | null;
}

export interface Ring {
  open(focus?: string): void;
  close(): void;
  isOpen(): boolean;
  /** 屏幕边的箭头指向一个世界点 sec 秒 */
  point(x: number, z: number, sec?: number): void;
  frame(): void;
}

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
  const chip = (icon: string | null, t: string, ok = false) => {
    const e = document.createElement('span');
    e.className = `s3-chip${ok ? ' ok' : ''}`;
    if (icon) e.appendChild(iconEl(icon, 0.5));
    e.appendChild(span(t));
    return e;
  };

  let veil: HTMLElement | null = null;
  let board: HTMLElement | null = null;
  let sel: KeyId | null = null;
  const g = host.game;

  const POST_ICON: Record<string, string> = {
    clay: 'broom',
    courts: 'ball',
    pickle: 'wrench',
    desk: 'talk',
    valet: 'key',
  };
  const POST_NAME: Record<string, string> = {
    clay: '红土',
    courts: '硬地',
    pickle: '匹克',
    desk: '前台',
    valet: '代客',
  };

  function chipsOf(def: KeyDef): HTMLElement[] {
    const got = has(g, def.id);
    const out: HTMLElement[] = [];
    if (def.kind === 'cert') {
      out.push(chip('s3-cert', TXT.hall));
      out.push(chip(null, `🪙 ${def.fee}`));
      out.push(chip('s3-hours', `${def.hours} 小时`));
    } else if (def.visits) {
      const p = progress(g, def.id);
      out.push(chip('s3-who', `${p.done}/${p.of} 天`, got));
      out.push(chip('s3-been', def.id === 'editor' ? TXT.paper : TXT.school));
    } else if (def.favor) {
      const f = o.favor(def.favor.who);
      out.push(chip('s3-heart', `${Math.floor(f)}/${def.favor.at}`, got || f >= def.favor.at));
    } else if (def.window) {
      out.push(chip('s3-hours', TXT.dusk));
      out.push(chip('s3-been', TXT.park, got));
    } else if (def.did) {
      const tier = g.query<(k: string) => number>('s2.tier', () => 0);
      for (const grp of def.did) {
        const ok = grp.chores.some((k) => tier(k) >= 1);
        out.push(chip(POST_ICON[grp.post] ?? 'racket', `${POST_NAME[grp.post]}${ok ? ' ✓' : ''}`, ok));
      }
    }
    if (def.town && !host.hasTown && !got) out.push(chip('map', TXT.town));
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
    // 两行：证书 + 去过哪（短）在上，认识谁 + 做过什么在下
    for (const kind of ['cert', 'been', 'who', 'did'] as (typeof KIND_ORDER)[number][]) {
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
        t.className = `s3-tile${got ? '' : ' off'}${sel === def.id ? ' sel' : ''}`;
        t.dataset.key = def.id;
        t.appendChild(iconEl(def.icon, 1));
        if (got) t.appendChild(span('✓', 'ok'));
        else {
          const p = progress(g, def.id, def.favor ? o.favor(def.favor.who) : undefined);
          if (p.of > 1) t.appendChild(span(`${p.done}/${p.of}`, 'pg'));
          if (def.town) {
            const pin = iconEl('s3-been', 0.5);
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
      const det = document.createElement('div');
      det.className = 's3-det';
      det.appendChild(iconEl(def.icon, 1.25));
      const col = document.createElement('div');
      col.className = 'col';
      col.appendChild(span(def.name, 'nm'));
      const lock = document.createElement('span');
      lock.className = 's3-chips';
      lock.append(
        chip(
          has(g, def.id) ? 's3-ring' : 's3-lock',
          `${has(g, def.id) ? TXT.got : TXT.locks} · ${def.lock}`,
          has(g, def.id),
        ),
        chip('s3-gain', def.gain),
      );
      col.appendChild(lock);
      const chips = document.createElement('div');
      chips.className = 's3-chips';
      chips.append(...chipsOf(def));
      col.appendChild(chips);
      det.appendChild(col);
      const where = o.whereToGet(def);
      if (where && !has(g, def.id)) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 's3-go';
        b.appendChild(iconEl('s3-been', 0.6));
        b.appendChild(span(TXT.go));
        b.addEventListener('pointerup', (e) => {
          e.stopPropagation();
          close();
          ring.point(where[0], where[1], 6);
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

  // ── 屏幕边的箭头 ──
  let arrow: { el: HTMLElement; c: HTMLCanvasElement; v: THREE.Vector3; until: number } | null = null;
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
    point(x, z, sec = 6) {
      arrow?.el.remove();
      const el = document.createElement('div');
      el.className = 's3-arrow';
      const src = spriteCanvas(ARROW, 's3-arrow', true);
      const c = document.createElement('canvas');
      blit(c, src, 3);
      c.style.width = `${src.width * 3}px`;
      c.style.height = `${src.height * 3}px`;
      el.appendChild(c);
      root.appendChild(el);
      arrow = { el, c, v: new THREE.Vector3(x, 1, z), until: performance.now() + sec * 1000 };
    },
    frame() {
      if (!arrow) return;
      if (performance.now() > arrow.until) {
        arrow.el.remove();
        arrow = null;
        return;
      }
      const W = window.innerWidth;
      const H = window.innerHeight;
      const p = host.play.project(arrow.v, W, H);
      const M = 44;
      const inside = p.x > M && p.x < W - M && p.y > M + 60 && p.y < H - M - 90;
      let x = p.x;
      let y = p.y;
      let rot = Math.PI; // 箭头默认朝上（尖朝上）；在画面里时朝下指着它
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
