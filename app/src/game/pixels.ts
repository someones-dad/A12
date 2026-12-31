/**
 * ドット絵を描くための小さな道具箱。
 * 絵はすべてこのアプリのために、図形に陰影(5段階の色+ディザ)を付けて描いたオリジナル。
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

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => v / 16 - 0.47);

export class Px {
  readonly data: Uint8ClampedArray<ArrayBuffer>;
  /** scale: 図形の座標に掛ける倍率。同じ絵を大小2つの大きさで描くために使う */
  constructor(readonly w: number, readonly h: number, readonly scale = 1) {
    this.data = new Uint8ClampedArray(w * h * 4);
  }

  set(x: number, y: number, c: RGB, a = 255) {
    x |= 0;
    y |= 0;
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = (y * this.w + x) * 4;
    this.data[i] = c[0];
    this.data[i + 1] = c[1];
    this.data[i + 2] = c[2];
    this.data[i + 3] = a;
  }

  alpha(x: number, y: number): number {
    return x < 0 || y < 0 || x >= this.w || y >= this.h ? 0 : this.data[(y * this.w + x) * 4 + 3];
  }

  /** 明るさ l(1=明るい, 0=暗い)を5色のどれかに変える。境目はディザでぼかす */
  private tone(x: number, y: number, r: Ramp, l: number) {
    const d = BAYER[(y & 3) * 4 + (x & 3)] * 0.16;
    const i = Math.max(0, Math.min(4, Math.floor((1.05 - l + d) * 5)));
    this.set(x, y, r[i]);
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
        this.tone(x, y, r, 0.36 + bias + 0.62 * (-0.5 * nx - 0.66 * ny + 0.56 * z));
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

  /** 目。白目に黒目、光をひとつ */
  eye(x: number, y: number, r: number, iris = "#d02828", look = 0) {
    this.ball(x, y, r, r, ramp("#ffffff", "#ffffff", "#f0f0ff", "#b8c0e0", "#8088b0"));
    this.ball(x + look, y + r * 0.1, r * 0.55, r * 0.62, shades(iris));
    this.dot(x + look - r * 0.12, y - r * 0.15, r * 0.36, r * 0.55, [16, 10, 30]);
    this.dot(x + look - r * 0.35, y - r * 0.4, r * 0.3, r * 0.3, [255, 255, 255]);
  }

  /** まわりを1ドットの線で囲む */
  outline(c: RGB = [18, 12, 34]) {
    const edge: [number, number][] = [];
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        if (this.alpha(x, y)) continue;
        if (this.alpha(x - 1, y) || this.alpha(x + 1, y) || this.alpha(x, y - 1) || this.alpha(x, y + 1)) edge.push([x, y]);
      }
    }
    for (const [x, y] of edge) this.set(x, y, c);
  }

  mirrorX() {
    // 左半分を右半分に写す
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w >> 1; x++) {
        const a = (y * this.w + x) * 4;
        const b = (y * this.w + this.w - 1 - x) * 4;
        for (let k = 0; k < 4; k++) this.data[b + k] = this.data[a + k];
      }
    }
  }

  canvas(): HTMLCanvasElement {
    const c = document.createElement("canvas");
    c.width = this.w;
    c.height = this.h;
    c.getContext("2d")!.putImageData(new ImageData(this.data, this.w, this.h), 0, 0);
    return c;
  }
}
