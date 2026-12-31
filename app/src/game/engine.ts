import { CHAR_W, charSprite, HERO, type Dir } from "./charArt";
import { WALKABLE, type Entity, type GameMap, type Monster, type Npc, type Seal, type Sign, type Spot, type World } from "./maps";
import { monsterSprite } from "./monsterArt";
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
const SYMBOL = 24;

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
  private pics = new Map<string, HTMLCanvasElement[]>();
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

  private draw(now: number) {
    const cv = this.canvas;
    const dpr = window.devicePixelRatio || 1;
    const [cw, ch] = [Math.round(cv.clientWidth * dpr), Math.round(cv.clientHeight * dpr)];
    if (!cw || !ch) return;
    if (cv.width !== cw || cv.height !== ch) [cv.width, cv.height] = [cw, ch];
    const g = cv.getContext("2d")!;
    g.imageSmoothingEnabled = false;
    const s = Math.max(1, Math.round(Math.min(cw / (19 * T), ch / (12.5 * T))));
    const [vw, vh] = [cw / s, ch / s];
    let pics = this.pics.get(this.map.id);
    if (!pics) this.pics.set(this.map.id, (pics = [paintMap(this.map, 0), paintMap(this.map, 1)]));
    const pic = pics[Math.floor(now / 520) % 2];
    const px = (this.fx + (this.x - this.fx) * this.t) * T;
    const py = (this.fy + (this.y - this.fy) * this.t) * T;
    const clamp = (c: number, view: number, size: number) => (view >= size ? (size - view) / 2 : Math.max(0, Math.min(size - view, c)));
    const ox = Math.round(clamp(px + 8 - vw / 2, vw, pic.width) * s) / s;
    const oy = Math.round(clamp(py + 8 - vh / 2, vh, pic.height) * s) / s;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = this.map.theme === "world" ? "#3888e0" : this.map.theme === "town" ? "#4ca038" : this.map.theme === "demon" ? "#0e0818" : "#141626";
    g.fillRect(0, 0, cw, ch);
    g.setTransform(s, 0, 0, s, -ox * s, -oy * s);
    g.drawImage(pic, 0, 0);

    const list: { y: number; f: () => void }[] = [];
    for (const p of this.map.places) list.push({ y: (p.y + p.h - 1) * T, f: () => g.drawImage(placeSprite1(p.kind), p.x * T - 2, p.y * T - 4) });
    for (const m of this.mobs) {
      const mx = (m.fx + (m.x - m.fx) * m.t) * T;
      const my = (m.fy + (m.y - m.fy) * m.t) * T;
      if (mx < ox - 48 || my < oy - 48 || mx > ox + vw + 48 || my > oy + vh + 48) continue;
      if (m.e.kind === "npc") {
        const n = m.e;
        const beat = Math.floor(now / 380 + m.hx) % 2;
        list.push({
          y: my,
          f: () => {
            shadow(g, mx, my);
            g.drawImage(charSprite(n.look, m.dir, beat), mx - (CHAR_W - T) / 2, my - 10);
            if (this.rules.unheard(n)) bubble(g, mx + 8, my - 13 + (Math.floor(now / 300 + m.hx) % 2));
          },
        });
      } else if (this.rules.alive(m.e)) {
        const e = m.e;
        const size = e.lord ? 40 : e.flag ? 28 : SYMBOL;
        const hop = Math.abs(Math.sin(now / 260 + m.hx)) * 2;
        list.push({
          y: my,
          f: () => {
            shadow(g, mx, my, size / 3.2);
            g.globalAlpha = m.sleep > now ? (Math.floor(now / 120) % 2 ? 0.35 : 0.75) : 1;
            g.drawImage(monsterSprite(e.look, size), Math.round(mx + 8 - (size + 4) / 2), Math.round(my + 15 - size - 2 - hop));
            g.globalAlpha = 1;
          },
        });
      }
    }
    for (const e of this.map.entities) {
      if (e.kind === "seal" && this.rules.sealed(e)) list.push({ y: e.y * T, f: () => sealDoor(g, e.x * T, e.y * T, now) });
    }
    const walk = this.t < 1 ? (this.t < 0.5 ? this.foot % 2 : (this.foot + 1) % 2) : Math.floor(now / 380) % 2;
    list.push({
      y: py + 0.5,
      f: () => {
        shadow(g, px, py);
        g.drawImage(charSprite(HERO, this.dir, walk), px - (CHAR_W - T) / 2, py - 10);
      },
    });
    list.sort((a, b) => a.y - b.y).forEach((d) => d.f());
    if (this.fade) {
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.fillStyle = `rgba(0,0,0,${Math.min(1, this.fade.t < 1 ? this.fade.t : 2 - this.fade.t)})`;
      g.fillRect(0, 0, cw, ch);
    }
  }
}

const places = new Map<string, HTMLCanvasElement>();
function placeSprite1(k: "town" | "castle" | "demon") {
  if (!places.has(k)) places.set(k, placeSprite(k));
  return places.get(k)!;
}

function shadow(g: CanvasRenderingContext2D, x: number, y: number, r = 6) {
  g.fillStyle = "rgba(10,10,40,.32)";
  g.beginPath();
  g.ellipse(x + 8, y + 13.5, r, r * 0.42, 0, 0, 7);
  g.fill();
}

/** まだ話を聞いていない人の「!」 */
function bubble(g: CanvasRenderingContext2D, x: number, y: number) {
  g.fillStyle = "#181028";
  g.fillRect(x - 5, y - 9, 10, 10);
  g.fillRect(x - 2, y + 1, 4, 2);
  g.fillStyle = "#fff8d8";
  g.fillRect(x - 4, y - 8, 8, 8);
  g.fillRect(x - 1, y, 2, 2);
  g.fillStyle = "#d02838";
  g.fillRect(x - 1, y - 7, 2, 4);
  g.fillRect(x - 1, y - 2, 2, 1);
}

function sealDoor(g: CanvasRenderingContext2D, x: number, y: number, now: number) {
  g.fillStyle = "#1a1028";
  g.fillRect(x, y - 8, 16, 24);
  g.fillStyle = "#5a4478";
  g.fillRect(x + 1, y - 7, 14, 22);
  g.fillStyle = "#3c2c58";
  g.fillRect(x + 7, y - 7, 2, 22);
  g.fillStyle = Math.floor(now / 400) % 2 ? "#e8b0ff" : "#b060f0";
  g.fillRect(x + 5, y + 1, 6, 6);
  g.fillRect(x + 7, y - 2, 2, 12);
  g.fillRect(x + 2, y + 3, 12, 2);
}
