// ?kitsheet=1 组件画廊里 INTEG-2 的几格（插在最上面）：世界符号、点人的圆环、顶部窄条三种、完成小块、当场的一句、手的特写四种、背包里的书。
// 特写那几格是真的能玩的（勾、签、拖、拧），评判和截图用。
import { buildCloseup, type CloseupSpec } from './closeup';
import { miniSpriteOf } from './icons';
import {
  buildCheer,
  buildDone,
  buildSay,
  buildStrip,
  buildTag,
  fillTalk,
  k2view,
  ringDisc,
  ringRadius,
  type StripSpec,
} from './kit2';
import { circleLine, signCanvas } from './kit2-draw';
import { ringAngles } from './kit2-logic';
import { hudScale } from './scale';
import { spriteCanvas } from './sprite';

const CSS = `
.kit-gal .k2g .k2-strip,.kit-gal .k2g .k2-done,.kit-gal .k2g .k2-say,.kit-gal .k2g .k2-talk,.kit-gal .k2g .k2-cheer{position:relative!important;left:auto!important;top:auto!important;transform:none!important;animation:none!important}
.kit-gal .k2g .k2-say .tail{position:absolute}
.kit-gal .k2g .rst{position:relative;height:210px;flex:1 1 100%}
.kit-gal .k2g .rst .k2-ring{left:50%;top:55%}
.kit-gal .k2g .rst .k2-ring .opt{pointer-events:none;animation:none}
.kit-gal .k2g .rst .pp{position:absolute;left:50%;top:55%;width:18px;height:32px;margin:-24px 0 0 -9px;background:#6e4682;border:2px solid #2c2848}
.kit-gal .k2g .col{display:flex;flex-direction:column;gap:12px;align-items:flex-start}
.kit-gal .k2g .k2c-board{color:#2c2848}
.kit-gal .k2g .books{display:flex;gap:6px;align-items:flex-end}
.kit-gal .k2g .books .b{display:flex;flex-direction:column;align-items:center;gap:2px}
`;

export function showKit2Gallery(): void {
  const gal = document.querySelector('.kit-gal');
  if (!gal) return;
  if (!document.getElementById('k2g-css')) {
    const st = document.createElement('style');
    st.id = 'k2g-css';
    st.textContent = CSS;
    document.head.appendChild(st);
  }
  const div = (cls: string, ...kids: (Node | null | undefined)[]) => {
    const e = document.createElement('div');
    e.className = cls;
    for (const k of kids) if (k) e.appendChild(k);
    return e;
  };
  const cap = (s: string) => {
    const e = div('cap');
    e.textContent = s;
    return e;
  };
  const cell = (el: Node, c: string) => div('cell', el, cap(c));
  const first = gal.firstChild;
  const sec = (id: string, title: string, ...kids: HTMLElement[]) => {
    const s = document.createElement('section');
    s.id = `kit-s-${id}`;
    s.className = 'k2g';
    const h = document.createElement('h3');
    h.textContent = title;
    s.append(h, ...kids);
    gal.insertBefore(s, first);
  };

  // 世界符号：! ? $（大一号、不套圆牌）和物品图标（老的小圆牌）
  const signs = (bg: string) => {
    const box = div(`sw ${bg}`);
    for (const id of ['!', '?', '$'] as const) box.appendChild(cell(k2view(signCanvas(id)), id));
    box.appendChild(cell(k2view(spriteCanvas(miniSpriteOf('towel'), 'kit-mini-towel', true)), '物品 towel'));
    return box;
  };
  sec('signs', '世界符号 ! ? $ + 物品图标（attention.mark）', signs('light'), signs('court'), signs('dark'));

  // 圆环（一个人身边）：1 个、2 个、4 个（按住时冒名字的样子）
  const ringStage = (items: { icon: string; label: string }[], press = -1) => {
    const st = div('rst', div('pp'));
    const ring = div('k2-ring');
    const R = ringRadius(items.length);
    ring.appendChild(k2view(circleLine(Math.round(R / hudScale())), 1, 'line'));
    const angs = ringAngles(items.length);
    items.forEach((it, i) => {
      const b = div('opt');
      b.style.left = `${Math.round(Math.cos(angs[i]) * R)}px`;
      b.style.top = `${Math.round(Math.sin(angs[i]) * R)}px`;
      b.append(...ringDisc(it.icon, i === press));
      if (i === press) b.classList.add('down');
      ring.appendChild(b);
      if (i === press) {
        const nm = div('nm');
        nm.textContent = it.label;
        nm.style.left = b.style.left;
        nm.style.top = `${Number.parseFloat(b.style.top) - 32}px`;
        ring.appendChild(nm);
      }
    });
    st.appendChild(ring);
    return st;
  };
  sec(
    'ring2',
    '点人的圆环 host.ring（≤ 4，按住看名字）',
    div(
      'stage',
      ringStage([{ icon: 'talk', label: '对话' }]),
      ringStage([
        { icon: 'talk', label: '对话' },
        { icon: 'cup', label: '请客' },
      ]),
      ringStage(
        [
          { icon: 'talk', label: '对话' },
          { icon: 'tablet', label: '查平板' },
          { icon: 'racket', label: '看拍子' },
          { icon: 'cup', label: '请客' },
        ],
        1,
      ),
    ),
  );

  // 圆环的单色图标（ring-glyphs.ts）：画好的 + 门诊别名 + 自动压成单色的（一样大、只有墨）；最后一个是按着的样子
  const glyphIds = [
    'talk',
    'look',
    'test',
    'give',
    'leave',
    'card',
    '!',
    'camera',
    'pulse',
    'restring',
    'rest',
    'yes',
    'no',
    'cl-cam',
    'cl-fit',
    'cl-check',
    'cl-string',
    'cl-bed',
    'cl-lesson',
    'cl-rest',
    'cl-item-ice',
    's6-dale',
  ];
  const glyphCell = (id: string, down = false) => {
    const b = div('opt');
    b.style.cssText = 'position:relative;width:56px;height:56px;display:grid;place-items:center';
    for (const n of ringDisc(id, down)) {
      (n as HTMLElement).style.gridArea = '1/1';
      b.appendChild(n);
    }
    return cell(b, down ? `${id}（按着）` : id);
  };
  sec(
    'ringglyph',
    '圆环的单色图标（一样大，白盘 + 墨色；按着反过来）',
    div('stage', ...glyphIds.map((id) => glyphCell(id)), glyphCell('give', true)),
  );

  // 说话框、完成那一下（clinic.md 第 8 节第 6、7 条）
  const talkBox = (who: string | null, text: string) => {
    const el = div('k2-talk');
    el.style.cssText = 'position:relative;left:auto;bottom:auto;transform:none;margin-top:16px';
    fillTalk(el, who, text);
    return el;
  };
  const cheerBox = (c: Parameters<typeof buildCheer>[0]) => {
    const b = buildCheer(c);
    b.setAmount(c.amount ?? 0);
    b.el.classList.remove('in');
    b.el.style.cssText = 'position:relative;left:auto;top:auto;transform:none';
    return b.el;
  };
  sec(
    'talk',
    '说话框 host.say（底部，左上写谁说的，一次一句）+ 头上的表情小泡',
    div(
      'stage col',
      cell(talkBox('哈罗德', '拍子震手，前天*突然*的'), '有名字'),
      cell(talkBox(null, '拿到了*避震器*'), '没有名字（总监、牌子）'),
      cell(buildTag('sad'), '头上的小泡'),
    ),
  );
  sec(
    'cheer',
    '完成时画面中间弹一下 kit2.cheer',
    div(
      'stage',
      cell(
        cheerBox({
          title: '哈罗德 好了',
          amount: 28,
          unit: 'clinic-cheque',
          line: '手*不麻*了，谢谢！',
        }),
        '支票 + 数 + 他一句',
      ),
      cell(cheerBox({ title: '救下来了', amount: 40, unit: 'clinic-cheque' }), '没有那一句'),
    ),
  );

  // 顶部窄条
  const strips: [StripSpec, string][] = [
    [{ kind: 'step', icon: 'drag', text: '拖 3 号场', left: 95, total: 240 }, 'step'],
    [{ kind: 'step', icon: 'key', text: '把车开到门口', left: 14, total: 90 }, 'step · 最后 20% 变红'],
    [{ kind: 'who', name: '哈珀', icon: 'towel', left: 0.55 }, 'who'],
    [{ kind: 'who', name: '丹', icon: 'cup', left: 0.15 }, 'who · 快没了'],
    [{ kind: 'segs', icon: 'drag', n: 7, done: 3 }, 'segs'],
    [{ kind: 'bar', icon: 'drag', progress: 0.4, dims: [{ icon: 'drag', v: 0.66 }] }, 'bar（老的左上条转来）'],
  ];
  sec('strip', '顶部窄条 host.strip', div('stage col', ...strips.map(([s, c]) => cell(buildStrip(s), c))));

  // 完成小块
  sec(
    'done',
    '完成小块 host.done',
    div(
      'stage',
      cell(buildDone('红土 · 开场前', 34, { stars: 2, icon: 'drag' }), '名字 + 金额 + 星'),
      cell(buildDone('代客 · 早高峰', 52, { progress: 0.6, icon: 'key' }), '+ 不带数的条'),
      cell(buildDone('签到', 0, { icon: 'note' }), '只有名字'),
    ),
  );

  // 当场的一句
  sec(
    'say',
    '当场的一句 host.say（≤ 12 字，*词* 标红）',
    div(
      'stage',
      cell(buildSay('轻点！', 'grr'), 'grr'),
      cell(buildSay('这正是我想要的*冰毛巾*', 'heart'), '关键词'),
      cell(buildSay('我讨厌吃罚单', 'angry'), 'angry'),
      cell(buildSay('今天的场地拖得特别平整我很满意', 'happy'), '超长截断'),
      cell(buildSay('……', 'wait'), 'wait'),
    ),
  );

  // 手的特写（能玩）
  const noop = () => {};
  const specs: [CloseupSpec, string][] = [
    [
      {
        surface: 'paper',
        title: '提醒单',
        icon: 'ticket',
        items: [
          { kind: 'row', icon: 'roster', text: '会籍 到 D21', bad: true },
          { kind: 'row', icon: 'net', text: '订场 3 号 · 10:00–11:00' },
          { kind: 'rule' },
          { kind: 'check', id: 'court', icon: 'net', text: '没订场占场', value: 40 },
          { kind: 'check', id: 'card', icon: 'lock', text: '会籍过期', value: 50 },
          { kind: 'check', id: 'guest', icon: 'ticket', text: '客人没登记', value: 25 },
          { kind: 'sign', id: 'sig', text: '签名' },
        ],
      },
      '纸（夹板）：只读的行 + 勾 + 签',
    ],
    [
      {
        surface: 'drawer',
        items: [
          { kind: 'drag', id: 'b1', icon: 's9-bag' },
          { kind: 'drag', id: 'b2', icon: 's9-bag' },
          { kind: 'drag', id: 'b3', icon: 's9-bag' },
        ],
        zone: { icon: 'coin', text: '口袋' },
      },
      '抽屉：一袋一袋拖进口袋',
    ],
    [
      {
        surface: 'machine',
        title: '穿线台',
        icon: 'string',
        items: [
          { kind: 'row', text: '62 磅 · 硬线' },
          { kind: 'row', text: '“最近手肘疼”', bad: true },
          { kind: 'knob', id: 'lb', icon: 'string', text: '磅', min: 44, max: 66, value: 62 },
        ],
      },
      '机器：拧张力旋钮',
    ],
    [
      {
        surface: 'counter',
        items: [
          { kind: 'drag', id: 't1', icon: 'towel' },
          { kind: 'drag', id: 't2', icon: 'cup' },
          { kind: 'sign', id: 'in', text: '签到' },
        ],
        zone: { icon: 'hand', text: '递给他' },
      },
      '台面：递东西 + 签到',
    ],
  ];
  sec(
    'closeup',
    '手的特写 host.closeup（能玩：勾、签、拖、拧）',
    div('stage col', ...specs.map(([sp, c]) => cell(buildCloseup(sp, noop).el, c))),
  );
  for (const b of gal.querySelectorAll<HTMLElement>('#kit-s-closeup .k2c-board')) b.classList.add('inline');
}
