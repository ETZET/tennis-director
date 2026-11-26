// 游戏界面的小组件（大脚怪 S 档玩法用；docs/lab/2026-11-26-stier/README.md「界面」）。lead 先写能用的第一版，UI 子代理按
// redo-ui.md 的界面规则打磨样子（接口不变）：只占角落和拇指区、画面中间只许人头上的小东西、图片优先少字、≥ 44 px、只用 Pointer Events。
//
//   const kit = mountKit({ play, canvas, root });          // clubwalk/game/mount.ts 建
//   kit.float(人或点, '+3', 'gain', 'heart')                 // 浮动数字（成长第一层）：冒出来往上飘 1.1 秒
//   kit.ring('shift', 人或点, 0.4, 'clock')                  // 头顶小进度环（常驻，同 key 更新；null 去掉）
//   kit.bar({ icon, progress, dims: [{ icon, v }] } | null)  // 左上日钟下面一小条：正在干的一班
//   await kit.card({ icon, stars, rows, coins, buttons })     // 拇指区底部的一张结果卡（图片优先）；返回点了哪个按钮的 id（点空白收起 = null）
//   await kit.wheel(人或点, [{ id, icon, label }], { multi }) // 围着一个点的图标转盘（开方、勾违规）；返回选了的 id[]（取消 = null）
//   kit.stamp('cart', '场地小车')                             // 解锁：大图标从上落下 + 一行字
//   await kit.sheet({ title, rows, total })                  // 收盘结算卡（一行一个图标 + 一句 + 钱）
//   kit.log(lines)                                            // 因果日志（右下"日志"按钮开）
import type { Anchor, Play } from '../play';
import { CREAM, hex, INK } from './colors';
import { iconSpriteOf } from './icons';
import { blit, spriteCanvas } from './sprite';

export type Tone = 'gain' | 'coin' | 'loss' | 'favor' | 'plain';

export interface KitRow {
  icon: string;
  /** 一句（短）；没有就只有图标 */
  text?: string;
  /** 数字（钱、+好感）；正负决定颜色 */
  value?: number | string;
  /** 0..3 星 */
  stars?: number;
}

export interface KitButton {
  id: string;
  label: string;
  icon?: string;
  primary?: boolean;
}

export interface KitCard {
  icon: string;
  title?: string;
  stars?: number;
  rows?: KitRow[];
  coins?: number;
  buttons?: KitButton[];
  /** 自动收起（秒）；不给 = 等点 */
  sec?: number;
}

export interface WheelOpt {
  id: string;
  icon: string;
  label: string;
}

export interface HudKit {
  float(at: Anchor, text: string, tone?: Tone, icon?: string): void;
  ring(key: string, at: Anchor | null, value?: number, icon?: string): void;
  bar(b: { icon: string; progress: number; dims?: { icon: string; v: number }[] } | null): void;
  card(c: KitCard): Promise<string | null>;
  wheel(at: Anchor, opts: WheelOpt[], o?: { multi?: boolean; title?: string }): Promise<string[] | null>;
  stamp(icon: string, text: string): void;
  sheet(s: { title: string; rows: KitRow[]; total?: number }): Promise<void>;
  log(lines: { text: string; day: number; minute: number }[]): void;
  /** 每帧（hud.frame 之后）：跟着世界点挪 */
  frame(): void;
  readonly root: HTMLElement;
}

const TONE: Record<Tone, string> = {
  gain: '#cfe8a0',
  coin: '#f6dc84',
  loss: '#e89a7a',
  favor: '#f4b8c8',
  plain: hex(CREAM),
};

const CSS = `
.kit-root{position:fixed;inset:0;pointer-events:none;z-index:7;font:600 14px/1.2 system-ui,-apple-system,"PingFang SC",sans-serif;color:${hex(CREAM)}}
.kit-txt{text-shadow:1px 0 ${hex(INK)},-1px 0 ${hex(INK)},0 1px ${hex(INK)},0 -1px ${hex(INK)}}
.kit-float{position:absolute;transform:translate(-50%,-100%);white-space:nowrap;display:flex;align-items:center;gap:2px;transition:none}
.kit-ring{position:absolute;transform:translate(-50%,-100%);width:30px;height:30px}
.kit-bar{position:absolute;left:10px;top:104px;display:flex;align-items:center;gap:4px;padding:3px 6px;background:rgba(44,40,72,.55);border-radius:6px}
.kit-bar .trk{width:56px;height:6px;background:rgba(255,240,196,.25);border-radius:3px;overflow:hidden}
.kit-bar .trk i{display:block;height:100%;background:${hex(CREAM)}}
.kit-card{position:absolute;left:50%;bottom:18px;transform:translateX(-50%);min-width:240px;max-width:360px;pointer-events:auto;background:${hex(CREAM)};color:${hex(INK)};
  border:2px solid ${hex(INK)};border-radius:8px;box-shadow:0 3px 0 ${hex(INK)};padding:10px 12px;display:flex;flex-direction:column;gap:6px}
.kit-card .hd{display:flex;align-items:center;gap:8px;font-size:16px}
.kit-card .row{display:flex;align-items:center;gap:6px}
.kit-card .row .v{margin-left:auto;font-variant-numeric:tabular-nums}
.kit-card .btns{display:flex;gap:8px;justify-content:flex-end;margin-top:4px}
.kit-btn{min-width:64px;min-height:44px;border:2px solid ${hex(INK)};border-radius:6px;background:#fff8e0;color:${hex(INK)};font:inherit;display:flex;align-items:center;justify-content:center;gap:4px;padding:0 10px}
.kit-btn.pri{background:${hex(INK)};color:${hex(CREAM)}}
.kit-veil{position:absolute;inset:0;pointer-events:auto}
.kit-wheel{position:absolute;width:0;height:0}
.kit-wheel .opt{position:absolute;transform:translate(-50%,-50%);width:52px;height:52px;border-radius:50%;background:${hex(CREAM)};border:2px solid ${hex(INK)};pointer-events:auto;display:flex;align-items:center;justify-content:center}
.kit-wheel .opt.on{background:#cfe8a0}
.kit-wheel .ok{position:absolute;transform:translate(-50%,-50%);pointer-events:auto}
.kit-stamp{position:absolute;left:50%;top:22%;transform:translate(-50%,-50%);display:flex;flex-direction:column;align-items:center;gap:4px}
.kit-sheet{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:min(340px,90vw);max-height:80vh;overflow:auto;pointer-events:auto;background:${hex(CREAM)};color:${hex(INK)};
  border:2px solid ${hex(INK)};border-radius:8px;box-shadow:0 3px 0 ${hex(INK)};padding:12px}
.kit-sheet .row{display:flex;align-items:center;gap:6px;min-height:28px}
.kit-sheet .row .v{margin-left:auto}
.kit-sheet .tot{border-top:2px solid ${hex(INK)};margin-top:6px;padding-top:6px;display:flex;font-size:16px}
.kit-sheet .tot .v{margin-left:auto}
`;

export function mountKit(o: { play: Play; canvas: HTMLCanvasElement; scale?: number }): HudKit {
  const { play, canvas } = o;
  const S = o.scale ?? 2;
  if (!document.getElementById('kit-css')) {
    const st = document.createElement('style');
    st.id = 'kit-css';
    st.textContent = CSS;
    document.head.appendChild(st);
  }
  const root = document.createElement('div');
  root.className = 'kit-root';
  document.body.appendChild(root);

  const iconEl = (id: string, k = 1) => {
    const src = spriteCanvas(iconSpriteOf(id), id, true);
    const c = document.createElement('canvas');
    blit(c, src, S * k);
    c.style.width = `${src.width * S * k}px`;
    c.style.height = `${src.height * S * k}px`;
    c.style.imageRendering = 'pixelated';
    return c;
  };
  const txt = (s: string, cls = 'kit-txt') => {
    const e = document.createElement('span');
    e.className = cls;
    e.textContent = s;
    return e;
  };
  const stars = (n: number) => txt('★'.repeat(n) + '☆'.repeat(Math.max(0, 3 - n)), '');

  const anchorPos = (a: Anchor): { x: number; y: number } | null => {
    let v: import('three').Vector3 | null = null;
    if (typeof a === 'function') v = a();
    else if ((a as { isObject3D?: boolean }).isObject3D) {
      const ob = a as import('three').Object3D;
      v = ob.getWorldPosition(new (ob.position.constructor as typeof import('three').Vector3)());
      v.y += 2.1;
    } else v = (a as import('three').Vector3).clone();
    if (!v) return null;
    return play.project(v, canvas.clientWidth, canvas.clientHeight);
  };

  // ── 浮动数字 ──
  const floats: { el: HTMLElement; at: Anchor; t0: number }[] = [];
  // ── 进度环 ──
  const rings = new Map<string, { el: HTMLCanvasElement; at: Anchor; v: number; icon?: string; drawn: string }>();
  const drawRing = (c: HTMLCanvasElement, v: number) => {
    const g = c.getContext('2d')!;
    c.width = 30;
    c.height = 30;
    g.clearRect(0, 0, 30, 30);
    g.lineWidth = 4;
    g.strokeStyle = hex(INK);
    g.beginPath();
    g.arc(15, 15, 11, 0, Math.PI * 2);
    g.stroke();
    g.strokeStyle = hex(CREAM);
    g.beginPath();
    g.arc(15, 15, 11, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0, Math.min(1, v)));
    g.stroke();
  };
  // ── 条 ──
  let barEl: HTMLElement | null = null;

  const kit: HudKit = {
    root,
    float(at, text, tone = 'gain', icon) {
      const el = document.createElement('div');
      el.className = 'kit-float';
      if (icon) el.appendChild(iconEl(icon, 0.5));
      const t = txt(text);
      t.style.color = TONE[tone];
      el.appendChild(t);
      root.appendChild(el);
      floats.push({ el, at, t0: performance.now() });
    },
    ring(key, at, v = 0, icon) {
      const r = rings.get(key);
      if (!at) {
        r?.el.remove();
        rings.delete(key);
        return;
      }
      if (r) {
        r.at = at;
        r.v = v;
        return;
      }
      const el = document.createElement('canvas');
      el.className = 'kit-ring';
      root.appendChild(el);
      rings.set(key, { el, at, v, icon, drawn: '' });
    },
    bar(b) {
      if (!b) {
        barEl?.remove();
        barEl = null;
        return;
      }
      if (!barEl) {
        barEl = document.createElement('div');
        barEl.className = 'kit-bar';
        root.appendChild(barEl);
      }
      barEl.replaceChildren(iconEl(b.icon, 0.5));
      const trk = document.createElement('div');
      trk.className = 'trk';
      const fill = document.createElement('i');
      fill.style.width = `${Math.round(b.progress * 100)}%`;
      trk.appendChild(fill);
      barEl.appendChild(trk);
      for (const d of b.dims ?? []) {
        barEl.appendChild(iconEl(d.icon, 0.5));
        barEl.appendChild(stars(Math.round(d.v * 3)));
      }
    },
    card(c) {
      return new Promise((res) => {
        const veil = document.createElement('div');
        veil.className = 'kit-veil';
        const el = document.createElement('div');
        el.className = 'kit-card';
        const hd = document.createElement('div');
        hd.className = 'hd';
        hd.appendChild(iconEl(c.icon));
        if (c.title) hd.appendChild(txt(c.title, ''));
        if (c.stars != null) hd.appendChild(stars(c.stars));
        el.appendChild(hd);
        for (const r of c.rows ?? []) {
          const row = document.createElement('div');
          row.className = 'row';
          row.appendChild(iconEl(r.icon, 0.5));
          if (r.text) row.appendChild(txt(r.text, ''));
          if (r.stars != null) row.appendChild(stars(r.stars));
          if (r.value != null) {
            const v = txt(typeof r.value === 'number' ? (r.value > 0 ? `+${r.value}` : `${r.value}`) : r.value, 'v');
            row.appendChild(v);
          }
          el.appendChild(row);
        }
        if (c.coins != null) {
          const row = document.createElement('div');
          row.className = 'row';
          row.appendChild(txt('🪙', ''));
          row.appendChild(txt(c.coins >= 0 ? `+${c.coins}` : `${c.coins}`, 'v'));
          el.appendChild(row);
        }
        let done = false;
        const finish = (id: string | null) => {
          if (done) return;
          done = true;
          veil.remove();
          el.remove();
          res(id);
        };
        if (c.buttons?.length) {
          const bs = document.createElement('div');
          bs.className = 'btns';
          for (const b of c.buttons) {
            const be = document.createElement('button');
            be.type = 'button';
            be.className = `kit-btn${b.primary ? ' pri' : ''}`;
            if (b.icon) be.appendChild(iconEl(b.icon, 0.5));
            be.appendChild(txt(b.label, ''));
            be.addEventListener('pointerup', (e) => {
              e.stopPropagation();
              finish(b.id);
            });
            bs.appendChild(be);
          }
          el.appendChild(bs);
        }
        veil.addEventListener('pointerup', () => finish(null));
        el.addEventListener('pointerup', (e) => {
          e.stopPropagation();
          if (!c.buttons?.length) finish(null);
        });
        root.append(veil, el);
        if (c.sec) setTimeout(() => finish(null), c.sec * 1000);
      });
    },
    wheel(at, opts, w = {}) {
      return new Promise((res) => {
        const p = anchorPos(at) ?? { x: canvas.clientWidth / 2, y: canvas.clientHeight / 2 };
        const veil = document.createElement('div');
        veil.className = 'kit-veil';
        const el = document.createElement('div');
        el.className = 'kit-wheel';
        el.style.left = `${Math.max(90, Math.min(canvas.clientWidth - 90, p.x))}px`;
        el.style.top = `${Math.max(110, Math.min(canvas.clientHeight - 110, p.y))}px`;
        const R = 74;
        const on = new Set<string>();
        let done = false;
        const finish = (v: string[] | null) => {
          if (done) return;
          done = true;
          veil.remove();
          el.remove();
          res(v);
        };
        opts.forEach((op, i) => {
          const a = -Math.PI / 2 + (i / opts.length) * Math.PI * 2;
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'opt';
          b.title = op.label;
          b.style.left = `${Math.cos(a) * R}px`;
          b.style.top = `${Math.sin(a) * R}px`;
          b.appendChild(iconEl(op.icon, 0.75));
          b.addEventListener('pointerup', (e) => {
            e.stopPropagation();
            if (!w.multi) return finish([op.id]);
            if (on.has(op.id)) on.delete(op.id);
            else on.add(op.id);
            b.classList.toggle('on', on.has(op.id));
          });
          el.appendChild(b);
        });
        if (w.multi) {
          const ok = document.createElement('button');
          ok.type = 'button';
          ok.className = 'kit-btn pri ok';
          ok.textContent = '✓';
          ok.addEventListener('pointerup', (e) => {
            e.stopPropagation();
            finish([...on]);
          });
          el.appendChild(ok);
        }
        veil.addEventListener('pointerup', () => finish(null));
        root.append(veil, el);
      });
    },
    stamp(icon, text) {
      const el = document.createElement('div');
      el.className = 'kit-stamp';
      el.appendChild(iconEl(icon, 2));
      el.appendChild(txt(text));
      root.appendChild(el);
      el.animate(
        [
          { transform: 'translate(-50%,-120%)', opacity: 0 },
          { transform: 'translate(-50%,-50%)', opacity: 1, offset: 0.2 },
          { transform: 'translate(-50%,-50%)', opacity: 1, offset: 0.8 },
          { transform: 'translate(-50%,-50%)', opacity: 0 },
        ],
        { duration: 1800 },
      ).onfinish = () => el.remove();
    },
    sheet(sh) {
      return new Promise((res) => {
        const veil = document.createElement('div');
        veil.className = 'kit-veil';
        veil.style.background = 'rgba(23,18,48,.35)';
        const el = document.createElement('div');
        el.className = 'kit-sheet';
        el.appendChild(txt(sh.title, ''));
        for (const r of sh.rows) {
          const row = document.createElement('div');
          row.className = 'row';
          row.appendChild(iconEl(r.icon, 0.5));
          if (r.text) row.appendChild(txt(r.text, ''));
          if (r.value != null) row.appendChild(txt(String(r.value), 'v'));
          el.appendChild(row);
        }
        if (sh.total != null) {
          const tot = document.createElement('div');
          tot.className = 'tot';
          tot.appendChild(txt('🪙', ''));
          tot.appendChild(txt(sh.total >= 0 ? `+${sh.total}` : `${sh.total}`, 'v'));
          el.appendChild(tot);
        }
        const close = () => {
          veil.remove();
          el.remove();
          res();
        };
        veil.addEventListener('pointerup', close);
        el.addEventListener('pointerup', close);
        root.append(veil, el);
      });
    },
    log(lines) {
      void kit.sheet({
        title: '日志',
        rows: lines
          .slice(-30)
          .reverse()
          .map((l) => ({
            icon: 'note',
            text: `${l.day}天 ${String(Math.floor(l.minute / 60)).padStart(2, '0')}:${String(l.minute % 60).padStart(2, '0')} ${l.text}`,
          })),
      });
    },
    frame() {
      const now = performance.now();
      for (let i = floats.length - 1; i >= 0; i--) {
        const f = floats[i];
        const k = (now - f.t0) / 1100;
        const p = anchorPos(f.at);
        if (k >= 1 || !p) {
          f.el.remove();
          floats.splice(i, 1);
          continue;
        }
        f.el.style.left = `${p.x}px`;
        f.el.style.top = `${p.y - 6 - k * 34}px`;
        f.el.style.opacity = String(k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3);
      }
      for (const r of rings.values()) {
        const p = anchorPos(r.at);
        if (!p) {
          r.el.hidden = true;
          continue;
        }
        r.el.hidden = false;
        r.el.style.left = `${p.x}px`;
        r.el.style.top = `${p.y - 4}px`;
        const key = r.v.toFixed(2);
        if (key !== r.drawn) {
          drawRing(r.el, r.v);
          r.drawn = key;
        }
      }
    },
  };
  return kit;
}
