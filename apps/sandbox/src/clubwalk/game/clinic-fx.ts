// S6 加进场景的小物件（不改场景文件：建好挂到 host.scene 上，演出自己管显隐）。尺寸按设计纹素 0.09 米，形状少而圆（pixel-scene 的规矩）：
//   racket()       躺在穿线台柜台上的一把拍子（会员递过来的）
//   cone()         橙色锥桶 + 一道白环（坏了的设施旁边，"这儿有毛病"，不写字）
//   stuckBall()    卡在发球机嘴上的一个球
//   darkPanel(w,h) 盖住记分牌数字的一块黑板（"不亮"）
//   puddle(r)      喷雾泵旁边的一摊水（"漏"）
//   puff()         修错时冒一小团灰烟（自己往上飘、变淡，2 秒后消失）
//   chalkboard()   穿线间东墙上的小黑板，写了几条经验就有几道粉笔字
import * as THREE from 'three';
import type { ClinicKit } from './clinic-kit';

const T = 0.09;

export function createClinicFx(kit: ClinicKit) {
  const prep = (o: THREE.Object3D) => {
    kit.mats.prepare(o, { cast: true, receive: true });
    return o;
  };
  return {
    racket(): THREE.Object3D {
      const g = new THREE.Group();
      g.name = 's6:racket';
      // 拍框：扁的椭圆环（躺平），拍面：奶白的线床，拍柄：木 + 蓝手胶
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.022, 6, 18), kit.mat('counter'));
      ring.scale.set(1, 1.28, 1);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(0, 0.03, -0.14);
      const bed = new THREE.Mesh(new THREE.CircleGeometry(0.145, 16), kit.mat('signPaint'));
      bed.scale.set(1, 1.28, 1);
      bed.rotation.x = -Math.PI / 2;
      bed.position.set(0, 0.026, -0.14);
      const throat = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.03, 0.12), kit.mat('counter'));
      throat.position.set(0, 0.03, 0.08);
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.04, 0.2), kit.mat('ironwork'));
      handle.position.set(0, 0.03, 0.22);
      g.add(ring, bed, throat, handle);
      return prep(g);
    },
    cone(): THREE.Object3D {
      const g = new THREE.Group();
      g.name = 's6:cone';
      const base = new THREE.Mesh(new THREE.BoxGeometry(5 * T, T * 0.6, 5 * T), kit.mat('fabricStripe'));
      base.position.y = T * 0.3;
      const body = new THREE.Mesh(new THREE.ConeGeometry(1.8 * T, 7 * T, 8), kit.mat('fabricStripe'));
      body.position.y = T * 0.6 + 3.5 * T;
      const band = new THREE.Mesh(new THREE.CylinderGeometry(1.05 * T, 1.3 * T, 1.2 * T, 8), kit.mat('clothWhite'));
      band.position.y = T * 0.6 + 3.6 * T;
      g.add(base, body, band);
      return prep(g);
    },
    stuckBall(): THREE.Object3D {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), kit.mat('ball'));
      m.name = 's6:stuck';
      return prep(m);
    },
    darkPanel(w: number, h: number): THREE.Object3D {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.03), kit.mat('ironwork', { noShadowReceive: true }));
      m.name = 's6:dark';
      return prep(m);
    },
    puddle(r: number): THREE.Object3D {
      const m = new THREE.Mesh(new THREE.CircleGeometry(r, 14), kit.mat('jug', { noShadowReceive: true }));
      m.rotation.x = -Math.PI / 2;
      m.scale.set(1.3, 0.8, 1);
      m.position.y = 0.012;
      m.name = 's6:puddle';
      return prep(m);
    },
    /**
     * 穿线间墙上的小黑板（玩家攒下的经验）：木框 + 深色板面 + 一道道粉笔字（userData.setLines(n)：写了几条就亮几道，最多 8 道）。
     * 本地朝 +z（板面朝外），挂墙时自己转
     */
    chalkboard(): THREE.Object3D & { userData: { setLines(n: number): void } } {
      const g = new THREE.Group();
      g.name = 's6:chalkboard';
      const W = 0.78;
      const H = 0.56;
      const frame = new THREE.Mesh(new THREE.BoxGeometry(W + 0.08, H + 0.08, 0.04), kit.mat('counter'));
      const slate = new THREE.Mesh(new THREE.BoxGeometry(W, H, 0.02), kit.mat('ironwork', { noShadowReceive: true }));
      slate.position.z = 0.022;
      const ledge = new THREE.Mesh(new THREE.BoxGeometry(W * 0.9, 0.03, 0.07), kit.mat('counter'));
      ledge.position.set(0, -H / 2 - 0.05, 0.03);
      g.add(frame, slate, ledge);
      const lines: THREE.Mesh[] = [];
      for (let i = 0; i < 8; i++) {
        // 两列四行，长短不一（像写了半句话）
        const len = [0.26, 0.2, 0.3, 0.17][i % 4] + (i >= 4 ? -0.03 : 0);
        const m = new THREE.Mesh(
          new THREE.BoxGeometry(len, 0.026, 0.01),
          kit.mat('signPaint', { noShadowReceive: true }),
        );
        const col = i < 4 ? 0 : 1;
        m.position.set(-W / 2 + 0.06 + len / 2 + col * (W / 2), H / 2 - 0.09 - (i % 4) * 0.12, 0.036);
        m.visible = false;
        lines.push(m);
        g.add(m);
      }
      g.userData.setLines = (n: number) => {
        lines.forEach((m, i) => {
          m.visible = i < n;
        });
      };
      return prep(g) as THREE.Object3D & { userData: { setLines(n: number): void } };
    },
    /**
     * 穿线间东墙上的线架（开方用的实物）：一块木搁板，上面一卷奶白的软线、一卷深灰的硬线，一个装避震器的小木盒（露出几颗橙色的头），
     * 一卷握把皮。本地朝 +z（正面朝外），挂墙时自己转。白模级别，给美术代理
     */
    stringShelf(): THREE.Object3D {
      const g = new THREE.Group();
      g.name = 's6:string-shelf';
      const board = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.04, 0.2), kit.mat('counter'));
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.32, 0.02), kit.mat('counter'));
      back.position.set(0, 0.14, -0.09);
      g.add(board, back);
      const spool = (x: number, key: 'clothWhite' | 'ironwork') => {
        const s = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.09, 12), kit.mat(key));
        s.rotation.z = Math.PI / 2;
        s.position.set(x, 0.08, 0.01);
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.015, 12), kit.mat('counter'));
        hub.rotation.z = Math.PI / 2;
        hub.position.set(x - 0.05, 0.08, 0.01);
        const hub2 = hub.clone();
        hub2.position.x = x + 0.05;
        g.add(s, hub, hub2);
      };
      spool(-0.22, 'clothWhite');
      spool(-0.05, 'ironwork');
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.06, 0.1), kit.mat('counter'));
      box.position.set(0.11, 0.05, 0.02);
      g.add(box);
      for (let i = 0; i < 3; i++) {
        const nub = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.02, 0.025), kit.mat('fabricStripe'));
        nub.position.set(0.08 + i * 0.03, 0.09, 0.02 + (i % 2) * 0.02);
        g.add(nub);
      }
      const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.07, 10), kit.mat('ironwork'));
      grip.position.set(0.24, 0.055, 0.02);
      g.add(grip);
      return prep(g);
    },
    puff(): THREE.Object3D & { userData: { age: number } } {
      const g = new THREE.Group();
      for (let i = 0; i < 3; i++) {
        const b = new THREE.Mesh(
          new THREE.BoxGeometry(0.16 - i * 0.03, 0.14 - i * 0.03, 0.16 - i * 0.03),
          kit.mat('rockCool'),
        );
        b.position.set((i - 1) * 0.09, i * 0.12, (i % 2) * 0.05);
        g.add(b);
      }
      g.name = 's6:puff';
      g.userData.age = 0;
      return prep(g) as THREE.Object3D & { userData: { age: number } };
    },
  };
}

export type ClinicFx = ReturnType<typeof createClinicFx>;
