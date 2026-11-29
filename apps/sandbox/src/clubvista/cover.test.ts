import { describe, expect, it } from 'vitest';
import { exitIn, interiorView } from './cover';
import { house2f } from './map-house2f';
import { houseb1 } from './map-houseb1';
import { lobby } from './map-lobby';

describe('室内图的镜头范围（cover.ts）', () => {
  it('会所三层：东西到外墙外沿，北边到北墙墙头，南北至少 30 米', () => {
    for (const def of [lobby, house2f, houseb1]) {
      const v = interiorView(def);
      expect(v, def.id).not.toBeNull();
      if (!v) continue;
      // 外墙 x 4.4…23.6（X0 − T … X1 + T）；1F 加了东翼（球员门诊，CLINIC-SPACE）到 32.0（XE + T）
      expect(Math.abs(v.x0 - 4.4)).toBeLessThan(0.1);
      expect(Math.abs(v.x1 - (def.id === 'lobby' ? 32.0 : 23.6))).toBeLessThan(0.1);
      // 北墙（z 3.4…4，高 2.6）的墙头在画面上是 z ≈ 0.8
      expect(v.z0).toBeLessThan(1.2);
      expect(v.z0).toBeGreaterThan(0.5);
      expect(v.z1 - v.z0).toBeGreaterThan(30);
    }
  });
  it('室外图不算', () => {
    expect(interiorView({ ...lobby, interior: false })).toBeNull();
  });
  it('墙外的出口挪进门洞，范围里的不动', () => {
    const v = interiorView(lobby);
    expect(v).not.toBeNull();
    if (!v) return;
    for (const ex of lobby.exits) {
      const p = exitIn(ex, v);
      expect(p[0]).toBeGreaterThanOrEqual(v.x0);
      expect(p[0]).toBeLessThanOrEqual(v.x1);
      expect(p[1]).toBeLessThanOrEqual(v.z1);
    }
    const lift = lobby.exits.find((e) => e.to === 'house2f' && e.entry === 'fromLift');
    if (lift) expect(exitIn(lift, v)).toEqual(lift.at);
  });
});
