// 门诊 · 穿手术服的人（MAP-3，评判：外科医生要一套手术服）：同一套 Q 版骨骼（clubsite/people），一身手术绿 ——
// 绿色的圆帽（cap 发型的帽子）、绿上衣、绿长裤、白鞋，脸下半一块浅蓝的口罩（借 rig 的"胡子"那块色块）。
// 这里是手术室里的演出摆件（器械台边站着的护士 / 助手）；真正上台的外科医生是演员表里的人，换衣服的清单报给 lead（docs/lab/2026-12-01-clinic-demo/README.md）。
// 变体：v0 浅肤色、v1 深肤色。姿势同别的人（userData.pose；摆件 pose 'idle'）。原点 = 脚底中心。
import type * as THREE from 'three';
import { wrapPerson } from '../../clubsite/people/person';
import { matOr, PERSON } from '../../clubsite/people/props';
import { buildPerson } from '../../clubsite/people/rig/rig';
import type { BaseCtx } from '../../clubsite/render/ctx';
import type { AssetCtx } from '../ctx';

type Opts = Parameters<BaseCtx['mat']>[1];

export function build(ctx0: AssetCtx): THREE.Object3D {
  const ctx = ctx0 as unknown as BaseCtx;
  const P = PERSON as Opts;
  const m = (key: Parameters<BaseCtx['mat']>[0]) => ctx.mat(key, P);
  // 手术绿：偏青的中绿（比病号服、毛巾的青绿深一档，一身同色读成"一套衣服"）
  const scrub = matOr(ctx, 'clinicScrub', [0x6cc0a4, 0x4c9c8c, 0x2e6070]);
  const mask = matOr(ctx, 'clinicMask', [0xd4eaf4, 0xa8c4dc, 0x5e7494]);
  const v1 = ((ctx.variant % 2) + 2) % 2 === 1;
  const root = buildPerson(
    ctx,
    {
      skin: m(v1 ? 'skinDark' : 'skinLight'),
      hair: ctx.mat('hair', { ...P, edge: 0.25, convex: 0 } as Opts),
      shirt: scrub,
      bottom: scrub,
      bottomKind: 'pants',
      shoes: m('clothWhite'),
      hairStyle: 'cap',
      cap: scrub,
      mustache: mask,
      hold: { kind: 'racket', frame: m('clothRed'), strings: m('clothWhite'), grip: m('hair'), ball: ctx.mat('ball') },
    },
    `clinic2-scrubs-v${ctx.variant}`,
  );
  return wrapPerson(ctx, root, { hasRacket: true, defaultProp: null });
}
