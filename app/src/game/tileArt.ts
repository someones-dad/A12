import { hex, Px, ramp, seeded, shades, type Ramp, type RGB } from "./pixels";

export const T = 16;

export type TileMap = { w: number; h: number; tiles: string[]; theme: Theme };
export type Theme = "world" | "town" | "castle" | "demon";

const GRASS = ramp("#a8e068", "#70c048", "#4ca038", "#38843a", "#286830");
const SAND = ramp("#fff0b8", "#f4dc90", "#e4c470", "#c8a050", "#a07c3c");
const SNOW = ramp("#ffffff", "#f0f6ff", "#dce8f8", "#b8cce8", "#8ca8d0");
const SWAMP = ramp("#98a868", "#708850", "#587048", "#485840", "#384838");
const DARKG = ramp("#887898", "#685878", "#504460", "#3c3248", "#2a2236");
const ROAD = ramp("#f0dcac", "#dcc08c", "#c8a874", "#a88858", "#806440");
const WATER = ramp("#c8f0ff", "#68b8f0", "#3888e0", "#2868c8", "#2050a8");
const DWATER = ramp("#c8a8e8", "#8868c0", "#604898", "#483878", "#382860");
const ROCK = ramp("#e8d8b8", "#c8a880", "#a07c58", "#705038", "#483028");
const DROCK = ramp("#b0a0c8", "#807098", "#584c74", "#3c3254", "#241c38");
const LEAF = ramp("#98d860", "#58ac40", "#348838", "#226830", "#164826");
const PINE = ramp("#ffffff", "#d8e8f8", "#5c9478", "#386854", "#204838");
const STONE = ramp("#f4f0e4", "#dcd4c4", "#bcb4a8", "#908a88", "#646068");
const WALL = ramp("#f8f4ec", "#d8d8e0", "#b0b4c8", "#8084a0", "#505470");
const DWALL = ramp("#a890c8", "#7c64a0", "#584478", "#3c2c58", "#241838");
const DFLOOR = ramp("#706088", "#5c4c74", "#4c3e64", "#3c3050", "#2c223e");
const LAVA = ramp("#fff8b0", "#ffd048", "#ff8020", "#d84018", "#902018");
const WOOD = ramp("#f0c890", "#d09858", "#a87038", "#7c4c24", "#503018");

const hash = (x: number, y: number, k = 0) => {
  let h = (x * 374761393 + y * 668265263 + k * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

/** 地図全体を1枚の絵に描く。frame(0/1)で水やたいまつが動く */
export function paintMap(map: TileMap, frame: number): HTMLCanvasElement {
  const { w, h, tiles, theme } = map;
  const p = new Px(w * T, h * T);
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? "\0" : tiles[y][x]);
  const demon = theme === "demon";

  /** 地面のざらつき */
  const ground = (x: number, y: number, r: Ramp, tufts = 0.1) => {
    for (let j = 0; j < T; j++) {
      for (let i = 0; i < T; i++) {
        const n = hash((x * T + i) >> 1, (y * T + j) >> 1);
        p.set(x * T + i, y * T + j, n < 0.07 ? r[1] : n > 0.94 ? r[3] : r[2]);
      }
    }
    if (hash(x, y, 7) < tufts * 5) {
      const gx = x * T + 2 + Math.floor(hash(x, y, 8) * 10);
      const gy = y * T + 3 + Math.floor(hash(x, y, 9) * 9);
      p.set(gx, gy, r[3]), p.set(gx + 1, gy + 1, r[3]), p.set(gx + 2, gy, r[3]), p.set(gx + 3, gy + 1, r[3]);
      p.set(gx, gy - 1, r[1]), p.set(gx + 2, gy - 1, r[1]);
    }
  };
  const dotAt = (x: number, y: number, dx: number, dy: number, ww: number, hh: number, c: RGB) => p.dot(x * T + dx, y * T + dy, ww, hh, c);

  /** 隣と種類が違う辺をぎざぎざにふちどる */
  const edge = (x: number, y: number, same: (c: string) => boolean, r: RGB, under: RGB, depth = 3) => {
    const sides: [number, number][] = [[0, -1], [0, 1], [-1, 0], [1, 0]];
    for (const [dx, dy] of sides) {
      if (same(at(x + dx, y + dy)) || at(x + dx, y + dy) === "\0") continue;
      for (let i = 0; i < T; i++) {
        const gx = x * T + i;
        const gy = y * T + i;
        const n = Math.floor(hash(dx ? 0 : gx >> 1, dy ? 0 : gy >> 1, x * 3 + y * 5 + dx + dy * 2) * depth);
        for (let d = 0; d <= n + 1; d++) {
          const c = d <= n ? under : r;
          if (dy === -1) p.set(gx, y * T + d, c);
          if (dy === 1) p.set(gx, y * T + T - 1 - d, c);
          if (dx === -1) p.set(x * T + d, gy, c);
          if (dx === 1) p.set(x * T + T - 1 - d, gy, c);
        }
      }
    }
  };

  const biome = (c: string): Ramp =>
    c === "s" ? SAND : "nt".includes(c) ? SNOW : c === "w" ? SWAMP : "dk".includes(c) ? DARKG : GRASS;
  /** 道や水のふちに見せる、まわりの地面の色 */
  const around = (x: number, y: number): Ramp => {
    for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0], [-1, -1], [1, 1], [1, -1], [-1, 1]]) {
      const c = at(x + dx, y + dy);
      if (c !== "\0" && !"~rbl".includes(c)) return biome(c);
    }
    return GRASS;
  };

  const water = (x: number, y: number) => {
    const r = demon ? LAVA : theme === "world" && nearDark(x, y) ? DWATER : WATER;
    for (let j = 0; j < T; j++) {
      for (let i = 0; i < T; i++) {
        const gx = x * T + i;
        const gy = y * T + j;
        const v = Math.sin((gx + frame * 5) * 0.39 + Math.sin(gy * 0.35) * 2) + Math.sin((gy - frame * 3) * 0.8 + gx * 0.1);
        p.set(gx, gy, v > 1.62 ? r[1] : v < -1.2 ? r[3] : r[2]);
      }
    }
  };
  const nearDark = (x: number, y: number) => {
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) if (Math.hypot(i, j) < 2.6 && "dk".includes(at(x + i, y + j)) && at(x + i, y + j) !== "\0") return true;
    return false;
  };

  const tree = (x: number, y: number, r: Ramp) => {
    const cx = x * T + 8;
    const cy = y * T;
    p.dot(cx - 1, cy + 11, 3, 4, hex("#7c4c24"));
    p.dot(cx + 1, cy + 11, 1, 4, hex("#503018"));
    p.ball(cx - 3.5, cy + 8, 4.5, 4, r);
    p.ball(cx + 3.5, cy + 8, 4.5, 4, r);
    p.ball(cx, cy + 5, 5.5, 5, r);
  };
  const pine = (x: number, y: number) => {
    const X = x * T;
    const Y = y * T;
    p.dot(X + 7, Y + 12, 2, 3, hex("#6a4428"));
    p.poly([[X + 8, Y + 4], [X + 14, Y + 13], [X + 2, Y + 13]], PINE, 0.45);
    p.poly([[X + 8, Y], [X + 13, Y + 8], [X + 3, Y + 8]], PINE, 0.75, 0.55);
  };
  const mountain = (x: number, y: number, r: Ramp, cap: boolean) => {
    const X = x * T;
    const Y = y * T;
    const top = Y + Math.floor(hash(x, y, 3) * 3) - 2;
    const cx = X + 7 + Math.floor(hash(x, y, 4) * 3);
    p.poly([[cx, top], [X + 17, Y + 16], [X - 1, Y + 16]], r, 0.78, 0.35);
    p.poly([[cx, top], [X + 17, Y + 16], [cx + 1, Y + 16], [cx - 1, Y + 10], [cx + 2, Y + 6]], r, 0.32, 0.25);
    if (cap) p.poly([[cx, top], [cx + 3, top + 5], [cx + 1, top + 4], [cx - 1, top + 6], [cx - 3, top + 5]], SNOW, 0.95, 0.3);
  };

  // ------------------------------------------------ 1段目: 地面
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const c = at(x, y);
      if (theme === "world") {
        if (c === "~" || c === "b") {
          water(x, y);
          if (c === "~") {
            const land = around(x, y);
            edge(x, y, (n) => n === "~" || n === "b", hex(nearDark(x, y) ? "#a890d0" : "#d8f4ff"), land === GRASS ? SAND[2] : land[2], 3);
          }
        } else if (c === "r") {
          ground(x, y, ROAD, 0);
          edge(x, y, (n) => n === "r" || n === "b", ROAD[3], around(x, y)[2], 3);
        } else {
          const r = biome(c);
          ground(x, y, r);
          // 地形の境目をなじませる
          for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
            const n = at(x + dx, y + dy);
            if (n === "\0" || "~br".includes(n) || biome(n) === r) continue;
            for (let k = 0; k < 16; k++) {
              const d = Math.floor(hash(x * 16 + k, y, dx + dy * 3) ** 2 * 7);
              const i = dx ? (dx < 0 ? d : 15 - d) : k;
              const j = dy ? (dy < 0 ? d : 15 - d) : k;
              dotAt(x, y, i, j, 1, 1, biome(n)[2]);
            }
          }
        }
      } else if (theme === "town") {
        if ("aSuW".includes(c)) {
          for (let j = 0; j < T; j++) {
            for (let i = 0; i < T; i++) {
              const row = j >> 2;
              const off = (row & 1) * 4;
              const jx = (i + off) % 8;
              const joint = j % 4 === 3 || jx === 7;
              const n = hash((x * T + i + off) >> 3, (y * T + j) >> 2);
              p.set(x * T + i, y * T + j, joint ? STONE[3] : n < 0.3 ? STONE[1] : n > 0.8 ? ROAD[1] : ROAD[2]);
            }
          }
          edge(x, y, (n) => "aSuWO".includes(n), ROAD[3], GRASS[2], 2);
        } else ground(x, y, GRASS, 0.08);
      } else {
        floor(x, y, c);
      }
    }
  }

  function floor(x: number, y: number, c: string) {
    if (c === "x") {
      for (let j = 0; j < T; j++) for (let i = 0; i < T; i++) p.set(x * T + i, y * T + j, demon ? [14, 8, 24] : [20, 22, 38]);
      return;
    }
    if (c === "l") return water(x, y);
    const r = demon ? DFLOOR : STONE;
    const light = (x + y) & 1;
    for (let j = 0; j < T; j++) {
      for (let i = 0; i < T; i++) {
        const b = i === 0 || j === 0;
        const e = i === 15 || j === 15;
        const n = hash(x * T + i, y * T + j);
        p.set(x * T + i, y * T + j, b ? r[light ? 0 : 1] : e ? r[3] : n < 0.04 ? r[light ? 2 : 3] : r[light ? 1 : 2]);
      }
    }
    if ("cT".includes(c)) {
      const k = demon ? shades("#7c2880") : shades("#c02c40");
      for (let j = 0; j < T; j++) for (let i = 0; i < T; i++) p.set(x * T + i, y * T + j, (i + j) % 8 === 0 || (i - j + 16) % 8 === 0 ? k[3] : k[2]);
      const g = hex("#f0c848");
      if (!"cT".includes(at(x - 1, y))) dotAt(x, y, 1, 0, 2, 16, g);
      if (!"cT".includes(at(x + 1, y))) dotAt(x, y, 13, 0, 2, 16, g);
    }
  }

  // ------------------------------------------------ 2段目: 立っているもの(上から順に重ねる)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const c = at(x, y);
      const X = x * T;
      const Y = y * T;
      if (theme === "world") {
        if (c === "f") tree(x, y, LEAF);
        else if (c === "t") pine(x, y);
        else if (c === "m") mountain(x, y, ROCK, true);
        else if (c === "k") mountain(x, y, DROCK, false);
        else if (c === "h") {
          p.ball(X + 5, Y + 12, 6, 5, GRASS);
          p.ball(X + 11, Y + 13, 5, 4, GRASS);
          p.dot(X, Y + 15, 16, 1, GRASS[3]);
        } else if (c === ",") {
          for (let k = 0; k < 4; k++) {
            const gx = X + 1 + k * 4;
            const gy = Y + 4 + (k % 2) * 6;
            p.set(gx, gy, GRASS[1]), p.set(gx, gy + 1, GRASS[3]), p.set(gx + 1, gy + 2, GRASS[3]), p.set(gx + 2, gy, GRASS[1]), p.set(gx + 2, gy + 1, GRASS[3]);
          }
        } else if (c === "w") {
          p.ball(X + 5, Y + 6, 4, 2, ramp("#c8a8e0", "#a078c0", "#785098", "#583878", "#402858"));
          p.ball(X + 11, Y + 12, 3.4, 1.7, ramp("#c8a8e0", "#a078c0", "#785098", "#583878", "#402858"));
          p.set(X + 4 + frame, Y + 5, [240, 220, 255]);
        } else if (c === "s" && hash(x, y, 5) < 0.06) {
          const g = shades("#4c9c50");
          p.limb(X + 8, Y + 15, X + 8, Y + 3, 1.8, 1.6, g);
          p.limb(X + 8, Y + 10, X + 3, Y + 6, 1.2, 1, g);
          p.limb(X + 8, Y + 8, X + 13, Y + 5, 1.2, 1, g);
        } else if (c === "b") {
          const horiz = "rb".includes(at(x - 1, y)) || "rb".includes(at(x + 1, y));
          for (let k = 0; k < 4; k++) {
            if (horiz) p.dot(X + k * 4, Y + 1, 3, 14, WOOD[1 + (k & 1)]), p.dot(X + k * 4 + 3, Y + 1, 1, 14, WOOD[4]);
            else p.dot(X + 1, Y + k * 4, 14, 3, WOOD[1 + (k & 1)]), p.dot(X + 1, Y + k * 4 + 3, 14, 1, WOOD[4]);
          }
          if (horiz) p.dot(X, Y, 16, 2, WOOD[3]), p.dot(X, Y + 14, 16, 2, WOOD[3]);
          else p.dot(X, Y, 2, 16, WOOD[3]), p.dot(X + 14, Y, 2, 16, WOOD[3]);
        }
      } else if (theme === "town") {
        if (c === "e") tree(x, y, LEAF);
        else if (c === "*") {
          const cols = ["#f05868", "#f8d040", "#f8f8ff", "#c878e8"];
          for (let k = 0; k < 5; k++) {
            const fx = X + 1 + Math.floor(hash(x, y, k) * 12);
            const fy = Y + 2 + k * 3 - (k % 2);
            const f = hex(cols[Math.floor(hash(x, y, k + 20) * cols.length)]);
            p.set(fx, fy + 2, GRASS[4]);
            p.set(fx - 1, fy, f), p.set(fx + 1, fy, f), p.set(fx, fy - 1, f), p.set(fx, fy + 1, f), p.set(fx, fy, [255, 240, 140]);
          }
        } else if (c === "F") {
          p.dot(X, Y + 6, 16, 2, WOOD[1]), p.dot(X, Y + 11, 16, 2, WOOD[2]);
          for (const k of [2, 10]) p.dot(X + k, Y + 3, 3, 12, WOOD[1]), p.dot(X + k + 2, Y + 3, 1, 12, WOOD[3]), p.dot(X + k, Y + 15, 3, 1, GRASS[4]);
        } else if (c === "M") {
          const front = at(x, y + 1) !== "M";
          p.dot(X, Y, 16, 16, STONE[2]);
          if (front) {
            brick(X, Y, STONE, 2);
            if (x % 2) p.dot(X + 2, Y, 12, 4, STONE[1]);
            else p.dot(X, Y, 16, 1, STONE[4]);
          } else p.dot(X + 1, Y + 1, 14, 14, STONE[1]), p.dot(X + 3, Y + 3, 10, 10, STONE[2]);
        } else if (c === "S") {
          sign(X, Y);
        } else if (c === "W") {
          p.ball(X + 8, Y + 10, 8, 5.5, STONE);
          p.ball(X + 8, Y + 8.5, 5, 2.6, WATER);
          p.dot(X + 1, Y, 1, 9, WOOD[3]), p.dot(X + 14, Y, 1, 9, WOOD[3]);
          p.poly([[X, Y + 1], [X + 8, Y - 5], [X + 16, Y + 1]], shades("#c05038"), 0.7);
        } else if (c === "u" && at(x - 1, y) !== "u" && at(x, y - 1) !== "u") {
          // 噴水(3×3)
          p.ball(X + 24, Y + 27, 23, 20, STONE);
          p.ball(X + 24, Y + 25, 19, 15.5, WATER);
          p.dot(X + 21, Y + 8, 6, 18, STONE[1]), p.dot(X + 25, Y + 8, 2, 18, STONE[3]);
          p.ball(X + 24, Y + 11, 10, 4.5, STONE);
          p.ball(X + 24, Y + 10, 8, 3, WATER);
          for (let k = 0; k < 14; k++) {
            const t = (k + frame * 0.5) / 14;
            for (const s of [-1, 1]) p.set(X + 24 + s * t * 13, Y + 4 - Math.sin(t * 2.2 + 0.4) * 5 + t * t * 26, [216, 244, 255]);
          }
        }
        if ("^|iO".includes(c)) house(x, y, c);
      } else {
        inside(x, y, c, X, Y);
      }
    }
  }

  /** 立て札 */
  function sign(X: number, Y: number) {
    p.dot(X + 7, Y + 8, 3, 8, WOOD[3]);
    p.poly([[X + 1, Y + 2], [X + 15, Y + 2], [X + 15, Y + 10], [X + 1, Y + 10]], WOOD, 0.8);
    p.dot(X + 1, Y + 10, 14, 1, WOOD[4]);
    p.dot(X + 3, Y + 4, 10, 1, WOOD[4]), p.dot(X + 3, Y + 6, 7, 1, WOOD[4]), p.dot(X + 3, Y + 8, 9, 1, WOOD[4]);
  }

  function brick(X: number, Y: number, r: Ramp, y0 = 0) {
    for (let j = y0; j < T; j++) {
      for (let i = 0; i < T; i++) {
        const row = j >> 2;
        const joint = j % 4 === 3 || (i + (row & 1) * 4) % 8 === 7;
        const hl = j % 4 === 0;
        p.set(X + i, Y + j, joint ? r[4] : hl ? r[1] : r[2]);
      }
    }
  }

  function house(x: number, y: number, c: string) {
    const X = x * T;
    const Y = y * T;
    // 家ごとに屋根の色を変える: 左上の屋根の位置で決める
    let ox = x;
    let oy = y;
    while ("^|iO".includes(at(ox - 1, oy)) && at(ox - 1, oy) !== "\0") ox--;
    while (at(ox, oy - 1) === "^" || (at(ox, oy) !== "^" && "^|iO".includes(at(ox, oy - 1)))) oy--;
    const roof = shades(["#c04838", "#3868b8", "#3c8c58", "#8c50a8", "#c88828"][Math.floor(hash(ox, oy, 2) * 5)]);
    const plaster = ramp("#fffaec", "#f4e8cc", "#e0d0ac", "#b8a47c", "#887450");
    if (c === "^") {
      for (let j = 0; j < T; j++) {
        for (let i = 0; i < T; i++) {
          const row = j >> 2;
          const k = (i + (row & 1) * 4) % 8;
          p.set(X + i, Y + j, j % 4 === 3 ? roof[4] : k === 7 ? roof[3] : j % 4 === 0 ? roof[1] : roof[2]);
        }
      }
      const top = at(x, y - 1) !== "^";
      if (top) p.dot(X, Y, 16, 3, roof[0]), p.dot(X, Y + 3, 16, 1, roof[4]);
      if (at(x - 1, y) !== "^") p.dot(X, Y, 2, 16, roof[1]), p.dot(X + 2, Y, 1, 16, roof[4]);
      if (at(x + 1, y) !== "^") p.dot(X + 14, Y, 2, 16, roof[3]), p.dot(X + 13, Y, 1, 16, roof[4]);
    } else {
      p.dot(X, Y, 16, 16, plaster[2]);
      p.dot(X, Y, 16, 3, plaster[4]);
      p.dot(X, Y + 14, 16, 2, STONE[3]);
      if (!"|iO".includes(at(x - 1, y))) p.dot(X, Y, 2, 16, WOOD[3]);
      if (!"|iO".includes(at(x + 1, y))) p.dot(X + 14, Y, 2, 16, WOOD[3]);
      if (c === "i") {
        p.dot(X + 3, Y + 4, 10, 8, WOOD[4]);
        p.dot(X + 4, Y + 5, 8, 6, hex("#78c0e8"));
        p.dot(X + 4, Y + 5, 3, 2, hex("#e0f8ff"));
        p.dot(X + 7, Y + 5, 1, 6, WOOD[3]);
        p.dot(X + 2, Y + 12, 12, 2, hex("#48a048"));
        for (const k of [3, 6, 9, 12]) p.dot(X + k, Y + 11, 1, 2, hex("#f06070"));
      } else if (c === "O") {
        p.dot(X + 2, Y + 2, 12, 14, WOOD[4]);
        p.dot(X + 3, Y + 3, 10, 13, WOOD[2]);
        p.dot(X + 3, Y + 3, 2, 13, WOOD[1]);
        p.dot(X + 8, Y + 3, 1, 13, WOOD[3]);
        p.dot(X + 11, Y + 9, 1, 2, hex("#f8d850"));
      }
    }
  }

  function inside(x: number, y: number, c: string, X: number, Y: number) {
    const r = demon ? DWALL : WALL;
    if ("#oBq".includes(c)) {
      if ("#oBqx\0".includes(at(x, y + 1))) {
        // 上から見た壁
        p.dot(X, Y, 16, 16, r[3]);
        p.dot(X, Y, 16, 1, r[4]);
        const solid = (n: string) => "#oBqx\0".includes(n);
        if (!solid(at(x - 1, y))) p.dot(X, Y, 2, 16, r[1]);
        if (!solid(at(x + 1, y))) p.dot(X + 14, Y, 2, 16, r[4]);
        if (!solid(at(x, y - 1))) p.dot(X, Y, 16, 2, r[1]);
      } else {
        brick(X, Y, r);
        p.dot(X, Y, 16, 2, r[0]);
        p.dot(X, Y + 13, 16, 3, r[4]);
        if (c === "o") {
          p.dot(X + 7, Y + 8, 2, 5, WOOD[3]);
          p.ball(X + 8, Y + 6 - frame, 3, 4 + frame * 0.5, demon ? ramp("#ffffff", "#e0b0ff", "#a860f0", "#6828b8", "#401080") : LAVA);
        } else if (c === "q") {
          // かべ飾りの旗
          const f = demon ? shades("#8c2030") : shades("#2850b0");
          p.poly([[X + 3, Y + 2], [X + 13, Y + 2], [X + 13, Y + 12], [X + 8, Y + 15], [X + 3, Y + 12]], f, 0.7);
          p.dot(X + 3, Y + 1, 10, 1, hex("#f0c848"));
          p.dot(X + 7, Y + 5, 2, 6, hex("#f0c848")), p.dot(X + 5, Y + 7, 6, 2, hex("#f0c848"));
        } else if (c === "B") {
          p.dot(X, Y, 16, 16, WOOD[4]);
          const cols = ["#c04040", "#4060b0", "#409050", "#d0a030", "#8050a0"];
          for (const j of [1, 6, 11]) {
            for (let i = 1; i < 15; i += 2) p.dot(X + i, Y + j + (hash(x * 9 + i, y, j) < 0.3 ? 1 : 0), 1 + (hash(i, x, j) < 0.6 ? 1 : 0), 4, hex(cols[Math.floor(hash(x + i, y, j) * 5)]));
            p.dot(X, Y + j + 4, 16, 1, WOOD[1]);
          }
        }
      }
    } else if (c === "p") {
      p.ball(X + 8, Y + 13, 7, 3, r);
      p.dot(X + 3, Y - 4, 10, 17, r[2]), p.dot(X + 3, Y - 4, 3, 17, r[0]), p.dot(X + 6, Y - 4, 2, 17, r[1]), p.dot(X + 11, Y - 4, 2, 17, r[3]);
      p.dot(X + 1, Y - 6, 14, 3, r[1]), p.dot(X + 1, Y - 3, 14, 1, r[4]);
    } else if (c === "T") {
      const g = shades("#e0a830");
      p.dot(X + 1, Y - 8, 14, 22, g[2]), p.dot(X + 1, Y - 8, 2, 22, g[0]), p.dot(X + 13, Y - 8, 2, 22, g[3]);
      p.dot(X + 4, Y - 5, 8, 14, demon ? hex("#602080") : hex("#c02c40"));
      p.dot(X + 6, Y - 11, 4, 3, g[1]);
      p.dot(X + 3, Y + 9, 10, 4, g[1]);
    } else if (c === "P") {
      p.dot(X + 4, Y + 9, 8, 6, hex("#c06840")), p.dot(X + 4, Y + 9, 8, 1, hex("#e89870"));
      if (demon) p.ball(X + 8, Y + 5, 4, 4.5, ramp("#fffdf0", "#f4ead0", "#d8c8a0", "#988860", "#585038")), p.dot(X + 5, Y + 4, 2, 2, [20, 10, 30]), p.dot(X + 9, Y + 4, 2, 2, [20, 10, 30]);
      else p.ball(X + 8, Y + 4, 6, 5.5, LEAF);
    } else if (c === ">" || c === "<") {
      p.dot(X, Y, 16, 16, r[4]);
      for (let k = 0; k < 5; k++) p.dot(X + 1, Y + 1 + k * 3, 14 - (c === ">" ? k * 2 : 0), 2, r[c === ">" ? Math.min(4, k) : Math.max(0, 3 - k)]);
    } else if (c === "S") {
      sign(X, Y);
    } else if (c === "E") {
      p.dot(X, Y, 16, 16, demon ? hex("#b090e0") : hex("#fff4c8"));
      p.dot(X, Y, 16, 2, r[1]);
    }
  }
  return p.canvas();
}

/** フィールドに置く、町・城・魔王の城の絵 */
export function placeSprite(kind: "town" | "castle" | "demon"): HTMLCanvasElement {
  const big = kind !== "town";
  const p = new Px(big ? 52 : 36, big ? 52 : 36);
  if (kind === "town") {
    const h = (x: number, y: number, c: string) => {
      p.poly([[x, y + 7], [x + 12, y + 7], [x + 12, y + 15], [x, y + 15]], STONE, 0.9);
      p.poly([[x - 2, y + 8], [x + 6, y], [x + 14, y + 8]], shades(c), 0.75, 0.4);
      p.dot(x + 5, y + 10, 3, 5, WOOD[4]);
    };
    h(11, 1, "#c04838");
    h(3, 10, "#3868b8");
    h(19, 10, "#3c8c58");
    h(11, 18, "#c88828");
    p.ball(5, 29, 4, 4, LEAF);
    p.ball(30, 29, 4, 4, LEAF);
  } else {
    const r = kind === "castle" ? WALL : DROCK;
    const roof = kind === "castle" ? shades("#3860c0") : shades("#8c2040");
    p.poly([[6, 28], [46, 28], [46, 48], [6, 48]], r, 0.7);
    p.poly([[14, 16], [38, 16], [38, 32], [14, 32]], r, 0.85);
    const tower = (x: number, y: number, w: number, hh: number) => {
      p.poly([[x, y], [x + w, y], [x + w, y + hh], [x, y + hh]], r, 0.85, 0.35);
      p.poly([[x - 2, y + 1], [x + w / 2, y - 11], [x + w + 2, y + 1]], roof, 0.8, 0.4);
      p.dot(x + w / 2 - 1, y + 5, 2, 4, kind === "castle" ? hex("#304070") : hex("#ff7040"));
    };
    tower(3, 22, 9, 26);
    tower(40, 22, 9, 26);
    tower(20, 12, 12, 20);
    for (let x = 13; x < 39; x += 5) p.dot(x, 26, 3, 3, r[1]);
    p.ball(26, 42, 5, 6, ramp("#7c4c24", "#6a4020", "#503018", "#382010", "#201008"));
    p.dot(21, 42, 10, 6, hex("#402410"));
    if (kind === "castle") p.dot(26, -1, 1, 4, WOOD[4]);
    else for (const [x, y] of [[8, 34], [43, 34], [26, 35]]) p.dot(x - 1, y, 3, 3, hex("#ff7040"));
  }
  p.outline();
  return p.canvas();
}

/** 戦闘の背景。色数をおさえた遠景・地面を描く */
export function battleBackdrop(kind: string, w: number, h: number): HTMLCanvasElement {
  const p = new Px(w, h);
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
  const cols = sky.map(hex);
  for (let y = 0; y < hz; y++) {
    const t = (y / hz) * 2.99;
    const k = Math.floor(t);
    for (let x = 0; x < w; x++) p.set(x, y, t - k > 0.72 && (x + y) % 2 ? cols[Math.min(2, k + 1)] : cols[k]);
  }
  if (kind === "i") {
    for (let y = 0; y < hz; y++) for (let x = 0; x < w; x++) if (y % 10 === 9 || (x + (Math.floor(y / 10) % 2) * 12) % 24 === 23) p.set(x, y, [20, 12, 34]);
    for (let x = 20; x < w; x += 72) {
      p.poly([[x, 0], [x + 14, 0], [x + 14, hz], [x, hz]], DWALL, 0.7);
      p.ball(x + 43, hz * 0.45, 4, 7, ramp("#ffffff", "#e0b0ff", "#a860f0", "#6828b8", "#401080"));
    }
  } else {
    if (kind !== "d") for (let k = 0; k < 7; k++) {
      const cx = rnd() * w;
      const cy = 8 + rnd() * hz * 0.4;
      for (let q = 0; q < 4; q++) p.ball(cx + q * 9 - 14, cy + (q % 2) * 2, 9, 4, ramp("#ffffff", "#ffffff", "#f0f6ff", "#d0e0f8", "#b0c8e8"));
    }
    for (let x = -10; x < w + 20; x += 16 + rnd() * 14) {
      const hh = 14 + rnd() * 26;
      if (kind === "m" || kind === "d" || kind === "n") p.poly([[x, hz], [x + 20, hz - hh - 10], [x + 42, hz]], far, 0.6, 0.4);
      else p.ball(x, hz + 4, 26, hh * 0.8, far);
    }
    if (kind === "f" || kind === "n") for (let x = 0; x < w; x += 11 + rnd() * 8) p.ball(x, hz - 4 - rnd() * 6, 9, 11, kind === "f" ? LEAF : PINE);
  }
  for (let y = hz; y < h; y++) {
    const depth = (y - hz) / (h - hz);
    for (let x = 0; x < w; x++) {
      const n = hash(Math.floor(x / (2 + depth * 6)), Math.floor((y - hz) / (1 + depth * 3)));
      const dy = depth < 0.12 ? 3 : 2;
      p.set(x, y, n < 0.13 ? near[1] : n > 0.87 ? near[3] : near[dy]);
    }
  }
  return p.canvas();
}
