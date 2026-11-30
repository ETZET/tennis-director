// INTEG-3（动作搬到世界里）的无画面检查：点东西直接开始（够得着直接做、够不着走过去再做、tapToUse:false、onTap 钩子、中途按住别处取消）、
// play.approach、工具手势的登记（最长前缀）、边走边画（trail + trailGesture）、按住一块地（holdGesture）、拖东西到人身上（handoff）。
// 相机：正上方往下看的正交相机，1 米 = 10 CSS 像素（x 往右、z 往下），画面 390×844。
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createPlay, type PipeLike, type Play } from './control';
import { holdGesture, trailGesture } from './gesture';

const W = 390;
const H = 844;
const DT = 1 / 60;
// control.ts 的镜头前引看竖屏 / 横屏（node 里没有 window）
Object.assign(globalThis, { innerWidth: W, innerHeight: H });

function testPipe(): PipeLike {
  const cam = new THREE.OrthographicCamera(-W / 20, W / 20, H / 20, -H / 20, 0.1, 200);
  cam.position.set(W / 20, 50, H / 20);
  cam.up.set(0, 0, -1);
  cam.lookAt(W / 20, 0, H / 20);
  cam.updateMatrixWorld(true);
  cam.updateProjectionMatrix();
  return {
    rig: { target: new THREE.Vector3(), yaw: 0, pitch: Math.PI / 2, metersPerTexel: 0.1 },
    px: 1,
    lowSize: new THREE.Vector2(W, H),
    camera: cam,
    pickGround: (x, y) => new THREE.Vector3(x / 10, 0, y / 10),
  };
}

function testPlay(start: [number, number] = [5, 5]) {
  const scene = new THREE.Scene();
  const director = new THREE.Object3D();
  const play = createPlay({
    scene,
    pipe: testPipe(),
    director,
    start,
    nav: { groundAt: () => 0, bounds: { x0: 0, x1: 39, z0: 0, z1: 84 } },
    // 相机不跟（固定的测试相机）
    camera: { dead: [1000, 1000] },
  });
  let t = 0;
  const run = (sec: number) => {
    for (let i = 0; i < Math.round(sec / DT); i++) {
      t += DT;
      play.update(DT, t);
    }
  };
  return { play, scene, run };
}
/** 世界点 → 屏幕（这台测试相机：1 米 10 像素） */
const scr = (x: number, z: number) => [x * 10, z * 10] as const;

describe('测试相机', () => {
  it('投影和 pickGround 对得上', () => {
    const { play } = testPlay();
    const p = play.project(new THREE.Vector3(12, 0, 30), W, H);
    expect(p.x).toBeCloseTo(120, 0);
    expect(p.y).toBeCloseTo(300, 0);
  });
});

describe('点东西直接开始', () => {
  const crank = (play: Play, at: [number, number], o: Partial<Parameters<Play['add']>[0]> = {}) => {
    const used: number[] = [];
    play.add({
      id: 'crank',
      at: () => new THREE.Vector3(at[0], 0.5, at[1]),
      radius: 1.2,
      label: '摇网',
      onUse: () => used.push(1),
      ...o,
    });
    return used;
  };

  it('够得着：点了马上做（同按动作键）', () => {
    const { play } = testPlay([5, 5]);
    const used = crank(play, [5.8, 5]);
    play.tapScreen(...scr(5.8, 5), W, H);
    expect(used.length).toBe(1);
  });

  it('够不着：自己走过去，到了再做；路上有"脚下一圈"', () => {
    const { play, run } = testPlay([5, 5]);
    const used = crank(play, [15, 5]);
    play.tapScreen(...scr(15, 5), W, H);
    expect(used.length).toBe(0);
    run(0.2);
    expect(play.ui().goal).not.toBeNull();
    run(5);
    expect(used.length).toBe(1);
    expect(play.ui().goal).toBeNull();
    expect(Math.hypot(play.state().x - 15, play.state().z - 5)).toBeLessThan(1.2);
  });

  it('中途手指按住别处 = 取消', () => {
    const { play, run } = testPlay([5, 5]);
    const used = crank(play, [20, 5]);
    play.tapScreen(...scr(20, 5), W, H);
    run(0.5);
    play.setPointer({ x: 50, y: 400, w: W, h: H });
    run(0.3);
    play.setPointer(null);
    run(6);
    expect(used.length).toBe(0);
  });

  it('tapToUse: false = 点它当点地面（走过去，不做事）', () => {
    const { play, run } = testPlay([5, 5]);
    const used = crank(play, [10, 5], { tapToUse: false });
    play.tapScreen(...scr(10, 5), W, H);
    run(4);
    expect(used.length).toBe(0);
    expect(play.state().x).toBeGreaterThan(9);
  });

  it('onTap 钩子：接了就不按动作键；返回 false = 照旧按', () => {
    const { play } = testPlay([5, 5]);
    const taps: number[] = [];
    const used = crank(play, [5.8, 5], { onTap: () => void taps.push(1) });
    play.tapScreen(...scr(5.8, 5), W, H);
    expect([taps.length, used.length]).toEqual([1, 0]);
    const used2 = crank(play, [5.8, 5], { onTap: () => false });
    play.tapScreen(...scr(5.8, 5), W, H);
    expect(used2.length).toBe(1);
  });

  it('点远处地上的东西 = 走过去拿起；够得着的大东西直接拿', () => {
    const { play, run } = testPlay([5, 5]);
    const mat = play.addItem({ id: 'drag-mat', name: '拖垫', obj: new THREE.Object3D(), radius: 2.3 });
    mat.place(14, 5);
    play.tapScreen(...scr(14, 5), W, H);
    run(5);
    expect(play.held()?.id).toBe('drag-mat');
    play.drop();
    run(1);
    // 站在 1.5 米外点它：直接拿（不用先走到它中心）
    const m2 = play.item('drag-mat');
    m2?.place(play.state().x + 1.5, play.state().z);
    play.tapScreen(...scr(play.state().x + 1.5, play.state().z), W, H);
    run(1);
    expect(play.held()?.id).toBe('drag-mat');
  });

  it('play.approach：够得着马上做，够不着走过去再做', () => {
    const { play, run } = testPlay([5, 5]);
    const hits: string[] = [];
    play.approach({ at: () => new THREE.Vector3(5.5, 0, 5), radius: 1 }, () => hits.push('near'));
    expect(hits).toEqual(['near']);
    expect(play.approach({ at: () => new THREE.Vector3(18, 0, 9), radius: 1 }, () => hits.push('far'))).toBe(true);
    run(0.5);
    expect(hits).toEqual(['near']);
    run(6);
    expect(hits).toEqual(['near', 'far']);
  });
});

describe('工具手势', () => {
  it('没拿东西 / 拿着没登记的 = null；几条前缀对上 = 最长的', () => {
    const { play } = testPlay();
    const a = { down: () => true };
    const b = { down: () => true };
    play.toolGesture('tw', a);
    play.toolGesture('tw1-', b);
    expect(play.gestureFor()).toBeNull();
    const it = play.addItem({ id: 'tw1-0', name: '毛巾', obj: new THREE.Object3D() });
    play.give(it);
    expect(play.gestureFor()).toBe(b);
    const off = play.toolGesture('tw1-', null);
    off();
    expect(play.gestureFor()).toBe(a);
    const broom = play.addItem({ id: 'broom', name: '扫帚', obj: new THREE.Object3D() });
    play.give(broom);
    expect(play.gestureFor()).toBeNull();
  });

  it('边走边画：总监沿着画的 S 形走，抬手以后走完', () => {
    const { play, run } = testPlay([5, 10]);
    const g = trailGesture(play);
    const path: THREE.Vector3[] = [];
    const pt = (x: number, z: number) => {
      const p = play.fingerAt(...scr(x, z), W, H);
      return p;
    };
    expect(g.down(pt(5, 10))).not.toBe(false);
    path.push(new THREE.Vector3(5, 0, 10));
    // S 形：x 5 → 15，z 按正弦摆 ±3
    const visited: [number, number][] = [];
    for (let i = 1; i <= 40; i++) {
      const x = 5 + i * 0.25;
      const z = 10 + Math.sin(i * 0.25) * 3;
      path.push(new THREE.Vector3(x, 0, z));
      g.move?.(pt(x, z), path);
      run(0.06);
      visited.push([play.state().x, play.state().z]);
    }
    expect(play.ui().trail.length).toBeGreaterThan(0);
    g.up?.(pt(15, 10 + Math.sin(10) * 3), path);
    run(8);
    const s = play.state();
    expect(Math.hypot(s.x - 15, s.z - (10 + Math.sin(10) * 3))).toBeLessThan(0.4);
    // 走过的点离画的线都近（沿着走，不是直线插过去）
    const curve = (x: number) => 10 + Math.sin((x - 5) * 1) * 3;
    run(0);
    for (const [x, z] of visited) if (x > 6 && x < 14) expect(Math.abs(z - curve(x))).toBeLessThan(1.0);
    expect(play.ui().trail.length).toBe(0);
  });

  it('边走边画 lead：总监走在线后面 lead 米（刷头落在手指画的线上）', () => {
    const { play, run } = testPlay([20, 10]);
    const g = trailGesture(play, { lead: 1.5 });
    const path: THREE.Vector3[] = [new THREE.Vector3(20, 0, 12)];
    expect(g.down(play.fingerAt(...scr(20, 12), W, H))).not.toBe(false);
    for (let z = 12.5; z <= 20; z += 0.5) {
      path.push(new THREE.Vector3(20, 0, z));
      g.move?.(play.fingerAt(...scr(20, z), W, H), path);
    }
    g.up?.(play.fingerAt(...scr(20, 20), W, H), path);
    run(10);
    expect(play.state().x).toBeCloseTo(20, 1);
    expect(Math.abs(play.state().z - 18.5)).toBeLessThan(0.12);
  });

  it('边走边画：where 不接 = 退回按住走', () => {
    const { play } = testPlay();
    const g = trailGesture(play, { where: (x) => x > 20 });
    expect(g.down(play.fingerAt(...scr(5, 5), W, H))).toBe(false);
    expect(g.down(play.fingerAt(...scr(25, 5), W, H))).not.toBe(false);
  });

  it('按住一块地：站着往手指下面干，够不着才挪；抬手 aim(null)', () => {
    const { play, run } = testPlay([5, 5]);
    const aims: (THREE.Vector3 | null)[] = [];
    let on = 0;
    const hose = play.addItem({
      id: 'hose',
      name: '水管',
      obj: new THREE.Object3D(),
      use: { label: '浇水', holdSpeed: 0.8, onHold: () => true, onUse: () => void on++ },
    });
    play.give(hose);
    const g = holdGesture(play, {
      reach: 4,
      aim: (p) => aims.push(p ? p.clone() : null),
      onStart: () => play.useHeld(true),
      onEnd: () => play.useHeld(false),
    });
    expect(g.down(play.fingerAt(...scr(7, 5), W, H))).not.toBe(false);
    run(1);
    expect(play.state().holding).toBe('hose');
    expect(on).toBe(1);
    // 两米以内：不挪
    expect(Math.hypot(play.state().x - 5, play.state().z - 5)).toBeLessThan(0.05);
    // 转身对着手指
    expect(play.state().yaw).toBeCloseTo(Math.PI / 2, 1);
    // 挪到 10 米外：总监往那边挪到 4 米以内
    g.move?.(play.fingerAt(...scr(15, 5), W, H), []);
    run(12);
    expect(15 - play.state().x).toBeLessThanOrEqual(4.05);
    g.up?.(play.fingerAt(...scr(15, 5), W, H), []);
    expect(aims[aims.length - 1]).toBeNull();
    expect(play.state().holding).toBe('');
  });
});

describe('拖东西到人身上', () => {
  it('松手在人身上 = give(人)；松手在别处 = 放回；起点按投影命中', () => {
    const { play, scene } = testPlay([5, 5]);
    const guest = new THREE.Object3D();
    guest.position.set(7.5, 0, 5);
    scene.add(guest);
    // 远的那个（> 3 米）不出圈
    const far = new THREE.Object3D();
    far.position.set(5, 0, 12);
    scene.add(far);
    const given: string[] = [];
    play.handoff.targets(() => [
      { id: 'g1', obj: guest },
      { id: 'far', obj: far },
    ]);
    const stackAt = new THREE.Vector3(6, 1, 5);
    play.handoff.source({
      id: 't:stack',
      thing: 'towel',
      at: () => stackAt,
      give: (to) => void given.push(to.id),
    });
    const [sx, sy] = [play.project(stackAt, W, H).x, play.project(stackAt, W, H).y];
    const src = play.handoff.hitSource(sx + 5, sy, W, H);
    expect(src?.id).toBe('t:stack');
    expect(play.handoff.hitSource(sx + 80, sy, W, H)).toBeNull();
    if (!src) return;
    // 拖到别处
    play.handoff.begin(src, sx, sy, W, H);
    play.handoff.move(200, 600);
    expect(play.handoff.ui()?.over).toBeNull();
    expect(play.handoff.end(200, 600)).toBe('back');
    expect(given).toEqual([]);
    // 拖到他身上（腰那儿）
    const waist = play.project(new THREE.Vector3(7.5, 0.9, 5), W, H);
    play.handoff.begin(src, sx, sy, W, H);
    play.handoff.move(waist.x, waist.y);
    expect(play.handoff.ui()?.over?.id).toBe('g1');
    expect(play.handoff.ui()?.targets.length).toBe(1);
    expect(play.handoff.end(waist.x, waist.y)).toBe('given');
    expect(given).toEqual(['g1']);
    expect(play.handoff.ui()).toBeNull();
  });

  it('手里的东西：heldSource 按 id 前缀；give 返回 false = 放回', () => {
    const { play, scene } = testPlay([5, 5]);
    const guest = new THREE.Object3D();
    guest.position.set(7, 0, 5);
    scene.add(guest);
    play.handoff.targets(() => [{ id: 'g1', obj: guest }]);
    play.handoff.source({ id: 't:held', thing: 'towel', held: 'tw1-', give: () => false });
    expect(play.handoff.heldSource()).toBeNull();
    play.give(play.addItem({ id: 'tw1-0', name: '毛巾', obj: new THREE.Object3D() }));
    const src = play.handoff.heldSource();
    expect(src?.id).toBe('t:held');
    if (!src) return;
    const w = play.project(new THREE.Vector3(7, 1, 5), W, H);
    play.handoff.begin(src, 300, 780, W, H);
    expect(play.handoff.end(w.x, w.y)).toBe('back');
  });
});
