import { fine, Px, ramp, shades, type Ramp, type RGB } from "./pixels";

export type Dir = "down" | "up" | "left" | "right";

/** 人物の見た目。色と部品の組み合わせで、町の人から兵士まで描き分ける */
export type CharLook = {
  skin?: string;
  hair: string;
  /** 髪型 */
  style: "short" | "long" | "bun" | "bald" | "spiky";
  top: string;
  bottom: string;
  /** すその長い服 */
  robe?: boolean;
  hat?: "cap" | "helm" | "hood" | "crown" | "band" | "wizard" | "kerchief";
  hatColor?: string;
  cape?: string;
  beard?: string;
  spear?: boolean;
};

export const CHAR_W = 36;
export const CHAR_H = 54;
/** 頭の上(とがった髪・ぼうし・かぶと飾り)のための余白 */
const HEAD_ROOM = 6;

const INK: RGB = [28, 18, 44];
const BOOTS = shades("#6a4428");
const GOLD = shades("#e8b838");
const STEEL = ramp("#ffffff", "#d8e4f4", "#a4b4cc", "#6c7c9c", "#3c4864");
const WOOD = shades("#8a5a30");

/** 左右の足を frame で入れ替える。横向きは左向きを描き、右向きは裏返して使う */
function draw(l: CharLook, dir: Dir, frame: number): Px {
  const p = new Px(CHAR_W, CHAR_H, 1, 0, -HEAD_ROOM);
  const skin = shades(l.skin ?? "#f0b888");
  const hair = shades(l.hair);
  const top = shades(l.top);
  const bot = shades(l.bottom);
  const hat = shades(l.hatColor ?? "#888888");
  const cape = l.cape ? shades(l.cape) : null;
  const side = dir === "left" || dir === "right";
  const up = dir === "up";
  const s = frame % 2 ? 1 : -1;
  const T = fine(top);
  const hf = fine(hair);
  const armored = l.hat === "helm";

  // ---------------------------------------------- 体の後ろにあるもの
  if (cape && !up) {
    if (side) p.poly([[17, 23], [23, 24], [27 + s, 43], [18, 42]], cape, 0.5);
    else p.poly([[9, 24], [27, 24], [30, 42 + s], [24, 43], [18, 41], [12, 43], [6, 42 - s]], cape, 0.36);
  }
  if (l.style === "long" && !up) {
    if (side) p.poly([[17, 8], [28, 9], [29, 22], [27, 30], [20, 29]], hair, 0.5);
    else p.poly([[7, 10], [29, 10], [30, 24], [28, 31], [22, 29], [14, 29], [8, 31], [6, 24]], hair, 0.4);
  }

  // ---------------------------------------------- 足
  if (!l.robe) {
    const leg = (x0: number, x1: number, lift: number, c: Ramp, b: Ramp) => {
      p.limb(x0, 35, x1, 42 - lift, 2.9, 2.3, c);
      p.limb(x1, 42.4 - lift, x1, 44 - lift, 2.2, 2.2, b);
      p.ball(side ? x1 - 1.2 : x1, 45 - lift, side ? 3.4 : 2.8, 1.7, b);
      p.dot(x1 - 2.4, 40.4 - lift, 5, 1, b[1]);
    };
    if (side) leg(18.5, 18 - s * 3.4, s > 0 ? 0 : 1, [bot[2], bot[3], bot[3], bot[4], bot[4]], [BOOTS[2], BOOTS[3], BOOTS[3], BOOTS[4], BOOTS[4]]), leg(17.5, 18 + s * 3.4, s > 0 ? 1 : 0, bot, BOOTS);
    else leg(14, 13.5, s > 0 ? 2.4 : 0, bot, BOOTS), leg(22, 22.5, s > 0 ? 0 : 2.4, bot, BOOTS);
  }

  // ---------------------------------------------- 胴
  if (l.robe) {
    const hem = side ? [[11, 24], [24, 24], [27, 43], [9, 43]] : [[10, 24], [26, 24], [29, 43], [7, 43]];
    p.ball(18 - (side ? 2 + s * 3 : 5), 44, 3.4, 2, BOOTS), p.ball(18 + (side ? s * 3 : 5), 44, 3.4, 2, BOOTS);
    p.poly(hem, top, 0.66, 0.28);
    // ひだ
    for (let k = 0; k < 5; k++) {
      const x0 = (side ? 14 : 13) + k * (side ? 2 : 2.4);
      const x1 = (side ? 11 : 9.5) + k * (side ? 3.6 : 4.3) + s * 0.6;
      for (let y = 34; y < 43; y++) p.set(x0 + ((x1 - x0) * (y - 34)) / 9, y, T[k % 2 ? 2 : 7]);
    }
    const bf = fine(bot);
    for (let x = side ? 10 : 8; x < (side ? 27 : 29); x++) p.set(x, 41, bf[x % 3 ? 2 : 4]), p.set(x, 42, bf[5]), p.set(x, 43, bf[7]);
    p.dot(side ? 11 : 10, 32, side ? 13 : 16, 2, bot[2]), p.dot(side ? 11 : 10, 32, side ? 13 : 16, 1, bot[1]);
    if (!up && !side) p.dot(17, 34, 2, 6, bot[2]), p.dot(17, 34, 1, 6, bot[1]);
    if (!up && !side) for (const y of [26, 29]) p.set(18, y, bot[0]), p.set(18, y + 1, bot[3]);
  } else {
    p.poly(side ? [[12, 23], [23, 23], [23, 36], [12, 36]] : [[10, 23], [26, 23], [25, 36], [11, 36]], top, 0.7, 0.3);
    p.dot(side ? 12 : 11, 33, side ? 11 : 14, 3, BOOTS[2]), p.dot(side ? 12 : 11, 33, side ? 11 : 14, 1, BOOTS[1]), p.dot(side ? 12 : 11, 35, side ? 11 : 14, 1, BOOTS[4]);
    if (!up) p.dot(side ? 12 : 16, 32.6, side ? 2 : 4, 4, GOLD[2]), !side && (p.dot(16, 33, 4, 1, GOLD[0]), p.dot(17, 34, 2, 1, BOOTS[4]));
    if (armored) {
      p.ball(side ? 17 : 18, 27, side ? 6 : 7.6, 5.4, shades(l.top), 0, 0.12);
      if (!side && !up) p.poly([[18, 24], [20, 27], [18, 31], [16, 27]], GOLD, 0.8);
      p.dot(side ? 12 : 11, 31, side ? 11 : 14, 1, T[7]);
    } else if (!up && !side) {
      // えりと合わせ目、服のしわ
      p.poly([[14, 23], [22, 23], [18, 27]], skin, 0.45);
      p.dot(18, 27, 1, 6, T[7]), p.set(17, 28, T[1]), p.set(17, 30, T[1]);
      p.dot(12, 31, 3, 1, T[6]), p.dot(22, 30, 3, 1, T[7]);
    }
  }

  // ---------------------------------------------- 腕
  const arm = (x0: number, y0: number, x1: number, y1: number, c: Ramp) => {
    p.limb(x0, y0, x1, y1, 2.7, 2.3, c);
    p.ball(x1, y1 + 1.8, 2.1, 2, skin);
    p.dot(x1 - 2, y1 - 0.4, 4, 1, l.robe ? bot[1] : c[3]);
  };
  if (side) {
    arm(17.5, 26, 17.5 - s * 3.6, 33, top);
    if (armored) p.ball(17.5, 25, 3.6, 3, hat);
  } else {
    arm(9.6, 26, 7.6, 33 - s * 1.2, top);
    arm(26.4, 26, 28.4, 33 + s * 1.2, [top[1], top[2], top[3], top[3], top[4]]);
    if (armored) p.ball(9.6, 25, 3.7, 3, hat), p.ball(26.4, 25, 3.7, 3, hat);
  }
  if (cape && up) {
    p.poly([[9, 23], [27, 23], [30, 42 + s], [24, 43], [18, 41], [12, 43], [6, 42 - s]], cape, 0.62, 0.3);
    const c = fine(cape);
    for (const [x0, x1] of [[13, 11], [18, 18], [23, 25]]) for (let y = 27; y < 42; y++) p.set(x0 + ((x1 - x0) * (y - 27)) / 15, y, c[7]), p.set(x0 + ((x1 - x0) * (y - 27)) / 15 - 1, y, c[1]);
  } else if (cape) {
    if (side) p.limb(14, 23.5, 22, 23.5, 1.7, 1.9, cape);
    else p.limb(10, 23.6, 26, 23.6, 1.8, 1.8, cape), p.ball(18, 24.4, 1.9, 1.9, GOLD);
  }

  // ---------------------------------------------- 頭
  const hx = side ? 17 : 18;
  p.dot(hx - 2, 21, 5, 3, skin[3]);
  if (up) p.ball(hx, 12.5, 10, 10, skin);
  else {
    p.ball(hx, 12, 10, 10, skin, 0, 0.14);
    p.ball(hx - (side ? 2 : 0), 16.6, side ? 7.6 : 8.4, 5.6, skin, 0, 0.16);
  }
  const face = fine(skin);
  if (!up && !side) {
    for (const x of [7.6, 28.4]) p.ball(x, 14.6, 1.7, 2.4, skin);
    for (const [x, look] of [[13, 1], [22, 0]]) {
      // 目: 上まぶた・瞳・光
      p.dot(x, 11, 3, 1, INK);
      p.dot(x, 12, 3, 5, [255, 255, 255]);
      p.dot(x + look - (look ? 0 : 0), 12, 2, 5, INK);
      p.dot(x + look, 14, 2, 2, [74, 60, 120]);
      p.set(x + look, 12, [255, 255, 255]);
      p.dot(x, 9, 3, 1, hf[6]);
    }
    p.dot(11, 17, 2, 1, [246, 160, 136]), p.dot(25, 17, 2, 1, [240, 144, 124]);
    p.set(18, 16, face[6]), p.set(18, 15, face[5]);
    p.dot(16, 19, 4, 1, [176, 84, 76]), p.dot(17, 20, 2, 1, face[6]);
  } else if (side) {
    p.dot(9, 11, 3, 1, INK), p.dot(9, 12, 2, 5, INK), p.dot(11, 12, 1, 4, [255, 255, 255]), p.set(9, 12, [255, 255, 255]), p.dot(9, 14, 2, 2, [74, 60, 120]);
    p.dot(9, 9, 3, 1, hf[6]);
    p.ball(7, 15.6, 1.4, 1.3, skin), p.dot(11, 17, 2, 1, [246, 160, 136]), p.dot(9, 19, 3, 1, [176, 84, 76]);
    p.ball(20, 14.6, 2, 2.6, skin), p.dot(20, 14, 1, 2, face[6]);
  }

  // ---------------------------------------------- 髪(毛の束を重ねる)
  const lock = (x0: number, y0: number, x1: number, y1: number, w = 2.4, w2 = 0.5) => p.limb(x0, y0, x1, y1, w, w2, hair);
  if (l.style !== "bald") {
    if (up) {
      p.ball(hx, 11.6, 10.8, 10.8, hair);
      for (let k = -4; k <= 4; k++) lock(hx + k * 1.6, 5, hx + k * 2.3, 21 - Math.abs(k) * 0.6, 1.5, 0.7);
      for (let k = -5; k <= 5; k++) p.set(hx + k * 1.6, 7 + Math.abs(k) * 0.4, hf[0]), p.set(hx + k * 1.6 + 1, 7.6 + Math.abs(k) * 0.4, hf[1]);
    } else if (side) {
      p.ball(20.5, 9.6, 8.8, 9, hair);
      p.ball(17, 5.6, 9.6, 4.6, hair);
      for (const [a, b, c, d] of [[12, 4, 8, 10], [15, 4, 12, 10], [18, 5, 16, 11.5], [24, 6, 27, 17], [22, 8, 24, 20], [20, 9, 21, 12]]) lock(a, b, c, d, 2.2);
      for (let k = 0; k < 7; k++) p.set(11 + k * 2, 5 + (k % 2) * 0.6 + Math.abs(k - 3) * 0.3, hf[0]);
    } else {
      p.ball(18, 5.8, 10.6, 5, hair);
      lock(9.4, 6, 7.6, 16, 2.4, 0.9), lock(26.6, 6, 28.4, 16, 2.4, 0.9);
      for (const [a, b] of [[11, 10.4], [14, 13.4], [17.4, 17], [21, 21.4], [25, 25.4]]) lock(a + (18 - a) * 0.25, 3.4, b, 9.6, 2.3, 0.6);
      for (let k = 0; k < 9; k++) p.set(11 + k * 1.7, 4.6 + (k % 2) * 0.8 + Math.abs(k - 4) * 0.25, hf[k < 6 ? 0 : 1]);
    }
  }
  if (l.style === "long") {
    if (up) for (let k = -4; k <= 4; k++) lock(hx + k * 2.2, 14, hx + k * 2.5, 30 - Math.abs(k) * 0.5, 1.8, 0.9);
    else if (side) lock(24, 12, 26, 29, 2.8, 1), lock(21, 14, 22, 28, 2.2, 0.8);
    else lock(8, 11, 7, 28, 2.3, 0.9), lock(28, 11, 29, 28, 2.3, 0.9);
  } else if (l.style === "bun") {
    const [bx, by] = side ? [27, 5.4] : [18, 1.6];
    p.ball(bx, by + 1, 4, 3.6, hair);
    p.dot(bx - 2, by - 1, 3, 1, hf[0]), p.dot(bx - 1, by + 2, 3, 1, hf[7]);
  } else if (l.style === "spiky") {
    const tips = side
      ? [[10, 5, 5, 3], [13, 3, 10, -2], [18, 3, 18, -3], [22, 4, 26, -1], [25, 8, 31, 5], [26, 12, 31, 12], [25, 16, 29, 19]]
      : [[9, 7, 4, 4], [12, 4, 8, -1], [17, 3, 16, -3], [22, 4, 25, -2], [26, 6, 31, 2], [27, 10, 31, 10], [9, 10, 5, 11]];
    for (const [a, b, c, d] of tips) lock(a, b + 1, c, d + 1, 2.8, 0.4);
  }
  if (l.beard && !up) {
    const b = shades(l.beard);
    const strands = side ? [[9, 19, 9, 25], [12, 19, 11, 27], [15, 18, 14, 25], [18, 17, 17, 22]] : [[11, 17, 13, 24], [14, 19, 15, 27], [18, 20, 18, 29], [22, 19, 21, 27], [25, 17, 23, 24]];
    for (const [x0, y0, x1, y1] of strands) p.limb(x0, y0, x1, y1, 2.3, 0.8, b);
    if (side) p.limb(8, 18, 12, 18, 1.2, 1, b);
    else p.limb(17.6, 17.8, 13, 18.8, 1.5, 0.7, b), p.limb(18.4, 17.8, 23, 18.8, 1.5, 0.7, b), p.dot(17, 20, 3, 1, [150, 70, 66]);
  }

  // ---------------------------------------------- かぶりもの
  if (l.hat === "helm") {
    p.ball(hx, 7.6, 11, 8.6, hat);
    if (up) p.poly([[7, 8], [29, 8], [27, 19], [9, 19]], hat, 0.62);
    else if (side) p.poly([[17, 7], [28, 8], [27, 20], [18, 18]], hat, 0.6);
    else {
      p.poly([[6.6, 9], [10, 9], [11, 19], [8, 17]], hat, 0.72), p.poly([[26, 9], [29.4, 9], [28, 17], [25, 19]], hat, 0.5);
      p.poly([[16.6, 9], [19.4, 9], [18.6, 16], [17.4, 16]], hat, 0.85);
    }
    const f = fine(hat);
    if (up) p.dot(8, 9, 21, 2, f[2]), p.dot(8, 11, 21, 1, f[7]);
    else if (side) p.dot(6, 8, 13, 2, f[2]), p.dot(6, 10, 13, 1, f[7]);
    else p.dot(7, 8, 22, 2, f[2]), p.dot(7, 10, 22, 1, f[7]);
    for (const x of side ? [9, 14, 24] : [9, 14, 21, 26]) p.set(x, 8, GOLD[1]), p.set(x, 9, GOLD[3]);
    const plume = shades(l.hatColor === "#f0c840" ? "#e04040" : "#d84848");
    if (side) p.limb(17, 0.8, 24, 1.6, 1.8, 2.2, plume), p.limb(24, 2, 29, 9, 2.2, 0.6, plume);
    else p.limb(18, 5, 18, 0, 1.6, 2, plume), p.limb(18, 0.6, 20 + s, 3, 1.6, 0.6, plume);
  } else if (l.hat === "cap" || l.hat === "kerchief") {
    p.ball(hx, 5.6, 11, 6, hat);
    const f = fine(hat);
    if (l.hat === "cap") {
      if (!up) p.ball(side ? 10 : 18, 9.4, side ? 8 : 11.4, 1.8, hat, 0, -0.16);
      p.ball(hx, 0.4, 1.6, 1.3, hat);
      for (const x of [-5, 0, 5]) for (let y = 2; y < 8; y++) p.set(hx + x * (0.4 + y * 0.09), y, f[6]);
    } else {
      p.dot(hx - 10, 8, 21, 2, f[2]), p.dot(hx - 10, 10, 21, 1, f[6]);
      for (let k = 0; k < 6; k++) p.set(hx - 8 + k * 3, 4 + (k % 2) * 2, [232, 120, 120]);
      if (up) p.poly([[14, 9], [22, 9], [24, 17], [18, 14], [12, 17]], hat, 0.7);
      else if (side) p.poly([[24, 8], [30, 13], [27, 17], [23, 12]], hat, 0.6);
    }
  } else if (l.hat === "band") {
    const f = fine(hat);
    const [x0, ww] = side ? [7, 22] : [7, 23];
    for (let i = 0; i < ww; i++) {
      const y = 7.4 + (side ? i * 0.09 : Math.abs(i - 11) * -0.06);
      p.set(x0 + i, y, f[1]), p.set(x0 + i, y + 1, f[i % 4 ? 3 : 5]), p.set(x0 + i, y + 2, f[6]);
    }
    if (!up && !side) p.ball(18, 8.6, 2.5, 2.4, GOLD), p.ball(18, 8.6, 1.6, 1.6, shades("#58d0f0"));
    if (side || up) p.limb(side ? 28 : 18, 10, (side ? 31 : 20) + s, 17, 1.3, 0.7, hat), p.limb(side ? 28 : 18, 10, (side ? 28 : 16) + s, 18, 1.1, 0.6, hat);
  } else if (l.hat === "crown") {
    p.poly([[7, 9], [7, 1], [11, 5], [14, -1], [18, 4], [22, -1], [25, 5], [29, 1], [29, 9]].map(([x, y]) => [x - (side ? 1 : 0), y]), GOLD, 0.8);
    p.dot(7, 7, 22, 1, GOLD[0]), p.dot(7, 8, 22, 2, GOLD[3]);
    for (const [x, c] of [[11, "#40a0e8"], [18, "#e83858"], [25, "#40b060"]] as const) p.ball(x, 6.6, 1.6, 1.6, shades(c));
    for (const x of [7, 14, 22, 29]) p.ball(x, x === 7 || x === 29 ? 1 : 0.4, 1.3, 1.3, GOLD);
  } else if (l.hat === "hood") {
    p.ball(hx + (side ? 2 : 0), 8, 12, 9.4, hat);
    if (up) p.poly([[6, 8], [30, 8], [28, 24], [8, 24]], hat, 0.6);
    else {
      if (side) p.poly([[17, 6], [30, 9], [29, 24], [18, 23]], hat, 0.55);
      else p.poly([[6, 7], [11, 8], [10, 18], [12, 24], [7, 23]], hat, 0.66), p.poly([[25, 8], [30, 7], [29, 23], [24, 24], [26, 18]], hat, 0.45);
      // 顔を出す
      const [fx, rx] = side ? [12, 6.2] : [18, 7.6];
      p.ball(fx, 14, rx, 6.6, skin, 0, 0.02);
      for (const x of side ? [9] : [13, 21]) p.dot(x, 11, 3, 1, INK), p.dot(x + (x === 13 ? 1 : 0), 12, 2, 4, INK), p.set(x + (x === 13 ? 1 : 0), 12, [255, 255, 255]);
      p.dot(side ? 9 : 17, 18, 3, 1, [150, 80, 90]);
    }
  } else if (l.hat === "wizard") {
    p.poly([[hx - 8, 7], [hx - 3, 0], [hx + 4, -2], [hx + 9, 1], [hx + 5, 2], [hx + 8, 7]], hat, 0.7);
    p.ball(hx, 8, 14.6, 2.9, hat);
    p.dot(hx - 8, 5, 17, 2, GOLD[2]), p.dot(hx - 8, 5, 17, 1, GOLD[0]);
    for (const [x, y] of [[-3, 3], [3, 1]]) p.set(hx + x, y, GOLD[0]), p.set(hx + x + 1, y, GOLD[1]);
  }
  if (l.spear) {
    const x = side ? 12 - s * 1 : up ? 5 : 31;
    p.limb(x, 7, x, 44, 0.9, 0.9, WOOD);
    p.poly([[x, -1], [x + 2.6, 5], [x, 9], [x - 2.6, 5]], STEEL, 0.85), p.dot(x, 1, 1, 7, STEEL[3]);
    p.dot(x - 2, 8, 5, 2, shades("#d84848")[2]);
    p.ball(x, side ? 33 : 34, 2.1, 2, skin);
  }
  p.outline();
  return p;
}

const cache = new Map<string, HTMLCanvasElement>();

export function charSprite(l: CharLook, dir: Dir, frame: number): HTMLCanvasElement {
  const key = `${JSON.stringify(l)}|${dir}|${frame % 2}`;
  let c = cache.get(key);
  if (!c) {
    if (dir === "right") {
      // 右向きは左向きを裏返す
      const src = charSprite(l, "left", frame);
      c = document.createElement("canvas");
      c.width = CHAR_W;
      c.height = CHAR_H;
      const x = c.getContext("2d")!;
      x.translate(CHAR_W, 0);
      x.scale(-1, 1);
      x.drawImage(src, 0, 0);
    } else c = draw(l, dir, frame).canvas();
    cache.set(key, c);
  }
  return c;
}

export const HERO: CharLook = {
  hair: "#5a3820", style: "spiky", top: "#2858c8", bottom: "#e8e0d0", cape: "#c02838", hat: "band", hatColor: "#e8b830",
};

const HAIRS = ["#5a3820", "#c88838", "#2a2430", "#a84828", "#d8c060", "#786888"];
const SKINS = ["#f0b888", "#e8a878", "#c88858", "#f4c8a0"];
const CLOTH = ["#3878b8", "#c84848", "#48a058", "#d09030", "#8858b0", "#38a0a0", "#c86898", "#7a6a50"];

/** 町の人。番号ごとに違う見た目になる */
export function townLook(n: number): { look: CharLook; name: string } {
  const pick = <T,>(a: T[], k: number) => a[(n * k + (n >> 2)) % a.length];
  const base = { hair: pick(HAIRS, 5), skin: pick(SKINS, 3), top: pick(CLOTH, 3), bottom: pick(CLOTH, 5) };
  const kinds: { name: string; look: Partial<CharLook> }[] = [
    { name: "まちの むすめ", look: { style: "long", robe: true } },
    { name: "まちの おとこ", look: { style: "short" } },
    { name: "しょうにん", look: { style: "short", hat: "cap", hatColor: "#c07028", robe: false, beard: "#6a4428" } },
    { name: "おばあさん", look: { style: "bun", hair: "#d8d8e0", robe: true } },
    { name: "しょうねん", look: { style: "spiky" } },
    { name: "がくしゃ", look: { style: "short", hat: "wizard", hatColor: "#4858a8", robe: true, top: "#5868b8" } },
    { name: "おじいさん", look: { style: "bald", beard: "#e8e8f0", robe: true } },
    { name: "たびの せんし", look: { style: "short", hat: "band", hatColor: "#c03838", cape: "#386848" } },
    { name: "パンやの おかみ", look: { style: "bun", hat: "kerchief", hatColor: "#f0f0f0", robe: true } },
  ];
  const k = kinds[n % kinds.length];
  return { name: k.name, look: { ...base, style: "short", ...k.look } };
}

export function castleLook(n: number): { look: CharLook; name: string } {
  const kinds: { name: string; look: CharLook }[] = [
    { name: "しろの へいし", look: { hair: "#5a3820", style: "short", top: "#8890b0", bottom: "#485078", hat: "helm", hatColor: "#a0a8c0", spear: true } },
    { name: "まもりの きし", look: { hair: "#c88838", style: "short", top: "#c8d0e0", bottom: "#707898", hat: "helm", hatColor: "#d8b040", cape: "#3050b0" } },
    { name: "きゅうてい がくしゃ", look: { hair: "#786888", style: "short", top: "#7848a0", bottom: "#d8b040", robe: true, beard: "#d0d0d8" } },
    { name: "じじょ", look: { hair: "#a84828", style: "bun", top: "#384878", bottom: "#f0f0f0", robe: true, hat: "kerchief", hatColor: "#f8f8f8" } },
    { name: "だいじん", look: { hair: "#d8d8e0", style: "bald", top: "#a83848", bottom: "#e8c860", robe: true, beard: "#e0e0e8" } },
    { name: "まほうつかい", look: { hair: "#d8c060", style: "long", top: "#389088", bottom: "#d8b040", robe: true, hat: "wizard", hatColor: "#286868" } },
  ];
  return kinds[n % kinds.length];
}

export const LOOKS = {
  captain: { hair: "#5a3820", style: "short", top: "#e0c050", bottom: "#806020", hat: "helm", hatColor: "#f0c840", cape: "#b02838" },
  king: { hair: "#e8e8f0", style: "short", top: "#c02838", bottom: "#f0d060", robe: true, hat: "crown", beard: "#f0f0f8", cape: "#7030a0" },
  gate: { hair: "#5a3820", style: "short", top: "#7888a8", bottom: "#485078", hat: "helm", hatColor: "#8898b8", spear: true },
  captive: { hair: "#786050", style: "long", top: "#a89878", bottom: "#786848", beard: "#8a7058" },
  scout: { hair: "#2a2430", style: "short", top: "#405870", bottom: "#283848", hat: "hood", hatColor: "#385068" },
  spirit: { skin: "#c8e0f8", hair: "#90a8e0", style: "long", top: "#88a0e0", bottom: "#b8c8f8", robe: true, hat: "hood", hatColor: "#7088d0" },
} satisfies Record<string, CharLook>;
