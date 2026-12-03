// 门诊楼三张图的契约（docs/lab/2026-12-01-clinic-demo/README.md 的锚点名字）：名字一个不少、房间槽的摆件都登记过、室内图算得出镜头范围。
import { describe, expect, it } from 'vitest';
import { exitIn, interiorView } from './cover';
import { CLINIC_SLOTS, clinic, STAIRS_EXIT } from './map-clinic';
import { ROOM_OF, roomProps, useSpot, xraySpots } from './map-clinic-rooms';
import { CLINIC2F_SLOT, clinic2f } from './map-clinic2f';
import { yard } from './map-yard';
import { MAPS } from './maps';

const ANCHORS: Record<string, string[]> = {
  clinic: [
    'door-front',
    'start',
    'desk',
    'call-board',
    ...[1, 2, 3, 4, 5, 6].map((i) => `wait-${i}`),
    'exam-stand',
    'exam-tablet',
    'exam-bed',
    'treadmill',
    'treadmill-stand',
    'physio-bed-1',
    'physio-bed-2',
    'blackboard',
    'physio-cart',
    'stringer',
    'stringer-stand',
    'store-window',
    'store-manual',
    'store-shelf-a',
    'store-shelf-b',
    'store-shelf-c',
    'store-fridge',
    'store-pump',
    'slot-a',
    'slot-b',
    'slot-a-sign',
    'slot-b-sign',
    'xray-machine',
    'xray-bed',
    'xray-panel',
    'stairs',
    'door-back',
  ],
  clinic2f: ['stairs-top', 'surgery-table', 'surgery-surgeon', 'surgery-lamp', 'recover-bed', 'slot-c', 'slot-c-sign'],
  yard: ['door-back', 'court', 'serve-spot', 'tripod', 'coach-spot', 'bench'],
};

describe('门诊楼的图（MAP）', () => {
  it('登记在 maps.ts 里', () => {
    for (const id of ['clinic', 'clinic2f', 'yard'])
      expect(
        MAPS.some((m) => m.id === id),
        id,
      ).toBe(true);
  });
  it('锚点名字一个不少、不重名', () => {
    for (const def of [clinic, clinic2f, yard]) {
      const ids = (def.spots ?? []).map((s) => s.id);
      for (const a of ANCHORS[def.id]) expect(ids, `${def.id}:${a}`).toContain(a);
      expect(new Set(ids).size, def.id).toBe(ids.length);
    }
  });
  it('出口：后门 ↔ 后院、正门 = 回家；楼梯口开局没挂（二楼没盖）', () => {
    expect(clinic.exits.some((e) => e.to === 'yard' && yard.entries[e.entry])).toBe(true);
    expect(clinic.exits.some((e) => e.to === 'home')).toBe(true);
    expect(clinic.exits).not.toContain(STAIRS_EXIT);
    expect(clinic2f.entries[STAIRS_EXIT.entry]).toBeTruthy();
    expect(yard.exits.some((e) => e.to === 'clinic' && clinic.entries[e.entry])).toBe(true);
    expect(clinic2f.exits.some((e) => e.to === 'clinic' && clinic.entries[e.entry])).toBe(true);
  });
  it('开局两间空屋 + 二楼一间空屋：摆件都登记在槽上，各有一块待建牌', () => {
    for (const [def, keys] of [
      [clinic, ['a', 'b']],
      [clinic2f, ['c']],
    ] as const)
      for (const k of keys) {
        const ps = def.props.filter((p) => ROOM_OF.get(p) === k);
        expect(
          ps.some((p) => p.a === 'clinic2-build-sign'),
          `${def.id} 槽 ${k}`,
        ).toBe(true);
      }
  });
  it('每种房间都摆得出来，影像室的锚点落在那间屋里', () => {
    for (const s of [CLINIC_SLOTS.a, CLINIC_SLOTS.b, CLINIC2F_SLOT])
      for (const kind of ['empty', 'building', 'xray', 'surgery', 'kitchen', 'quiet'] as const) {
        const ps = roomProps('a', s, kind);
        expect(ps.length).toBeGreaterThan(1);
        for (const p of ps) expect(ROOM_OF.get(p)).toBe('a');
      }
    for (const sp of xraySpots(CLINIC_SLOTS.b)) {
      expect(sp.at[0]).toBeGreaterThan(CLINIC_SLOTS.b.x0);
      expect(sp.at[0]).toBeLessThan(CLINIC_SLOTS.b.x1);
    }
  });
  it('建成的房有 slot-<槽>-use（病人站 / 坐的地方，落在屋里），空屋、施工中没有', () => {
    for (const k of ['a', 'b'] as const) {
      const s = CLINIC_SLOTS[k];
      expect(useSpot(k, s, 'empty')).toBeNull();
      expect(useSpot(k, s, 'building')).toBeNull();
      for (const kind of ['xray', 'kitchen', 'quiet'] as const) {
        const sp = useSpot(k, s, kind);
        expect(sp?.id).toBe(`slot-${k}-use`);
        if (!sp) continue;
        expect(sp.at[0]).toBeGreaterThan(s.x0);
        expect(sp.at[0]).toBeLessThan(s.x1);
        expect(sp.at[1]).toBeGreaterThan(s.z0);
        expect(sp.at[1]).toBeLessThan(s.z1 - 1.3);
      }
    }
  });
  it('室内图（1F、2F）算得出镜头范围，墙外的出口挪进门洞', () => {
    for (const def of [clinic, clinic2f]) {
      const v = interiorView(def);
      expect(v, def.id).not.toBeNull();
      if (!v) continue;
      for (const ex of def.exits) {
        const p = exitIn(ex, v);
        expect(p[0]).toBeGreaterThanOrEqual(v.x0);
        expect(p[0]).toBeLessThanOrEqual(v.x1);
      }
    }
    expect(interiorView(yard)).toBeNull();
  });
  it('MAP-3：出口各有自己的剪影和方向（正门 = 回家、后门 = 球拍、上楼 / 下楼 = 台阶）', () => {
    const by = (def: typeof clinic, to: string) => def.exits.find((e) => e.to === to);
    expect(by(clinic, 'home')?.icon).toBe('home');
    expect(by(clinic, 'yard')?.icon).toBe('yard');
    expect(STAIRS_EXIT.icon).toBe('stairs-up');
    expect(by(clinic2f, 'clinic')?.icon).toBe('stairs-down');
    expect(by(yard, 'clinic')?.icon).toBe('clinic');
    for (const e of [...clinic.exits, STAIRS_EXIT, ...clinic2f.exits, ...yard.exits]) expect(e.way, e.to).toBeTruthy();
  });
  it('MAP-3：镜头范围四边放出去（viewPad），正门出口不贴画面下沿', () => {
    for (const def of [clinic, clinic2f]) {
      const v = interiorView(def);
      const bare = interiorView({ ...def, viewPad: 0 });
      expect(v && bare, def.id).toBeTruthy();
      if (!v || !bare) continue;
      expect(v.x0).toBeLessThan(bare.x0 - 1);
      expect(v.x1).toBeGreaterThan(bare.x1 + 1);
    }
    const v = interiorView(clinic);
    const home = clinic.exits.find((e) => e.to === 'home');
    expect(v && home).toBeTruthy();
    if (v && home) expect(v.z1 - home.at[1]).toBeGreaterThanOrEqual(2);
  });
  it('MAP-3：诊室的隔壁就是器材库、体能室（打气筒、冰柜、货架离诊室平板 ≤ 9 米直线）', () => {
    const at = (id: string) => clinic.spots?.find((s) => s.id === id)?.at ?? [0, 0];
    const t = at('exam-tablet');
    for (const id of [
      'store-shelf-a',
      'store-shelf-b',
      'store-shelf-c',
      'store-fridge',
      'store-pump',
      'treadmill-stand',
    ])
      expect(Math.hypot(at(id)[0] - t[0], at(id)[1] - t[1]), id).toBeLessThan(9);
  });
});
