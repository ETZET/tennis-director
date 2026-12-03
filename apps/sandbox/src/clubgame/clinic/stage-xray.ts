// 影像室 · X 光（STAGES，docs/lab/2026-12-01-clinic-demo/stages.md）：照《大脚怪》的 X 光科室——拧电压、推摇杆对准、按红钮拍。
// 一幕是控制室的一角：上面一扇铅玻璃窗（里面他站在探测板前，机头对着他），中间一台监视器（实时的透视像 + 取景框），
// 下面控制台：电压表 + 电压旋钮、摇杆、红钮、出片口。总监的手从右下伸进来拧、推、按、拿片子。
//
// 机器上只有事实：电压表的数、监视器上的像（暗 = 电压低、发白 = 电压高）、照过头时屏上的红框 DANGER、片子角上的 "R · 85kV"。
// 哪个电压合适、该照哪儿，都不写：看监视器调，照过头他喊疼（一句）、片子是白的，可以重拍。
// 片子上画什么由调用方给（XrayBody：骨头的颜色、哪一处卡着什么；病例还没定，先用占位的骨架和几种占位的东西）。
// 拍到一张能用的 → done(shot) + 一幕收起，片子（画布）交给调用方当"查到的东西"。
import * as THREE from 'three';
import type { StageSpec } from '../../clubsite/stage/stage';
import { COL, digits, FACE, noCast, ROUND, sk, TOP, WALL } from '../../clubvista/assets/stage-kit';
import { portraitOf } from '../portrait';
import { canvasScreen, mountHand, pixFontReady, pixText } from './hands';
import type { StageDeps } from './stages';

export type XrayRegion = 'head' | 'chest' | 'belly' | 'elbow' | 'hand' | 'knee' | 'foot';
export const XRAY_REGIONS: readonly XrayRegion[] = ['head', 'chest', 'belly', 'elbow', 'hand', 'knee', 'foot'];

/** 片子角上印的部位（机器上的字：拍的是哪儿） */
export const XRAY_TXT = {
  title: 'X 光',
  ouch: '哎哟！',
  danger: 'DANGER',
  region: { head: '头', chest: '胸', belly: '腹', elbow: '右肘', hand: '右手', knee: '右膝', foot: '右脚' } as Record<
    XrayRegion,
    string
  >,
};

/** 卡在身体里的东西（占位的几种形状；病例定了以后给 draw 自己画） */
export interface XrayThing {
  at: XrayRegion;
  /** 离那一处中心偏多少（身体图的像素，图宽 200） */
  dx?: number;
  dy?: number;
  shape?: 'ball' | 'whistle' | 'figure' | 'ring';
  /** 自己画（画布、中心、身体图一像素） */
  draw?(g: CanvasRenderingContext2D, x: number, y: number): void;
}

/** 片子上看见什么（调用方 / 病例给） */
export interface XrayBody {
  /** 骨头的颜色（CSS 颜色，默认灰白） */
  bone?: string;
  /** 某几处的骨头换个颜色（比如球气不对的那一段发紫） */
  boneAt?: Partial<Record<XrayRegion, string>>;
  things?: XrayThing[];
  /** 在骨架之上再画点什么（身体图 200 × 420，at(部位) = 那一处的中心） */
  draw?(g: CanvasRenderingContext2D, at: (r: XrayRegion) => [number, number]): void;
  /** true = 不画默认的骨架（draw 全画） */
  plain?: boolean;
}

export interface XrayShot {
  /** 能用的片子（对准了一处、电压合适） */
  ok: boolean;
  why: 'ok' | 'over' | 'under' | 'aim';
  region: XrayRegion | null;
  kv: number;
  /** 片子（画布，148 × 92） */
  film: HTMLCanvasElement;
}

export interface XrayOpts {
  who: string | null;
  name: string;
  /** 合适的电压（千伏）：低于 lo 片子发黑，高于 hi 照过头（红框 + 他喊疼）。默认 [70, 100] */
  kv?: [number, number];
  body?: XrayBody;
  /** 照过头时他喊的那一句 */
  ouch?: string;
  /** 每拍一张都调（照过头、发黑、没对准的也调） */
  shot?(r: XrayShot): void;
  /** 拍到一张能用的（随后这一幕收起，close 的 data 也是它） */
  done?(r: XrayShot): void;
}

// ── 身体图（正面的透视像：软组织灰、骨头白；他的右边在图的左边）──────────────────────

const MAP_W = 200;
const MAP_H = 420;
const AT: Record<XrayRegion, [number, number]> = {
  head: [100, 50],
  chest: [100, 138],
  belly: [100, 205],
  elbow: [50, 170],
  hand: [43, 234],
  knee: [80, 332],
  foot: [79, 402],
};

function drawBody(b: XrayBody): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = MAP_W;
  cv.height = MAP_H;
  const g = cv.getContext('2d') as CanvasRenderingContext2D;
  g.fillStyle = '#0b1220';
  g.fillRect(0, 0, MAP_W, MAP_H);
  // 软组织：粗的圆头线
  const soft = (pts: [number, number][], w: number, c = '#3a4c60') => {
    g.strokeStyle = c;
    g.lineWidth = w;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.beginPath();
    for (const [x, y] of pts) g.lineTo(x, y);
    g.stroke();
  };
  g.fillStyle = '#3a4c60';
  g.beginPath();
  g.ellipse(100, 50, 36, 42, 0, 0, Math.PI * 2);
  g.fill();
  soft(
    [
      [100, 90],
      [100, 110],
    ],
    30,
  );
  g.beginPath();
  g.ellipse(100, 175, 46, 90, 0, 0, Math.PI * 2);
  g.fill();
  for (const s of [-1, 1]) {
    soft(
      [
        [100 + s * 40, 114],
        [100 + s * 50, 170],
        [100 + s * 56, 226],
        [100 + s * 58, 252],
      ],
      22,
    );
    soft(
      [
        [100 + s * 18, 262],
        [100 + s * 20, 332],
        [100 + s * 21, 398],
        [100 + s * 24, 410],
      ],
      30,
    );
  }
  if (!b.plain) {
    const boneOf = (r: XrayRegion | null) => (r && b.boneAt?.[r]) || b.bone || '#e4ecf0';
    const bone = (pts: [number, number][], w: number, r: XrayRegion | null) => soft(pts, w, boneOf(r));
    // 头骨（两个眼眶、下巴）
    g.fillStyle = boneOf('head');
    g.beginPath();
    g.ellipse(100, 46, 27, 33, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#3a4c60';
    for (const s of [-1, 1]) {
      g.beginPath();
      g.ellipse(100 + s * 11, 46, 7, 8, 0, 0, Math.PI * 2);
      g.fill();
    }
    g.fillRect(96, 58, 8, 6);
    g.fillStyle = boneOf('head');
    g.fillRect(84, 74, 32, 8);
    // 脖子、脊椎
    for (let y = 86; y < 250; y += 9) {
      g.fillStyle = boneOf(y < 175 ? 'chest' : 'belly');
      g.fillRect(95, y, 10, 6);
    }
    // 锁骨、肋骨
    for (const s of [-1, 1]) {
      bone(
        [
          [100 + s * 6, 104],
          [100 + s * 38, 108],
        ],
        4,
        'chest',
      );
      for (let i = 0; i < 7; i++) {
        const y = 114 + i * 9;
        g.strokeStyle = boneOf('chest');
        g.lineWidth = 3;
        g.beginPath();
        g.moveTo(100 + s * 6, y);
        g.quadraticCurveTo(100 + s * (38 - i), y - 2, 100 + s * (34 - i * 2), y + 10);
        g.stroke();
      }
      // 胳膊：上臂（肩到肘）、前臂两根、手的几节
      bone(
        [
          [100 + s * 40, 112],
          [100 + s * 50, 168],
        ],
        7,
        s < 0 ? 'elbow' : null,
      );
      bone(
        [
          [100 + s * 49, 174],
          [100 + s * 54, 224],
        ],
        4,
        s < 0 ? 'elbow' : null,
      );
      bone(
        [
          [100 + s * 53, 174],
          [100 + s * 59, 224],
        ],
        4,
        s < 0 ? 'elbow' : null,
      );
      for (let f = 0; f < 4; f++)
        bone(
          [
            [100 + s * (52 + f * 2.5), 230],
            [100 + s * (52 + f * 3.4), 252],
          ],
          2.5,
          s < 0 ? 'hand' : null,
        );
      // 腿：股骨、膝盖骨、胫骨、脚
      bone(
        [
          [100 + s * 16, 268],
          [100 + s * 20, 326],
        ],
        8,
        s < 0 ? 'knee' : null,
      );
      g.fillStyle = boneOf(s < 0 ? 'knee' : null);
      g.beginPath();
      g.arc(100 + s * 20, 332, 6, 0, Math.PI * 2);
      g.fill();
      bone(
        [
          [100 + s * 20, 340],
          [100 + s * 21, 394],
        ],
        6,
        s < 0 ? 'knee' : null,
      );
      bone(
        [
          [100 + s * 21, 400],
          [100 + s * 27, 410],
        ],
        6,
        s < 0 ? 'foot' : null,
      );
    }
    // 骨盆
    g.fillStyle = boneOf('belly');
    g.beginPath();
    g.ellipse(84, 254, 18, 12, -0.4, 0, Math.PI * 2);
    g.ellipse(116, 254, 18, 12, 0.4, 0, Math.PI * 2);
    g.fill();
  }
  // 卡着的东西（比骨头还亮）
  for (const t of b.things ?? []) {
    const [cx, cy] = AT[t.at];
    const x = cx + (t.dx ?? 0);
    const y = cy + (t.dy ?? 0);
    if (t.draw) {
      t.draw(g, x, y);
      continue;
    }
    g.fillStyle = '#ffffff';
    g.strokeStyle = '#ffffff';
    if (t.shape === 'whistle') {
      g.fillRect(x - 9, y - 4, 14, 8);
      g.beginPath();
      g.arc(x + 7, y, 5, 0, Math.PI * 2);
      g.fill();
      g.lineWidth = 1.5;
      g.beginPath();
      g.arc(x - 12, y - 6, 4, 0, Math.PI * 2);
      g.stroke();
    } else if (t.shape === 'figure') {
      g.beginPath();
      g.arc(x, y - 8, 3.5, 0, Math.PI * 2);
      g.fill();
      g.fillRect(x - 2, y - 4, 4, 9);
      g.fillRect(x - 5, y - 3, 10, 2);
      g.fillRect(x - 3, y + 5, 2, 6);
      g.fillRect(x + 1, y + 5, 2, 6);
      g.fillRect(x - 5, y - 13, 10, 2);
    } else if (t.shape === 'ring') {
      g.lineWidth = 3;
      g.beginPath();
      g.arc(x, y, 7, 0, Math.PI * 2);
      g.stroke();
    } else {
      g.beginPath();
      g.arc(x, y, 9, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = '#9ab0c0';
      g.lineWidth = 1.5;
      g.beginPath();
      g.arc(x - 9, y, 7, -0.9, 0.9);
      g.stroke();
      g.beginPath();
      g.arc(x + 9, y, 7, Math.PI - 0.9, Math.PI + 0.9);
      g.stroke();
    }
  }
  b.draw?.(g, (r) => AT[r]);
  return cv;
}

// ── 这一幕 ──────────────────────────────────────────────────────────────────────

const MON_W = 148;
const MON_H = 92;
/** 监视器上一屏看身体图多大一块（身体图像素） */
const CROP_W = 74;
const CROP_H = 46;

export function xrayStage(d: StageDeps, o: XrayOpts): StageSpec {
  const [lo, hi] = o.kv ?? [70, 100];
  const body = drawBody(o.body ?? {});
  return {
    f: 'clinic',
    title: XRAY_TXT.title,
    bg: 0x2a2a48,
    view: { target: [0, 1.08, 0], meters: 1.0, pitch: 0.1 },
    build(s) {
      const ctx = d.ctx;
      void pixFontReady();
      // ── 控制室的墙（中间一扇窗）──
      {
        const k = sk(ctx);
        const wall = k.m('stucco', [0x7a8cb0, 0x62729a, 0x3e4672], WALL);
        const lead = k.m('ironwork', [0x9aa6c4, 0x76809e, 0x464c74], FACE);
        // 墙：窗洞 x [−0.42, 0.42]、y [1.57, 1.98]
        k.box(wall, 2.2, 1.9, 0.1, 0, -0.3, -0.17);
        k.box(wall, 2.2, 0.8, 0.1, 0, 1.98, -0.17);
        k.box(wall, 0.7, 0.42, 0.1, -0.77, 1.57, -0.17);
        k.box(wall, 0.7, 0.42, 0.1, 0.77, 1.57, -0.17);
        // 窗框（铅板包边）+ 窗台
        k.box(lead, 0.9, 0.035, 0.06, 0, 1.98, -0.1);
        k.box(lead, 0.9, 0.04, 0.1, 0, 1.535, -0.09);
        for (const x of [-0.435, 0.435]) k.box(lead, 0.035, 0.46, 0.06, x, 1.54, -0.1);
        // 玻璃上两道斜的亮光
        const glint = k.glow('glass', 0xc8e8ff);
        k.geo(glint, new THREE.BoxGeometry(0.012, 0.22, 0.004).rotateZ(-0.6).translate(-0.28, 1.8, -0.11));
        k.geo(glint, new THREE.BoxGeometry(0.006, 0.16, 0.004).rotateZ(-0.6).translate(-0.24, 1.78, -0.11));
        // 墙裙
        k.box(k.m('ironwork', [0x5a6a90, 0x4a587e, 0x2e3658], FACE), 2.2, 0.05, 0.02, 0, 0.94, -0.115);
        const g = k.done('xray-wall');
        g.traverse((m) => {
          m.castShadow = false;
        });
        s.root.add(g);
      }
      // ── 窗里：拍片间（他站在探测板前，机头从左边伸过来）──
      const room = new THREE.Group();
      room.name = 'xray-room';
      s.root.add(room);
      {
        const k = sk(ctx);
        k.box(k.m('stucco', [0xb8e0d0, 0x90c0b4, 0x587890], WALL), 1.2, 0.6, 0.04, 0, 1.55, -1.02);
        k.box(k.pal('floorCool'), 1.2, 0.02, 1.0, 0, 1.565, -0.55);
        // 探测板（立着的一块，中间十字）
        const panel = k.m('ironwork', [0xe8ecf4, 0xc0c6d8, 0x6a7090], FACE);
        k.box(k.m('ironwork', COL.dark, FACE), 0.02, 0.36, 0.02, 0.24, 1.585, -0.86);
        k.box(panel, 0.17, 0.27, 0.03, 0.12, 1.62, -0.86);
        const cross = k.m('clothRed', COL.red, FACE);
        k.box(cross, 0.08, 0.006, 0.004, 0.12, 1.755, -0.843);
        k.box(cross, 0.006, 0.08, 0.004, 0.12, 1.715, -0.843);
        // 机头：顶上一根横臂，往右伸，挂一个方头（亮的取景灯）
        const arm = k.m('metal', COL.steel, FACE);
        k.box(arm, 0.04, 0.2, 0.04, -0.3, 1.8, -0.6);
        k.box(arm, 0.22, 0.035, 0.04, -0.2, 1.9, -0.6);
        k.box(k.m('ironwork', [0xf0ece4, 0xc8c0d0, 0x7a74a0], FACE), 0.1, 0.09, 0.08, -0.13, 1.79, -0.6);
        k.box(k.glow('glass', 0xfff0a0), 0.012, 0.05, 0.05, -0.075, 1.81, -0.58);
        // 背墙上一块辐射警示牌（黄底、黑色三叶）
        k.box(k.m('clothTeal', COL.yellow, FACE), 0.08, 0.08, 0.008, 0.36, 1.68, -0.995);
        k.glyph(
          k.m('ironwork', COL.black, FACE),
          ['...#...', '..###..', '.#...#.', '##.#.##', '...#...', '..#.#..', '.##.##.'],
          0.36 - 0.0315,
          1.69,
          -0.988,
          0.009,
        );
        // 地上的黄线
        k.box(k.m('clothTeal', COL.yellow, TOP), 0.5, 0.004, 0.02, 0.12, 1.576, -0.62);
        const g = k.done('xray-room');
        g.traverse((m) => {
          m.castShadow = false;
        });
        room.add(g);
      }
      const p = portraitOf(ctx, o.who, { expr: 'calm' });
      p.root.scale.setScalar(0.205);
      p.root.position.set(0.1, 1.575, -0.72);
      room.add(p.root);

      // ── 监视器（墙上）──
      const mon = canvasScreen(0.76, 0.47, MON_W, MON_H, 'xray-monitor');
      {
        const k = sk(ctx);
        const shell = k.m('ironwork', [0x4c4c6c, 0x3a3a58, 0x22223a], FACE);
        k.box(shell, 0.84, 0.56, 0.06, 0, 0.97, -0.09);
        k.box(k.m('ironwork', COL.black, FACE), 0.79, 0.5, 0.01, 0, 1.0, -0.055);
        // 底边一排小灯、右下一个旋钮
        k.box(k.glow('glass', 0x8ce070), 0.016, 0.012, 0.01, -0.36, 0.982, -0.055);
        k.box(k.glow('glass', 0xffb050), 0.016, 0.012, 0.01, -0.33, 0.982, -0.055);
        k.disc(k.m('metal', COL.chrome, ROUND), 0.012, 0.01, 0.37, 0.988, -0.054, 8);
        const g = k.done('xray-monitor-shell');
        s.root.add(g);
      }
      mon.mesh.position.set(0, 1.25, -0.045);
      s.root.add(mon.mesh);

      // ── 控制台 ──
      const consoleG = new THREE.Group();
      consoleG.name = 'xray-console';
      s.root.add(consoleG);
      {
        const k = sk(ctx);
        const shell = k.m('ironwork', [0xd8d0c4, 0xb0a8a8, 0x625c7e], FACE);
        k.box(shell, 0.94, 0.56, 0.16, 0, 0.36, -0.03);
        k.box(k.m('ironwork', [0xeee6d8, 0xc8c0bc, 0x7a7494], TOP), 0.96, 0.03, 0.2, 0, 0.92, -0.03);
        // 面板上的分区线、四颗螺丝、出片口
        const line = k.m('ironwork', [0x9a92a4, 0x7a7490, 0x4a4668], FACE);
        k.box(line, 0.004, 0.5, 0.004, -0.13, 0.39, 0.052);
        k.box(line, 0.004, 0.5, 0.004, 0.18, 0.39, 0.052);
        for (const [x, y] of [
          [-0.44, 0.4],
          [0.44, 0.4],
          [-0.44, 0.88],
          [0.44, 0.88],
        ])
          k.disc(k.m('metal', COL.chrome, ROUND), 0.008, 0.006, x, y, 0.053, 6);
        k.box(k.m('ironwork', COL.black, FACE), 0.22, 0.018, 0.01, 0.3, 0.86, 0.052);
        // 右下：钥匙开关、两颗指示灯
        k.disc(k.m('metal', COL.chrome, ROUND), 0.022, 0.01, 0.39, 0.44, 0.055, 10);
        k.box(k.m('ironwork', COL.black, FACE), 0.006, 0.026, 0.006, 0.39, 0.427, 0.062);
        k.disc(k.glow('glass', 0x8ce070), 0.01, 0.008, 0.22, 0.79, 0.055, 8);
        k.disc(k.glow('glass', 0xffb050), 0.01, 0.008, 0.26, 0.79, 0.055, 8);
        // 台子前沿、台下
        k.box(k.m('wood', COL.teak, FACE), 1.2, 0.05, 0.3, 0, 0.31, 0.02);
        k.box(k.m('ironwork', [0x4a4a6a, 0x3a3a58, 0x24243c], FACE), 1.2, 0.3, 0.1, 0, 0.0, -0.05);
        consoleG.add(k.done('console-shell'));
      }
      // 电压表（画布：弧形刻度、红区、指针、kV）
      const gauge = canvasScreen(0.2, 0.12, 80, 48, 'xray-gauge');
      gauge.mesh.position.set(-0.29, 0.79, 0.056);
      consoleG.add(gauge.mesh);
      {
        const k = sk(ctx);
        k.box(k.m('ironwork', COL.black, FACE), 0.22, 0.14, 0.01, -0.29, 0.72, 0.048);
        consoleG.add(k.done('gauge-rim'));
      }
      // 读数（三位数码管）
      const lcd = canvasScreen(0.12, 0.045, 48, 18, 'xray-lcd');
      lcd.mesh.position.set(-0.29, 0.66, 0.056);
      consoleG.add(lcd.mesh);
      // 电压旋钮：一个带刻纹的圆钮，上面一道白指示线（绕朝镜头的轴转）
      const knob = new THREE.Group();
      knob.name = 'kv-knob';
      knob.position.set(-0.29, 0.5, 0.06);
      consoleG.add(knob);
      {
        const k = sk(ctx);
        const rubber = k.m('ironwork', [0x5a5a7a, 0x404060, 0x24243e], ROUND);
        k.disc(rubber, 0.075, 0.04, 0, 0, 0.02, 20);
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * Math.PI * 2;
          k.geo(
            rubber,
            new THREE.BoxGeometry(0.012, 0.018, 0.042)
              .rotateZ(a)
              .translate(Math.sin(a) * 0.075, Math.cos(a) * 0.075, 0.02),
          );
        }
        k.disc(k.m('metal', COL.chrome, ROUND), 0.056, 0.01, 0, 0, 0.043, 16);
        k.disc(k.m('ironwork', [0x6a6a8a, 0x4a4a6a, 0x2a2a44], ROUND), 0.046, 0.012, 0, 0, 0.048, 16);
        k.box(k.m('clothWhite', [0xfff8ea, 0xf0e8dc, 0xa8a4c0], FACE), 0.012, 0.05, 0.006, 0, 0.0, 0.056);
        knob.add(k.done('knob'));
      }
      // 旋钮四周一圈刻度（不动）
      {
        const k = sk(ctx);
        const tick = k.m('ironwork', COL.ink, FACE);
        for (let i = 0; i <= 10; i++) {
          const a = -2.4 + (i / 10) * 4.8;
          k.geo(
            i >= 8 ? k.m('clothRed', COL.red, FACE) : tick,
            new THREE.BoxGeometry(0.006, 0.018, 0.004).translate(0, 0.098, 0).rotateZ(-a).translate(-0.29, 0.5, 0.054),
          );
        }
        consoleG.add(k.done('knob-ticks'));
      }
      // 摇杆：从面板上伸出来一块小台子（顶面水平），台上黑色橡胶套、一根竖杆、红球头；推它 = 杆往那边歪
      const stick = new THREE.Group();
      stick.name = 'joystick';
      const stickBase = new THREE.Vector3(0.02, 0.5, 0.14);
      {
        const k = sk(ctx);
        const housing = k.m('metal', COL.steel, FACE);
        k.box(housing, 0.2, 0.08, 0.2, stickBase.x, 0.42, 0.13);
        k.box(k.m('ironwork', [0xf4f6fc, 0xc8cee0, 0x6a7090], TOP), 0.2, 0.006, 0.2, stickBase.x, 0.5, 0.13);
        for (const [x, z] of [
          [-0.08, 0.05],
          [0.08, 0.05],
          [-0.08, 0.21],
          [0.08, 0.21],
        ])
          k.cyl(k.m('metal', COL.chrome, ROUND), 0.008, 0.006, stickBase.x + x, 0.505, z, 6);
        k.geo(
          k.m('ironwork', COL.black, ROUND),
          new THREE.SphereGeometry(0.055, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2)
            .scale(1, 0.55, 1)
            .translate(stickBase.x, 0.5, stickBase.z),
        );
        consoleG.add(k.done('stick-base'));
      }
      stick.position.copy(stickBase);
      consoleG.add(stick);
      const STICK_TOP = new THREE.Vector3(0, 0.15, 0);
      {
        const k = sk(ctx);
        k.cyl(k.m('metal', COL.chrome, ROUND), 0.011, 0.13, 0, 0, 0, 8);
        k.geo(k.m('clothRed', COL.red, ROUND), new THREE.SphereGeometry(0.04, 12, 10).translate(0, 0.15, 0));
        k.geo(
          k.m('clothRed', [0xffb0a0, 0xff7060, 0x9a3a50], ROUND),
          new THREE.SphereGeometry(0.014, 8, 6).translate(-0.016, 0.168, 0.025),
        );
        stick.add(k.done('stick'));
      }
      // 红钮：黄黑的护圈 + 红帽
      const btn = new THREE.Group();
      btn.name = 'red-button';
      btn.position.set(0.3, 0.56, 0.06);
      consoleG.add(btn);
      const btnCap = new THREE.Group();
      btn.add(btnCap);
      {
        const k = sk(ctx);
        k.disc(k.m('clothTeal', COL.yellow, ROUND), 0.085, 0.02, 0, 0, 0.01, 20);
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2 + 0.2;
          k.geo(
            k.m('ironwork', COL.black, ROUND),
            new THREE.BoxGeometry(0.03, 0.016, 0.022)
              .rotateZ(a)
              .translate(Math.cos(a) * 0.077, Math.sin(a) * 0.077, 0.011),
          );
        }
        btn.add(k.done('btn-ring'));
        const k2 = sk(ctx);
        k2.disc(k2.m('clothRed', [0xff7060, 0xe04050, 0x7a2a50], ROUND), 0.062, 0.04, 0, 0, 0.04, 18);
        k2.disc(k2.m('clothRed', [0xffa090, 0xff7060, 0x9a3a50], ROUND), 0.04, 0.006, -0.012, 0.014, 0.062, 12);
        btnCap.add(k2.done('btn-cap'));
      }
      noCast(consoleG);

      // ── 片子（从出片口冒出来，手拿起来举到监视器前）──
      const filmCv = document.createElement('canvas');
      filmCv.width = MON_W;
      filmCv.height = MON_H;
      const film = canvasScreen(0.78, 0.49, MON_W, MON_H, 'xray-film');
      const filmG = new THREE.Group();
      filmG.name = 'film';
      filmG.add(film.mesh);
      {
        const k = sk(ctx);
        k.box(k.m('ironwork', [0x2a3a4a, 0x1c2836, 0x101820], FACE), 0.82, 0.53, 0.008, 0, -0.265, -0.006);
        filmG.add(k.done('film-edge'));
      }
      filmG.visible = false;
      s.root.add(filmG);

      // ── 状态 ──
      let kv = 58;
      let kvShown = -1;
      const aim = { x: 158, y: 74 };
      const defl = { x: 0, y: 0 };
      let stickOn = false;
      let busy = false;
      let danger = 0;
      let t = 0;
      let filmT = -1;
      let filmShot: XrayShot | null = null;
      let pressK = 0;
      let kv0 = kv;
      let snapTo: XrayRegion | null = null;
      // 演出的随机：只决定雪花点（种子固定）
      let seed = 1234567;
      const rnd = () => {
        seed = (seed * 1103515245 + 12345) & 0x7fffffff;
        return seed / 0x7fffffff;
      };

      const regionAt = (x: number, y: number, tol: number): XrayRegion | null => {
        let best: XrayRegion | null = null;
        let bd = tol;
        for (const r of XRAY_REGIONS) {
          const dd = Math.hypot(AT[r][0] - x, AT[r][1] - y);
          if (dd < bd) {
            bd = dd;
            best = r;
          }
        }
        return best;
      };
      /** 按电压画一帧（实时 / 片子）：暗 = 电压不够（加雪花），发白 = 电压高 */
      const expose = (g: CanvasRenderingContext2D, w: number, h: number, v: number, noise: boolean) => {
        g.imageSmoothingEnabled = false;
        g.drawImage(body, aim.x - CROP_W / 2, aim.y - CROP_H / 2, CROP_W, CROP_H, 0, 0, w, h);
        if (v < lo) {
          g.fillStyle = `rgba(4,8,16,${Math.min(0.9, 0.25 + (lo - v) / 30)})`;
          g.fillRect(0, 0, w, h);
          if (noise) {
            g.fillStyle = 'rgba(160,180,200,0.5)';
            const n = Math.round(Math.min(160, (lo - v) * 5));
            for (let i = 0; i < n; i++) g.fillRect(Math.floor(rnd() * w), Math.floor(rnd() * h), 1, 1);
          }
        } else if (v > hi) {
          g.fillStyle = `rgba(240,246,255,${Math.min(0.88, 0.25 + (v - hi) / 35)})`;
          g.fillRect(0, 0, w, h);
        }
      };
      const drawMonitor = () => {
        const g = mon.g;
        expose(g, MON_W, MON_H, kv, true);
        // 扫描线
        g.fillStyle = 'rgba(0,0,0,0.18)';
        for (let y = 0; y < MON_H; y += 3) g.fillRect(0, y, MON_W, 1);
        // 十字线（贯穿）+ 中间的取景框
        g.fillStyle = 'rgba(230,240,255,0.45)';
        g.fillRect(MON_W / 2, 0, 1, MON_H);
        g.fillRect(0, MON_H / 2, MON_W, 1);
        g.strokeStyle = '#f0f6ff';
        g.lineWidth = 1;
        g.strokeRect(MON_W / 2 - 22.5, MON_H / 2 - 15.5, 45, 31);
        if (danger > 0 && Math.floor(danger * 6) % 2 === 0) {
          g.strokeStyle = '#ff3a3a';
          g.lineWidth = 4;
          g.strokeRect(2, 2, MON_W - 4, MON_H - 4);
          g.fillStyle = '#ff3a3a';
          g.fillRect(MON_W / 2 - 34, MON_H / 2 - 9, 68, 18);
          pixText(g, XRAY_TXT.danger, MON_W / 2, MON_H / 2 - 7, '#fff6e6', { align: 'center' });
        }
        mon.flush();
      };
      const drawGauge = () => {
        const g = gauge.g;
        const W = gauge.w;
        const H = gauge.h;
        g.fillStyle = '#f4eedc';
        g.fillRect(0, 0, W, H);
        const cx = W / 2;
        const cy = H - 6;
        const R = 32;
        const ang = (v: number) => Math.PI + ((v - 40) / 110) * Math.PI;
        g.lineWidth = 4;
        g.strokeStyle = '#e04050';
        g.beginPath();
        g.arc(cx, cy, R - 3, ang(130), ang(150));
        g.stroke();
        g.fillStyle = '#30305a';
        for (let v = 40; v <= 150; v += 10) {
          const a = ang(v);
          const L = v % 50 === 0 ? 7 : 4;
          for (let r = R - L; r <= R; r++)
            g.fillRect(Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r), 1, 1);
        }
        pixText(g, 'kV', cx, cy - 20, '#30305a', { align: 'center' });
        // 指针
        const a = ang(kv);
        g.strokeStyle = '#d8404e';
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(cx, cy);
        g.lineTo(cx + Math.cos(a) * (R - 4), cy + Math.sin(a) * (R - 4));
        g.stroke();
        g.fillStyle = '#30305a';
        g.fillRect(cx - 2, cy - 2, 5, 5);
        gauge.flush();
        // 数码管
        const l = lcd.g;
        l.fillStyle = '#1b2a2a';
        l.fillRect(0, 0, lcd.w, lcd.h);
        const rows = digits(String(Math.round(kv)).padStart(3, ' '));
        l.fillStyle = '#8cf0a0';
        rows.forEach((row, j) => {
          for (let i = 0; i < row.length; i++) if (row[i] === '#') l.fillRect(6 + i * 3, 2 + j * 3, 2, 2);
        });
        lcd.flush();
      };
      drawGauge();
      drawMonitor();
      void pixFontReady().then(() => {
        kvShown = -1;
      });

      // ── 手 ──
      const rig = mountHand(s, ctx, { rest: [0.74, 0.9] });
      const scr = (obj: THREE.Object3D, local = new THREE.Vector3()) => s.project(obj.localToWorld(local.clone()));
      rig.zone({
        name: 'knob',
        at: knob,
        size: 96,
        pose: 'twist',
        enabled: () => !busy,
        grip: () => scr(knob, new THREE.Vector3(0, 0, 0.05)),
        down() {
          kv0 = kv;
        },
        move(_x, _y, dx, dy) {
          kv = Math.max(40, Math.min(150, kv0 + (dx - dy) * 0.45));
        },
      });
      rig.zone({
        name: 'stick',
        at: () => stick.localToWorld(STICK_TOP.clone()),
        size: 96,
        pose: 'grab',
        enabled: () => !busy,
        grip: () => scr(stick, STICK_TOP),
        down() {
          stickOn = true;
        },
        move(_x, _y, dx, dy) {
          defl.x = Math.max(-1, Math.min(1, dx / 50));
          defl.y = Math.max(-1, Math.min(1, dy / 50));
        },
        up() {
          stickOn = false;
          defl.x = 0;
          defl.y = 0;
          // 松手：离某一处很近就自己对正（机器的微调）
          const r = regionAt(aim.x, aim.y, 14);
          if (r) snapTo = r;
        },
      });
      rig.zone({
        name: 'fire',
        at: btn,
        size: 96,
        pose: 'press',
        enabled: () => !busy,
        grip: () => scr(btn, new THREE.Vector3(0, 0, 0.06)),
        down() {
          pressK = 1;
          rig.hand.push(1);
        },
        up(_x, _y, moved) {
          pressK = 0;
          rig.hand.push(0);
          if (!moved) fire();
        },
      });
      // 片子：拿着的时候点它 = 收起来
      rig.zone({
        name: 'film',
        at: () => filmG.localToWorld(new THREE.Vector3(0, 0, 0)),
        size: 200,
        pose: 'pinch',
        enabled: () => filmT > 1.0,
        tap() {
          if (filmShot?.ok) finish();
        },
      });

      function fire() {
        if (busy) return;
        busy = true;
        const region = regionAt(aim.x, aim.y, 18);
        const why: XrayShot['why'] = kv > hi ? 'over' : kv < lo ? 'under' : region ? 'ok' : 'aim';
        const g = filmCv.getContext('2d') as CanvasRenderingContext2D;
        expose(g, MON_W, MON_H, kv, false);
        // 片角：R（右侧标记）· 电压 · 部位（机器印的）
        g.fillStyle = '#e8f0f8';
        pixText(g, `R ${Math.round(kv)}kV`, 4, MON_H - 15, '#e8f0f8');
        if (region) pixText(g, XRAY_TXT.region[region], MON_W - 4, 3, '#e8f0f8', { align: 'right' });
        film.g.drawImage(filmCv, 0, 0);
        film.flush();
        filmShot = { ok: why === 'ok', why, region, kv: Math.round(kv), film: filmCv };
        o.shot?.(filmShot);
        if (why === 'over') {
          danger = 1.6;
          p.expr('pain');
          s.line(o.name, o.ouch ?? XRAY_TXT.ouch);
          setTimeout(() => p.expr('calm'), 2200);
        }
        filmT = 0;
        filmG.visible = true;
      }
      function finish() {
        if (!filmShot) return;
        const r = filmShot;
        o.done?.(r);
        s.close(true, r);
      }
      // 片子在哪：出片口（0.3, 0.86）→ 举到监视器前
      const slot = new THREE.Vector3(0.3, 0.87, 0.1);
      const up = new THREE.Vector3(0, 1.25, 0.25);
      rig.lock(() => {
        if (filmT < 0.45 || !filmG.visible) return null;
        const q = s.project(filmG.localToWorld(new THREE.Vector3(0.3, -0.2, 0)));
        return { x: q.x, y: q.y, pose: 'pinch' };
      });

      // 调试 / 脚本
      s.root.userData.xray = {
        kv: () => Math.round(kv),
        aim: () => ({ ...aim }),
        region: () => regionAt(aim.x, aim.y, 18),
        shot: () => filmShot && { ok: filmShot.ok, why: filmShot.why, region: filmShot.region, kv: filmShot.kv },
        hand: () => rig.where(),
      };
      (window as unknown as Record<string, unknown>).__xray = s.root.userData.xray;

      s.root.userData.tick = (dt: number) => {
        t += dt;
        // 旋钮、表
        knob.rotation.z = -(-2.4 + ((kv - 40) / 110) * 4.8);
        if (Math.round(kv * 2) !== kvShown) {
          kvShown = Math.round(kv * 2);
          drawGauge();
        }
        // 摇杆：歪向手推的方向；取景跟着走（速度控制）
        stick.rotation.set(defl.y * 0.5, 0, -defl.x * 0.5);
        if (stickOn) {
          aim.x = Math.max(CROP_W / 2 - 20, Math.min(MAP_W - CROP_W / 2 + 20, aim.x + defl.x * 120 * dt));
          aim.y = Math.max(CROP_H / 2 - 10, Math.min(MAP_H - CROP_H / 2 + 10, aim.y + defl.y * 120 * dt));
          snapTo = null;
        } else if (snapTo) {
          const [sx, sy] = AT[snapTo];
          aim.x += (sx - aim.x) * Math.min(1, dt * 8);
          aim.y += (sy - aim.y) * Math.min(1, dt * 8);
          if (Math.hypot(sx - aim.x, sy - aim.y) < 0.3) snapTo = null;
        }
        btnCap.position.z = -pressK * 0.02;
        if (danger > 0) danger = Math.max(0, danger - dt);
        // 窗里：照过头那一下他一哆嗦
        p.root.position.x = 0.1 + (danger > 1.1 ? Math.sin(t * 60) * 0.004 : 0);
        drawMonitor();
        // 片子：冒出来（0..0.45 秒，从出片口往上）→ 手捏住举到监视器前（0.45..1.0）→ 停着看
        if (filmT >= 0) {
          filmT += dt;
          const a = Math.min(1, filmT / 0.45);
          const b = Math.max(0, Math.min(1, (filmT - 0.45) / 0.55));
          const e = b * b * (3 - 2 * b);
          const sc = 0.28 + 0.72 * e;
          filmG.scale.setScalar(sc);
          filmG.position.copy(slot).lerp(up, e);
          filmG.position.y += (1 - e) * (a * 0.12 - 0.12 + 0.13 * sc);
          if (!filmShot?.ok && filmT > 3.2) {
            // 废片：扔掉，重拍
            filmG.visible = false;
            filmT = -1;
            busy = false;
            s.line(null, null);
          } else if (filmShot?.ok && filmT > 3.6) finish();
        }
      };
      return () => {
        delete (window as unknown as Record<string, unknown>).__xray;
      };
    },
    frame(dt, s) {
      (s.root.userData.tick as ((dt: number) => void) | undefined)?.(dt);
    },
  };
}

export { MAP_H as XRAY_MAP_H, MAP_W as XRAY_MAP_W };
/** 调用方想自己画身体图时用的中心点（身体图像素） */
export const XRAY_AT: Readonly<Record<XrayRegion, readonly [number, number]>> = AT;
