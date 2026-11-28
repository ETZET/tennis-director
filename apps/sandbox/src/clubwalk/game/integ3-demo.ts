// INTEG-3 的前台示范（?gesture=1；默认不挂）：把毛巾从柜台拖到客人身上 = 递过去，他当场说一句（host.say）。
//   起点一：柜台台面上那叠毛巾（总监站在柜台里、够得着时），按住拖。
//   起点二：手里拿着的毛巾（拿 / 放那一格按住拖）。
//   能收的：柜台前那位客人（前台的 life.game.atCounter，不在演员表里）+ 附近演员表的人（host.handoff 默认的）。
// 一班进行中、递给柜台前那位：走前台原来的"拿一条 → 递过去"（play.get('desk-stock').onPickUp → play.get('desk-serve').onUse），
// 评分、对错照旧由前台算（同按动作键）；别的时候是示范：台面少一条，他接过去说一句。前台的玩法逻辑不改（JOBS-B 接）。
import * as THREE from 'three';
import type { Play } from '../../clubsite/play';
import type { GameHost } from './host';
import type { HandMount } from './integ3';

const TXT = {
  thanks: '正要这个，*毛巾*',
  thanks2: '谢了，正好擦汗',
};

/** 前台的 life（duck type：clubdesk/scene.ts 的 Region 上挂着 life） */
interface DeskLifeLike {
  game: { atCounter(): THREE.Object3D | null; raw(): { wave: number; left: number } };
}

export function mountIntegDemo(host: GameHost, hand: HandMount) {
  let counter: THREE.Object3D | null = null;
  let life: DeskLifeLike | null = null;
  host.onRegion((id, v) => {
    if (id !== 'clubdesk') return;
    counter = v.root.getObjectByName('slot:desk-counter') ?? null;
    life = ((v.region as unknown as { life?: DeskLifeLike }).life ?? null) as DeskLifeLike | null;
  });
  const towels = () => (counter?.userData.towels?.() as number | undefined) ?? 0;
  const stackAt = new THREE.Vector3();
  /** 台面上那叠毛巾的顶（世界点） */
  const stack = (): THREE.Vector3 | null => {
    const c = counter;
    if (!c?.parent || towels() <= 0) return null;
    const sp = c.userData.spots as { towels?: number[]; towelH?: number } | undefined;
    const t = sp?.towels ?? [-0.7, 1.05, 0];
    stackAt.set(t[0], t[1] + towels() * (sp?.towelH ?? 0.08), t[2]);
    return c.localToWorld(stackAt);
  };
  const guest = () => life?.game.atCounter() ?? null;
  // 柜台前那位客人能收
  hand.handTargets(() => {
    const g = guest();
    return g ? [{ id: 'desk:guest', obj: g }] : [];
  });

  /** 一班进行中、递给柜台前那位：同按动作键（前台自己算对错） */
  const viaDesk = (p: Play, to: THREE.Object3D, fromHand: boolean): boolean => {
    if (to !== guest()) return false;
    const stock = p.get('desk-stock');
    const serve = p.get('desk-serve');
    if (!serve?.onUse) return false;
    if (!fromHand) {
      if (!stock?.onPickUp || !(stock.canPickUp?.(p.state()) ?? false)) return false;
      stock.onPickUp(p);
    }
    if (!(serve.canUse?.(p.state()) ?? true)) return false;
    serve.onUse(p);
    return true;
  };
  const near = (s: { x: number; z: number }, a: THREE.Vector3 | null, r: number) =>
    !!a && Math.hypot(a.x - s.x, a.z - s.z) <= r;

  hand.handoff({
    id: 'i3:desk-stack',
    thing: 'towel',
    icon: 'towel',
    at: stack,
    px: 44,
    // 站在柜台里、够得着那叠
    can: (s) => !s.held && near(s, stack(), 2.4),
    give: (to, p) => {
      if (viaDesk(p, to.obj, false)) return true;
      const n = towels();
      if (n <= 0) return false;
      counter?.userData.setTowels?.(n - 1);
      host.say(to.obj, TXT.thanks, 'happy');
      return true;
    },
  });
  for (const pre of ['tw1-', 'towel-'])
    hand.handoff({
      id: `i3:held-${pre}`,
      thing: 'towel',
      icon: 'towel',
      held: pre,
      give: (to, p) => {
        if (pre === 'tw1-' && viaDesk(p, to.obj, true)) return true;
        p.take()?.remove();
        host.say(to.obj, TXT.thanks2, 'happy');
        return true;
      },
    });
}
