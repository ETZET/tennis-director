// 收盘存支票（STAGES-2，docs/lab/2026-12-01-clinic-demo/stages.md；clinic.md 第 3 节"去前台存支票"、第 8 节第 1 条）：
// 取代浮在地图上的"存支票"卡片。整屏是前台台面的特写：上面一台存款机（斜面上一块余额小屏、一道亮着的存款槽、旁边出回单的口），
// 台面上今天收的一叠支票（几张 = 参数，叠得多厚就是今天治了几位）、右边一枚日期章在印泥上，左边一支拴着链子的笔、一只小铃、一碟零钱。
// 总监的手：捏住那一叠拖进槽里（一下拖完整叠）→ 支票一张张被吞进去，小屏上的余额从旧数一格格跳到新数 → 回单吐出来 →
// 手拿起日期章盖在回单上（"已存"一个红圈）→ 收。两下。
// 只写机器上的事实：支票上的人名和数、屏上的余额；不写"今天赚得不错"。存多少由调用方给（SIM 的 deposit），这里只演、只报。
// ART-3（judge-r2 评判 B：存支票背景空、东西小而散）：镜头拉近（竖屏一屏宽 1.0 → 0.74 米，存款机占满一屏宽），
// 台面上的东西收成一簇围着那一叠支票：印泥 + 日期章在右手边、小铃在机器左前、零钱碟和存款单、拴链的笔在下面一角。
import * as THREE from 'three';
import type { StageSpec } from '../../clubsite/stage/stage';
import { COL, FACE, noCast, ROUND, sk, TOP } from '../../clubvista/assets/stage-kit';
import { canvasScreen, mountHand, pixFontReady, pixText, type Screen } from './hands';
import type { StageDeps } from './stages';

export const BANK_TXT = { title: '存支票', stamped: '已存' };

/** 一张支票：谁付的（名字写在支票上）、多少 */
export interface BankCheck {
  id: string;
  /** 付款人（支票抬头上的名字）；不给 = 空着 */
  who?: string;
  amount: number;
}

export interface BankResult {
  /** 存了几张 */
  count: number;
  /** 一共多少 */
  total: number;
  /** 存完以后的余额（旧余额 + total） */
  balance: number;
}

export interface BankOpts {
  checks: BankCheck[];
  /** 存之前的余额（小屏上先显示它） */
  balance: number;
  /** 支票进了槽那一下（真去存：SIM 的 deposit）；之后 ✕ 收也算存了 */
  deposit?(r: BankResult): void;
  /** 盖完章收的时候 */
  done?(r: BankResult): void;
}

const DESK_Y = 0.75;
/** 存款机：中心 x、z，宽、深、高（米）；斜面朝镜头 */
const MAC = { x: 0, z: -0.52, w: 0.7, h: 0.2 };
/** 支票（米）和它的画布 */
const CHECK = { w: 0.38, d: 0.17, cw: 76, ch: 34 };
/** 余额小屏 */
const LCD = { w: 0.42, h: 0.11, cw: 84, ch: 22 };

/** 7 段数码管（LCD）：一位 6 × 11 像素，段宽 2 */
const SEG: Record<string, string> = {
  '0': 'abcdef',
  '1': 'bc',
  '2': 'abdeg',
  '3': 'abcdg',
  '4': 'bcfg',
  '5': 'acdfg',
  '6': 'acdefg',
  '7': 'abc',
  '8': 'abcdefg',
  '9': 'abcdfg',
  '-': 'g',
};
function lcd(g: CanvasRenderingContext2D, text: string, x: number, y: number, on: string, off: string) {
  let cx = x;
  for (const ch of text) {
    if (ch === ',') {
      g.fillStyle = on;
      g.fillRect(cx, y + 10, 1, 2);
      cx += 3;
      continue;
    }
    if (ch === '$') {
      g.fillStyle = on;
      g.fillRect(cx + 1, y + 1, 4, 1);
      g.fillRect(cx, y + 2, 1, 3);
      g.fillRect(cx + 1, y + 5, 4, 1);
      g.fillRect(cx + 5, y + 6, 1, 3);
      g.fillRect(cx + 1, y + 9, 4, 1);
      g.fillRect(cx + 3, y, 1, 11);
      cx += 8;
      continue;
    }
    const segs = SEG[ch] ?? '';
    const S: Record<string, [number, number, number, number]> = {
      a: [1, 0, 4, 2],
      b: [5, 1, 1, 4],
      c: [5, 6, 1, 4],
      d: [1, 9, 4, 2],
      e: [0, 6, 1, 4],
      f: [0, 1, 1, 4],
      g: [1, 5, 4, 1],
    };
    for (const [k, r] of Object.entries(S)) {
      g.fillStyle = segs.includes(k) ? on : off;
      g.fillRect(cx + r[0], y + r[1], r[2], r[3]);
    }
    cx += 8;
  }
  return cx - x;
}
const money = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`;

export function bankStage(d: StageDeps, o: BankOpts): StageSpec {
  const PITCH = 1.12;
  const total = o.checks.reduce((a, c) => a + c.amount, 0);
  const result: BankResult = { count: o.checks.length, total, balance: o.balance + total };
  // 竖屏一屏宽 0.74 米（存款机 0.7 米宽占满）；横屏一屏高 1 米（机器顶到下面那一簇都在）
  const land = innerWidth > innerHeight * 1.1;
  return {
    f: 'clinic',
    title: BANK_TXT.title,
    bg: 0x2c2848,
    view: { target: [0, DESK_Y, land ? -0.04 : -0.06], meters: land ? 1.0 : 0.74, pitch: PITCH },
    build(s) {
      const ctx = d.ctx;
      s.light.position.set(-3, 8, 5);
      s.light.target.position.set(0, DESK_Y, 0);
      // ── 台面：奶白的面、青色的前沿、后面一道矮玻璃隔板的底座；台面上的小东西 ──
      {
        const k = sk(ctx);
        const top = k.m('stucco', [0xf4ecdc, 0xd8ccbc, 0x7a7494], { ...TOP, edge: 0.15 });
        k.box(top, 3.6, 0.05, 2.0, 0, DESK_Y - 0.05, 0.1);
        // 台面上的浅色纹（几道很淡的长条，大块安静）
        const vein = k.m('stucco', [0xeae0d0, 0xcec2b4, 0x726c8c], TOP);
        for (const [x, z, w] of [
          [-0.5, 0.62, 0.5],
          [0.3, 0.86, 0.36],
          [-0.2, -0.05, 0.3],
        ] as const)
          k.box(vein, w, 0.052, 0.012, x, DESK_Y - 0.05, z);
        // 前沿：青色一条（会所的柜台色）
        k.box(k.m('clothTeal', COL.teal, FACE), 3.6, 0.06, 0.05, 0, DESK_Y - 0.08, 1.1);
        // 台面后沿一道矮挡边；再往后是大堂的地（往下 0.75 米：浅色大方砖），台面读得出是一张柜台
        k.box(k.m('clothTeal', COL.teal, FACE), 3.6, 0.03, 0.04, 0, DESK_Y, -0.88);
        const tile = k.m('stucco', [0xc8c4e0, 0xa8a4c8, 0x5a5888], TOP);
        k.box(tile, 5, 0.02, 3, 0, -0.02, -1.6);
        const grout = k.m('stucco', [0xb0acd0, 0x9490b8, 0x4e4c7c], TOP);
        for (let i = -5; i <= 5; i++) k.box(grout, 0.012, 0.021, 3, i * 0.5, -0.02, -1.6);
        for (let i = 0; i < 5; i++) k.box(grout, 5, 0.021, 0.012, 0, -0.02, -0.95 - i * 0.5);
        // 柜台的身子（台面下面，从后沿往下一截：看得见一道深色的侧面）
        k.box(k.m('clothTeal', [0x4a9aa0, 0x34787e, 0x22465a], FACE), 3.6, DESK_Y - 0.05, 0.04, 0, 0, -0.9);
        // 右下：一碟零钱（几枚金币）
        const dx = 0.27;
        const dz = 0.5;
        k.cyl(k.m('clothWhite', COL.white, ROUND), 0.09, 0.02, dx, DESK_Y, dz, 14);
        const coin = k.m('metal', COL.brass, ROUND);
        for (const [x, z, h] of [
          [-0.02, -0.02, 0.03],
          [0.03, 0.02, 0.024],
          [-0.03, 0.04, 0.018],
        ] as const)
          k.cyl(coin, 0.028, h, dx + x, DESK_Y + 0.02, dz + z, 10);
        // 左边：一只小铃（黑座、铜罩、顶上一颗按钮）
        const bx = -0.29;
        const bz = -0.02;
        k.cyl(k.m('metal', COL.dark, ROUND), 0.06, 0.012, bx, DESK_Y, bz, 12);
        k.geo(
          k.m('metal', COL.brass, ROUND),
          new THREE.SphereGeometry(0.05, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2).translate(bx, DESK_Y + 0.012, bz),
        );
        k.cyl(k.m('metal', COL.brass, ROUND), 0.008, 0.03, bx, DESK_Y + 0.06, bz, 6);
        // 左下：拴着链子的笔（笔座 + 笔 + 一串小珠子）
        const px = -0.3;
        const pz = 0.44;
        k.cyl(k.m('metal', COL.dark, ROUND), 0.04, 0.03, px, DESK_Y, pz, 10);
        k.geo(
          k.m('clothBlue', COL.navy, ROUND),
          new THREE.BoxGeometry(0.016, 0.016, 0.2).rotateY(0.7).translate(px + 0.1, DESK_Y + 0.008, pz + 0.1),
        );
        const bead = k.m('metal', COL.chrome, ROUND);
        for (let i = 0; i < 7; i++)
          k.box(
            bead,
            0.012,
            0.01,
            0.012,
            px + 0.01 + i * 0.012,
            DESK_Y,
            pz + 0.02 + Math.sin(i * 0.8) * 0.02 + i * 0.008,
          );
        // 下面：一沓空白存款单（浅绿纸，一角卷起）
        const paper = k.m('clothWhite', [0xe4f4e0, 0xc4dcc4, 0x6a8a8a], TOP);
        k.box(paper, 0.2, 0.02, 0.14, 0.0, DESK_Y, 0.56);
        k.geo(
          k.m('clothWhite', [0xe4f4e0, 0xc4dcc4, 0x6a8a8a], FACE),
          new THREE.BoxGeometry(0.06, 0.004, 0.05).rotateX(-0.5).translate(0.08, DESK_Y + 0.03, 0.61),
        );
        s.root.add(k.done('counter'));
      }
      // ── 存款机：深色的机身（后面一截竖的 + 前面一块斜面，斜面朝镜头）：斜面上余额小屏、存款槽（亮黄的槽口一呼一吸）、
      //    下面三道往里的箭头；斜面右下角出回单的缝 ──
      const SL = MAC.h / Math.cos(PITCH);
      const zb = MAC.z;
      const slope = new THREE.Group();
      slope.name = 'machine-face';
      {
        const k = sk(ctx);
        const body = k.m('ironwork', [0x6a6aa0, 0x4a4a7c, 0x2a2a4e], { ...FACE, edge: 0.45 });
        k.box(body, MAC.w, MAC.h + 0.03, 0.1, MAC.x, DESK_Y, zb - 0.05);
        // 楔形的身子：侧面是三角形（顶在后、斜面往前落到台面）
        const tri = new THREE.Shape();
        tri.moveTo(0, 0);
        tri.lineTo(0, MAC.h);
        tri.lineTo(MAC.h * Math.tan(PITCH), 0);
        tri.lineTo(0, 0);
        const wedge = new THREE.ExtrudeGeometry(tri, { depth: MAC.w, bevelEnabled: false });
        // 形状在 xy 平面（x = 往前、y = 往上），挤出沿 z：转成 x = 左右、z = 往前
        wedge.rotateY(-Math.PI / 2).translate(MAC.x + MAC.w / 2, DESK_Y, zb);
        k.geo(body, wedge);
        k.box(
          k.m('metal', COL.steel, FACE),
          MAC.w + 0.02,
          0.016,
          MAC.h * Math.tan(PITCH) + 0.12,
          MAC.x,
          DESK_Y,
          zb + (MAC.h * Math.tan(PITCH) - 0.1) / 2,
        );
        const g = k.done('machine');
        noCast(g);
        s.root.add(g);
      }
      // 斜面：一块板从机身顶上往前落，法线朝镜头
      slope.position.set(MAC.x, DESK_Y + MAC.h + 0.004, zb + 0.004);
      slope.rotation.x = -PITCH;
      s.root.add(slope);
      {
        const k = sk(ctx);
        k.box(k.m('ironwork', [0x5a5a90, 0x40406e, 0x262646], FACE), MAC.w - 0.03, SL - 0.03, 0.01, 0, -SL + 0.015, 0);
        // 存款槽：一圈亮钢 + 深色的口；下面三道往里的箭头（印在机身上的图）
        k.box(k.m('metal', COL.chrome, FACE), 0.48, 0.07, 0.014, 0, -0.29, 0.004);
        k.box(k.m('ironwork', COL.black, FACE), 0.44, 0.026, 0.016, 0, -0.268, 0.006);
        const arrow = k.m('clothTeal', COL.yellow, { ...FACE, lightUp: 1 });
        for (let i = 0; i < 3; i++) {
          const ax = -0.08 + i * 0.08;
          k.box(arrow, 0.012, 0.03, 0.014, ax, -0.345, 0.004);
          k.box(arrow, 0.036, 0.01, 0.014, ax, -0.35, 0.006);
          k.box(arrow, 0.02, 0.01, 0.014, ax, -0.36, 0.006);
        }
        // 回单缝（右下）
        k.box(k.m('ironwork', COL.black, FACE), 0.16, 0.014, 0.016, 0.2, -SL + 0.04, 0.006);
        slope.add(k.done('slope'));
      }
      // 槽口一圈亮黄（一呼一吸："往这里放"）
      const lip = (() => {
        const k = sk(ctx);
        const m = k.glow('glass', 0xffb428);
        k.box(m, 0.47, 0.012, 0.006, 0, -0.225, 0.016);
        k.box(m, 0.47, 0.012, 0.006, 0, -0.297, 0.016);
        k.box(m, 0.012, 0.072, 0.006, -0.229, -0.297, 0.016);
        k.box(m, 0.012, 0.072, 0.006, 0.229, -0.297, 0.016);
        return k.done('slot-lip');
      })();
      slope.add(lip);
      const scr = canvasScreen(LCD.w, LCD.h, LCD.cw, LCD.ch, 'balance');
      scr.mesh.position.set(0, -0.1, 0.012);
      slope.add(scr.mesh);
      // 屏框
      {
        const k = sk(ctx);
        k.box(k.m('ironwork', COL.black, FACE), LCD.w + 0.03, LCD.h + 0.03, 0.008, 0, -0.1 - (LCD.h + 0.03) / 2, 0.004);
        slope.add(k.done('lcd-bezel'));
      }
      const slotWorld = () => slope.localToWorld(new THREE.Vector3(0, -0.268, 0.02));

      // 余额（跳着往上走）
      let shown = o.balance;
      let want = o.balance;
      let flash = 0;
      const drawLcd = () => {
        const g = scr.g;
        g.fillStyle = '#1e3a30';
        g.fillRect(0, 0, LCD.cw, LCD.ch);
        g.fillStyle = '#28503e';
        g.fillRect(1, 1, LCD.cw - 2, LCD.ch - 2);
        const txt = money(shown);
        const w = [...txt].reduce((a, ch) => a + (ch === ',' ? 3 : 8), 0);
        const on = flash > 0 && Math.floor(flash * 10) % 2 === 0 ? '#fff8a0' : '#a8f070';
        lcd(g, txt, LCD.cw - 5 - w, 5, on, '#30604a');
        scr.flush();
      };
      drawLcd();

      // ── 一叠支票 ──
      interface Chk {
        c: (typeof o.checks)[number];
        g: THREE.Group;
        scr: Screen;
        home: THREE.Vector3;
        yaw: number;
        fed: number;
      }
      const stack = new THREE.Group();
      stack.name = 'stack';
      const stackHome = new THREE.Vector3(-0.1, DESK_Y + 0.003, 0.24);
      stack.position.copy(stackHome);
      s.root.add(stack);
      const drawCheck = (cs: Screen, c: BankCheck) => {
        const g = cs.g;
        const W = CHECK.cw;
        const H = CHECK.ch;
        g.fillStyle = '#e8f6e4';
        g.fillRect(0, 0, W, H);
        // 底纹：几道淡绿的波纹（支票纸）
        g.fillStyle = '#d4ecd0';
        for (let y = 3; y < H; y += 4) for (let x = (y * 3) % 6; x < W; x += 6) g.fillRect(x, y, 3, 1);
        g.fillStyle = '#58b058';
        g.fillRect(0, 0, W, 3);
        // 左上：小银行标（一个圈 + 网球的缝）
        g.fillStyle = '#2e6a5a';
        g.fillRect(3, 6, 7, 7);
        g.fillStyle = '#d8f050';
        g.fillRect(4, 7, 5, 5);
        g.fillStyle = '#2e6a5a';
        g.fillRect(6, 7, 1, 5);
        if (c.who) pixText(g, c.who, 13, 4, '#30305a');
        // 数（右下，一个框里）
        g.fillStyle = '#ffffff';
        g.fillRect(W - 34, H - 15, 31, 12);
        g.fillStyle = '#58b058';
        g.fillRect(W - 34, H - 15, 31, 1);
        g.fillRect(W - 34, H - 4, 31, 1);
        pixText(g, `$${c.amount}`, W - 5, H - 15, '#c04a52', { align: 'right' });
        // 签名：一道弯弯的墨线
        g.fillStyle = '#30305a';
        for (let x = 4; x < W - 40; x++) g.fillRect(x, H - 8 + Math.round(Math.sin(x * 0.7) * 1.5), 1, 1);
        cs.flush();
      };
      const N = o.checks.length;
      const checks: Chk[] = o.checks.map((c, i) => {
        const g = new THREE.Group();
        g.name = `check-${c.id}`;
        const cs = canvasScreen(CHECK.w, CHECK.d, CHECK.cw, CHECK.ch, `check-${c.id}-face`);
        cs.mesh.rotation.x = -Math.PI / 2;
        cs.mesh.position.y = 0.0045;
        g.add(cs.mesh);
        const k = sk(ctx);
        k.box(
          k.m('clothWhite', [0xd8ecd4, 0xb8d0b8, 0x6a8a8a], FACE),
          CHECK.w + 0.006,
          0.004,
          CHECK.d + 0.006,
          0,
          0,
          0,
        );
        g.add(k.done('check-back'));
        // 叠起来：一张比一张高一点、有点歪（最上面那张是最后收的）
        const yaw = Math.sin(i * 2.3) * 0.07;
        const home = new THREE.Vector3(Math.sin(i * 1.7) * 0.012, i * 0.0052, Math.cos(i * 1.3) * 0.01);
        g.position.copy(home);
        g.rotation.y = yaw;
        stack.add(g);
        drawCheck(cs, c);
        return { c, g, scr: cs, home, yaw, fed: -1 };
      });
      void pixFontReady().then(() => {
        for (const ch of checks) drawCheck(ch.scr, ch.c);
      });
      // 回单（存完从机器右边吐出来）
      const slip = new THREE.Group();
      slip.name = 'slip';
      const slipScr = canvasScreen(0.14, 0.22, 28, 44, 'slip-face');
      slipScr.mesh.rotation.x = -Math.PI / 2;
      slipScr.mesh.position.y = 0.003;
      slip.add(slipScr.mesh);
      const front = zb + MAC.h * Math.tan(PITCH);
      const slipOut = new THREE.Vector3(0.2, DESK_Y + 0.004, front + 0.13);
      const slipIn = new THREE.Vector3(0.2, DESK_Y + 0.004, front - 0.06);
      slip.position.copy(slipIn);
      slip.visible = false;
      s.root.add(slip);
      let stamped = false;
      const drawSlip = () => {
        const g = slipScr.g;
        g.fillStyle = '#fffdf4';
        g.fillRect(0, 0, 28, 44);
        g.fillStyle = '#b8b4c8';
        for (let y = 4; y < 30; y += 4) g.fillRect(3, y, y % 8 ? 22 : 14, 1);
        // 底下一行：总数（机器打的小字用 LCD 的样子）
        lcd(g, `${total}`.slice(-3), 3, 31, '#30305a', 'rgba(0,0,0,0)');
        if (stamped) {
          g.strokeStyle = 'rgba(216,48,64,0.92)';
          g.lineWidth = 2;
          g.beginPath();
          g.arc(14, 20, 11, 0, Math.PI * 2);
          g.stroke();
          pixText(g, BANK_TXT.stamped, 14, 14, 'rgba(216,48,64,0.95)', { align: 'center' });
        }
        slipScr.flush();
      };
      drawSlip();

      // ── 日期章 + 印泥（右边）──
      const pad = new THREE.Vector3(0.25, DESK_Y, 0.29);
      {
        const k = sk(ctx);
        k.box(k.m('metal', COL.dark, FACE), 0.2, 0.02, 0.15, pad.x, DESK_Y, pad.z);
        k.box(k.m('clothRed', [0xd84050, 0xa82a40, 0x5a1a38], TOP), 0.17, 0.004, 0.12, pad.x, DESK_Y + 0.02, pad.z);
        s.root.add(k.done('ink-pad'));
      }
      const stamp = new THREE.Group();
      stamp.name = 'stamp';
      {
        const k = sk(ctx);
        k.box(k.m('ironwork', COL.black, FACE), 0.09, 0.03, 0.065, 0, 0, 0);
        k.box(k.m('metal', COL.chrome, FACE), 0.1, 0.012, 0.075, 0, 0.03, 0);
        k.box(k.m('metal', COL.chrome, FACE), 0.01, 0.06, 0.05, -0.045, 0.03, 0);
        k.box(k.m('metal', COL.chrome, FACE), 0.01, 0.06, 0.05, 0.045, 0.03, 0);
        k.geo(k.m('clothRed', COL.red, ROUND), new THREE.SphereGeometry(0.035, 10, 8).translate(0, 0.11, 0));
        k.cyl(k.m('clothRed', COL.red, ROUND), 0.016, 0.05, 0, 0.06, 0, 8);
        stamp.add(k.done('stamp'));
      }
      const stampHome = pad.clone().setY(DESK_Y + 0.022);
      stamp.position.copy(stampHome);
      stamp.scale.setScalar(1.35);
      noCast(stamp);
      s.root.add(stamp);

      // ── 手 ──
      const rig = mountHand(s, ctx);
      const F = new THREE.Vector3(0, Math.sin(PITCH), Math.cos(PITCH));
      const onDesk = (x: number, y: number, h = 0.03) => {
        const q = s.unproject(x, y, new THREE.Vector3(0, DESK_Y + h, 0));
        const k = (q.y - DESK_Y - h) / F.y;
        return q.addScaledVector(F, -k);
      };
      const slotRect = () => {
        const a = s.project(slope.localToWorld(new THREE.Vector3(-0.3, -0.2, 0)));
        const b = s.project(slope.localToWorld(new THREE.Vector3(0.3, -0.38, 0)));
        return { x0: Math.min(a.x, b.x), y0: Math.min(a.y, b.y), x1: Math.max(a.x, b.x), y1: Math.max(a.y, b.y) };
      };
      let phase: 'idle' | 'drag' | 'feed' | 'slip' | 'stamp' | 'done' = N ? 'idle' : 'slip';
      let stackTarget: THREE.Vector3 | null = null;
      const grab = new THREE.Vector3(0.12, 0.03, 0.05);
      let feedT = 0;
      let deposited = false;
      rig.zone({
        name: 'stack',
        at: stack,
        size: 'box',
        pose: 'pinch',
        enabled: () => phase === 'idle' || phase === 'drag',
        grip: () => s.project(stack.localToWorld(grab.clone())),
        down() {
          phase = 'drag';
        },
        move(x, y) {
          if (phase !== 'drag') return;
          const p = onDesk(x, y, 0.06);
          stackTarget = p.sub(grab).setY(DESK_Y + 0.06);
        },
        up(x, y) {
          if (phase !== 'drag') return;
          const R = slotRect();
          // 槽口四边放宽一点（手指在一叠的角上，不一定正好在槽上）
          if (x > R.x0 - 40 && x < R.x1 + 40 && y > R.y0 - 50 && y < R.y1 + 90) {
            phase = 'feed';
            feedT = 0;
            stackTarget = slotWorld().add(new THREE.Vector3(0, -0.02, 0.2));
            deposited = true;
            o.deposit?.(result);
          } else {
            phase = 'idle';
            stackTarget = null;
          }
        },
      });
      let stampT = -1;
      rig.zone({
        name: 'stamp',
        at: stamp,
        size: 92,
        pose: 'grab',
        enabled: () => phase === 'slip' || phase === 'idle',
        grip: () => s.project(stamp.localToWorld(new THREE.Vector3(0, 0.11, 0))),
        tap() {
          stampT = 0;
          if (phase === 'slip' && slip.visible) phase = 'stamp';
        },
      });
      rig.lock(() => {
        if (stampT < 0) return null;
        return { ...s.project(stamp.localToWorld(new THREE.Vector3(0, 0.11, 0))), pose: 'grab' };
      });
      // ✕：存进去了就算存了（交回结果）
      s.onBack = () => {
        if (!deposited) return false;
        s.close(true, result);
        return true;
      };

      (window as unknown as Record<string, unknown>).__bank = {
        phase: () => phase,
        stack: () => s.project(stack.localToWorld(grab.clone())),
        slot: () => slotRect(),
        stamp: () => s.project(stamp.getWorldPosition(new THREE.Vector3())),
        shown: () => Math.round(shown),
        fed: () => checks.filter((c) => c.fed >= 1).length,
        result: () => result,
      };

      let t = 0;
      let lastLcd = -1;
      if (!N) {
        slip.visible = false;
        phase = 'idle';
      }
      s.root.userData.tick = (dt0: number) => {
        // 第一帧的 dt 可能很大（开这一幕之前积下的）：一帧最多算 1/20 秒
        const dt = Math.min(dt0, 0.05);
        t += dt;
        // 槽口一呼一吸（还没存的时候）
        lip.visible = phase === 'idle' || phase === 'drag' ? Math.sin(t * 5) > -0.6 : phase === 'feed';
        const tgt = stackTarget ?? stackHome;
        if (phase !== 'feed') stack.position.lerp(tgt, 1 - Math.exp(-dt * (phase === 'drag' ? 30 : 12)));
        if (phase === 'feed') {
          // 一叠先贴到槽口前，再从最上面那张开始一张张被吞进去（每张 0.16 秒），余额跟着跳
          stack.position.lerp(tgt, 1 - Math.exp(-dt * 16));
          feedT += dt;
          const slotP = stack.worldToLocal(slotWorld());
          checks.forEach((ch, i) => {
            const order = N - 1 - i;
            const k = Math.max(0, Math.min(1, (feedT - 0.2 - order * 0.16) / 0.16));
            if (k <= 0) return;
            ch.g.position.lerpVectors(ch.home, slotP, k);
            ch.g.rotation.x = -PITCH * 0.6 * k;
            ch.g.scale.set(1, 1, 1 - 0.7 * k);
            ch.g.visible = k < 1;
            if (k >= 1 && ch.fed < 1) {
              ch.fed = 1;
              want += ch.c.amount;
              flash = 0.35;
            }
          });
          if (feedT > 0.4 + N * 0.16 + 0.5 && Math.round(shown) === Math.round(want)) {
            phase = 'slip';
            stack.visible = false;
            slip.visible = true;
            stackTarget = null;
          }
        }
        // 余额往目标数跑（一格格跳）
        if (shown !== want) {
          const step = Math.max(1, Math.ceil(Math.abs(want - shown) * dt * 9));
          shown = shown < want ? Math.min(want, shown + step) : Math.max(want, shown - step);
        }
        if (flash > 0) flash = Math.max(0, flash - dt);
        const key = Math.round(shown) * 10 + (flash > 0 ? Math.floor(flash * 10) % 2 : 3);
        if (key !== lastLcd) {
          lastLcd = key;
          drawLcd();
        }
        // 回单吐出来
        if (slip.visible && phase !== 'done') slip.position.lerp(slipOut, 1 - Math.exp(-dt * 5));
        // 回单出来了、章还没盖：章一跳一跳（"拿我"）
        if (phase === 'slip' && stampT < 0) stamp.position.y = stampHome.y + Math.max(0, Math.sin(t * 6)) * 0.025;
        // 日期章：拿起 → 回单上 → 按下（"已存"）→ 抬起 → 放回；没回单时只蘸一下
        if (stampT >= 0) {
          stampT += dt;
          const to = phase === 'stamp' ? slip.position.clone().setY(DESK_Y + 0.004) : stampHome;
          const up = 0.15;
          const st = stampT;
          if (st < 0.35) {
            const e = st / 0.35;
            stamp.position.copy(stampHome).lerp(to, e * e * (3 - 2 * e));
            stamp.position.y = stampHome.y + Math.sin(e * Math.PI * 0.5) * up;
          } else if (st < 0.5) {
            stamp.position.set(to.x, stampHome.y + up * (1 - (st - 0.35) / 0.15), to.z);
            rig.hand.push((st - 0.35) / 0.15);
          } else if (st < 0.62) {
            if (phase === 'stamp' && !stamped) {
              stamped = true;
              drawSlip();
            }
            stamp.position.set(to.x, stampHome.y, to.z);
          } else if (st < 1.0) {
            rig.hand.push(0);
            const e = (st - 0.62) / 0.38;
            stamp.position.copy(to).lerp(stampHome, e);
            stamp.position.y = stampHome.y + Math.sin(e * Math.PI) * up;
          } else {
            stamp.position.copy(stampHome);
            stampT = -1;
            if (stamped && phase === 'stamp') {
              phase = 'done';
              setTimeout(() => {
                o.done?.(result);
                s.close(true, result);
              }, 800);
            }
          }
        }
      };
      return () => {
        delete (window as unknown as Record<string, unknown>).__bank;
      };
    },
    frame(dt, s) {
      (s.root.userData.tick as ((dt: number) => void) | undefined)?.(dt);
    },
  };
}
