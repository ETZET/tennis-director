// S3 钥匙串（背包里那本书，review-3 S3）：只放拿到的钥匙。没拿到的不出空格、不写 0/8、不写"去哪拿"、不画箭头——
// 拿钥匙之前你不知道有这把钥匙（原版的门卡就是一份活做到头时当面递来的"惊喜"）。
// 点一把钥匙 = 下面一行：它叫什么、开了什么（给钥匙的人当面说过的那句人话）。只看，不在这里办任何事。
import { has, KEY_OF, KEYS, type KeyId } from '../../clubsite/game/s3-keys';
import { CREAM, hex, INK } from '../../clubsite/hud/colors';
import { iconSpriteOf } from '../../clubsite/hud/icons';
import { blit, spriteCanvas } from '../../clubsite/hud/sprite';
import type { GameHost } from './host';

const TXT = {
  ring: '钥匙串',
};

const CSS = `
.s3-veil{position:absolute;inset:0;pointer-events:auto}
.s3-board{position:absolute;left:50%;bottom:84px;transform:translateX(-50%);width:min(366px,94vw);pointer-events:auto;background:${hex(CREAM)};color:${hex(INK)};
  border:2px solid ${hex(INK)};border-radius:8px;box-shadow:0 3px 0 ${hex(INK)};padding:8px 10px 10px;display:flex;flex-direction:column;gap:6px;
  font:600 14px/1.2 system-ui,-apple-system,"PingFang SC",sans-serif}
.s3-hd{display:flex;align-items:center;gap:6px;font-size:15px}
.s3-keys{display:flex;flex-wrap:wrap;gap:8px 10px;min-height:48px;align-items:center}
.s3-hook{width:30px;height:30px;border:3px solid ${hex(INK)};border-radius:50%;opacity:.35}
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

  let veil: HTMLElement | null = null;
  let board: HTMLElement | null = null;
  let sel: KeyId | null = null;
  const g = host.game;
  const mine = () => KEYS.filter((k) => has(g, k.id));

  function render() {
    if (!board) return;
    board.replaceChildren();
    const hd = document.createElement('div');
    hd.className = 's3-hd';
    hd.append(iconEl('s3-ring', 0.75), span(TXT.ring));
    board.appendChild(hd);
    const row = document.createElement('div');
    row.className = 's3-keys';
    board.appendChild(row);
    const got = mine();
    // 一把都没有：一个空环（不写"0"、不写还差什么）
    if (!got.length) {
      const h = document.createElement('div');
      h.className = 's3-hook';
      row.appendChild(h);
      return;
    }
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

  function close() {
    veil?.remove();
    board?.remove();
    veil = null;
    board = null;
  }

  const ring: Ring = {
    open(focus) {
      close();
      if (focus && has(g, focus as KeyId)) sel = focus as KeyId;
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
    frame() {},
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
