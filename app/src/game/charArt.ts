import { hex, Px, shades, type RGB } from "./pixels";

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

export const CHAR_W = 18;
export const CHAR_H = 24;

const INK: RGB = [24, 16, 40];

function draw(l: CharLook, dir: Dir, frame: number): Px {
  const p = new Px(CHAR_W, CHAR_H);
  const skin = shades(l.skin ?? "#f0b888");
  const hair = shades(l.hair);
  const top = shades(l.top);
  const bot = shades(l.bottom);
  const hat = shades(l.hatColor ?? "#888888");
  const cape = l.cape ? shades(l.cape) : null;
  const r = (x: number, y: number, w: number, h: number, c: RGB) => p.dot(x, y, w, h, c);
  const side = dir === "left" || dir === "right";
  const step = frame % 2; // 0/1 で足を入れ替える
  const bob = 0;

  // 足
  const boots = shades("#6a4428");
  if (!l.robe) {
    if (side) {
      r(6 + (step ? -1 : 1), 18, 3, 3, bot[3]);
      r(9 + (step ? 1 : -1), 18, 3, 3, bot[2]);
      r(5 + (step ? -1 : 1), 21, 4, 2, boots[3]);
      r(8 + (step ? 1 : -1), 21, 4, 2, boots[2]);
    } else {
      r(5, 18, 3, step ? 2 : 3, bot[2]);
      r(10, 18, 3, step ? 3 : 2, bot[2]);
      r(5, step ? 20 : 21, 3, 2, boots[2]);
      r(10, step ? 21 : 20, 3, 2, boots[2]);
    }
  } else {
    r(4, 18, 10, 4, top[2]);
    r(4, 18, 2, 4, top[1]);
    r(12, 18, 2, 4, top[3]);
    r(step ? 5 : 6, 22, 3, 1, boots[3]);
    r(step ? 10 : 9, 22, 3, 1, boots[3]);
    r(4, 21, 10, 1, bot[2]);
  }
  // マント(正面と横は体の後ろ)
  if (cape && dir !== "up") {
    if (side) r(10, 12, 4, 9, cape[2]), r(13, 14, 1, 7, cape[3]);
    else r(3, 12, 12, 9, cape[3]);
  }
  // 胴
  const bx = side ? 5 : 4;
  const bw = side ? 8 : 10;
  r(bx, 12, bw, 7, top[2]);
  r(bx, 12, 2, 7, top[1]);
  r(bx + bw - 2, 12, 2, 7, top[3]);
  if (!l.robe) r(bx, 17, bw, 1, boots[2]), !side && r(8, 17, 2, 1, hex("#f0c848"));
  else if (dir === "down") r(8, 12, 2, 10, top[1]);
  // 腕
  if (side) {
    const ax = 8 + (step ? -1 : 1);
    r(ax, 13, 3, 4, top[1]);
    r(ax, 17, 3, 1, skin[2]);
  } else {
    const a = step ? 0 : 1;
    r(2, 13 - a + 1, 2, 4, top[1]);
    r(14, 13 + a, 2, 4, top[3]);
    r(2, 17 - a + 1, 2, 1, skin[2]);
    r(14, 17 + a, 2, 1, skin[3]);
  }
  if (cape && dir === "up") {
    r(4, 11, 10, 10, cape[2]);
    r(4, 11, 2, 10, cape[1]);
    r(12, 11, 2, 10, cape[3]);
    r(8, 13, 1, 8, cape[3]);
  }
  // 頭
  const hy = 2 + bob;
  r(4, hy + 1, 10, 8, skin[1]);
  r(5, hy, 8, 10, skin[1]);
  r(12, hy + 2, 2, 6, skin[2]);
  r(5, hy + 9, 8, 1, skin[2]);
  const hairOn = l.style !== "bald";
  if (dir === "up") {
    if (hairOn) {
      r(4, hy, 10, 9, hair[2]);
      r(5, hy - 1, 8, 10, hair[2]);
      r(6, hy, 4, 2, hair[1]);
      r(12, hy + 1, 2, 7, hair[3]);
    }
  } else if (side) {
    if (hairOn) {
      r(5, hy - 1, 8, 3, hair[2]);
      r(4, hy, 6, 2, hair[1]);
      r(9, hy + 1, 5, 7, hair[2]);
      r(12, hy + 2, 2, 6, hair[3]);
    }
    r(9, hy + 5, 1, 2, skin[3]); // 耳
    r(5, hy + 4, 1, 3, INK);
    r(3, hy + 6, 1, 1, skin[2]);
  } else {
    if (hairOn) {
      r(5, hy - 1, 8, 2, hair[1]);
      r(4, hy, 10, 3, hair[2]);
      r(4, hy + 3, 1, 4, hair[2]);
      r(13, hy + 3, 1, 4, hair[3]);
      r(7, hy + 3, 2, 1, hair[2]);
      r(11, hy + 3, 2, 1, hair[3]);
      r(5, hy, 4, 1, hair[0]);
    }
    r(6, hy + 4, 1, 3, INK);
    r(11, hy + 4, 1, 3, INK);
    r(5, hy + 7, 1, 1, hex("#f09078"));
    r(12, hy + 7, 1, 1, hex("#f09078"));
    r(8, hy + 8, 2, 1, skin[3]);
  }
  // 髪型の違い
  if (l.style === "long") {
    if (dir === "up") r(4, hy + 8, 10, 5, hair[2]), r(12, hy + 8, 2, 5, hair[3]);
    else if (side) r(10, hy + 7, 4, 6, hair[2]);
    else r(3, hy + 4, 2, 8, hair[2]), r(13, hy + 4, 2, 8, hair[3]);
  } else if (l.style === "bun") {
    if (side) r(13, hy, 3, 3, hair[2]);
    else r(7, hy - 3, 4, 3, hair[2]), r(7, hy - 3, 2, 1, hair[0]);
  } else if (l.style === "spiky") {
    for (const [x, y] of side ? [[4, -1], [7, -2], [10, -2], [13, 0], [14, 3]] : [[3, 0], [6, -2], [9, -2], [12, -1], [14, 1]]) r(x, hy + y, 2, 2, hair[1]);
  }
  if (l.beard && dir !== "up") {
    const b = shades(l.beard);
    if (side) r(4, hy + 7, 5, 4, b[1]);
    else r(5, hy + 7, 8, 2, b[1]), r(6, hy + 9, 6, 3, b[1]), r(8, hy + 8, 2, 1, skin[3]), r(7, hy + 12, 4, 1, b[2]);
  }
  // かぶりもの
  if (l.hat === "helm") {
    r(4, hy - 1, 10, 4, hat[2]);
    r(5, hy - 2, 8, 2, hat[1]);
    r(6, hy - 2, 3, 1, hat[0]);
    r(3, hy + 2, 1, 6, hat[2]);
    r(14, hy + 2, 1, 6, hat[3]);
    if (dir === "up") r(4, hy + 1, 10, 7, hat[2]), r(12, hy + 1, 2, 7, hat[3]);
    else if (side) r(9, hy + 2, 5, 6, hat[2]);
    else r(8, hy + 2, 2, 3, hat[1]);
    r(8, hy - 4, 2, 3, hex("#e04848"));
  } else if (l.hat === "cap" || l.hat === "kerchief") {
    r(4, hy - 1, 10, 3, hat[2]);
    r(5, hy - 2, 8, 2, hat[1]);
    r(12, hy - 1, 2, 3, hat[3]);
    if (l.hat === "cap" && dir !== "up") r(side ? 2 : 4, hy + 2, side ? 6 : 10, 1, hat[3]);
    if (l.hat === "kerchief" && !(dir === "down")) r(side ? 12 : 7, hy + 2, 3, 4, hat[2]);
  } else if (l.hat === "band") {
    r(4, hy + 1, 10, 2, hat[2]);
    if (dir === "down") r(8, hy + 1, 2, 2, hex("#70e0f8"));
    if (side) r(14, hy + 2, 2, 4, hat[2]);
  } else if (l.hat === "crown") {
    const g = shades("#f0c030");
    r(4, hy - 1, 10, 3, g[2]);
    for (const x of [4, 8, 12]) r(x, hy - 3, 2, 3, g[1]);
    r(8, hy, 2, 1, hex("#e03050"));
  } else if (l.hat === "hood") {
    r(4, hy - 2, 10, 4, hat[2]);
    r(3, hy, 2, 10, hat[2]);
    r(13, hy, 2, 10, hat[3]);
    if (dir === "up") r(4, hy, 10, 10, hat[2]);
    if (side) r(9, hy, 5, 10, hat[2]);
    r(6, hy - 2, 4, 1, hat[1]);
  } else if (l.hat === "wizard") {
    r(2, hy + 1, 14, 2, hat[2]);
    r(5, hy - 1, 8, 2, hat[2]);
    r(6, hy - 2, 5, 1, hat[1]);
    r(5, hy, 8, 1, hex("#f0c848"));
  }
  if (l.spear && !side) {
    r(dir === "down" ? 16 : 0, 4, 1, 18, hex("#8a5a30"));
    r(dir === "down" ? 15 : 0, 1, 2, 4, hex("#d0dcec"));
  } else if (l.spear) {
    r(6, 5, 1, 17, hex("#8a5a30"));
    r(6, 1, 1, 4, hex("#d0dcec"));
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
