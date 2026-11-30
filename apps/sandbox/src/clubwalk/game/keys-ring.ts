// S3 钥匙串（review-3 S3）：只放拿到的钥匙。没拿到的不出空格、不写 0/8、不写"去哪拿"、不画箭头——
// 第 0 波合 main：不再是背包里的一本书，是地图卡底下的一排（钥匙 = 地方开没开，看地图就看到；右下不加键，locked 1）。
// 地图键打开小地图时（body.pxh-map）这一排贴在地图下面；一把都没有 = 不出。
// 拿钥匙之前你不知道有这把钥匙（原版的门卡就是一份活做到头时当面递来的"惊喜"）。
// 点一把钥匙 = 下面一行：它叫什么、开了什么（给钥匙的人当面说过的那句人话）。只看，不在这里办任何事。
import { has, KEY_OF, KEYS, type KeyId } from '../../clubsite/game/s3-keys';
import { CREAM, hex, INK } from '../../clubsite/hud/colors';
import { iconSpriteOf } from '../../clubsite/hud/icons';
import { blit, spriteCanvas } from '../../clubsite/hud/sprite';
import type { GameHost } from './host';

const CSS = `
.s3-board{position:fixed;left:50%;top:0;z-index:8;transform:translateX(-50%);width:min(376px,calc(100vw - 16px));box-sizing:border-box;pointer-events:auto;background:${hex(CREAM)};color:${hex(INK)};
  border:2px solid ${hex(INK)};border-radius:8px;box-shadow:0 3px 0 ${hex(INK)};padding:8px 10px 10px;display:flex;flex-direction:column;gap:6px;
  font:600 14px/1.2 system-ui,-apple-system,"PingFang SC",sans-serif}
.s3-keys{display:flex;flex-wrap:wrap;gap:8px 10px;min-height:48px;align-items:center}
.s3-tile{position:relative;width:48px;height:48px;box-sizing:border-box;border:2px solid ${hex(INK)};border-radius:6px;background:#fff8e0;display:flex;align-items:center;justify-content:center;padding:0}
.s3-tile.sel{box-shadow:0 0 0 3px #f6dc84}
.s3-det{border-top:2px dashed rgba(44,40,72,.45);padding-top:7px;display:flex;gap:8px;align-items:center}
.s3-det .col{display:flex;flex-direction:column;gap:4px;min-width:0;flex:1}
.s3-det .nm{font-size:15px}
.s3-det .tx{font-size:13px;font-weight:500}
`;

export interface Ring {
  open(focus?: string): void;
  close(): void;
  isOpen(): boolean;
  frame(): void;
}

export function mountRing(host: GameHost): Ring {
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

  let board: HTMLElement | null = null;
  let sel: KeyId | null = null;
  const g = host.game;
  const mine = () => KEYS.filter((k) => has(g, k.id));

  function render() {
    if (!board) return;
    board.replaceChildren();
    const row = document.createElement('div');
    row.className = 's3-keys';
    board.appendChild(row);
    const got = mine();
    // 一把都没有：这一排不出（不写"0"、不写还差什么）
    board.hidden = !got.length;
    if (!got.length) return;
    if (!sel || !has(g, sel)) sel = got[got.length - 1].id;
    for (const def of got) {
      const t = document.createElement('button');
      t.type = 'button';
      t.className = `s3-tile${sel === def.id ? ' sel' : ''}`;
      t.dataset.key = def.id;
      t.setAttribute('aria-label', def.name);
      t.appendChild(iconEl(def.icon, 1));
      t.addEventListener('pointerup', (e) => {
        e.stopPropagation();
        sel = def.id;
        render();
      });
      row.appendChild(t);
    }
    const def = KEY_OF[sel];
    const det = document.createElement('div');
    det.className = 's3-det';
    det.appendChild(iconEl(def.icon, 1.25));
    const col = document.createElement('div');
    col.className = 'col';
    col.append(span(def.name, 'nm'), span(def.gain, 'tx'));
    det.appendChild(col);
    board.appendChild(det);
  }

  const mapOpen = () => document.body.classList.contains('pxh-map');
  function close() {
    board?.remove();
    board = null;
  }
  /** 贴在小地图下面（clubwalk 的 #minimap；分图的地图卡第 1 波再接） */
  function place() {
    if (!board) return;
    const m = document.getElementById('minimap');
    const r = m?.getBoundingClientRect();
    board.style.top = `${Math.round(r?.height ? r.bottom + 10 : innerHeight * 0.55)}px`;
  }
  let gotN = -1;
  function show() {
    if (board) return;
    board = document.createElement('div');
    board.className = 's3-board';
    board.addEventListener('pointerdown', (e) => e.stopPropagation());
    board.addEventListener('pointerup', (e) => e.stopPropagation());
    root.append(board);
    gotN = mine().length;
    render();
    place();
  }

  const ring: Ring = {
    /** 开地图（钥匙串那一排跟着出），focus = 选中那一把 */
    open(focus) {
      if (focus && has(g, focus as KeyId)) sel = focus as KeyId;
      document.body.classList.add('pxh-map');
      show();
      render();
    },
    close() {
      document.body.classList.remove('pxh-map');
      close();
    },
    isOpen: () => !!board && !board.hidden,
    frame() {
      if (!mapOpen()) {
        if (board) close();
        return;
      }
      show();
      const n = mine().length;
      if (n !== gotN) {
        gotN = n;
        render();
      }
      place();
    },
  };
  return ring;
}
