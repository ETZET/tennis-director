// INTEG-2：发票合行（integ-logic.ts 的 invoiceRows）。
import { describe, expect, it } from 'vitest';
import { invoiceRows } from './integ-logic';

describe('INTEG-2 发票', () => {
  it('发票：同一账目同一句合成一行、第一次出现的标出来', () => {
    const rows = invoiceRows(
      [
        { f: 's5', key: 'ticket.a', text: '巡查', amount: 40 },
        { f: 's1', key: 'bonus', text: '准时开场', amount: 12 },
        { f: 's5', key: 'ticket.a', text: '巡查', amount: 40 },
      ],
      ['s1.bonus'],
    );
    expect(rows).toEqual([
      { f: 's5', key: 'ticket.a', text: '巡查', amount: 80, n: 2, fresh: false },
      { f: 's1', key: 'bonus', text: '准时开场', amount: 12, n: 1, fresh: true },
    ]);
  });
});
