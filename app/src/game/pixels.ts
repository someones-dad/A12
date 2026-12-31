/**
 * ドット絵を描くための小さな道具箱。
 * 絵はすべてこのアプリのために、図形に陰影(9段階の色+ディザ)を付けて描いたオリジナル。
 */
export type RGB = [number, number, number];
/** 明るい→暗い の5色 */
export type Ramp = [RGB, RGB, RGB, RGB, RGB];

export function hex(h: string): RGB {
  return [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB;
}

export function ramp(...colors: string[]): Ramp {
  return colors.map(hex) as Ramp;
}

const mix = (a: RGB, b: RGB, t: number): RGB => a.map((v, i) => Math.round(v + (b[i] - v) * t)) as RGB;

/** 1色から、明部は黄寄り・暗部は青寄りの5色を作る */
export function shades(color: string): Ramp {
  const c = hex(color);
  return [mix(c, [255, 252, 224], 0.55), mix(c, [255, 246, 200], 0.2), c, mix(c, [28, 16, 64], 0.36), mix(c, [16, 8, 40], 0.64)];
}

/** 5色の間を1色ずつ埋めた9色。0=明るい, 4=基準, 8=暗い */
export function fine(r: Ramp): RGB[] {
  let f = FINE.get(r);
  if (!f) FINE.set(r, (f = Array.from({ length: 9 }, (_, i) => (i % 2 ? mix(r[(i - 1) / 2], r[(i + 1) / 2], 0.5) : r[i / 2]))));
  return f;
}
const FINE = new WeakMap<Ramp, RGB[]>();

/** 座標から決まる 0〜1 の乱数 */
export const hash = (x: number, y: number, k = 0) => {
  let h = (x * 374761393 + y * 668265263 + k * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
/** なめらかな乱数(0〜1)。座標は先に割っておく */
export const smooth = (x: number, y: number, k = 0) => {
  const i = Math.floor(x);
  const j = Math.floor(y);
  const u = (x - i) * (x - i) * (3 - 2 * (x - i));
  const v = (y - j) * (y - j) * (3 - 2 * (y - j));
  const a = hash(i, j, k);
  const b = hash(i, j + 1, k);
  return (a + (hash(i + 1, j, k) - a) * u) * (1 - v) + (b + (hash(i + 1, j + 1, k) - b) * u) * v;
};

/** 決まった種から、いつも同じ乱数列を作る */
export function seeded(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const WHITE = ramp("#ffffff", "#ffffff", "#ffffff", "#ffffff", "#ffffff");
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => v / 16 - 0.47);

export class Px {
  readonly data: Uint8ClampedArray<ArrayBuffer>;
  /** 表面のざらつき(0〜0.3くらい)。これ以降に描く図形に効く */
  grain = 0;
  /**
   * scale: 図形の座標に掛ける倍率。同じ絵を大小2つの大きさで描くために使う。
   * ox, oy: 大きな絵の一部だけを描くときの、左上の位置
   */
  constructor(readonly w: number, readonly h: number, readonly scale = 1, readonly ox = 0, readonly oy = 0) {
    this.data = new Uint8ClampedArray(w * h * 4);
  }

  set(x: number, y: number, c: RGB, a = 255) {
    x = Math.floor(x) - this.ox;
    y = Math.floor(y) - this.oy;
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = (y * this.w + x) * 4;
    this.data[i] = c[0];
    this.data[i + 1] = c[1];
    this.data[i + 2] = c[2];
    this.data[i + 3] = a;
  }

  /** 楕円の範囲を暗くする(落ちる影) */
  dim(cx: number, cy: number, rx: number, ry: number, k = 0.7) {
    for (let y = Math.floor(cy - ry); y <= cy + ry; y++) {
      for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
        const q = ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2;
        if (q > 1 || (q > 0.78 && (x + y) & 1)) continue;
        const [px, py] = [x - this.ox, y - this.oy];
        if (px < 0 || py < 0 || px >= this.w || py >= this.h) continue;
        const i = (py * this.w + px) * 4;
        this.data[i] *= k;
        this.data[i + 1] *= k;
        this.data[i + 2] *= k + 0.08;
      }
    }
  }

  alpha(x: number, y: number): number {
    return x < 0 || y < 0 || x >= this.w || y >= this.h ? 0 : this.data[(y * this.w + x) * 4 + 3];
  }

  /** 明るさ l(1=明るい, 0=暗い)を9色のどれかに変える。境目はディザでぼかす */
  tone(x: number, y: number, r: Ramp, l: number) {
    const d = BAYER[(y & 3) * 4 + (x & 3)] * 0.085;
    if (this.grain) l += (hash(x, y, 31) - 0.5) * this.grain + (smooth(x / 3.1, y / 3.1, 32) - 0.5) * this.grain * 1.6;
    this.set(x, y, fine(r)[Math.max(0, Math.min(8, Math.floor((1.05 - l + d) * 9)))]);
  }

  /** 球のように陰影の付いた楕円。rot は回転(ラジアン) */
  ball(cx: number, cy: number, rx: number, ry: number, r: Ramp, rot = 0, bias = 0) {
    const s = this.scale;
    [cx, cy, rx, ry] = [cx * s, cy * s, Math.max(rx * s, 0.6), Math.max(ry * s, 0.6)];
    const m = Math.max(rx, ry) + 1;
    const c = Math.cos(rot);
    const n = Math.sin(rot);
    for (let y = Math.floor(cy - m); y <= cy + m; y++) {
      for (let x = Math.floor(cx - m); x <= cx + m; x++) {
        const dx = x + 0.5 - cx;
        const dy = y + 0.5 - cy;
        const u = (dx * c + dy * n) / rx;
        const v = (-dx * n + dy * c) / ry;
        const q = u * u + v * v;
        if (q > 1) continue;
        const z = Math.sqrt(1 - q);
        const nx = u * c - v * n;
        const ny = u * n + v * c;
        const back = q > 0.72 && nx + ny > 0.5 ? (q - 0.72) * 0.55 : 0; // 右下のふちの照り返し
        this.tone(x, y, r, 0.36 + bias + back + 0.62 * (-0.5 * nx - 0.66 * ny + 0.56 * z));
      }
    }
  }

  /** 太さが変わる棒(腕・足・角など) */
  limb(x1: number, y1: number, x2: number, y2: number, w1: number, w2: number, r: Ramp) {
    const s = this.scale;
    [x1, y1, x2, y2, w1, w2] = [x1 * s, y1 * s, x2 * s, y2 * s, Math.max(w1 * s, 0.55), Math.max(w2 * s, 0.45)];
    const m = Math.max(w1, w2) + 1;
    const dx = x2 - x1;
    const dy = y2 - y1;
    const L = dx * dx + dy * dy || 1;
    for (let y = Math.floor(Math.min(y1, y2) - m); y <= Math.max(y1, y2) + m; y++) {
      for (let x = Math.floor(Math.min(x1, x2) - m); x <= Math.max(x1, x2) + m; x++) {
        const px = x + 0.5 - x1;
        const py = y + 0.5 - y1;
        const t = Math.max(0, Math.min(1, (px * dx + py * dy) / L));
        const ex = px - dx * t;
        const ey = py - dy * t;
        const w = w1 + (w2 - w1) * t;
        const d = Math.hypot(ex, ey) / w;
        if (d > 1) continue;
        const z = Math.sqrt(1 - d * d);
        this.tone(x, y, r, 0.36 + 0.62 * (-0.5 * (ex / w) - 0.66 * (ey / w) + 0.56 * z));
      }
    }
  }

  /** 多角形。light(0〜1)で明るさ、fall で下に行くほど暗くする量を決める */
  poly(pts: number[][], r: Ramp, light = 0.6, fall = 0.25) {
    const s = this.scale;
    const p = pts.map(([x, y]) => [x * s, y * s]);
    const ys = p.map((q) => q[1]);
    const xs = p.map((q) => q[0]);
    const [y0, y1, x0, x1] = [Math.min(...ys), Math.max(...ys), Math.min(...xs), Math.max(...xs)];
    for (let y = Math.floor(y0); y <= y1; y++) {
      for (let x = Math.floor(x0); x <= x1; x++) {
        let inside = false;
        for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
          const [ax, ay] = p[i];
          const [bx, by] = p[j];
          if (ay > y + 0.5 !== by > y + 0.5 && x + 0.5 < ((bx - ax) * (y + 0.5 - ay)) / (by - ay) + ax) inside = !inside;
        }
        if (inside) {
          this.tone(x, y, r, light + 0.12 - (fall * (y - y0)) / (y1 - y0 || 1) - (0.14 * (x - x0)) / (x1 - x0 || 1));
        }
      }
    }
  }

  dot(x: number, y: number, w: number, h: number, c: RGB) {
    const s = this.scale;
    const [ax, ay] = [Math.round(x * s), Math.round(y * s)];
    for (let j = 0; j < Math.max(1, Math.round(h * s)); j++) {
      for (let i = 0; i < Math.max(1, Math.round(w * s)); i++) this.set(ax + i, ay + j, c);
    }
  }

  /** 目。白目のかげ・虹彩のすじ・瞳孔・光まで描く。slit なら縦長の瞳 */
  eye(x: number, y: number, r: number, iris = "#d02828", look = 0, slit = false) {
    this.ball(x, y, r, r, ramp("#ffffff", "#ffffff", "#f0f0ff", "#b8c0e0", "#8088b0"));
    const s = this.scale;
    const [cx, cy, R] = [(x + look) * s, (y + r * 0.08) * s, r * 0.6 * s];
    const f = fine(shades(iris));
    for (let j = Math.floor(cy - R); j <= cy + R; j++) {
      for (let i = Math.floor(cx - R); i <= cx + R; i++) {
        const [dx, dy] = [i + 0.5 - cx, j + 0.5 - cy];
        const d = Math.hypot(dx, dy) / R;
        if (d > 1 || Math.hypot(i + 0.5 - x * s, j + 0.5 - y * s) > r * s) continue;
        const ray = hash(Math.round((Math.atan2(dy, dx) + 4) * 9), 7, 33);
        const pupil = slit ? Math.abs(dx) < R * 0.24 * (1 - (dy / R) ** 2) : d < 0.46;
        const v = d > 0.88 ? 8 : 5.4 - d * 3 + (dy / R) * -1.6 + ray * 2;
        this.set(i, j, pupil ? [16, 10, 30] : f[Math.max(0, Math.min(8, Math.round(v)))]);
      }
    }
    this.ball(x + look - r * 0.24, y - r * 0.26, r * 0.2, r * 0.2, WHITE);
    if (R > 4) this.ball(x + look + r * 0.24, y + r * 0.34, r * 0.09, r * 0.09, WHITE);
  }

  /** まわりを1ドットの線で囲む。線の色は、となりの色を暗くして作る(黒一色にしない) */
  outline(k = 0.3) {
    const edge: [number, number, RGB][] = [];
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        if (this.alpha(x, y)) continue;
        for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
          if (!this.alpha(x + dx, y + dy)) continue;
          const i = ((y + dy) * this.w + x + dx) * 4;
          edge.push([x, y, [this.data[i] * k + 8, this.data[i + 1] * k + 4, this.data[i + 2] * k + 16]]);
          break;
        }
      }
    }
    for (const [x, y, c] of edge) this.set(x + this.ox, y + this.oy, c);
  }

  canvas(): HTMLCanvasElement {
    const c = document.createElement("canvas");
    c.width = this.w;
    c.height = this.h;
    c.getContext("2d")!.putImageData(new ImageData(this.data, this.w, this.h), 0, 0);
    return c;
  }
}
