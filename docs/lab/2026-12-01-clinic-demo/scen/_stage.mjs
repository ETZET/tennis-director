// 新几幕的场景脚本共用（STAGES）：按区（hands.ts 的 rig.zone → [data-zone=名字]）在屏幕上哪、手在哪、按钮够不够大。
export const zoneAt = (page, name) =>
  page.evaluate((n) => {
    const e = [...document.querySelectorAll(`[data-zone="${n}"]`)].find((x) => x.getBoundingClientRect().width > 0 && x.style.display !== 'none');
    if (!e) return null;
    const r = e.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height };
  }, name);

/** 手现在在屏幕哪（每一幕把 rig.where 挂在 window.__hand） */
export const stageHand = (page) => page.evaluate(() => window.__hand?.() ?? null);

/** 这一幕所有按区、按钮的尺寸（≥ 44 px 的门槛） */
export const targets = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('.stg [data-zone], .stg button')]
      .filter((e) => e.getBoundingClientRect().width > 0 && getComputedStyle(e).display !== 'none')
      .map((e) => {
        const r = e.getBoundingClientRect();
        return { what: e.dataset.zone ?? e.className, w: Math.round(r.width), h: Math.round(r.height) };
      }),
  );
