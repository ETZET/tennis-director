// 第 2 轮几幕（STAGES-2）的场景脚本共用：手在不在画面里、✕ / ✓ 在哪、一根手指拖一条线、按区够不够大。
import { stageHand, targets } from './_stage.mjs';

/** 手现在在哪、在不在画面里（着力点落在屏幕内） */
export const handIn = async (page) => {
  const h = await stageHand(page);
  const [W, H] = await page.evaluate(() => [innerWidth, innerHeight]);
  return { ...h, inside: !!h && h.x >= 0 && h.x <= W && h.y >= 0 && h.y <= H };
};

/** 框的 ✕ / ✓ 的中心 */
export const btnAt = (page, kind) =>
  page.evaluate((k) => {
    const all = [...document.querySelectorAll('.stg .stg-btns > *')];
    const b = k === 'ok' ? document.querySelector('.stg .k2c-ok') : all[all.length - 1];
    const r = b?.getBoundingClientRect();
    return r ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null;
  }, kind);

/** 一根手指从 a 拖到 b（n 步）；at(k) 在第 k 步时调（截图用） */
export async function dragLine(T, sleep, a, b, n = 16, at) {
  await T.send('touchStart', [{ x: a.x, y: a.y, id: 1 }]);
  for (let k = 1; k <= n; k++) {
    await T.send('touchMove', [{ x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n, id: 1 }]);
    await sleep(18);
    if (at) await at(k);
  }
  await T.send('touchEnd', []);
}

/** 这一幕的按区 / 按钮里小于 44 px 的（应该是空的） */
export const small = async (page) => (await targets(page)).filter((t) => t.w < 44 || t.h < 44);

/** 截一张，顺手记下手在哪、在不在画面里 */
export const shotHand = async (api, name) => {
  await api.shot(name);
  api.log(name, '手', await handIn(api.page));
};
