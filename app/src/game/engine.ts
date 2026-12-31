import { CHAR_W, charSprite, HERO, type Dir } from "./charArt";
import { WALKABLE, type Entity, type GameMap, type Monster, type Npc, type Seal, type Sign, type Spot, type World } from "./maps";
import { monsterSprite } from "./monsterArt";
import { Px, ramp, shades } from "./pixels";
import { paintMap, placeSprite, T } from "./tileArt";

export type Hooks = {
  talk(n: Npc): void;
  sign(s: Sign): void;
  seal(s: Seal): void;
  battle(m: Monster, terrain: string): void;
  arrive(map: GameMap): void;
};
/** 進み具合によって変わる見え方。画面側(React)が答える */
export type Rules = {
  /** 倒した・提出済みなら false */
  alive(m: Monster): boolean;
  unheard(n: Npc): boolean;
  sealed(s: Seal): boolean;
};

const STEP_MS = 135;
const D: Record<Dir, [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const SYMBOL = 48;
/** 地図は、この大きさ(マス)ごとに区切って描く */
const CHUNK = 10;

type Mob = { e: Npc | Monster; hx: number; hy: number; x: number; y: number; fx: number; fy: number; t: number; next: number; dir: Dir; sleep: number };

/** マップの上を歩く部分。会話や戦闘の画面が開いている間は paused にする */
export class Engine {
  map: GameMap;
  x: number;
  y: number;
  dir: Dir;
  paused = false;
  private fx: number;
  private fy: number;
  private t = 1;
  private foot = 0;
  private held: Dir[] = [];
  private mobs: Mob[] = [];
  /** 描き終えた区画。最近使ったものほど後ろに並ぶ */
  private pics = new Map<string, HTMLCanvasElement>();
  private raf = 0;
  private last = 0;
  private fade: { t: number; to: Spot; switched: boolean } | null = null;
  private bumpWait = 0;

  constructor(private canvas: HTMLCanvasElement, private world: World, start: Spot, private hooks: Hooks, private rules: Rules) {
    this.map = world[start.map];
    [this.x, this.y, this.dir] = [start.x, start.y, start.dir];
    [this.fx, this.fy] = [this.x, this.y];
    this.enter(start);
  }

  start() {
    const loop = (now: number) => {
      const dt = Math.min(50, now - this.last);
      this.last = now;
      this.update(dt, now);
      this.draw(now);
      this.raf = requestAnimationFrame(loop);
    };
    this.last = performance.now();
    this.raf = requestAnimationFrame(loop);
  }
  stop() {
    cancelAnimationFrame(this.raf);
  }

  press(d: Dir) {
    this.held = [d, ...this.held.filter((h) => h !== d)];
  }
  release(d?: Dir) {
    this.held = d ? this.held.filter((h) => h !== d) : [];
  }

  /** 目の前の相手や物を調べる */
  act() {
    if (this.paused || this.fade || this.t < 1) return;
    const [dx, dy] = D[this.dir];
    const e = this.at(this.x + dx, this.y + dy);
    if (e) this.touch(e);
  }

  /** 暗転して別の場所へ */
  travel(to: Spot) {
    this.fade ??= { t: 0, to, switched: false };
  }

  /** 戦闘のあと、同じ相手がすぐ襲ってこないようにする */
  rest(id: string) {
    const m = this.mobs.find((q) => q.e.id === id);
    if (m) m.sleep = performance.now() + 4000;
  }

  private enter(to: Spot) {
    this.map = this.world[to.map];
    [this.x, this.y, this.dir, this.fx, this.fy, this.t] = [to.x, to.y, to.dir, to.x, to.y, 1];
    this.mobs = this.map.entities.flatMap((e, i) =>
      e.kind === "npc" || e.kind === "monster"
        ? [{ e, hx: e.x, hy: e.y, x: e.x, y: e.y, fx: e.x, fy: e.y, t: 1, next: 600 + i * 137, dir: e.kind === "npc" ? e.dir : ("down" as Dir), sleep: 0 }]
        : [],
    );
  }

  private tile(x: number, y: number) {
    return this.map.tiles[y]?.[x] ?? "x";
  }

  private mobAt(x: number, y: number): Mob | undefined {
    return this.mobs.find((m) => m.x === x && m.y === y && (m.e.kind === "npc" || this.rules.alive(m.e)));
  }

  private at(x: number, y: number): Entity | undefined {
    const m = this.mobAt(x, y);
    if (m) return m.e;
    return this.map.entities.find((e) => (e.kind === "sign" || (e.kind === "seal" && this.rules.sealed(e))) && e.x === x && e.y === y);
  }

  private touch(e: Entity) {
    if (e.kind === "npc") {
      const m = this.mobs.find((q) => q.e === e)!;
      m.dir = ({ up: "down", down: "up", left: "right", right: "left" } as const)[this.dir];
      this.hooks.talk(e);
    } else if (e.kind === "sign") this.hooks.sign(e);
    else if (e.kind === "seal") this.hooks.seal(e);
    else this.fight(e);
  }

  private fight(m: Monster) {
    this.release();
    const c = this.tile(this.x, this.y);
    const terrain = this.map.id !== "field" ? "i" : "ft".includes(c) ? (c === "t" ? "n" : "f") : c === "h" ? "m" : c === "b" || c === "r" || c === "," ? "." : c;
    this.hooks.battle(m, terrain);
  }

  private update(dt: number, now: number) {
    if (this.fade) {
      this.fade.t += dt / 260;
      if (this.fade.t >= 1 && !this.fade.switched) {
        this.fade.switched = true;
        this.enter(this.fade.to);
        this.hooks.arrive(this.map);
      }
      if (this.fade.t >= 2) this.fade = null;
      return;
    }
    if (this.t < 1) {
      this.t = Math.min(1, this.t + dt / STEP_MS);
      if (this.t === 1) {
        [this.fx, this.fy] = [this.x, this.y];
        const w = this.map.warps.find((q) => q.x === this.x && q.y === this.y);
        if (w) return this.travel(w.to);
      }
    }
    if (this.paused) return;
    if (this.t === 1 && this.held.length) {
      const d = this.held[0];
      this.dir = d;
      const [nx, ny] = [this.x + D[d][0], this.y + D[d][1]];
      const m = this.mobAt(nx, ny);
      const e = this.at(nx, ny);
      const asleep = !!m && m.sleep > now;
      if (e?.kind === "monster" && !asleep) return this.touch(e);
      const warp = this.map.warps.some((w) => w.x === nx && w.y === ny);
      if ((!e || asleep) && (warp || WALKABLE.has(this.tile(nx, ny)))) {
        [this.fx, this.fy, this.x, this.y, this.t] = [this.x, this.y, nx, ny, 0];
        this.foot++;
      } else if (now > this.bumpWait) {
        this.foot++;
        this.bumpWait = now + 200;
      }
    }
    for (const m of this.mobs) {
      if (m.t < 1) {
        m.t = Math.min(1, m.t + dt / 320);
        if (m.t === 1) [m.fx, m.fy] = [m.x, m.y];
        continue;
      }
      if (!m.e.wander || Math.abs(m.x - this.x) > 16 || Math.abs(m.y - this.y) > 12) continue;
      if (m.e.kind === "monster" && !this.rules.alive(m.e)) continue;
      m.next -= dt;
      if (m.next > 0 || m.sleep > now) continue;
      const foe = m.e.kind === "monster";
      m.next = foe ? 500 + Math.random() * 900 : 1500 + Math.random() * 3500;
      const near = foe && Math.hypot(this.x - m.x, this.y - m.y) < 4;
      let d = (["up", "down", "left", "right"] as Dir[])[Math.floor(Math.random() * 4)];
      if (near && Math.random() < 0.6) {
        const [dx, dy] = [this.x - m.x, this.y - m.y];
        d = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? "left" : "right") : dy < 0 ? "up" : "down";
      }
      const [nx, ny] = [m.x + D[d][0], m.y + D[d][1]];
      m.dir = d;
      const range = foe ? 2 : 1;
      if (Math.abs(nx - m.hx) > range || Math.abs(ny - m.hy) > range) continue;
      if (nx === this.x && ny === this.y) {
        if (foe && this.t === 1) return this.fight(m.e as Monster);
        continue;
      }
      const c = this.tile(nx, ny);
      if (!WALKABLE.has(c) || (foe && "rb".includes(c)) || (!foe && c !== "a" && c !== "g") || this.at(nx, ny)) continue;
      if (this.map.warps.some((w) => w.x === nx && w.y === ny)) continue;
      [m.fx, m.fy, m.x, m.y, m.t] = [m.x, m.y, nx, ny, 0];
    }
  }

  private chunk(cx: number, cy: number, frame: number) {
    const m = this.map;
    const area = { x: cx * CHUNK, y: cy * CHUNK, w: Math.min(CHUNK, m.w - cx * CHUNK), h: Math.min(CHUNK, m.h - cy * CHUNK) };
    // 動くもの(水・たいまつ・煙など)がない区画は、1枚で済ませる
    let moving = false;
    for (let y = Math.max(0, area.y - 3); y < Math.min(m.h, area.y + area.h + 3) && !moving; y++) {
      moving = /[~wloPu^]/.test(m.tiles[y].slice(Math.max(0, area.x - 3), area.x + area.w + 3));
    }
    const key = `${m.id}|${cx}|${cy}|${moving ? frame : 0}`;
    let c = this.pics.get(key);
    const fresh = !c;
    if (c) this.pics.delete(key);
    else c = paintMap(m, moving ? frame : 0, area);
    this.pics.set(key, c);
    if (this.pics.size > 90) this.pics.delete(this.pics.keys().next().value!);
    return { c, fresh };
  }

  /** 手が空いているときに、画面のすぐ外の区画を1枚ずつ先に描いておく */
  private prepare(x0: number, x1: number, y0: number, y1: number, frame: number) {
    for (let y = y0 - 1; y <= y1 + 1; y++) for (let x = x0 - 1; x <= x1 + 1; x++) {
      if (x < 0 || y < 0 || x * CHUNK >= this.map.w || y * CHUNK >= this.map.h) continue;
      if (this.chunk(x, y, frame).fresh || this.chunk(x, y, 1 - frame).fresh) return;
    }
  }

  private draw(now: number) {
    const cv = this.canvas;
    const dpr = window.devicePixelRatio || 1;
    const [cw, ch] = [Math.round(cv.clientWidth * dpr), Math.round(cv.clientHeight * dpr)];
    if (!cw || !ch) return;
    // 1ドットを画面の何ピクセルにするか。半端な倍率のときは大きめに描いて、表示で縮める
    const zoom = Math.max(1, Math.round(Math.min(cw / (19 * 16), ch / (12.5 * 16)))) / 2;
    const s = Math.ceil(zoom);
    const [bw, bh] = [Math.round((cw * s) / zoom), Math.round((ch * s) / zoom)];
    if (cv.width !== bw || cv.height !== bh) [cv.width, cv.height] = [bw, bh];
    const g = cv.getContext("2d")!;
    g.imageSmoothingEnabled = false;
    const [vw, vh] = [bw / s, bh / s];
    const [mw, mh] = [this.map.w * T, this.map.h * T];
    const px = (this.fx + (this.x - this.fx) * this.t) * T;
    const py = (this.fy + (this.y - this.fy) * this.t) * T;
    const clamp = (c: number, view: number, size: number) => (view >= size ? (size - view) / 2 : Math.max(0, Math.min(size - view, c)));
    const ox = Math.round(clamp(px + T / 2 - vw / 2, vw, mw) * s) / s;
    const oy = Math.round(clamp(py + T / 2 - vh / 2, vh, mh) * s) / s;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = this.map.theme === "world" ? "#3888e0" : this.map.theme === "town" ? "#4ca038" : this.map.theme === "demon" ? "#0e0818" : "#141626";
    g.fillRect(0, 0, bw, bh);
    g.setTransform(s, 0, 0, s, -ox * s, -oy * s);
    const frame = Math.floor(now / 520) % 2;
    const size = CHUNK * T;
    const [cx0, cx1] = [Math.max(0, Math.floor(ox / size)), Math.min(Math.ceil(this.map.w / CHUNK) - 1, Math.floor((ox + vw) / size))];
    const [cy0, cy1] = [Math.max(0, Math.floor(oy / size)), Math.min(Math.ceil(this.map.h / CHUNK) - 1, Math.floor((oy + vh) / size))];
    let painted = false;
    for (let y = cy0; y <= cy1; y++) for (let x = cx0; x <= cx1; x++) {
      const { c, fresh } = this.chunk(x, y, frame);
      painted ||= fresh;
      g.drawImage(c, x * size, y * size);
    }
    if (!painted) this.prepare(cx0, cx1, cy0, cy1, frame);

    const list: { y: number; f: () => void }[] = [];
    for (const p of this.map.places) list.push({ y: (p.y + p.h - 1) * T, f: () => g.drawImage(placeSprite1(p.kind), p.x * T - 4, p.y * T - (p.h === 3 ? 16 : 10)) });
    for (const m of this.mobs) {
      const mx = (m.fx + (m.x - m.fx) * m.t) * T;
      const my = (m.fy + (m.y - m.fy) * m.t) * T;
      if (mx < ox - 96 || my < oy - 96 || mx > ox + vw + 96 || my > oy + vh + 96) continue;
      if (m.e.kind === "npc") {
        const n = m.e;
        const beat = Math.floor(now / 380 + m.hx) % 2;
        list.push({
          y: my,
          f: () => {
            shadow(g, mx, my);
            g.drawImage(charSprite(n.look, m.dir, beat), mx - (CHAR_W - T) / 2, my - 24);
            if (this.rules.unheard(n)) bubble(g, mx + 16, my - 24 + (Math.floor(now / 300 + m.hx) % 2));
          },
        });
      } else if (this.rules.alive(m.e)) {
        const e = m.e;
        const size = e.lord ? 80 : e.flag ? 56 : SYMBOL;
        const hop = Math.abs(Math.sin(now / 260 + m.hx)) * 4;
        list.push({
          y: my,
          f: () => {
            shadow(g, mx, my, size / 3.2);
            g.globalAlpha = m.sleep > now ? (Math.floor(now / 120) % 2 ? 0.35 : 0.75) : 1;
            g.drawImage(monsterSprite(e.look, size), Math.round(mx + T / 2 - (size + 4) / 2), Math.round(my + 30 - size - 2 - hop));
            g.globalAlpha = 1;
          },
        });
      }
    }
    for (const e of this.map.entities) {
      if (e.kind === "seal" && this.rules.sealed(e)) list.push({ y: e.y * T, f: () => (e.stairs ? sealLid : sealDoor)(g, e.x * T, e.y * T, now) });
    }
    const walk = this.t < 1 ? (this.t < 0.5 ? this.foot % 2 : (this.foot + 1) % 2) : Math.floor(now / 380) % 2;
    list.push({
      y: py + 0.5,
      f: () => {
        shadow(g, px, py);
        g.drawImage(charSprite(HERO, this.dir, walk), px - (CHAR_W - T) / 2, py - 24);
      },
    });
    list.sort((a, b) => a.y - b.y).forEach((d) => d.f());
    if (this.fade) {
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.fillStyle = `rgba(0,0,0,${Math.min(1, this.fade.t < 1 ? this.fade.t : 2 - this.fade.t)})`;
      g.fillRect(0, 0, bw, bh);
    }
  }
}

/* 立っているものの絵 */
const places = new Map<string, HTMLCanvasElement>();
function placeSprite1(k: "town" | "castle" | "demon") {
  if (!places.has(k)) places.set(k, placeSprite(k));
  return places.get(k)!;
}

function shadow(g: CanvasRenderingContext2D, x: number, y: number, r = 12) {
  g.fillStyle = "rgba(10,10,40,.32)";
  // 縁がなめらかになりすぎないよう、横線を重ねてドットの楕円にする
  const h = Math.round(r * 0.42);
  for (let j = -h; j <= h; j++) {
    const w = Math.round(r * Math.sqrt(1 - (j / (h + 0.5)) ** 2));
    g.fillRect(Math.round(x) + T / 2 - w, Math.round(y) + 27 + j, w * 2, 1);
  }
}

const drawn = new Map<string, HTMLCanvasElement>();
const cached = (key: string, w: number, h: number, f: (p: Px) => void) => {
  let c = drawn.get(key);
  if (!c) {
    const p = new Px(w, h);
    f(p);
    drawn.set(key, (c = p.canvas()));
  }
  return c;
};

/** まだ話を聞いていない人の「!」 */
function bubble(g: CanvasRenderingContext2D, x: number, y: number) {
  const pic = cached("bubble", 22, 26, (p) => {
    const paper = ramp("#ffffff", "#fffdf0", "#fff6d4", "#ecd8a4", "#c0a468");
    p.poly([[4, 1], [18, 1], [21, 4], [21, 16], [18, 19], [14, 19], [11, 24], [8, 19], [4, 19], [1, 16], [1, 4]], paper, 0.86, 0.3);
    const red = shades("#e02c40");
    p.poly([[9, 4], [13.4, 4], [12.4, 12], [10, 12]], red, 0.7);
    p.ball(11.2, 15.2, 1.7, 1.7, red);
    p.outline();
  });
  g.drawImage(pic, Math.round(x - 11), Math.round(y - 18));
}

const SEAL_STONE = ramp("#a890c8", "#7c64a0", "#584478", "#3c2c58", "#221636");
const GLOW = [ramp("#f4e0ff", "#d8a0ff", "#a858e8", "#7830c0", "#481880"), ramp("#ffffff", "#f4d8ff", "#d898ff", "#a050f0", "#6020b0")];
/** 封印の紋章: 二重の輪と星 */
function crest(p: Px, cy: number, glow: typeof SEAL_STONE) {
  for (let k = 0; k < 90; k++) {
    const t = (k / 90) * 6.283;
    p.set(16 + Math.cos(t) * 8, cy + Math.sin(t) * 8, glow[k % 9 ? 2 : 0]);
    p.set(16 + Math.cos(t) * 5.6, cy + Math.sin(t) * 5.6, glow[3]);
  }
  for (let k = 0; k < 5; k++) {
    const [t, u] = [(k * 72 - 90) / 57.3, ((k + 2) * 72 - 90) / 57.3];
    p.limb(16 + Math.cos(t) * 7.4, cy + Math.sin(t) * 7.4, 16 + Math.cos(u) * 7.4, cy + Math.sin(u) * 7.4, 0.5, 0.5, glow);
  }
  p.ball(16, cy, 2.4, 2.4, glow, 0, 0.2);
}

/** 封印の扉。まんなかの紋章が明滅する */
function sealDoor(g: CanvasRenderingContext2D, x: number, y: number, now: number) {
  const lit = Math.floor(now / 400) % 2;
  const pic = cached(`seal${lit}`, T, 48, (p) => {
    const iron = ramp("#d8c8f0", "#9888b8", "#685888", "#443860", "#281c40");
    const glow = GLOW[lit];
    p.dot(0, 0, 32, 48, SEAL_STONE[4]);
    p.poly([[1, 1], [31, 1], [31, 48], [1, 48]], SEAL_STONE, 0.72);
    p.dot(4, 4, 24, 44, SEAL_STONE[4]);
    p.grain = 0.12;
    p.poly([[5, 5], [15.5, 5], [15.5, 47], [5, 47]], iron, 0.55);
    p.poly([[16.5, 5], [27, 5], [27, 47], [16.5, 47]], iron, 0.48);
    p.grain = 0;
    for (const j of [9, 36]) p.dot(5, j, 22, 3, iron[3]), p.dot(5, j, 22, 1, iron[1]), [7, 13, 19, 25].forEach((i) => p.set(i, j + 1, iron[0]));
    p.ball(16, 24, 9, 9, [SEAL_STONE[3], SEAL_STONE[4], SEAL_STONE[4], SEAL_STONE[4], SEAL_STONE[4]]);
    crest(p, 24, glow);
    if (lit) for (const [i, j] of [[4, 14], [27, 18], [8, 34], [24, 31], [16, 12]]) p.set(i, j, glow[1]);
  });
  g.drawImage(pic, x, y - 16);
}

/** 封印された階段。石のふたの上で、紋章が明滅する */
function sealLid(g: CanvasRenderingContext2D, x: number, y: number, now: number) {
  const lit = Math.floor(now / 400) % 2;
  const pic = cached(`lid${lit}`, T, T, (p) => {
    p.dot(0, 0, 32, 32, SEAL_STONE[4]);
    p.grain = 0.12;
    p.poly([[1, 1], [31, 1], [31, 31], [1, 31]], SEAL_STONE, 0.72);
    p.poly([[4, 4], [28, 4], [28, 28], [4, 28]], SEAL_STONE, 0.45);
    p.grain = 0;
    p.dot(1, 1, 30, 1, SEAL_STONE[0]);
    p.dot(3, 3, 26, 1, SEAL_STONE[4]);
    p.dot(3, 3, 1, 26, SEAL_STONE[4]);
    p.dot(3, 28, 26, 1, SEAL_STONE[1]);
    p.dot(28, 3, 1, 26, SEAL_STONE[1]);
    p.ball(16, 16, 9, 9, [SEAL_STONE[3], SEAL_STONE[4], SEAL_STONE[4], SEAL_STONE[4], SEAL_STONE[4]]);
    crest(p, 16, GLOW[lit]);
    if (lit) for (const [i, j] of [[6, 7], [25, 6], [7, 25], [26, 24]]) p.set(i, j, GLOW[1][1]);
  });
  g.drawImage(pic, x, y);
}
