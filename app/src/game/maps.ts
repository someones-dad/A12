import { lordOf } from "./lord";
import { castleLook, LOOKS, townLook, type CharLook, type Dir } from "./charArt";
import type { Look } from "./monsterArt";
import { seeded } from "./pixels";
import { FAMILIES, GUARD_LINES, URA_GUARD_LINES, VARIANTS } from "./speech";
import type { TileMap } from "./tileArt";
import type { TopicInfo } from "./types";

export type MapId = "field" | "town" | "castle" | "demon" | "demonB1";
export type TalkRef = { slug: string; file: "explain" | "defense" | "lab" | "ura"; index: number };

export type Npc = {
  kind: "npc"; id: string; x: number; y: number; dir: Dir; look: CharLook; name: string;
  talk?: TalkRef;
  /** 教材を持たない人物の役目 */
  role?: "king" | "guide" | "guard";
  lines?: string[];
  /** 実習(防御ラボ)の案内役。完了の記録もここで行う */
  captain?: boolean;
  wander?: boolean;
};
export type Monster = {
  kind: "monster"; id: string; x: number; y: number; name: string; look: Look; line: string; slug: string;
  level: number;
  question?: string;
  flag?: { id: string; label: string; ura: boolean };
  lord?: boolean;
  wander?: boolean;
};
export type Sign = { kind: "sign"; x: number; y: number; title: string; text: string };
/** 封印。slug があれば裏ステージの部屋の扉、stairs なら地下への階段、どちらもなければ玉座の間の扉 */
export type Seal = { kind: "seal"; x: number; y: number; slug?: string; stairs?: boolean };
export type Entity = Npc | Monster | Sign | Seal;

export type Spot = { map: MapId; x: number; y: number; dir: Dir };
export type Place = { kind: "town" | "castle" | "demon"; name: string; x: number; y: number; w: number; h: number; to: Spot };
export type GameMap = TileMap & {
  id: MapId;
  name: string;
  entities: Entity[];
  warps: { x: number; y: number; to: Spot }[];
  places: Place[];
};

/** 歩ける地面 */
export const WALKABLE = new Set(".,fhwsntrbdga*_cE<>");

const W = 100;
const H = 76;

type Region = { x: number; y: number; base: string; mix: [string, number][]; block: [string, number][] };
/** テーマ 1〜10 の縄張り(最後が魔王の島) */
const REGIONS: Region[] = [
  { x: 22, y: 61, base: ".", mix: [[",", 0.25], ["f", 0.1]], block: [] },
  { x: 44, y: 63, base: ".", mix: [[",", 0.35], ["f", 0.22]], block: [] },
  { x: 13, y: 39, base: "f", mix: [[".", 0.3]], block: [["m", 0.06]] },
  { x: 36, y: 42, base: ".", mix: [["h", 0.5]], block: [["m", 0.1]] },
  { x: 64, y: 61, base: "w", mix: [[".", 0.25], ["f", 0.12]], block: [["~", 0.07]] },
  { x: 86, y: 59, base: "s", mix: [], block: [["m", 0.08]] },
  { x: 60, y: 39, base: ".", mix: [[",", 0.25], ["f", 0.1]], block: [["~", 0.24]] },
  { x: 34, y: 18, base: "h", mix: [[".", 0.35]], block: [["m", 0.42]] },
  { x: 62, y: 15, base: "n", mix: [["t", 0.4]], block: [["m", 0.12]] },
  { x: 87, y: 19, base: "d", mix: [], block: [["k", 0.32]] },
];

const TOWN_AT = { x: 21, y: 50 };
const CASTLE_AT = { x: 31, y: 51 };
const DEMON_AT = { x: 86, y: 14 };

/** なめらかな乱数(地形のむら) */
function noise(seed: number, size: number) {
  const g = new Map<string, number>();
  const at = (i: number, j: number) => {
    const k = `${i},${j}`;
    if (!g.has(k)) g.set(k, seeded(seed + i * 7919 + j * 104729)());
    return g.get(k)!;
  };
  const s = (t: number) => t * t * (3 - 2 * t);
  return (x: number, y: number) => {
    const [i, j] = [Math.floor(x / size), Math.floor(y / size)];
    const [u, v] = [s(x / size - i), s(y / size - j)];
    return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v;
  };
}

const toRows = (g: string[][]) => g.map((r) => r.join(""));

function buildField(topics: TopicInfo[]): GameMap {
  const coast = noise(3, 6);
  const patch = noise(11, 3.2);
  const rough = noise(29, 4);
  const jitter = noise(41, 5);
  const rnd = seeded(77);
  const owner: number[][] = [];
  const g: string[][] = [];
  for (let y = 0; y < H; y++) {
    g.push([]);
    owner.push([]);
    for (let x = 0; x < W; x++) {
      let best = 0;
      let bd = Infinity;
      REGIONS.forEach((r, i) => {
        const d = Math.hypot(x - r.x, (y - r.y) * 1.15) + (jitter(x + i * 50, y) - 0.5) * 9;
        if (d < bd) [bd, best] = [d, i];
      });
      const r = REGIONS[best];
      const reach = best === 9 ? 11.5 : 15.5;
      const land = bd + (coast(x, y) - 0.5) * 9 < reach && x > 2 && y > 2 && x < W - 3 && y < H - 3;
      owner[y].push(best);
      if (!land) {
        g[y].push("~");
        continue;
      }
      const n = patch(x, y);
      const m = rough(x, y);
      let c = r.base;
      let acc = 0;
      for (const [t, p] of r.mix) {
        acc += p;
        if (c === r.base && n < 0.12 + acc * 0.72) c = t;
      }
      for (const [t, p] of r.block) if (m > 1 - (0.12 + p * 0.9)) c = t;
      g[y].push(c);
    }
  }
  // 海ぞいを砂浜に(雪・沼・魔王の島は除く)
  const src = g.map((r) => [...r]);
  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      if (!".,fh".includes(src[y][x])) continue;
      if ([[0, 1], [1, 0], [0, -1], [-1, 0]].filter(([a, b]) => src[y + b][x + a] === "~").length >= 1 && coast(x + 40, y) > 0.42) g[y][x] = "s";
    }
  }
  const clear = (cx: number, cy: number, r: number, c: string) => {
    for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) if (Math.hypot(x - cx, y - cy) <= r + 0.3) g[y][x] = c;
  };
  clear(TOWN_AT.x + 1, TOWN_AT.y + 1, 3, ".");
  clear(CASTLE_AT.x + 1, CASTLE_AT.y + 1, 4, ".");
  clear(DEMON_AT.x + 1, DEMON_AT.y + 1, 3, "d");

  // 街道: 地形のむらを避けながら縄張りどうしを結ぶ
  const wiggle = noise(53, 3);
  const road = (a: number[], b: number[]) => {
    const key = (x: number, y: number) => y * W + x;
    const dist = new Map([[key(a[0], a[1]), 0]]);
    const prev = new Map<number, number>();
    const open: [number, number, number][] = [[0, a[0], a[1]]];
    while (open.length) {
      open.sort((p, q) => q[0] - p[0]);
      const [d, x, y] = open.pop()!;
      if (x === b[0] && y === b[1]) break;
      if (d > dist.get(key(x, y))!) continue;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const [nx, ny] = [x + dx, y + dy];
        if (nx < 1 || ny < 1 || nx >= W - 1 || ny >= H - 1) continue;
        const c = g[ny][nx];
        const cost = c === "r" ? 0.4 : c === "~" ? 14 : "mk".includes(c) ? 7 : 1 + wiggle(nx, ny) * 4;
        const nd = d + cost;
        if (nd < (dist.get(key(nx, ny)) ?? Infinity)) {
          dist.set(key(nx, ny), nd);
          prev.set(key(nx, ny), key(x, y));
          open.push([nd, nx, ny]);
        }
      }
    }
    for (let k: number | undefined = key(b[0], b[1]); k !== undefined; k = prev.get(k)) {
      const [x, y] = [k % W, Math.floor(k / W)];
      g[y][x] = "~b".includes(g[y][x]) ? "b" : "r";
    }
  };
  const c = (i: number): number[] => [REGIONS[i - 1].x, REGIONS[i - 1].y];
  const town = [TOWN_AT.x + 1, TOWN_AT.y + 2];
  const castle = [CASTLE_AT.x + 1, CASTLE_AT.y + 3];
  road(town, castle);
  road(town, c(1));
  road(c(1), c(2));
  road(c(2), c(5));
  road(town, c(3));
  road(castle, c(4));
  road(c(4), c(8));
  road(c(4), c(7));
  road(c(7), c(5));
  road(c(5), c(6));
  road(c(8), c(9));
  // 砂漠から魔王の島へ、まっすぐな長い橋
  road(c(6), [87, 48]);
  for (let y = 48; y >= 26; y--) g[y][87] = g[y][87] === "~" ? "b" : "r";
  road([87, 26], [DEMON_AT.x + 1, DEMON_AT.y + 3]);

  const places: Place[] = [
    { kind: "town", name: "まち", ...TOWN_AT, w: 2, h: 2, to: { map: "town", x: 2, y: 17, dir: "right" } },
    { kind: "castle", name: "おしろ", ...CASTLE_AT, w: 3, h: 3, to: { map: "castle", x: 18, y: 57, dir: "up" } },
    { kind: "demon", name: "まおうの城", ...DEMON_AT, w: 3, h: 3, to: { map: "demon", x: 18, y: 57, dir: "up" } },
  ];

  // 歩いて行ける場所だけにモンスターを置く
  const seen = new Set<number>([town[1] * W + town[0]]);
  const q = [town];
  while (q.length) {
    const [x, y] = q.pop()!;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const [nx, ny] = [x + dx, y + dy];
      const k = ny * W + nx;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H || seen.has(k) || !WALKABLE.has(g[ny][nx])) continue;
      seen.add(k);
      q.push([nx, ny]);
    }
  }
  const entities: Entity[] = [];
  topics.forEach((t, i) => {
    const r = REGIONS[(t.number - 1) % REGIONS.length];
    const cand: number[][] = [];
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        if (owner[y][x] !== (t.number - 1) % REGIONS.length || !seen.has(y * W + x) || "rb".includes(g[y][x])) continue;
        if (places.some((p) => Math.hypot(x - p.x - 1, y - p.y - 1) < 5)) continue;
        cand.push([x, y, Math.hypot(x - r.x, y - r.y) + rnd() * 10]);
      }
    }
    cand.sort((a, b) => a[2] - b[2]);
    const isLast = i === topics.length - 1;
    const ids = isLast ? t.questionIds.slice(0, -1) : t.questionIds; // 最後の1問は魔王が出す
    const used: number[][] = [];
    ids.forEach((id, n) => {
      const spot =
        cand.find(([x, y]) => used.every((u) => Math.hypot(u[0] - x, u[1] - y) >= 4)) ??
        cand.find(([x, y]) => used.every((u) => Math.hypot(u[0] - x, u[1] - y) >= 2));
      if (!spot) throw new Error(`モンスターを置く場所がありません: ${t.slug}`);
      used.push(spot);
      entities.push(quizMonster(t, id, n, spot[0], spot[1]));
    });
  });
  return {
    id: "field", name: "フィールド", w: W, h: H, theme: "world", tiles: toRows(g), entities, places,
    warps: places.flatMap((p) => {
      const cells: { x: number; y: number; to: Spot }[] = [];
      for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) cells.push({ x: p.x + x, y: p.y + y, to: p.to });
      return cells;
    }),
  };
}

function quizMonster(t: TopicInfo, id: string, n: number, x: number, y: number): Monster {
  const f = FAMILIES[t.slug] ?? Object.values(FAMILIES)[(t.number - 1) % 10];
  const v = VARIANTS[n % VARIANTS.length];
  return {
    kind: "monster", id: `m:${t.slug}:${id}`, x, y, slug: t.slug, question: id, wander: true, level: t.recommendedLevel,
    name: v.prefix + f.name,
    look: { painter: f.painter, body: v.tint ?? f.body, accent: f.accent },
    line: f.lines[n % f.lines.length],
  };
}

const DISTRICT_SLOTS = [[3, 5], [11, 5], [5, 7], [9, 7], [2, 9], [12, 9], [5, 10], [10, 10], [1, 6], [13, 6], [4, 9], [11, 11]];

function buildTown(topics: TopicInfo[]): GameMap {
  const cols = Math.ceil(topics.length / 2);
  const w = cols * 15 + 2;
  const h = 35;
  const g = Array.from({ length: h }, () => Array<string>(w).fill("g"));
  const put = (x: number, y: number, s: string) => [...s].forEach((c, i) => (g[y][x + i] = c));
  for (let x = 0; x < w; x++) for (const y of [0, 1, h - 2, h - 1]) g[y][x] = "M";
  for (let y = 0; y < h; y++) for (const x of [0, w - 1]) g[y][x] = "M";
  for (let y = 15; y < 20; y++) for (let x = 0; x < w; x++) g[y][x] = y > 15 && y < 19 ? "a" : x % 6 === 3 ? "e" : x % 6 === 5 ? "*" : "g";
  for (const x of [0, w - 1]) (g[15][x] = "M"), (g[19][x] = "M");
  const entities: Entity[] = [];
  let count = 0;
  topics.forEach((t, k) => {
    const top = k % 2 === 0;
    const ox = 1 + (k >> 1) * 15;
    const oy = top ? 2 : 20;
    const rnd = seeded(100 + k * 13);
    // 家が2軒と広場。広場から大通りへ道をつなぐ
    for (const [hx, w1] of [[1, 5], [9, 5]]) {
      const wide = rnd() < 0.5 ? w1 : w1 - 1;
      put(ox + hx, oy + 1, "^".repeat(wide));
      put(ox + hx, oy + 2, "^".repeat(wide));
      put(ox + hx, oy + 3, wide === 5 ? "|iOi|" : "|Oi|");
    }
    for (let y = 5; y <= 10; y++) for (let x = 3; x <= 11; x++) if (!((x === 3 || x === 11) && (y === 5 || y === 10))) g[oy + y][ox + x] = "a";
    for (let y = top ? 10 : -1; y <= (top ? 13 : 6); y++) for (const x of [7]) g[oy + y][ox + x] = "a";
    const slots = DISTRICT_SLOTS.map(([x, y]) => [ox + x, oy + y]);
    const taken = new Set(slots.slice(0, t.explain.length + 1).map(([x, y]) => `${x},${y}`));
    const deco = (x: number, y: number, c: string) => {
      if (g[oy + y][ox + x] === "g" && !taken.has(`${ox + x},${oy + y}`)) g[oy + y][ox + x] = c;
    };
    if (k % 3 === 0) g[oy + 8][ox + 7] = "W";
    else if (k % 3 === 1) for (const x of [6, 7, 8]) g[oy + 8][ox + x] = "*";
    for (const [x, y] of [[0, 5], [14, 5], [0, 11], [14, 11], [0, 8], [14, 8], [2, 12], [12, 12]]) deco(x, y, rnd() < 0.7 ? "e" : "*");
    for (let n = 0; n < 7; n++) deco(Math.floor(rnd() * 15), 4 + Math.floor(rnd() * 9), "*");
    for (const x of [4, 5, 9, 10]) deco(x, top ? 12 : 0, "F");
    const sy = top ? oy + 12 : oy;
    g[sy][ox + 8] = "S";
    entities.push({
      kind: "sign", x: ox + 8, y: sy, title: `${t.number}ばん通り`,
      text: `「${t.title}」の とおり。ここの ${t.explain.length}人が ひとつずつ おしえてくれる。`,
    });
    t.explain.forEach((_, i) => {
      const [x, y] = slots[i];
      const l = townLook(count++);
      entities.push({
        kind: "npc", id: `n:explain:${t.slug}:${i}`, x, y, dir: x < ox + 7 ? "right" : "left", look: l.look, name: l.name,
        talk: { slug: t.slug, file: "explain", index: i }, wander: true,
      });
    });
  });
  const mid = Math.floor(w / 2) - 1;
  for (let y = 16; y < 19; y++) for (let x = 0; x < 3; x++) g[y][mid + x] = "u";
  for (const x of [mid - 1, mid, mid + 1, mid + 2, mid + 3]) for (const y of [15, 19]) g[y][x] = "a";
  entities.push({
    kind: "npc", id: "n:guide:town", x: 4, y: 16, dir: "down", look: LOOKS.gate, name: "もんばん", role: "guide",
    lines: [
      "ここは まなびの町。とおりごとに テーマが あって、町の人は ひとりに ひとつ はなしを してくれるぞ。",
      "あたまの うえに「!」が でている人は、まだ はなしを きいていない人だ。",
      "Z か Enter で はなす。X で メニュー。やじるしキーで あるけるぞ。",
    ],
  });
  entities.push({
    kind: "npc", id: "n:guide:town2", x: w - 5, y: 16, dir: "down", look: LOOKS.gate, name: "もんばん", role: "guide",
    lines: ["そとの モンスターは 1匹に ひとつ なぞを だす。じぶんの レベルに あった あいてから たたかうのが いいぞ。"],
  });
  const out = { map: "field" as const, x: TOWN_AT.x + 1, y: TOWN_AT.y + 2, dir: "down" as const };
  return {
    id: "town", name: "まなびの町", w, h, theme: "town", tiles: toRows(g), entities, places: [],
    warps: [16, 17, 18].flatMap((y) => [0, w - 1].map((x) => ({ x, y, to: out }))),
  };
}

const IW = 37;
const ROOM_TOP = 12;
const PITCH = 9;
const HALL = 15; // 広間の左端
/** 部屋 k(0〜9)の内側の左上。手前(南)から奥へ、左右交互に並ぶ */
const roomAt = (k: number, rows: number) => ({ x: k % 2 === 0 ? 1 : 23, y: ROOM_TOP + (rows - 1 - (k >> 1)) * PITCH + 2 });

/** 城・魔王の城に共通のつくり: 中央の広間の左右にテーマの部屋、奥に玉座の間 */
function interior(topics: TopicInfo[], demon: boolean, throne: boolean) {
  const rows = Math.ceil(topics.length / 2);
  const h = ROOM_TOP + rows * PITCH + 3;
  const g = Array.from({ length: h }, () => Array<string>(IW).fill("x"));
  const box = (x: number, y: number, w: number, hh: number) => {
    for (let j = y - 2; j <= y + hh; j++) for (let i = x - 1; i <= x + w; i++) if (g[j][i] === "x") g[j][i] = "#";
    for (let j = 0; j < hh; j++) for (let i = 0; i < w; i++) g[y + j][x + i] = "_";
  };
  const hallTop = ROOM_TOP;
  box(HALL, hallTop, 7, h - hallTop - 1);
  topics.forEach((_, k) => {
    const r = roomAt(k, rows);
    box(r.x, r.y, 13, 7);
  });
  topics.forEach((_, k) => {
    const r = roomAt(k, rows);
    const left = k % 2 === 0;
    g[r.y + 3][left ? 14 : 22] = "_";
    for (const i of [1, 11]) g[r.y - 1][r.x + i] = "o";
    for (const i of [3, 9]) g[r.y - 1][r.x + i] = "q";
    for (const i of demon ? [6] : [5, 6, 7]) g[r.y - 1][r.x + i] = demon ? "q" : "B";
    for (const i of [0, 12]) for (const j of [0, 6]) g[r.y + j][r.x + i] = "P";
  });
  for (let y = hallTop; y < h - 1; y++) {
    for (const x of [17, 18, 19]) g[y][x] = "c";
    if ((y - ROOM_TOP) % PITCH === 0) (g[y][HALL] = "p"), (g[y][HALL + 6] = "p");
  }
  if (demon) {
    // 溶岩の池
    topics.forEach((_, k) => {
      const r = roomAt(k, rows);
      for (const [i, j] of [[4, 6], [5, 6], [7, 6], [8, 6]]) g[r.y + j][r.x + i] = "l";
    });
  }
  g[h - 1][18] = "E";
  if (throne) {
    box(11, 3, 15, 6);
    for (let y = 9; y < hallTop; y++) for (const x of [17, 18, 19]) g[y][x] = "c";
    for (let y = 3; y < 9; y++) for (const x of [17, 18, 19]) g[y][x] = "c";
    g[4][18] = "T";
    for (const x of [13, 23]) for (const y of [4, 7]) g[y][x] = "p";
    for (const x of [12, 15, 21, 24]) g[2][x] = x === 12 || x === 24 ? "o" : "q";
  }
  return { g, h, rows };
}

function buildCastle(topics: TopicInfo[]): GameMap {
  const { g, h, rows } = interior(topics, false, true);
  const entities: Entity[] = [];
  let count = 0;
  topics.forEach((t, k) => {
    const r = roomAt(k, rows);
    const left = k % 2 === 0;
    signAt(g, entities, r, left, `${t.number}の間`, `「${t.title}」の まもりを つたえる ${t.defense.length}人が いる。`);
    const cap = t.defense.findIndex((s) => s.startsWith("実習"));
    let n = 0;
    t.defense.forEach((_, i) => {
      const captain = i === cap;
      const slot = captain ? [left ? 1 : 11, 3] : [[2, 1], [5, 1], [8, 1], [10, 1], [2, 5], [5, 5], [8, 5], [10, 5], [6, 3]][n++];
      const l = captain ? { look: LOOKS.captain, name: "まもりの たいちょう" } : castleLook(count++);
      entities.push({
        kind: "npc", id: `n:defense:${t.slug}:${i}`, x: r.x + slot[0], y: r.y + slot[1],
        dir: captain ? (left ? "right" : "left") : slot[1] < 3 ? "down" : "up",
        look: l.look, name: l.name, captain, talk: { slug: t.slug, file: "defense", index: i },
      });
    });
  });
  entities.push({ kind: "npc", id: "n:king", x: 18, y: 5, dir: "down", look: LOOKS.king, name: "おうさま", role: "king" });
  for (const x of [16, 20]) {
    entities.push({
      kind: "npc", id: `n:guard:${x}`, x, y: 7, dir: "down", look: LOOKS.gate, name: "このえへい", role: "guard",
      lines: [x === 16 ? "おうさまの ごぜんである。" : "まおうの城は ひがしの さばくから、ながい はしを わたった さきに ある。"],
    });
  }
  return {
    id: "castle", name: "おしろ", w: IW, h, theme: "castle", tiles: toRows(g), entities, places: [],
    warps: [{ x: 18, y: h - 1, to: { map: "field", x: CASTLE_AT.x + 1, y: CASTLE_AT.y + 3, dir: "down" } }],
  };
}

function signAt(g: string[][], entities: Entity[], r: { x: number; y: number }, left: boolean, title: string, text: string) {
  const x = left ? HALL : HALL + 6;
  g[r.y + 2][x] = "S";
  entities.push({ kind: "sign", x, y: r.y + 2, title, text });
}

function buildDemon(topics: TopicInfo[]): GameMap {
  const { g, h, rows } = interior(topics, true, true);
  const entities: Entity[] = [];
  const guides = [LOOKS.captive, LOOKS.scout];
  let count = 0;
  topics.forEach((t, k) => {
    const r = roomAt(k, rows);
    const left = k % 2 === 0;
    signAt(g, entities, r, left, `${t.number}の試練`, `「${t.title}」の ラボに いどむ へや。番人は ${t.flags.length}体。`);
    // 「フラグを提出する」の話は番人が受け持つので、案内役はそれ以外を話す
    const talks = t.lab.flatMap((s, i) => (s.startsWith("フラグを提出") ? [] : [i]));
    talks.forEach((i, n) => {
      const isCaptive = count % 2 === 0;
      entities.push({
        kind: "npc", id: `n:lab:${t.slug}:${i}`, x: r.x + [6, 3, 9, 1, 11][n], y: r.y + 1, dir: "down",
        look: guides[count++ % 2], name: isCaptive ? "とらわれの たびびと" : "せんこうの ていさつ",
        talk: { slug: t.slug, file: "lab", index: i },
      });
    });
    t.flags.forEach((f, n) => {
      entities.push({
        kind: "monster", id: `f:${t.slug}:${f.id}`, x: r.x + [3, 9, 6][n], y: r.y + 4, slug: t.slug, level: t.recommendedLevel,
        name: `フラグの番人${"ABC"[n]}`, line: GUARD_LINES[n % 2], flag: { ...f, ura: false },
        look: { painter: "golem", body: n ? "#a88868" : "#8a92a8", accent: n ? "#b83838" : "#3870d0" },
      });
    });
  });
  g[h - 3][HALL] = ">";
  entities.push({ kind: "seal", x: HALL, y: h - 3, stairs: true }); // 魔王を倒すと解ける
  entities.push({
    kind: "monster", id: "lord", x: 18, y: 5, ...lordOf(topics), lord: true, level: 12,
    name: "魔王ゼロデイ", line: "", look: { painter: "lord", body: "#5a8a78", accent: "#5a2070" },
  });
  // 玉座の間の入口は1マスだけにして封印する
  for (const y of [9, 10]) for (const x of [17, 19]) g[y][x] = "#";
  entities.push({ kind: "seal", x: 18, y: 10 });
  return {
    id: "demon", name: "まおうの城", w: IW, h, theme: "demon", tiles: toRows(g), entities, places: [],
    warps: [
      { x: 18, y: h - 1, to: { map: "field", x: DEMON_AT.x + 1, y: DEMON_AT.y + 3, dir: "down" } },
      { x: HALL, y: h - 3, to: { map: "demonB1", x: HALL + 1, y: h - 3, dir: "right" } },
    ],
  };
}

function buildDemonB1(topics: TopicInfo[]): GameMap {
  const withUra = topics.filter((t) => t.ura);
  const { g, h, rows } = interior(withUra, true, false);
  const entities: Entity[] = [];
  withUra.forEach((t, k) => {
    const r = roomAt(k, rows);
    const left = k % 2 === 0;
    signAt(g, entities, r, left, `うらの ${t.number}の間`, `「${t.title}」の うらステージ『${t.ura!.title}』。レベル ${t.ura!.requiredLevel} から。`);
    entities.push({ kind: "seal", x: left ? 14 : 22, y: r.y + 3, slug: t.slug });
    for (let i = 0; i < t.uraTalks; i++) {
      entities.push({
        kind: "npc", id: `n:ura:${t.slug}:${i}`, x: r.x + [2, 5, 8, 10, 6, 4][i], y: r.y + 1, dir: "down",
        look: LOOKS.spirit, name: "さまよう たましい", talk: { slug: t.slug, file: "ura", index: i },
      });
    }
    t.ura!.flags.forEach((id, n) => {
      entities.push({
        kind: "monster", id: `u:${t.slug}:${id}`, x: r.x + [3, 9, 6][n], y: r.y + 4, slug: t.slug, level: t.ura!.requiredLevel,
        name: `うらの番人${"ABC"[n]}`, line: URA_GUARD_LINES[n % 2], flag: { id, label: `裏課題${n + 1}`, ura: true },
        look: { painter: "devil", body: n ? "#5848a0" : "#a83858", accent: n ? "#302870" : "#682050" },
      });
    });
  });
  g[h - 3][HALL] = "<";
  g[h - 1][18] = "#";
  return {
    id: "demonB1", name: "まおうの城 地下", w: IW, h, theme: "demon", tiles: toRows(g), entities, places: [],
    warps: [{ x: HALL, y: h - 3, to: { map: "demon", x: HALL + 1, y: h - 3, dir: "right" } }],
  };
}

export type World = Record<MapId, GameMap>;

export function buildWorld(topics: TopicInfo[]): World {
  return {
    field: buildField(topics), town: buildTown(topics), castle: buildCastle(topics), demon: buildDemon(topics), demonB1: buildDemonB1(topics),
  };
}

/** はじめての冒険は、王様の前から */
export const START: Spot = { map: "castle", x: 18, y: 6, dir: "up" };
/** メニューの「いどう」で飛べる場所 */
export const TRAVEL: { name: string; spot: Spot }[] = [
  { name: "おうさまの まえ", spot: START },
  { name: "まなびの町", spot: { map: "town", x: 2, y: 17, dir: "right" } },
  { name: "おしろの いりぐち", spot: { map: "castle", x: 18, y: 56, dir: "up" } },
  { name: "まおうの城", spot: { map: "demon", x: 18, y: 56, dir: "up" } },
];

/** 立ち入れないマス(壁・人・封印など)がないか、マップの整合を調べる。問題があれば文章で返す */
export function auditWorld(world: World): string[] {
  const issues: string[] = [];
  for (const m of Object.values(world)) {
    if (m.tiles.length !== m.h || m.tiles.some((r) => r.length !== m.w)) issues.push(`${m.id}: 大きさが合わない`);
    const block = new Set(m.entities.filter((e) => e.kind === "npc" || (e.kind === "monster" && !e.wander) || e.kind === "sign").map((e) => `${e.x},${e.y}`));
    const at = (x: number, y: number) => m.tiles[y]?.[x] ?? "x";
    const ok = (x: number, y: number) => WALKABLE.has(at(x, y)) && !block.has(`${x},${y}`);
    const from = Object.values(world).flatMap((o) => [...o.warps.map((w) => w.to), START]).filter((s) => s.map === m.id);
    from.push(...TRAVEL.map((t) => t.spot).filter((s) => s.map === m.id));
    if (!from.length) issues.push(`${m.id}: 入口がない`);
    for (const s of from) if (!ok(s.x, s.y)) issues.push(`${m.id}: 着地点 ${s.x},${s.y} に立てない`);
    const seen = new Set([`${from[0].x},${from[0].y}`]);
    const q = [[from[0].x, from[0].y]];
    const warp = new Set(m.warps.map((w) => `${w.x},${w.y}`));
    while (q.length) {
      const [x, y] = q.pop()!;
      if (warp.has(`${x},${y}`)) continue;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const k = `${x + dx},${y + dy}`;
        if (seen.has(k) || !(ok(x + dx, y + dy) || warp.has(k))) continue;
        seen.add(k);
        q.push([x + dx, y + dy]);
      }
    }
    const used = new Set<string>();
    for (const e of m.entities) {
      const k = `${e.x},${e.y}`;
      if (used.has(k)) issues.push(`${m.id}: ${k} に2つ重なっている`);
      used.add(k);
      if (e.kind !== "sign" && !WALKABLE.has(at(e.x, e.y))) issues.push(`${m.id}: ${"id" in e ? e.id : e.kind} が地形 ${at(e.x, e.y)} の上にいる`);
      if (![[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => seen.has(`${e.x + a},${e.y + b}`))) issues.push(`${m.id}: ${"id" in e ? e.id : e.kind} (${k}) に近づけない`);
    }
    for (const w of m.warps) if (m.id !== "field" && !seen.has(`${w.x},${w.y}`)) issues.push(`${m.id}: 出口 ${w.x},${w.y} に行けない`);
    for (const p of m.places) if (!m.warps.some((w) => w.x >= p.x && w.x < p.x + p.w && w.y >= p.y && w.y < p.y + p.h && seen.has(`${w.x},${w.y}`))) issues.push(`${p.name} に行けない`);
  }
  return issues;
}
