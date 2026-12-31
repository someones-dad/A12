import { fine, hash, hex, Px, ramp, seeded, shades, smooth, type Ramp, type RGB } from "./pixels";

/** 1マスのドット数 */
export const T = 32;

export type TileMap = { w: number; h: number; tiles: string[]; theme: Theme };
export type Theme = "world" | "town" | "castle" | "demon";
/** マス単位の範囲 */
export type Area = { x: number; y: number; w: number; h: number };

const GRASS = ramp("#a4dc68", "#6cbc48", "#4ca03c", "#36803a", "#24602e");
const SAND = ramp("#fff2c4", "#f6e09c", "#e6c878", "#caa456", "#a07c3c");
const SNOW = ramp("#ffffff", "#f2f8ff", "#e0ecfa", "#bcd0ea", "#8ca8d0");
const SWAMP = ramp("#98a868", "#708850", "#587048", "#485840", "#384838");
const DARKG = ramp("#887898", "#685878", "#504460", "#3c3248", "#2a2236");
const ROAD = ramp("#f0dcac", "#dcc08c", "#c8a874", "#a88858", "#806440");
const WATER = ramp("#d0f4ff", "#70c0f4", "#3c8ce0", "#2a6cc8", "#1e4ca4");
const DWATER = ramp("#c8a8e8", "#8868c0", "#604898", "#483878", "#382860");
const ROCK = ramp("#f0e0c0", "#c8a880", "#a07c58", "#705038", "#443028");
const DROCK = ramp("#b8a8d0", "#807098", "#584c74", "#3c3254", "#221a36");
const LEAF = ramp("#a8e068", "#5cb444", "#348a3a", "#206632", "#124224");
const PINE = ramp("#90c890", "#5c9c78", "#3c7860", "#28584c", "#163a36");
const STONE = ramp("#f8f4e8", "#dcd4c4", "#bcb4a8", "#908a88", "#5c5860");
const WALL = ramp("#f8f6f0", "#dcdce4", "#b4b8cc", "#8084a0", "#4c5070");
const DWALL = ramp("#a890c8", "#7c64a0", "#584478", "#3c2c58", "#221636");
const DFLOOR = ramp("#706088", "#5c4c74", "#4c3e64", "#3c3050", "#2a2038");
const LAVA = ramp("#fff8b0", "#ffd048", "#ff8020", "#d84018", "#901c18");
const WOOD = ramp("#f0c890", "#d09858", "#a87038", "#7c4c24", "#4a2c16");
const GOLD = ramp("#fff8c8", "#ffe078", "#e8b038", "#a87020", "#643c14");
const PURPLE = ramp("#d8b8f0", "#a078c0", "#785098", "#583878", "#382050");
const FLAME = ramp("#ffffff", "#e8b8ff", "#a860f0", "#6828b8", "#401080");
const PLASTER = ramp("#fffcf0", "#f6ecd4", "#e4d6b4", "#c0ac84", "#8c7854");
const BONE = ramp("#fffdf0", "#f4ead0", "#d8c8a0", "#988860", "#585038");
const INK: RGB = [24, 16, 36];

/**
 * 地図の area の範囲を1枚の絵に描く。frame(0/1)で水やたいまつが動く。
 * 絵が大きいので、画面に入る分だけを区切って描けるようにしてある。
 */
export function paintMap(map: TileMap, frame: number, area: Area): HTMLCanvasElement {
  const { w, h, tiles, theme } = map;
  const p = new Px(area.w * T, area.h * T, 1, area.x * T, area.y * T);
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? "\0" : tiles[y][x]);
  const demon = theme === "demon";
  const each = (pad: number, f: (x: number, y: number, c: string) => void) => {
    for (let y = Math.max(0, area.y - pad); y < Math.min(h, area.y + area.h + pad); y++) {
      for (let x = Math.max(0, area.x - pad); x < Math.min(w, area.x + area.w + pad); x++) f(x, y, at(x, y));
    }
  };

  // ------------------------------------------------ 地面の質感(1ドットずつ)
  const G = fine(GRASS);
  const grass = (gx: number, gy: number, r = G) => {
    // 短い草の葉: 2ドット幅の列ごとに高さをずらす
    const col = gx >> 1;
    const o = Math.floor(hash(col, gy >> 5, 3) * 9);
    const k = (gy + o) % 9;
    const blade = hash(col, Math.floor((gy + o) / 9), 4);
    const base = smooth(gx / 23, gy / 19, 5) * 2.6 + 2.6 + (hash(gx, gy) - 0.5) * 0.7;
    const cut = blade < 0.34 ? (k < 2 ? -1.4 : k < 4 ? -0.6 : k > 6 ? 1.3 : 0) : 0;
    p.set(gx, gy, r[Math.max(0, Math.min(8, Math.round(base + cut)))]);
  };
  const soft = (gx: number, gy: number, kind: "sand" | "snow" | "swamp" | "dark" | "road") => {
    const n = hash(gx, gy);
    let r = SAND;
    let v = 4;
    if (kind === "sand") {
      const wave = Math.sin(gy * 0.62 + Math.sin(gx * 0.09) * 2.2 + smooth(gx / 17, gy / 17, 6) * 7);
      v = 3.6 - wave * 0.9 + (n - 0.5) * 1.1;
      if (n > 0.992) v = 6;
    } else if (kind === "snow") {
      r = SNOW;
      v = 1.6 + smooth(gx / 21, gy / 13, 7) * 3.2 + (n - 0.5) * 0.7;
      if (n > 0.995) v = 0;
    } else if (kind === "swamp") {
      r = SWAMP;
      v = 2.6 + smooth(gx / 9, gy / 6, 8) * 3.2 + (n - 0.5) * 1.3;
    } else if (kind === "dark") {
      r = DARKG;
      const crack = Math.abs(smooth(gx / 11, gy / 11, 9) - 0.5);
      v = crack < 0.022 ? 8 : 3 + smooth(gx / 15, gy / 15, 10) * 2.6 + (n - 0.5) * 1.2;
    } else {
      r = ROAD;
      v = 3 + smooth(gx / 12, gy / 12, 11) * 2.2 + (n - 0.5) * 1.1;
      // 小石
      const [cx, cy] = [gx >> 2, gy >> 2];
      const s = hash(cx, cy, 12);
      if (s < 0.1) {
        const [ix, iy] = [gx & 3, gy & 3];
        if (iy < 3 && ix < 3) v = ix + iy < 2 ? 0.6 : iy === 2 ? 7 : 2;
      }
    }
    p.set(gx, gy, fine(r)[Math.max(0, Math.min(8, Math.round(v)))]);
  };
  const W = fine(demon ? LAVA : WATER);
  const DW = fine(DWATER);
  const liquid = (gx: number, gy: number, dark = false) => {
    const f = frame * 5;
    const a = smooth((gx + f) / 9, gy / 4.5, 13);
    const b = smooth((gx - f) / 14 + 40, (gy + frame * 2) / 6, 14);
    const v = 4 + (a - b) * 5.5;
    const crest = a > 0.8 && b < 0.42;
    if (demon) {
      const vein = Math.abs(a - b);
      return p.set(gx, gy, W[vein < 0.05 ? 0 : vein < 0.12 ? 2 : vein < 0.3 ? 4 : 6]);
    }
    p.set(gx, gy, (dark ? DW : W)[crest ? 0 : Math.max(1, Math.min(7, Math.round(v)))]);
  };

  // ------------------------------------------------ フィールドの地面
  type Ground = "water" | "road" | "sand" | "snow" | "swamp" | "dark" | "grass";
  const kindOf = (c: string): Ground =>
    c === "~" || c === "b" ? "water" : c === "r" ? "road" : c === "s" ? "sand" : c === "n" || c === "t" ? "snow" : c === "w" ? "swamp" : c === "d" || c === "k" ? "dark" : "grass";
  const nearDark = (x: number, y: number) => {
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) if (i * i + j * j < 7) { const c = at(x + i, y + j); if (c === "d" || c === "k") return true; }
    return false;
  };
  /** 山のふもとは、まわりの地形(砂漠・雪原など)に合わせる */
  const memo = new Map<number, Ground>();
  const groundAt = (x: number, y: number): Ground => {
    const c = at(x, y);
    if (c !== "m") return kindOf(c);
    const key = y * w + x;
    let g = memo.get(key);
    if (!g) {
      g = "grass";
      let best = 99;
      for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) {
        const n = at(x + i, y + j);
        if (n !== "\0" && !"m~br".includes(n) && i * i + j * j < best) [best, g] = [i * i + j * j, kindOf(n)];
      }
      memo.set(key, g);
    }
    return g;
  };
  /** 魔王の島のまわりの、毒の海。境目はマスの形が出ないようにぼかす */
  const poison = (x: number, y: number) => {
    const near = [-1, 0, 1].map((j) => [-1, 0, 1].map((i) => (nearDark(x + i, y + j) ? 1 : 0)));
    const sum = near.flat().reduce((a: number, b) => a + b, 0);
    if (sum === 0 || sum === 9) return () => sum === 9;
    return (gx: number, gy: number) => {
      const [u, v] = [(gx + 0.5) / T - x + 0.5, (gy + 0.5) / T - y + 0.5];
      const [i, j] = [Math.floor(u), Math.floor(v)];
      const [a, b] = [u - i, v - j];
      const t = (near[j][i] * (1 - a) + near[j][i + 1] * a) * (1 - b) + (near[j + 1][i] * (1 - a) + near[j + 1][i + 1] * a) * b;
      return t + (smooth(gx / 6, gy / 6, 101) - 0.5) * 0.6 + (hash(gx, gy, 102) - 0.5) * 0.24 > 0.5;
    };
  };
  const plain = (gx: number, gy: number, k: Ground, dark: boolean) => (k === "grass" ? grass(gx, gy) : k === "water" ? liquid(gx, gy, dark) : soft(gx, gy, k));

  const worldGround = (x: number, y: number, c: string) => {
    const kind = groundAt(x, y);
    const toxic = poison(x, y);
    let mixed = false;
    for (let j = -1; j <= 1 && !mixed; j++) for (let i = -1; i <= 1; i++) { const n = at(x + i, y + j); if (n !== "\0" && groundAt(x + i, y + j) !== kind) { mixed = true; break; } }
    for (let j = 0; j < T; j++) {
      for (let i = 0; i < T; i++) {
        const gx = x * T + i;
        const gy = y * T + j;
        if (!mixed) {
          plain(gx, gy, kind, kind === "water" && toxic(gx, gy));
          continue;
        }
        // 境目を波打たせる: 位置を少しずらして、どの地形かを調べる
        const sx = gx + (smooth(gx / 8, gy / 8, 15) - 0.5) * 15 + (smooth(gx / 3, gy / 3, 17) - 0.5) * 4;
        const sy = gy + (smooth(gx / 8, gy / 8, 16) - 0.5) * 15 + (smooth(gx / 3, gy / 3, 18) - 0.5) * 4;
        const look = (dx: number, dy: number): Ground => {
          const [i, j] = [Math.floor((sx + dx) / T), Math.floor((sy + dy) / T)];
          return at(i, j) === "\0" ? kind : groundAt(i, j);
        };
        const k = look(0, 0);
        const near = (d: number, want: (g: Ground) => boolean) => want(look(d, 0)) || want(look(-d, 0)) || want(look(0, d)) || want(look(0, -d));
        const isWater = (g: Ground) => g === "water";
        const isLand = (g: Ground) => g !== "water";
        if (k === "water") {
          const dk = toxic(gx, gy);
          if (near(1.6 + frame, isLand)) p.set(gx, gy, dk ? DW[1] : W[0]);
          else if (near(5 + frame, isLand)) p.set(gx, gy, (dk ? DW : W)[hash(gx >> 1, gy, 19) < 0.5 ? 2 : 1]);
          else if (near(9, isLand)) p.set(gx, gy, (dk ? DW : W)[hash(gx >> 1, gy, 20) < 0.3 ? 2 : 3]);
          else liquid(gx, gy, dk);
        } else if (k !== "dark" && k !== "road" && near(8, isWater)) {
          if (near(2, isWater)) p.set(gx, gy, fine(k === "snow" ? SNOW : SAND)[6]); // ぬれた波打ちぎわ
          else soft(gx, gy, k === "snow" ? "snow" : "sand");
        } else if (k === "road") {
          if (near(1.6, (g) => g !== "road" && g !== "water")) p.set(gx, gy, fine(ROAD)[6]);
          else soft(gx, gy, "road");
        } else plain(gx, gy, k, false);
      }
    }
    // ところどころの花や小石
    if (kind === "grass" && c !== "f" && !mixed && hash(x, y, 21) < 0.22) {
      const f = hex(["#fff8f0", "#f8d850", "#f890a8"][Math.floor(hash(x, y, 22) * 3)]);
      for (let k = 0; k < 3; k++) flower(x * T + 5 + Math.floor(hash(x, y, k + 23) * 20), y * T + 6 + Math.floor(hash(x, y, k + 26) * 20), f, false);
    }
    if ((kind === "sand" || kind === "dark" || kind === "snow") && !mixed && hash(x, y, 27) < 0.18) {
      const r = kind === "sand" ? SAND : kind === "dark" ? DARKG : ROCK;
      p.ball(x * T + 8 + hash(x, y, 28) * 16, y * T + 9 + hash(x, y, 29) * 14, 2.6, 1.8, r);
    }
  };

  function flower(x: number, y: number, c: RGB, big: boolean) {
    const d = fine(GRASS);
    p.set(x, y + 2, d[7]), p.set(x, y + 3, d[7]);
    if (big) p.set(x, y + 4, d[7]), p.set(x - 1, y + 4, d[1]), p.set(x + 1, y + 3, d[1]), p.set(x + 2, y + 2, d[2]);
    const dim: RGB = [c[0] * 0.78, c[1] * 0.72, c[2] * 0.82];
    p.set(x - 1, y, c), p.set(x + 1, y, dim), p.set(x, y - 1, c), p.set(x, y + 1, dim);
    if (big) p.set(x - 1, y - 1, c), p.set(x + 1, y - 1, c), p.set(x - 1, y + 1, dim), p.set(x + 1, y + 1, dim), p.set(x - 2, y, c), p.set(x + 2, y, dim), p.set(x, y - 2, c);
    p.set(x, y, [255, 226, 96]);
  }

  // ------------------------------------------------ 植物と山
  /** 葉のかたまり。小さな房を奥から重ね、最後に葉を1枚ずつ散らす */
  const foliage = (cx: number, cy: number, rx: number, ry: number, r: Ramp, seed: number) => {
    const rnd = seeded(seed * 7919 + 13);
    p.ball(cx, cy + 1, rx, ry, [r[2], r[3], r[3], r[4], r[4]]);
    const n = Math.round((rx * ry) / 9);
    const lumps = Array.from({ length: n }, () => {
      const a = rnd() * 6.283;
      const d = Math.sqrt(rnd()) * 0.78;
      return [Math.cos(a) * d, Math.sin(a) * d, 0.24 + rnd() * 0.14];
    }).sort((a, b) => b[1] - a[1]);
    for (const [u, v, s] of lumps) p.ball(cx + u * rx, cy + v * ry, rx * s + 1, ry * s + 0.8, r, 0, -0.16 - v * 0.2 - u * 0.14);
    const f = fine(r);
    for (let k = 0; k < rx * ry * 0.55; k++) {
      const a = rnd() * 6.283;
      const d = Math.sqrt(rnd()) * 0.98;
      const [u, v] = [Math.cos(a) * d, Math.sin(a) * d];
      const [x, y] = [Math.round(cx + u * rx), Math.round(cy + v * ry)];
      const lit = -u * 0.5 - v * 0.8;
      if (lit > rnd() - 0.35) p.set(x, y, f[lit > 0.45 ? 0 : 1]), p.set(x + 1, y + 1, f[4]);
      else p.set(x, y, f[8]), p.set(x - 1, y, f[5]);
    }
  };
  const tree = (x: number, y: number, r: Ramp) => {
    const cx = x * T + 16 + Math.round((hash(x, y, 30) - 0.5) * 4);
    const Y = y * T;
    const big = 0.94 + hash(x, y, 31) * 0.14;
    p.dim(cx + 2, Y + 28, 14, 5, 0.68);
    p.grain = 0.14;
    p.limb(cx, Y + 18, cx, Y + 28, 3, 3.4, WOOD);
    p.limb(cx - 1, Y + 27, cx - 6, Y + 30, 1.8, 0.8, WOOD);
    p.limb(cx + 1, Y + 27, cx + 6, Y + 30, 1.8, 0.8, WOOD);
    p.grain = 0;
    for (let k = 0; k < 4; k++) p.set(cx - 2 + k * 1.4, Y + 21 + (k * 5) % 7, WOOD[4]), p.set(cx - 2 + k * 1.4, Y + 22 + (k * 5) % 7, WOOD[4]);
    foliage(cx, Y + 10, 13.5 * big, 12.5 * big, r, x * 131 + y);
    if (theme === "town" && hash(x, y, 32) < 0.4) for (let k = 0; k < 5; k++) {
      const [ax, ay] = [cx - 9 + hash(x, k, 33) * 18, Y + 4 + hash(y, k, 34) * 13];
      p.ball(ax, ay, 1.7, 1.7, shades("#e04038"));
    }
  };
  const pine = (x: number, y: number) => {
    const cx = x * T + 16;
    const Y = y * T;
    p.dim(cx + 2, Y + 29, 12, 4, 0.8);
    p.dot(cx - 2, Y + 24, 4, 6, WOOD[3]), p.dot(cx - 2, Y + 24, 1, 6, WOOD[2]), p.dot(cx + 1, Y + 24, 1, 6, WOOD[4]);
    const f = fine(PINE);
    const s = fine(SNOW);
    // 下の段から順に、垂れた枝を1列ずつ描く
    for (const [top, bot, half] of [[11, 27, 12.5], [4, 19, 10], [-4, 11, 7]]) {
      for (let i = -half; i <= half; i++) {
        const u = i / half;
        const y0 = Y + top + Math.abs(u) * (bot - top) * 0.82;
        const y1 = Y + bot + (1 - Math.abs(u)) * 2 - (Math.abs(Math.floor(i)) % 3 === 0 ? 0 : 1 + hash(Math.floor(i), top + x, 35) * 2);
        for (let gy = Math.floor(y0); gy <= y1; gy++) {
          const v = (gy - y0) / (y1 - y0 + 1);
          const t = 3.4 + u * 2.2 + v * 2.6 + (hash(cx + Math.floor(i), gy, 36) - 0.5) * 2.4;
          p.set(cx + i, gy, gy - y0 < 2.4 - u * 1.2 && hash(Math.floor(i) + x * 40, gy >> 1, 37) < 0.86 ? s[u < 0.15 ? 0 : 3] : f[Math.max(0, Math.min(8, Math.round(t)))]);
        }
      }
    }
  };
  const mountain = (x: number, y: number, r: Ramp, cap: boolean) => {
    const X = x * T;
    const base = y * T + 32;
    const top = y * T - 6 + Math.floor(hash(x, y, 3) * 9);
    const cx = X + 13 + hash(x, y, 4) * 7;
    const f = fine(r);
    const s = fine(SNOW);
    const seed = x * 57 + y * 13;
    const foot = (gx: number) => base - 1 - smooth(gx / 5, seed, 103) * 4; // ふもとの線をでこぼこにする
    for (let gy = top; gy < base; gy++) {
      const t = (gy - top) / (base - top);
      const left = cx - (cx - X + 2) * t ** 0.92 - (smooth(gy / 3, seed, 38) - 0.5) * 4 * t;
      const right = cx + (X + 34 - cx) * t ** 0.92 + (smooth(gy / 3, seed, 39) - 0.5) * 4 * t;
      const ridge = cx + (smooth(gy / 6, seed, 40) - 0.45) * 11 * Math.min(1, t * 2.4);
      for (let gx = Math.floor(left); gx < right; gx++) {
        if (gy > foot(gx)) continue;
        const lit = gx < ridge;
        // 斜面に沿った岩のひだ
        const u = lit ? (gx - left) / (ridge - left + 1) : (gx - ridge) / (right - ridge + 1);
        const fold = smooth(lit ? u * 4 + seed : u * 4 + seed + 50, t * 5 + (lit ? -u : u) * 2, 41);
        let v = (lit ? 1.6 : 5.6) + (fold - 0.5) * 4.6 + t * 0.9 + (hash(gx, gy, 42) - 0.5) * 0.9;
        if (gx - left < 1.2) v -= 1;
        const snow = cap && t < 0.3 + (smooth(gx / 3.2, seed, 43) - 0.5) * 0.34;
        if (snow) p.set(gx, gy, s[Math.max(0, Math.min(7, Math.round(lit ? fold * 1.6 : 3.4 + fold * 2)))]);
        else p.set(gx, gy, f[Math.max(0, Math.min(8, Math.round(v)))]);
      }
    }
    if (!cap && hash(x, y, 44) < 0.3) p.limb(cx - 5, base - 9, cx - 2, base - 3, 0.6, 0.5, LAVA);
  };
  const hill = (x: number, y: number) => {
    const X = x * T;
    const Y = y * T;
    for (const [cx, cy, rx, ry] of [[21, 25, 11, 9], [10, 23, 11, 10]]) {
      for (let gy = Math.floor(Y + cy - ry); gy <= Y + 30; gy++) {
        for (let gx = Math.floor(X + cx - rx); gx <= X + cx + rx; gx++) {
          const u = (gx + 0.5 - X - cx) / rx;
          const v = (gy + 0.5 - Y - cy) / ry;
          if (v < 0 ? u * u + v * v > 1 : Math.abs(u) > 1 - v * v * 0.12 || gy > Y + 30 - smooth(gx / 4, y, 104) * 3) continue;
          const l = 0.62 - u * 0.24 - v * 0.34 + (hash(gx >> 1, gy, 45) - 0.5) * 0.2 + ((gx + Math.floor(hash(gx, 0, 46) * 5)) % 5 === 0 ? 0.1 : 0);
          p.tone(gx, gy, GRASS, l);
        }
      }
      for (let k = 0; k < 4; k++) tuft(X + cx - 7 + k * 4 + hash(x, k, 47) * 2, Y + cy + (hash(y, k, 48) - 0.7) * 8, 3);
    }
  };
  function tuft(x: number, y: number, hh: number) {
    const f = fine(GRASS);
    for (let k = -2; k <= 2; k++) {
      const n = hh - Math.abs(k) * 0.6;
      for (let j = 0; j < n; j++) p.set(x + k + (j > n * 0.6 ? Math.sign(k) : 0), y - j, f[j > n * 0.55 ? 0 : j > n * 0.2 ? 3 : 7]);
    }
  }

  // ------------------------------------------------ 石だたみ(町)
  const cobble = (gx: number, gy: number) => {
    const cs = 9;
    const [cx, cy] = [Math.floor(gx / cs), Math.floor(gy / cs)];
    let [a, b, bx, by, id] = [99, 99, 0, 0, 0];
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const [ix, iy] = [cx + i, cy + j];
      const px = (ix + 0.22 + hash(ix, iy, 50) * 0.56) * cs;
      const py = (iy + 0.22 + hash(ix, iy, 51) * 0.56) * cs;
      const d = Math.max(Math.abs(gx - px), Math.abs(gy - py) * 1.12) * 0.55 + Math.hypot(gx - px, gy - py) * 0.45;
      if (d < a) [b, a, bx, by, id] = [a, d, px, py, hash(ix, iy, 52)];
      else if (d < b) b = d;
    }
    const gap = b - a;
    const r = id < 0.25 ? STONE : id > 0.85 ? ROCK : ROAD;
    const f = fine(r === ROCK ? ROAD : r);
    if (gap < 0.9) return p.set(gx, gy, fine(ROAD)[8]);
    const lit = (gx - bx) + (gy - by) * 1.2;
    const v = 2.6 + id * 1.4 + (gap < 2.4 ? (lit < 0 ? -1.8 : 2) : 0) + (hash(gx, gy, 53) - 0.5);
    p.set(gx, gy, f[Math.max(0, Math.min(8, Math.round(v)))]);
  };

  // ------------------------------------------------ 1段目: 地面
  each(0, (x, y, c) => {
    if (theme === "world") return worldGround(x, y, c);
    if (theme !== "town") return floor(x, y, c);
    const paved = (n: string) => "aSuWO".includes(n) && n !== "\0";
    const uniform = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]].every(([i, j]) => paved(at(x + i, y + j)) === paved(c));
    for (let j = 0; j < T; j++) {
      for (let i = 0; i < T; i++) {
        const [gx, gy] = [x * T + i, y * T + j];
        const sx = gx + (uniform ? 0 : (smooth(gx / 6, gy / 6, 54) - 0.5) * 9);
        const sy = gy + (uniform ? 0 : (smooth(gx / 6, gy / 6, 55) - 0.5) * 9);
        const on = (dx: number, dy: number) => paved(at(Math.floor((sx + dx) / T), Math.floor((sy + dy) / T)));
        if (!on(0, 0)) grass(gx, gy);
        else if (!uniform && !(on(2, 0) && on(-2, 0) && on(0, 2) && on(0, -2))) p.set(gx, gy, fine(hash(gx, gy, 56) < 0.4 ? GRASS : ROAD)[7]);
        else cobble(gx, gy);
      }
    }
  });

  function floor(x: number, y: number, c: string) {
    const X = x * T;
    const Y = y * T;
    if (c === "x") {
      for (let j = 0; j < T; j++) for (let i = 0; i < T; i++) p.set(X + i, Y + j, demon ? [14, 8, 24] : [20, 22, 38]);
      return;
    }
    if (c === "l") {
      for (let j = 0; j < T; j++) for (let i = 0; i < T; i++) liquid(X + i, Y + j);
      const k = fine(DWALL);
      if (at(x, y - 1) !== "l") p.dot(X, Y, T, 5, k[7]), p.dot(X, Y, T, 1, k[3]), p.dot(X, Y + 5, T, 1, INK);
      if (at(x - 1, y) !== "l") p.dot(X, Y, 2, T, k[5]);
      if (at(x + 1, y) !== "l") p.dot(X + 30, Y, 2, T, k[7]);
      return;
    }
    const f = fine(demon ? DFLOOR : STONE);
    const light = (x + y) & 1;
    const base = demon ? (light ? 3 : 4.4) : light ? 1.6 : 3.6;
    for (let j = 0; j < T; j++) {
      for (let i = 0; i < T; i++) {
        const [gx, gy] = [X + i, Y + j];
        // 大理石のすじ。魔王の城では、ひび割れた石
        const m = smooth(gx / 13 + gy / 21 + x * 5, gy / 9 + y * 7, 60);
        const vein = Math.abs(m - 0.5);
        let v = base + (smooth(gx / 10, gy / 10, 61) - 0.5) * 1.2;
        if (vein < 0.02) v += demon ? 3 : 1.3;
        else if (vein < 0.05) v += demon ? 0.8 : 0.6;
        if (demon) v += (hash(gx, gy, 62) - 0.5) * 1.1;
        if (i === 0 || j === 0) v = base + 3.4;
        else if (i === 1 || j === 1) v = base - 1.8;
        else if (i === 31 || j === 31) v = base + 1.6;
        p.set(gx, gy, f[Math.max(0, Math.min(8, Math.round(v)))]);
      }
    }
    if ("cT".includes(c)) {
      const k = fine(demon ? shades("#7c2880") : shades("#c02c40"));
      const g = fine(GOLD);
      const L = !"cT".includes(at(x - 1, y));
      const R = !"cT".includes(at(x + 1, y));
      for (let j = 0; j < T; j++) {
        for (let i = 0; i < T; i++) {
          if ((L && i < 1) || (R && i > 30)) continue;
          // 織り目と、ひし形のもよう
          const a = Math.abs(((X + i) % 16) - 8) + Math.abs(((Y + j) % 16) - 8);
          const weave = ((i + j) & 1 ? 0.5 : 0) + (j % 2 ? 0.4 : 0);
          p.set(X + i, Y + j, a === 8 ? k[2] : a === 7 ? k[6] : a < 2 ? g[3] : a === 2 ? k[7] : k[Math.round(3.8 + weave)]);
        }
      }
      for (const [on, o, d] of [[L, 1, 1], [R, 30, -1]] as const) {
        if (!on) continue;
        for (let j = 0; j < T; j++) {
          p.set(X + o, Y + j, g[6]), p.set(X + o + d, Y + j, g[j % 4 < 2 ? 1 : 3]), p.set(X + o + 2 * d, Y + j, g[j % 4 < 2 ? 3 : 5]), p.set(X + o + 3 * d, Y + j, g[7]);
          p.set(X + o + 4 * d, Y + j, k[7]);
        }
      }
    }
  }

  // ------------------------------------------------ 2段目: 立っているもの(上から順に重ねる)
  each(3, (x, y, c) => {
    const X = x * T;
    const Y = y * T;
    if (theme === "world") {
      if (c === "f") tree(x, y, LEAF);
      else if (c === "t") pine(x, y);
      else if (c === "m") mountain(x, y, ROCK, true);
      else if (c === "k") mountain(x, y, DROCK, false);
      else if (c === "h") hill(x, y);
      else if (c === ",") for (let k = 0; k < 7; k++) tuft(X + 3 + ((k * 9) % 27) + hash(x, k, 63) * 3, Y + 8 + Math.floor(k / 2) * 7 + hash(y, k, 64) * 3, 5 + hash(k, x, 65) * 2);
      else if (c === "w") {
        // 毒の泡だまり。格子に見えないよう、場所・大きさ・数をマスごとに変える
        for (let k = 0; k < 2; k++) {
          if (hash(x, y, 70 + k) < 0.3) continue;
          const rx = 4.5 + Math.floor(hash(x, y, 72 + k) * 5);
          const ry = rx * 0.45;
          const cx = 8 + Math.floor(hash(x, y, 74 + k) * 17);
          const cy = 6 + k * 14 + Math.floor(hash(x, y, 76 + k) * 9);
          p.ball(X + cx, Y + cy + 1, rx + 1, ry + 1, [SWAMP[3], SWAMP[4], SWAMP[4], SWAMP[4], SWAMP[4]]);
          p.ball(X + cx, Y + cy, rx, ry, PURPLE);
          p.dot(X + cx - 4 + frame, Y + cy - 1, 3, 1, [240, 220, 255]);
          p.ball(X + cx + 2 - frame * 3, Y + cy + 1, 1.4, 1.2, ramp("#ffffff", "#e8d0f8", "#b890d8", "#8860a8", "#583878"));
        }
        if (hash(x, y, 66) < 0.5) for (let k = 0; k < 3; k++) {
          p.dot(X + 24 + k * 2, Y + 4 + k, 1, 9, SWAMP[1]);
          p.dot(X + 24 + k * 2, Y + 3 + k, 1, 3, WOOD[3]);
        }
      } else if (c === "s" && hash(x, y, 5) < 0.06) cactus(X, Y);
      else if (c === "b") bridge(x, y, X, Y);
    } else if (theme === "town") {
      if (c === "e") tree(x, y, LEAF);
      else if (c === "*") {
        const cols = ["#f05868", "#f8d040", "#f8f8ff", "#c878e8", "#f89048"];
        for (let k = 0; k < 9; k++) flower(X + 4 + ((k * 11) % 24) + Math.floor(hash(x, y, k) * 3), Y + 5 + Math.floor(k / 3) * 9 + Math.floor(hash(x, y, k + 9) * 3), hex(cols[Math.floor(hash(x, y, k + 20) * cols.length)]), true);
      } else if (c === "F") fence(X, Y);
      else if (c === "M") rampart(x, y, X, Y);
      else if (c === "S") sign(X, Y);
      else if (c === "W") well(X, Y);
      else if (c === "u" && at(x - 1, y) !== "u" && at(x, y - 1) !== "u") fountain(X, Y);
      if (c !== "\0" && "^|iO".includes(c)) house(x, y, c);
    } else inside(x, y, c, X, Y);
  });

  function cactus(X: number, Y: number) {
    const g = shades("#4c9c50");
    p.dim(X + 18, Y + 29, 9, 3, 0.75);
    p.limb(X + 16, Y + 28, X + 16, Y + 5, 4, 3.6, g);
    p.limb(X + 14, Y + 20, X + 7, Y + 18, 2.4, 2.4, g), p.limb(X + 7, Y + 18, X + 7, Y + 11, 2.4, 2, g);
    p.limb(X + 18, Y + 16, X + 25, Y + 14, 2.4, 2.4, g), p.limb(X + 25, Y + 14, X + 25, Y + 8, 2.4, 2, g);
    for (let k = 0; k < 7; k++) for (const dx of [-2, 0, 2]) p.set(X + 16 + dx, Y + 5 + k * 3.4 + (dx ? 1 : 0), dx ? [240, 248, 200] : g[4]);
    flower(X + 16, Y + 1, hex("#f86890"), true);
  }

  function bridge(x: number, y: number, X: number, Y: number) {
    const horiz = "rb".includes(at(x - 1, y)) || "rb".includes(at(x + 1, y));
    const f = fine(WOOD);
    for (let j = 0; j < T; j++) {
      for (let i = 0; i < T; i++) {
        const [along, across] = horiz ? [i, j] : [j, i];
        if (across < 2 || across > 29) continue;
        const plank = Math.floor(along / 6.4);
        const e = along - plank * 6.4;
        const id = hash((horiz ? x : y) * 5 + plank, 9, 67);
        let v = 2.4 + id * 2.2 + (smooth(across / 9, plank * 3 + (horiz ? x : y) * 15 + e / 1.7, 68) - 0.5) * 3;
        if (e < 1) v -= 1.6;
        if (e >= 5.2) v = 8;
        if ((across === 6 || across === 25) && e >= 2.4 && e < 3.6) v = 7.6;
        p.set(X + i, Y + j, f[Math.max(0, Math.min(8, Math.round(v)))]);
      }
    }
    for (const o of [0, 28]) {
      if (horiz) p.dot(X, Y + o, T, 4, f[5]), p.dot(X, Y + o, T, 1, f[1]), p.dot(X, Y + o + 3, T, 1, f[8]);
      else p.dot(X + o, Y, 4, T, f[5]), p.dot(X + o, Y, 1, T, f[1]), p.dot(X + o + 3, Y, 1, T, f[8]);
      const [a, b] = horiz ? [X + 13, Y + o - 3] : [X + o - 1, Y + 11];
      p.dot(a, b, 6, 9, f[4]), p.dot(a, b, 6, 2, f[1]), p.dot(a, b + 2, 1, 7, f[2]), p.dot(a + 5, b, 1, 9, f[7]), p.dot(a, b + 8, 6, 1, f[8]);
    }
  }

  function fence(X: number, Y: number) {
    const f = fine(WOOD);
    p.dim(X + 16, Y + 30, 16, 2.5, 0.75);
    for (const [yy, hh] of [[11, 4], [21, 4]]) {
      for (let i = 0; i < T; i++) for (let j = 0; j < hh; j++) p.set(X + i, Y + yy + j, f[j === 0 ? 1 : j === hh - 1 ? 7 : Math.round(3 + smooth((X + i) / 6, j * 3 + yy, 69) * 2)]);
    }
    for (const k of [4, 20]) {
      for (let j = 0; j < 25; j++) for (let i = 0; i < 7; i++) {
        if (j < 3 && Math.abs(i - 3) > j) continue;
        p.set(X + k + i, Y + 5 + j, f[i === 0 ? 1 : i === 6 ? 7 : Math.round(2.6 + smooth(i * 2 + k, j / 5 + X, 70) * 2.4)]);
      }
      for (const yy of [12, 22]) p.set(X + k + 3, Y + yy, f[8]), p.set(X + k + 3, Y + yy + 1, f[0]);
      tuft(X + k + 1, Y + 31, 4), tuft(X + k + 6, Y + 31, 3);
    }
  }

  /** 町をかこむ石の壁 */
  function rampart(x: number, y: number, X: number, Y: number) {
    const front = at(x, y + 1) !== "M";
    if (front) {
      masonry(X, Y, STONE, 0, T);
      if (x % 2) p.dot(X + 3, Y - 6, 26, 9, STONE[1]), p.dot(X + 3, Y - 6, 26, 2, STONE[0]), p.dot(X + 27, Y - 6, 2, 9, STONE[3]), p.dot(X + 3, Y + 2, 26, 1, STONE[4]);
      p.dot(X, Y + 3, T, 1, STONE[4]), p.dot(X, Y + 4, T, 1, STONE[0]);
      // つた
      if (hash(x, y, 71) < 0.3) for (let k = 0; k < 26; k++) {
        const gx = X + 8 + Math.sin(k / 3 + x) * 4 + hash(x, k, 72) * 8;
        p.set(gx, Y + 5 + k, LEAF[hash(k, x, 73) < 0.5 ? 1 : 3]), p.set(gx + 1, Y + 5 + k, LEAF[2]);
      }
    } else {
      const f = fine(STONE);
      for (let j = 0; j < T; j++) for (let i = 0; i < T; i++) {
        const [a, b] = [i % 16, j % 16];
        p.set(X + i, Y + j, a === 15 || b === 15 ? f[7] : a === 0 || b === 0 ? f[1] : f[Math.round(2.6 + smooth((X + i) / 5, (Y + j) / 5, 74) * 2)]);
      }
    }
  }

  function well(X: number, Y: number) {
    p.dim(X + 17, Y + 28, 16, 5, 0.7);
    p.ball(X + 16, Y + 22, 14.5, 9, STONE);
    for (let k = 0; k < 9; k++) {
      const a = 0.25 + k * 0.33;
      p.limb(X + 16 + Math.cos(a) * 14, Y + 22 + Math.sin(a) * 5, X + 16 + Math.cos(a) * 13.4, Y + 22 + Math.sin(a) * 9, 0.5, 0.5, [STONE[4], STONE[4], STONE[4], STONE[4], STONE[4]]);
    }
    p.ball(X + 16, Y + 18, 11.5, 5, [STONE[3], STONE[4], STONE[4], STONE[4], STONE[4]]);
    p.ball(X + 16, Y + 19.5, 9.5, 3.4, WATER);
    const f = fine(WOOD);
    for (const o of [2, 27]) p.dot(X + o, Y - 1, 3, 21, f[4]), p.dot(X + o, Y - 1, 1, 21, f[1]), p.dot(X + o + 2, Y - 1, 1, 21, f[7]);
    p.limb(X + 4, Y + 4, X + 28, Y + 4, 1.4, 1.4, WOOD);
    p.dot(X + 16, Y + 4, 1, 9, f[1]);
    p.poly([[X + 12, Y + 11], [X + 21, Y + 11], [X + 20, Y + 18], [X + 13, Y + 18]], WOOD, 0.6), p.dot(X + 12, Y + 13, 9, 1, STONE[3]);
    shingle(X - 1, Y - 13, 34, 13, shades("#c05038"), true);
  }

  function fountain(X: number, Y: number) {
    p.dim(X + 50, Y + 60, 48, 36, 0.7);
    p.ball(X + 48, Y + 56, 46, 39, STONE);
    for (let k = 0; k < 40; k++) {
      const a = (k / 40) * 6.283;
      p.limb(X + 48 + Math.cos(a) * 41, Y + 54 + Math.sin(a) * 34, X + 48 + Math.cos(a) * 45.5, Y + 56 + Math.sin(a) * 38.5, 0.5, 0.5, [STONE[3], STONE[3], STONE[3], STONE[4], STONE[4]]);
    }
    p.ball(X + 48, Y + 53, 40, 33, [STONE[3], STONE[3], STONE[4], STONE[4], STONE[4]]);
    for (let j = -31; j <= 31; j++) for (let i = -38; i <= 38; i++) if ((i / 38) ** 2 + (j / 31) ** 2 < 1) {
      const d = Math.hypot(i, j * 1.25);
      const ring = Math.sin(d * 0.75 - frame * 2.4);
      if (ring > 0.86 && hash(X + i, Y + j, 75) < 0.75) p.set(X + 48 + i, Y + 55 + j, WATER[0]);
      else liquid(X + 48 + i, Y + 55 + j);
    }
    p.ball(X + 48, Y + 57, 12, 6, STONE);
    for (let j = 0; j < 38; j++) for (let i = -5; i <= 5; i++) {
      const ww = 4 + Math.abs(j - 19) * 0.09;
      if (Math.abs(i) <= ww) p.tone(X + 48 + i, Y + 18 + j, STONE, 0.74 - i * 0.07 - ((i + 5) % 3 === 0 ? 0.18 : 0));
    }
    p.ball(X + 48, Y + 25, 20, 9, STONE);
    p.ball(X + 48, Y + 22, 18, 6.5, [STONE[2], STONE[3], STONE[4], STONE[4], STONE[4]]);
    p.ball(X + 48, Y + 23, 16, 5, WATER);
    p.ball(X + 48, Y + 15, 4, 5, STONE), p.ball(X + 48, Y + 9, 3, 3, GOLD);
    for (let k = 0; k < 44; k++) {
      const t = (k + frame * 0.5) / 44;
      for (const s of [-1, 1]) for (const [far, up] of [[27, 12], [17, 16]]) {
        const [gx, gy] = [X + 48 + s * t * far, Y + 8 - Math.sin(t * 2.3 + 0.3) * up + t * t * 54];
        p.set(gx, gy, k % 3 ? [222, 246, 255] : [150, 208, 248]), p.set(gx + s, gy + 1, [176, 224, 252]);
      }
    }
  }

  /** 立て札 */
  function sign(X: number, Y: number) {
    const f = fine(WOOD);
    p.dim(X + 17, Y + 30, 8, 2.5, 0.72);
    p.dot(X + 14, Y + 16, 5, 15, f[5]), p.dot(X + 14, Y + 16, 1, 15, f[2]), p.dot(X + 18, Y + 16, 1, 15, f[8]);
    for (let j = 0; j < 17; j++) for (let i = 0; i < 28; i++) {
      if ((i === 0 || i === 27) && (j === 0 || j === 16)) continue;
      const rim = i === 0 || j === 0 ? 1 : i === 27 || j === 16 ? 8 : j % 6 === 5 ? 7 : 0;
      p.set(X + 2 + i, Y + 3 + j, f[rim || Math.round(2.2 + smooth((X + i) / 8, Y + j, 76) * 2)]);
    }
    for (const [j, a, b] of [[6, 5, 23], [9, 5, 18], [12, 5, 22], [15, 5, 14]]) for (let i = a; i < b; i++) if (hash(i >> 1, j + X, 77) > 0.18) p.set(X + 2 + i, Y + j, f[8]);
    for (const [i, j] of [[4, 5], [27, 5], [4, 17], [27, 17]]) p.set(X + i, Y + j, STONE[1]), p.set(X + i, Y + j + 1, STONE[4]);
  }

  /** 積み石の壁。石ごとに色と傷を変える */
  function masonry(X: number, Y: number, r: Ramp, y0: number, y1: number) {
    const f = fine(r);
    for (let j = y0; j < y1; j++) {
      for (let i = 0; i < T; i++) {
        const [gx, gy] = [X + i, Y + j];
        const row = Math.floor(j / 8);
        const sx = gx + (row & 1) * 8;
        const [a, b] = [((sx % 16) + 16) % 16, j % 8];
        const id = hash(Math.floor(sx / 16), Math.floor(gy / 8), 78);
        let v = 3 + id * 1.8 + (smooth(gx / 3, gy / 3, 79) - 0.5) * 1.8;
        if (b === 7 || a === 15) v = 8;
        else if (b === 0) v = 1.2;
        else if (a === 0) v -= 1.2;
        else if (b === 6 || a === 14) v += 1.4;
        else if (id > 0.8 && Math.abs(a - 6 - b) < 1) v += 2;
        p.set(gx, gy, f[Math.max(0, Math.min(8, Math.round(v)))]);
      }
    }
  }

  /** かわらの屋根。1枚ずつ丸みを付ける */
  function shingle(X: number, Y: number, ww: number, hh: number, r: Ramp, gable = false) {
    const f = fine(r);
    for (let j = 0; j < hh; j++) {
      const cut = gable ? Math.round(((hh - 1 - j) / hh) * ww * 0.42) : 0;
      for (let i = cut; i < ww - cut; i++) {
        const [gx, gy] = [X + i, Y + j];
        const row = Math.floor(j / 6);
        const a = (((gx + (row & 1) * 4) % 8) + 8) % 8;
        const b = j % 6;
        const id = hash(Math.floor((gx + (row & 1) * 4) / 8), Math.floor(Y / 6) + row, 80);
        let v = 2.8 + id * 1.9 + b * 0.35 + (a > 4 ? 0.6 : 0) + (hash(gx, gy, 81) - 0.5) * 0.7;
        if (b === 0) v += 2.4; // 上の段の影
        if (b === 5) v = a === 0 || a === 7 ? 8 : 6.5;
        else if (b === 4 && (a === 0 || a === 7)) v = 8;
        else if (a === 0) v = 7;
        else if (a === 2 && b > 0 && b < 4) v -= 1.8;
        p.set(gx, gy, f[Math.max(0, Math.min(8, Math.round(v)))]);
      }
    }
  }

  function house(x: number, y: number, c: string) {
    const X = x * T;
    const Y = y * T;
    const part = (n: string) => n !== "\0" && "^|iO".includes(n);
    // 家ごとに屋根の色を変える: 左上の屋根の位置で決める
    let ox = x;
    let oy = y;
    while (part(at(ox - 1, oy))) ox--;
    while (at(ox, oy - 1) === "^" || (at(ox, oy) !== "^" && part(at(ox, oy - 1)))) oy--;
    const id = hash(ox, oy, 2);
    const roof = shades(["#c04838", "#3868b8", "#3c8c58", "#8c50a8", "#c88828"][Math.floor(id * 5)]);
    const rf = fine(roof);
    const wd = fine(WOOD);
    if (c === "^") {
      shingle(X, Y, T, T, roof);
      const top = at(x, y - 1) !== "^";
      if (top) {
        for (let i = 0; i < T; i++) {
          const a = (X + i) % 8;
          p.dot(X + i, Y - 3, 1, 7, rf[a === 0 ? 7 : a < 3 ? 0 : a < 6 ? 2 : 4]);
          p.set(X + i, Y - 3, rf[a === 0 ? 8 : 1]), p.set(X + i, Y + 3, rf[7]), p.set(X + i, Y + 4, rf[8]);
        }
        if (x === ox + 1) {
          // えんとつ
          masonrySmall(X + 12, Y - 13, 12, 17);
          for (let k = 0; k < 3; k++) p.ball(X + 19 + k * 4 + frame * 2, Y - 18 - k * 5 - frame, 2.6 + k * 0.9, 2 + k * 0.8, ramp("#ffffff", "#f8f8ff", "#e8ecf8", "#d0d8ec", "#b8c4dc"));
        }
      }
      if (at(x - 1, y) !== "^") p.dot(X, Y, 4, T, rf[2]), p.dot(X, Y, 1, T, rf[0]), p.dot(X + 3, Y, 1, T, rf[7]), p.dot(X + 4, Y, 1, T, rf[8]);
      if (at(x + 1, y) !== "^") p.dot(X + 28, Y, 4, T, rf[5]), p.dot(X + 28, Y, 1, T, rf[1]), p.dot(X + 31, Y, 1, T, rf[7]), p.dot(X + 27, Y, 1, T, rf[8]);
      if (at(x, y + 1) !== "^") p.dot(X, Y + 28, T, 1, rf[8]), p.dot(X, Y + 29, T, 2, rf[4]), p.dot(X, Y + 31, T, 1, rf[7]);
      return;
    }
    // しっくいの壁・柱・石の土台
    const pf = fine(PLASTER);
    for (let j = 0; j < T; j++) for (let i = 0; i < T; i++) {
      const n = smooth((X + i) / 7, (Y + j) / 5, 82);
      p.set(X + i, Y + j, pf[j < 3 ? 8 : j < 6 ? 6 : Math.round(2.4 + n * 1.8 + (hash(X + i, Y + j, 83) < 0.03 ? 2 : 0))]);
    }
    masonrySmall(X, Y + 25, T, 7);
    const beam = (bx: number, by: number, bw: number, bh: number) => {
      for (let j = 0; j < bh; j++) for (let i = 0; i < bw; i++) {
        const [a, b, n] = bh > bw ? [i, j, bw] : [j, i, bh];
        p.set(bx + i, by + j, wd[a === 0 ? 3 : a === n - 1 ? 8 : Math.round(5 + smooth(a * 2 + bx, b / 5 + by, 84) * 2)]);
      }
    };
    beam(X, Y + 3, T, 3);
    if (!"|iO".includes(at(x - 1, y))) beam(X, Y, 5, T);
    if (!"|iO".includes(at(x + 1, y))) beam(X + 27, Y, 5, T);
    if (c === "|") {
      p.limb(X + 5, Y + 24, X + 26, Y + 7, 1.1, 1.1, [WOOD[2], WOOD[3], WOOD[3], WOOD[3], WOOD[4]]);
    } else if (c === "i") {
      const sh = fine(roof);
      p.dot(X + 8, Y + 7, 16, 15, wd[8]);
      for (let j = 0; j < 13; j++) for (let i = 0; i < 14; i++) p.set(X + 9 + i, Y + 8 + j, i + j < 9 && i + j > 5 ? [232, 250, 255] : j < 4 ? [88, 152, 208] : [132, 200, 236]);
      // カーテンと桟
      for (let j = 0; j < 9; j++) for (let i = 0; i < 4 - j * 0.35; i++) p.set(X + 9 + i, Y + 8 + j, [255, 250, 236]), p.set(X + 22 - i, Y + 8 + j, [236, 226, 208]);
      p.dot(X + 15, Y + 8, 2, 13, wd[5]), p.dot(X + 9, Y + 14, 14, 1, wd[5]);
      p.dot(X + 8, Y + 7, 16, 1, wd[3]);
      // よろい戸
      for (const o of [3, 25]) for (let j = 0; j < 15; j++) p.dot(X + o, Y + 7 + j, 4, 1, sh[j % 3 === 0 ? 1 : j % 3 === 1 ? 4 : 7]);
      // 花の箱
      p.dot(X + 6, Y + 23, 20, 4, wd[4]), p.dot(X + 6, Y + 23, 20, 1, wd[1]), p.dot(X + 6, Y + 26, 20, 1, wd[8]);
      for (let k = 0; k < 20; k++) p.set(X + 6 + k, Y + 22 - (k % 2), LEAF[1 + (k % 3)]);
      for (let k = 0; k < 6; k++) flower(X + 8 + k * 3, Y + 20 + (k % 2), hex(k % 2 ? "#f06070" : "#ffe070"), false);
    } else if (c === "O") {
      p.dot(X + 4, Y + 3, 24, 29, wd[8]);
      p.dot(X + 4, Y + 3, 2, 29, STONE[2]), p.dot(X + 26, Y + 3, 2, 29, STONE[3]), p.dot(X + 4, Y + 3, 24, 2, STONE[1]);
      for (let j = 0; j < 26; j++) for (let i = 0; i < 18; i++) {
        const a = i % 6;
        p.set(X + 7 + i, Y + 6 + j, wd[a === 5 ? 8 : a === 0 ? 1 : Math.round(2.6 + smooth(i + x, j / 6, 85) * 2.4)]);
      }
      for (const j of [9, 25]) p.dot(X + 7, Y + j, 13, 2, STONE[4]), p.dot(X + 7, Y + j, 13, 1, STONE[3]);
      p.dot(X + 12, Y + 12, 8, 7, wd[7]), p.dot(X + 13, Y + 13, 6, 5, [255, 214, 120]), p.dot(X + 15, Y + 13, 1, 5, wd[7]), p.dot(X + 13, Y + 15, 6, 1, wd[7]);
      p.ball(X + 22, Y + 21, 1.7, 1.7, GOLD);
      p.dot(X + 3, Y + 30, 26, 2, STONE[1]), p.dot(X + 3, Y + 31, 26, 1, STONE[3]);
    }
  }

  function masonrySmall(X: number, Y: number, ww: number, hh: number) {
    const f = fine(STONE);
    for (let j = 0; j < hh; j++) for (let i = 0; i < ww; i++) {
      const row = Math.floor(j / 4);
      const sx = X + i + (row & 1) * 4;
      const [a, b] = [sx % 8, j % 4];
      const id = hash(Math.floor(sx / 8), Y + row, 86);
      p.set(X + i, Y + j, f[b === 3 || a === 7 ? 8 : b === 0 ? 2 : Math.round(3.4 + id * 2.4)]);
    }
  }

  function inside(x: number, y: number, c: string, X: number, Y: number) {
    const r = demon ? DWALL : WALL;
    const f = fine(r);
    if (c === "\0") return;
    if ("#oBq".includes(c)) {
      const solid = (n: string) => "#oBqx\0".includes(n);
      if (solid(at(x, y + 1))) {
        // 上から見た壁
        for (let j = 0; j < T; j++) for (let i = 0; i < T; i++) {
          const [a, b] = [(X + i) % 32, (Y + j) % 16];
          p.set(X + i, Y + j, f[(b === 15 || (a + (Math.floor((Y + j) / 16) & 1) * 16) % 32 === 31) ? 7 : Math.round(5.1 + smooth((X + i) / 3, (Y + j) / 3, 87) * 0.9)]);
        }
        if (!solid(at(x - 1, y))) p.dot(X, Y, 4, T, f[2]), p.dot(X, Y, 1, T, f[0]), p.dot(X + 4, Y, 1, T, f[8]);
        if (!solid(at(x + 1, y))) p.dot(X + 28, Y, 4, T, f[6]), p.dot(X + 31, Y, 1, T, f[8]), p.dot(X + 27, Y, 1, T, f[8]);
        if (!solid(at(x, y - 1))) p.dot(X, Y, T, 4, f[2]), p.dot(X, Y, T, 1, f[0]), p.dot(X, Y + 4, T, 1, f[8]);
        return;
      }
      masonry(X, Y, r, 0, T);
      p.dot(X, Y, T, 1, f[0]), p.dot(X, Y + 1, T, 2, f[1]), p.dot(X, Y + 3, T, 1, f[5]), p.dot(X, Y + 4, T, 1, f[8]);
      p.dot(X, Y + 26, T, 6, f[6]), p.dot(X, Y + 26, T, 1, f[2]), p.dot(X, Y + 30, T, 2, f[8]);
      if (c === "o") torch(X, Y);
      else if (c === "q") banner(X, Y);
      else if (c === "B") books(x, y, X, Y);
    } else if (c === "p") {
      p.dim(X + 18, Y + 28, 15, 5, 0.65);
      p.dot(X + 3, Y + 22, 26, 7, f[4]), p.dot(X + 3, Y + 22, 26, 2, f[1]), p.dot(X + 3, Y + 28, 26, 1, f[8]), p.dot(X + 26, Y + 22, 3, 7, f[7]);
      for (let j = 0; j < 30; j++) for (let i = 0; i < 20; i++) {
        // 縦みぞ
        const u = (i - 9.5) / 10;
        p.tone(X + 6 + i, Y - 7 + j, r, 0.72 - u * 0.42 - (i % 4 === 3 ? 0.2 : i % 4 === 0 ? -0.08 : 0) + (smooth((X + i) / 3, (Y + j) / 5, 88) - 0.5) * 0.1);
      }
      p.dot(X + 2, Y - 13, 28, 6, f[3]), p.dot(X + 2, Y - 13, 28, 1, f[0]), p.dot(X + 2, Y - 8, 28, 1, f[8]), p.dot(X + 27, Y - 13, 3, 6, f[6]);
      for (const o of [5, 26]) p.ball(X + o, Y - 6, 3.6, 3, r);
      if (demon) p.dot(X + 14, Y - 11, 4, 2, hex("#ff7048"));
    } else if (c === "T") throne(X, Y);
    else if (c === "P") pot(x, X, Y);
    else if (c === ">" || c === "<") {
      p.dot(X, Y, T, T, f[8]);
      for (let k = 0; k < 6; k++) {
        const inset = c === ">" ? k * 2 : (5 - k) * 1;
        const v = c === ">" ? k + 1 : 5 - k * 0.8;
        p.dot(X + 1 + inset, Y + 1 + k * 5, 30 - inset * 2, 5, f[Math.min(8, Math.round(v))]);
        p.dot(X + 1 + inset, Y + 1 + k * 5, 30 - inset * 2, 1, f[Math.max(0, Math.round(v) - 2)]);
        p.dot(X + 1 + inset, Y + 5 + k * 5, 30 - inset * 2, 1, f[Math.min(8, Math.round(v) + 3)]);
      }
    } else if (c === "S") sign(X, Y);
    else if (c === "E") {
      for (let j = 0; j < T; j++) for (let i = 0; i < T; i++) p.tone(X + i, Y + j, demon ? FLAME : ramp("#ffffff", "#fff8d8", "#ffeeb0", "#e8cc80", "#b89850"), 0.98 - Math.abs(i - 15.5) * 0.018 - (T - j) * 0.008);
      for (const o of [0, 28]) p.dot(X + o, Y, 4, T, f[4]), p.dot(X + o, Y, 1, T, f[1]), p.dot(X + o + 3, Y, 1, T, f[8]);
    }
  }

  function torch(X: number, Y: number) {
    const r = demon ? FLAME : LAVA;
    // まわりの壁を照らす
    const lit = fine(demon ? DWALL : WALL);
    for (let j = 4; j < 25; j++) for (let i = 2; i < 30; i++) {
      const d = Math.hypot(i - 16, j - 11);
      if (d < 13 - frame && (i + j) % (d < 8 ? 2 : 4) === 0) p.set(X + i, Y + j, d < 8 ? r[1] : lit[1]);
    }
    p.dot(X + 14, Y + 15, 4, 10, WOOD[3]), p.dot(X + 14, Y + 15, 1, 10, WOOD[1]), p.dot(X + 17, Y + 15, 1, 10, WOOD[4]);
    p.dot(X + 11, Y + 14, 10, 3, STONE[4]), p.dot(X + 11, Y + 14, 10, 1, GOLD[1]);
    p.dot(X + 12, Y + 21, 8, 2, STONE[4]);
    const s = frame ? 1 : -1;
    p.poly([[X + 10, Y + 13], [X + 11, Y + 7], [X + 14 + s, Y + 3], [X + 16 + s * 2, Y - 3], [X + 18 + s, Y + 4], [X + 21, Y + 7], [X + 22, Y + 13], [X + 16, Y + 16]], r, 0.42, -0.1);
    p.poly([[X + 12, Y + 13], [X + 14 + s, Y + 7], [X + 16 + s, Y + 2], [X + 19, Y + 8], [X + 20, Y + 13], [X + 16, Y + 15]], r, 0.74, 0);
    p.ball(X + 16, Y + 12, 2.4, 3.4, [r[0], r[0], r[0], r[0], r[1]]);
    p.set(X + 9 - s * 2, Y + 1 + frame * 2, r[1]), p.set(X + 22 + s, Y - 1 - frame * 2, r[1]);
  }

  function banner(X: number, Y: number) {
    const k = demon ? shades("#8c2030") : shades("#2850b0");
    const b = fine(k);
    const g = fine(GOLD);
    for (let j = 0; j < 25; j++) for (let i = 0; i < 20; i++) {
      if (j > 19 && Math.abs(i - 9.5) < (j - 19) * 1.9) continue; // 下を二またに切る
      const fold = Math.sin(i * 0.75 + 0.6) * 1.2;
      const rim = i < 2 || i > 17;
      p.set(X + 6 + i, Y + 3 + j, rim ? g[Math.round(3 + fold)] : b[Math.max(0, Math.min(8, Math.round(4 + fold + j * 0.05)))]);
    }
    p.dot(X + 3, Y + 1, 26, 3, g[4]), p.dot(X + 3, Y + 1, 26, 1, g[1]), p.dot(X + 3, Y + 3, 26, 1, g[7]);
    p.ball(X + 3, Y + 2.5, 2.2, 2.2, GOLD), p.ball(X + 29, Y + 2.5, 2.2, 2.2, GOLD);
    if (demon) {
      p.ball(X + 16, Y + 12, 4.6, 4.2, BONE), p.dot(X + 14, Y + 14, 5, 4, BONE[2]);
      p.dot(X + 13, Y + 11, 2, 3, INK), p.dot(X + 17, Y + 11, 2, 3, INK), p.dot(X + 15, Y + 16, 1, 2, INK), p.dot(X + 17, Y + 16, 1, 2, INK);
    } else {
      p.poly([[X + 11, Y + 8], [X + 21, Y + 8], [X + 21, Y + 14], [X + 16, Y + 20], [X + 11, Y + 14]], GOLD, 0.8);
      p.poly([[X + 13, Y + 10], [X + 19, Y + 10], [X + 19, Y + 13.5], [X + 16, Y + 17], [X + 13, Y + 13.5]], shades("#f0f4ff"), 0.8);
      p.dot(X + 15, Y + 10, 2, 6, b[4]), p.dot(X + 13, Y + 12, 6, 1, b[4]);
    }
  }

  function books(x: number, y: number, X: number, Y: number) {
    const f = fine(WOOD);
    p.dot(X, Y, T, T, f[8]);
    const cols = ["#c04040", "#4060b0", "#409050", "#d0a030", "#8050a0", "#308888", "#b06838"].map((c) => fine(shades(c)));
    for (const j of [2, 12, 22]) {
      let i = 2;
      while (i < 30) {
        const n = hash(x * 40 + i, y, j);
        const bw = Math.min(30 - i, 2 + Math.floor(n * 3));
        const bh = 6 + Math.floor(hash(i, x, j) * 3);
        const b = cols[Math.floor(hash(x + i, y + j, 89) * cols.length)];
        if (n > 0.93) { i += 3; continue; } // 本のすき間
        p.dot(X + i, Y + j + 8 - bh, bw, bh, b[4]), p.dot(X + i, Y + j + 8 - bh, 1, bh, b[1]), p.dot(X + i + bw - 1, Y + j + 8 - bh, 1, bh, b[7]);
        if (bw > 2) p.set(X + i + 1, Y + j + 10 - bh, GOLD[1]), p.set(X + i + 1, Y + j + 6, GOLD[1]);
        i += bw;
      }
      p.dot(X, Y + j + 8, T, 2, f[3]), p.dot(X, Y + j + 8, T, 1, f[1]);
    }
    p.dot(X, Y, T, 2, f[2]), p.dot(X, Y, 2, T, f[2]), p.dot(X + 30, Y, 2, T, f[6]);
  }

  function throne(X: number, Y: number) {
    const cloth = demon ? shades("#602080") : shades("#c02c40");
    p.dim(X + 17, Y + 28, 16, 4, 0.6);
    p.poly([[X + 3, Y - 10], [X + 8, Y - 17], [X + 16, Y - 21], [X + 24, Y - 17], [X + 29, Y - 10], [X + 29, Y + 14], [X + 3, Y + 14]], GOLD, 0.68);
    p.poly([[X + 7, Y - 9], [X + 11, Y - 14], [X + 16, Y - 16], [X + 21, Y - 14], [X + 25, Y - 9], [X + 25, Y + 12], [X + 7, Y + 12]], cloth, 0.66);
    for (const [i, j] of [[11, -7], [16, -9], [21, -7], [11, 0], [16, -2], [21, 0], [16, 5]]) p.ball(X + i, Y + j, 1.2, 1.2, GOLD), p.set(X + i + 1, Y + j + 2, cloth[4]);
    p.ball(X + 16, Y - 21, 3.4, 3.4, demon ? FLAME : shades("#e03050"));
    p.poly([[X + 4, Y + 11], [X + 28, Y + 11], [X + 30, Y + 19], [X + 2, Y + 19]], cloth, 0.86);
    p.poly([[X + 2, Y + 19], [X + 30, Y + 19], [X + 30, Y + 26], [X + 2, Y + 26]], GOLD, 0.55);
    for (const o of [1, 26]) p.poly([[X + o, Y + 4], [X + o + 5, Y + 4], [X + o + 5, Y + 27], [X + o, Y + 27]], GOLD, 0.78), p.ball(X + o + 2.5, Y + 4, 3.4, 3, GOLD);
  }

  function pot(x: number, X: number, Y: number) {
    const clay = shades(demon ? "#7a4a48" : "#c06840");
    p.dim(X + 18, Y + 29, 11, 3.5, 0.68);
    if (demon) {
      p.poly([[X + 8, Y + 17], [X + 24, Y + 17], [X + 26, Y + 30], [X + 6, Y + 30]], DWALL, 0.7);
      p.dot(X + 6, Y + 16, 20, 2, DWALL[0]);
      p.grain = 0.1;
      p.ball(X + 16, Y + 8, 8, 8, BONE), p.poly([[X + 11, Y + 13], [X + 21, Y + 13], [X + 20, Y + 18], [X + 12, Y + 18]], BONE, 0.6);
      p.grain = 0;
      p.ball(X + 12.8, Y + 9, 2.3, 2.6, [INK, INK, INK, INK, INK]), p.ball(X + 19.6, Y + 9, 2.3, 2.6, [INK, INK, INK, INK, INK]);
      p.set(X + 12, Y + 9, hex(frame ? "#ff8050" : "#ff5038")), p.set(X + 19, Y + 9, hex(frame ? "#ff8050" : "#ff5038"));
      p.dot(X + 16, Y + 12, 1, 2, INK);
      for (const o of [13, 15, 17, 19]) p.dot(X + o, Y + 15, 1, 3, INK);
      return;
    }
    p.poly([[X + 8, Y + 19], [X + 24, Y + 19], [X + 22, Y + 30], [X + 10, Y + 30]], clay, 0.66);
    p.dot(X + 7, Y + 17, 18, 3, clay[1]), p.dot(X + 7, Y + 17, 18, 1, clay[0]), p.dot(X + 7, Y + 20, 18, 1, clay[4]);
    p.dot(X + 9, Y + 24, 14, 1, clay[0]);
    foliage(X + 16, Y + 8, 10.5, 9.5, LEAF, x * 17 + 3);
    for (let k = 0; k < 4; k++) flower(X + 10 + k * 4, Y + 4 + ((k * 5) % 9), hex("#ffb0c8"), false);
  }

  return p.canvas();
}

/** メニューの地図用に、1マス8ドットの略図を描く */
export function paintMini(map: TileMap): HTMLCanvasElement {
  const S = 8;
  const { w, h, tiles, theme } = map;
  const p = new Px(w * S, h * S);
  const demon = theme === "demon";
  const fill = (X: number, Y: number, r: Ramp, l = 4) => {
    const f = fine(r);
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) p.set(X + i, Y + j, f[Math.max(0, Math.min(8, Math.round(l + (hash(X + i, Y + j) - 0.5) * 1.6)))]);
  };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const c = tiles[y][x];
    const [X, Y] = [x * S, y * S];
    if (theme === "world") {
      fill(X, Y, c === "~" ? WATER : c === "r" ? ROAD : c === "b" ? WOOD : c === "s" ? SAND : "nt".includes(c) ? SNOW : c === "w" ? SWAMP : "dk".includes(c) ? DARKG : GRASS);
      if (c === "w") p.ball(X + 4, Y + 4, 2.4, 1.4, PURPLE);
    } else if (theme === "town") {
      fill(X, Y, "aSuW".includes(c) ? ROAD : c === "M" ? STONE : GRASS);
      if (c === "F") p.dot(X, Y + 3, S, 2, WOOD[2]);
      if (c === "S") p.dot(X + 1, Y + 1, 6, 4, WOOD[1]);
      if ("uW".includes(c)) fill(X, Y, WATER, 3);
      if (c === "^") fill(X, Y, shades("#b84c3c"), 4 + (y % 2));
      if ("|iO".includes(c)) fill(X, Y, c === "O" ? WOOD : PLASTER);
    } else {
      const wall = "#oBq".includes(c);
      if (c === "x") p.dot(X, Y, S, S, demon ? [14, 8, 24] : [20, 22, 38]);
      else fill(X, Y, wall ? (demon ? DWALL : WALL) : c === "l" ? LAVA : "cT".includes(c) ? shades(demon ? "#7c2880" : "#c02c40") : demon ? DFLOOR : STONE, wall ? 5 : 3);
      if ("pPST><".includes(c)) p.dot(X + 2, Y + 1, 4, 6, "TS".includes(c) ? GOLD[2] : (demon ? DWALL : WALL)[1]);
    }
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const c = tiles[y][x];
    const [X, Y] = [x * S, y * S];
    if ((theme === "world" && c === "f") || (theme === "town" && c === "e")) p.ball(X + 4, Y + 3, 3.8, 3.8, LEAF);
    else if (theme === "world" && c === "t") p.poly([[X + 4, Y - 2], [X + 8, Y + 7], [X, Y + 7]], PINE, 0.6);
    else if (theme === "world" && (c === "m" || c === "k")) {
      p.poly([[X + 4, Y - 2], [X + 9, Y + 8], [X - 1, Y + 8]], c === "m" ? ROCK : DROCK, 0.72, 0.4);
      if (c === "m") p.poly([[X + 4, Y - 2], [X + 6, Y + 1.6], [X + 2, Y + 1.6]], SNOW, 1);
    } else if (theme === "world" && c === "h") p.ball(X + 4, Y + 6, 4, 3, GRASS);
  }
  return p.canvas();
}

/** フィールドに置く、町・城・魔王の城の絵 */
export function placeSprite(kind: "town" | "castle" | "demon"): HTMLCanvasElement {
  const big = kind !== "town";
  const p = new Px(big ? 104 : 72, big ? 112 : 76);
  const wall = (x: number, y: number, ww: number, hh: number, r: Ramp, tone = 0) => {
    const f = fine(r);
    for (let j = 0; j < hh; j++) for (let i = 0; i < ww; i++) {
      const row = Math.floor((y + j) / 4);
      const sx = x + i + (row & 1) * 4;
      const id = hash(Math.floor(sx / 8), row, 90);
      const joint = (y + j) % 4 === 3 || sx % 8 === 7;
      const v = 1.4 + tone + (i / ww) * 3.4 + id * 1.2 + (joint ? 1.8 : 0) + (i === 0 ? -1 : 0);
      p.set(x + i, y + j, f[Math.max(0, Math.min(8, Math.round(v)))]);
    }
  };
  if (kind === "town") {
    const home = (x: number, y: number, c: string, lit: boolean) => {
      const roof = fine(shades(c));
      const pf = fine(PLASTER);
      const wd = fine(WOOD);
      for (let j = 0; j < 14; j++) for (let i = 0; i < 24; i++) p.set(x + i, y + 15 + j, i === 0 || i === 23 || i === 12 ? wd[5] : j > 11 ? STONE[3] : j < 2 ? pf[7] : pf[Math.round(1.6 + i / 10 + hash(x + i, y + j) * 0.8)]);
      for (let j = 0; j < 17; j++) {
        const half = 2 + j * 0.82;
        for (let i = -half; i <= half; i++) {
          const row = Math.floor(j / 4);
          const a = Math.floor(i + 40 + (row & 1) * 2) % 4;
          p.set(x + 12 + i, y + j, roof[Math.max(0, Math.min(8, Math.round((j % 4 === 3 ? 6.6 : a === 0 ? 5.4 : 2.6) + (i / half) * 1.3)))]);
        }
      }
      p.dot(x + 9, y, 7, 2, roof[0]);
      p.dot(x + 9, y + 20, 6, 9, wd[7]), p.dot(x + 10, y + 21, 4, 8, wd[3]), p.set(x + 13, y + 25, GOLD[1]);
      for (const o of [3, 17]) p.dot(x + o, y + 19, 5, 5, wd[7]), p.dot(x + o + 1, y + 20, 3, 3, lit ? [255, 224, 128] : [140, 204, 236]);
    };
    p.dot(34, 0, 5, 7, STONE[3]), p.dot(34, 0, 5, 1, STONE[1]);
    home(23, 4, "#c04838", false);
    home(3, 19, "#3868b8", true);
    home(43, 19, "#3c8c58", false);
    home(23, 38, "#c88828", true);
    const leafy = (cx: number, cy: number, rr: number, seed: number) => {
      const rnd = seeded(seed);
      p.ball(cx, cy, rr, rr, LEAF);
      for (let k = 0; k < rr * 9; k++) {
        const [a, d] = [rnd() * 6.283, Math.sqrt(rnd()) * rr * 0.92];
        p.set(cx + Math.cos(a) * d, cy + Math.sin(a) * d, fine(LEAF)[Math.sin(a) < 0 ? Math.floor(rnd() * 3) : 5 + Math.floor(rnd() * 3)]);
      }
    };
    leafy(10, 58, 8, 5), leafy(61, 58, 8, 6), leafy(16, 64, 5, 7), leafy(55, 65, 5, 8);
  } else {
    const good = kind === "castle";
    const r = good ? WALL : DROCK;
    const f = fine(r);
    const roof = good ? shades("#3860c0") : shades("#8c2040");
    const glow = good ? hex("#2c3c68") : hex("#ff7848");
    const window = (x: number, y: number) => {
      p.dot(x - 2, y - 1, 5, 8, f[7]), p.dot(x - 1, y, 3, 6, glow), p.set(x, y - 1, glow);
      if (good) p.set(x - 1, y + 1, [150, 200, 240]);
      p.dot(x - 2, y + 7, 5, 1, f[0]);
    };
    const battlement = (x: number, y: number, ww: number) => {
      p.dot(x, y, ww, 3, f[2]), p.dot(x, y + 2, ww, 1, f[7]);
      for (let i = 0; i + 4 <= ww; i += 7) p.dot(x + i, y - 4, 4, 4, f[1]), p.dot(x + i, y - 4, 4, 1, f[0]), p.dot(x + i + 3, y - 4, 1, 4, f[6]);
    };
    const spire = (x: number, y: number, ww: number, hh: number, tall: number) => {
      wall(x, y, ww, hh, r);
      const cx = x + ww / 2;
      const rf = fine(roof);
      for (let j = 0; j < tall; j++) {
        const half = 0.8 + (j / tall) ** 1.12 * (ww / 2 + 3);
        for (let i = -half; i < half; i++) {
          const row = Math.floor(j / 4);
          const joint = j % 4 === 3 || Math.floor(i + 60 + (row & 1) * 2) % 5 === 0;
          p.set(cx + i, y - tall + 3 + j, rf[Math.max(0, Math.min(8, Math.round(3 + (i / half) * 2.6 + (joint ? 1.6 : 0))))]);
        }
      }
      p.dot(x - 2, y + 2, ww + 4, 2, f[1]), p.dot(x - 2, y + 4, ww + 4, 1, f[8]);
      p.dot(cx, y - tall - 3, 1, 7, f[7]);
      if (good) p.poly([[cx + 1, y - tall - 4], [cx + 9, y - tall - 2], [cx + 1, y - tall + 1]], shades("#e84850"), 0.8);
      else p.ball(cx + 0.5, y - tall - 3, 1.6, 1.6, LAVA);
      window(Math.round(cx), y + 11);
    };
    // 奥の棟から手前へ
    wall(28, 40, 48, 40, r, 0.4), battlement(28, 38, 48);
    spire(40, 32, 24, 46, 26);
    window(34, 52), window(69, 52);
    wall(12, 62, 80, 42, r), battlement(12, 60, 80);
    spire(4, 50, 20, 54, 24);
    spire(80, 50, 20, 54, 24);
    for (const x of [32, 71]) window(x, 72);
    // 門
    p.ball(52, 86, 12, 13, [f[3], f[4], f[5], f[6], f[7]] as Ramp);
    p.dot(40, 86, 24, 18, f[4]), p.dot(40, 86, 2, 18, f[2]);
    p.ball(52, 87, 9, 10, [WOOD[3], WOOD[3], WOOD[4], WOOD[4], WOOD[4]]);
    for (let j = 0; j < 18; j++) for (let i = 0; i < 18; i++) p.set(43 + i, 86 + j, i % 6 === 5 || i === 8 ? WOOD[4] : fine(WOOD)[4 + (i % 6 === 0 ? 0 : 1)]);
    for (const j of [90, 98]) p.dot(43, j, 18, 2, STONE[4]);
    p.set(50, 95, GOLD[1]), p.set(53, 95, GOLD[1]);
    if (good) {
      for (const x of [35, 66]) p.dot(x, 84, 5, 12, hex("#c83848")), p.dot(x, 84, 5, 1, GOLD[1]), p.dot(x + 2, 87, 1, 5, GOLD[1]), p.set(x + 2, 95, f[4]);
    } else {
      p.dot(43, 86, 18, 2, hex("#ff7848"));
      for (const x of [26, 78]) p.limb(x, 60, x + (x < 50 ? -5 : 5), 48, 2, 0.5, BONE);
      for (let k = 0; k < 9; k++) p.poly([[42 + k * 2.4, 88], [44 + k * 2.4, 88], [43 + k * 2.4, 91]], BONE, 0.9);
    }
  }
  p.outline();
  return p.canvas();
}

/** 戦闘の背景。色数をおさえた遠景・地面を描く */
export function battleBackdrop(kind: string, w: number, h: number): HTMLCanvasElement {
  const p = new Px(w, h);
  const u = w / 320; // 320 幅を基準にした大きさ
  const rnd = seeded(kind.charCodeAt(0) * 77 + 5);
  const set: Record<string, [string[], Ramp, Ramp]> = {
    ".": [["#3c78d8", "#6ca8f0", "#b0dcff"], shades("#4c9060"), GRASS],
    f: [["#2c5c88", "#4c8ca0", "#90c8b0"], shades("#2c6840"), LEAF],
    s: [["#e08838", "#f0b860", "#ffe8a8"], shades("#c89858"), SAND],
    w: [["#483868", "#786090", "#b0a0b8"], shades("#4c5848"), SWAMP],
    n: [["#6890c8", "#a0c0e8", "#e0f0ff"], shades("#98b4d8"), SNOW],
    m: [["#5870b0", "#90a8d8", "#d8d8e8"], shades("#a07c58"), ROCK],
    d: [["#1c1030", "#482050", "#903858"], shades("#3c3254"), DARKG],
    i: [["#100818", "#1c1030", "#2c1c48"], shades("#3c2c58"), DFLOOR],
  };
  const [sky, far, near] = set[kind] ?? set["."];
  const hz = Math.floor(h * 0.56);
  // 空: 7段のグラデーションを、細かいディザでつなぐ
  const a = sky.map(hex);
  const cols = Array.from({ length: 9 }, (_, i) => {
    const t = i / 4;
    const k = Math.min(1, Math.floor(t));
    return a[k].map((v, q) => Math.round(v + (a[k + 1][q] - v) * (t - k))) as RGB;
  });
  const B = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  for (let y = 0; y < hz; y++) {
    const t = (y / hz) * 8;
    for (let x = 0; x < w; x++) p.set(x, y, cols[Math.min(8, Math.floor(t + B[(y & 3) * 4 + (x & 3)] / 16))]);
  }
  if (kind === "i") {
    const f = fine(DWALL);
    for (let y = 0; y < hz; y++) for (let x = 0; x < w; x++) {
      const row = Math.floor(y / 14);
      const sx = x + (row & 1) * 16;
      const [i, j] = [sx % 32, y % 14];
      const id = hash(Math.floor(sx / 32), row, 91);
      p.set(x, y, j === 13 || i === 31 ? [16, 10, 28] : f[Math.min(8, Math.round((j === 0 || i === 0 ? 5 : 6.4) + id * 1.4 + (smooth(x / 4, y / 4, 92) - 0.5) * 1.6))]);
    }
    for (let x = 20 * u; x < w; x += 72 * u) {
      for (let y = 0; y < hz; y++) for (let i = 0; i < 16 * u; i++) p.tone(x + i, y, DWALL, 0.66 - (i / (16 * u)) * 0.5 - (i % 5 === 4 ? 0.14 : 0));
      p.dot(x - 3 * u, hz - 8 * u, 22 * u, 8 * u, DWALL[2]), p.dot(x - 3 * u, hz - 8 * u, 22 * u, u, DWALL[0]);
      p.dot(x - 3 * u, 0, 22 * u, 6 * u, DWALL[2]), p.dot(x - 3 * u, 6 * u, 22 * u, u, DWALL[4]);
      const [cx, cy] = [x + 44 * u, hz * 0.48];
      for (let j = -26 * u; j < 26 * u; j++) for (let i = -26 * u; i < 26 * u; i++) if (Math.hypot(i, j) < 24 * u - hash(i | 0, j | 0) * 9 * u && ((i | 0) + (j | 0)) % 3 === 0) p.set(cx + i, cy + j, [112, 72, 168]);
      p.dot(cx - 1.5 * u, cy + 6 * u, 3 * u, 14 * u, WOOD[3]), p.dot(cx - 4 * u, cy + 5 * u, 8 * u, 2 * u, GOLD[3]);
      p.poly([[cx - 5 * u, cy + 5 * u], [cx - 4 * u, cy - 2 * u], [cx, cy - 11 * u], [cx + 4 * u, cy - 2 * u], [cx + 5 * u, cy + 5 * u]], FLAME, 0.42, -0.2);
      p.ball(cx, cy + 1.5 * u, 2.4 * u, 4 * u, FLAME, 0, 0.35);
    }
  } else {
    if (kind !== "d") {
      const cloud = ramp("#ffffff", "#ffffff", "#f0f6ff", "#d4e2f8", "#b4cae8");
      for (let k = 0; k < 7; k++) {
        const cx = rnd() * w;
        const cy = 10 * u + rnd() * hz * 0.4;
        for (let q = 0; q < 11; q++) p.ball(cx + (q * 4.4 - 22) * u, cy + (rnd() - 0.6) * 5 * u, (4 + rnd() * 5) * u, (2.4 + rnd() * 2.6) * u, cloud, 0, 0.12);
      }
    } else {
      for (let k = 0; k < 60; k++) p.set(rnd() * w, rnd() * hz * 0.7, [220, 190, 230]);
      p.ball(w * 0.78, hz * 0.3, 15 * u, 15 * u, ramp("#fff0d8", "#ffd0b0", "#f0a088", "#b86070", "#703858"));
    }
    // 遠くの山なみ・丘(奥ほど空の色に近づける)
    const rocky = kind === "m" || kind === "d" || kind === "n";
    for (let layer = 0; layer < 2; layer++) {
      const f = fine(far).map((c) => (layer ? c : c.map((v, q) => Math.round(v * 0.5 + a[2][q] * 0.5)))) as RGB[];
      const amp = (layer ? 26 : 40) * u;
      for (let x = 0; x < w; x++) {
        const e = rocky
          ? Math.abs(smooth(x / (30 * u), layer * 9, 93) - 0.5) * 1.5 + smooth(x / (7 * u), layer * 9, 94) * 0.22
          : smooth(x / (34 * u), layer * 9, 95) * 0.8 + smooth(x / (6 * u), layer * 9, 96) * 0.1;
        const top = Math.floor(hz - 6 * u - e * amp);
        for (let y = top; y < hz + 2; y++) {
          const d = (y - top) / amp;
          const n = smooth(x / (4 * u) + (rocky ? y / (5 * u) : 0), y / (rocky ? 9 * u : 3 * u), 97);
          const v = rocky ? 2 + n * 5 + d * 1.5 : 1.6 + d * 5 + (n - 0.5) * 3;
          p.set(x, y, rocky && kind !== "d" && d < 0.16 + n * 0.12 ? fine(SNOW)[Math.round(n * 3)] : f[Math.max(0, Math.min(8, Math.round(v)))]);
        }
      }
    }
    if (kind === "f" || kind === "n") for (let x = -6; x < w; x += (9 + rnd() * 7) * u) {
      const hh = (15 + rnd() * 9) * u;
      if (kind === "n") {
        for (let k = 0; k < 4; k++) p.poly([[x, hz - hh + k * hh * 0.2], [x + (3 + k * 2) * u, hz - hh * 0.62 + k * hh * 0.21], [x - (3 + k * 2) * u, hz - hh * 0.62 + k * hh * 0.21]], PINE, 0.7, 0.5);
        p.poly([[x, hz - hh], [x + 2 * u, hz - hh * 0.8], [x - 2 * u, hz - hh * 0.8]], SNOW, 1);
      } else {
        p.dot(x - u, hz - 5 * u, 2 * u, 7 * u, WOOD[4]);
        for (let k = 0; k < 9; k++) p.ball(x + (rnd() - 0.5) * 13 * u, hz - 5 * u - rnd() * hh * 0.8, (3 + rnd() * 3) * u, (3 + rnd() * 2) * u, LEAF, 0, -0.12);
      }
    }
  }
  // 手前の地面: 手前ほど大きい模様にする
  const f = fine(near);
  for (let y = hz; y < h; y++) {
    const depth = (y - hz) / (h - hz);
    const z = 1 / (0.1 + depth);
    for (let x = 0; x < w; x++) {
      const wx = ((x - w / 2) * z) / u;
      let v = depth < 0.08 ? 5.4 : 3 + smooth(wx / 26, (z * 60) / 8, 98) * 2.4;
      if (kind === "i") {
        const [tx, ty] = [Math.floor(wx / 46 + 100), Math.floor(z * 2.2)];
        const joint = wx / 46 + 100 - tx < 0.03 || z * 2.2 - ty < 0.05;
        v = joint ? 8 : ((tx + ty) & 1 ? 2.6 : 4.2) + (hash(x, y) - 0.5) * 0.9 + smooth(x / 9, y / 4, 99) * 1.2;
      } else {
        const s = 1 + depth * 3.4;
        const n = hash(Math.floor(((x - w / 2) / u) * 2 / s), Math.floor((y / u) * 0.9 / s), 100);
        v += n < 0.12 ? -1.7 : n > 0.88 ? 1.7 : (hash(x, y) - 0.5) * 0.8;
      }
      p.set(x, y, f[Math.max(0, Math.min(8, Math.round(v)))]);
    }
  }
  // 草や石をまばらに置く
  for (let k = 0; k < 90 && kind !== "i"; k++) {
    const depth = 0.12 + rnd() * 0.88;
    const [x, y] = [rnd() * w, hz + depth * (h - hz)];
    const s = (0.8 + depth * 2.6) * u;
    if (kind === "." || kind === "f" || kind === "w") for (let b = -3; b <= 3; b++) p.limb(x + b * s * 0.5, y, x + b * s * 0.95, y - s * (2.6 - Math.abs(b) * 0.4), s * 0.22, s * 0.1, near);
    else if (k % 3 === 0) p.ball(x, y, s * 1.3, s * 0.8, kind === "n" ? ROCK : near);
  }
  return p.canvas();
}
