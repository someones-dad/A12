/**
 * 教材(MDX)を、町の人の「ひとり=ひとつの話」に分けるための処理。
 * 本文は書き換えず、見出し(##)ごとに区切り、さらに会話ウィンドウ1枚ぶんずつのページに分ける。
 */
export type Section = { title: string; body: string };

/** コードブロックの中を見出しと間違えないよう、``` の内側かどうかを数えながら行を読む */
function* linesWithFence(src: string): Generator<{ line: string; inFence: boolean }> {
  let fence = false;
  for (const line of src.split("\n")) {
    const mark = /^\s*(```|~~~)/.test(line);
    yield { line, inFence: fence || mark };
    if (mark) fence = !fence;
  }
}

export function splitSections(src: string): Section[] {
  const out: Section[] = [];
  const lead: string[] = [];
  for (const { line, inFence } of linesWithFence(src)) {
    const m = !inFence && /^## (.+)$/.exec(line);
    if (m) out.push({ title: m[1].trim(), body: "" });
    else if (out.length) out.at(-1)!.body += line + "\n";
    else lead.push(line);
  }
  // 最初の見出しより前に文があれば、落とさず先頭の話に含める
  const before = lead.join("\n").trim();
  if (before && out.length) out[0].body = `${before}\n\n${out[0].body}`;
  return out;
}

type Block = { text: string; lines: number; heading: boolean; big: boolean };

const TAGS = ["Callout", "details"];

/** 空行で区切ったかたまり。ただしコード・Callout・details の途中では切らない */
function toBlocks(src: string): string[] {
  const blocks: string[] = [];
  let cur: string[] = [];
  let depth = 0;
  const flush = () => {
    if (cur.join("").trim()) blocks.push(cur.join("\n").replace(/^\n+|\s+$/g, ""));
    cur = [];
  };
  for (const { line, inFence } of linesWithFence(src)) {
    if (!inFence && depth === 0 && line.trim() === "") {
      flush();
      continue;
    }
    if (!inFence) {
      for (const tag of TAGS) {
        depth += (line.match(new RegExp(`<${tag}[\\s>]`, "g")) ?? []).length;
        depth -= (line.match(new RegExp(`</${tag}>`, "g")) ?? []).length;
      }
    }
    cur.push(line);
  }
  flush();
  // 字下げで始まるかたまり(リスト項目の続き)は前のかたまりにつなげる
  return blocks.reduce<string[]>((acc, b) => {
    if (/^( {2,}|\t)/.test(b) && acc.length) acc[acc.length - 1] += `\n\n${b}`;
    else acc.push(b);
    return acc;
  }, []);
}

const WIDTH = 78; // 1行に入る半角文字数の目安
const MAX_LINES = 8; // 1ページの行数の目安

function estimateLines(text: string): number {
  let n = 0;
  for (const line of text.split("\n")) {
    if (/^\s*```/.test(line)) continue;
    let w = 0;
    for (const ch of line) w += ch.charCodeAt(0) > 0xff ? 2 : 1;
    n += Math.max(1, Math.ceil(w / WIDTH));
  }
  return n;
}

/** 長いリストは項目の切れ目で分ける(番号はそのまま残る) */
function splitList(text: string): string[] {
  if (!/^(\d+\.|[-*]) /.test(text) || estimateLines(text) <= MAX_LINES || /```/.test(text)) return [text];
  const items = text.split(/\n(?=(?:\d+\.|[-*]) )/);
  const parts: string[] = [];
  for (const it of items) {
    const last = parts.at(-1);
    if (last && estimateLines(`${last}\n${it}`) <= MAX_LINES) parts[parts.length - 1] = `${last}\n${it}`;
    else parts.push(it);
  }
  return parts;
}

/** 会話ウィンドウ1枚ぶんずつに分ける。文章は1文字も変えない */
export function splitPages(body: string): string[] {
  const blocks: Block[] = toBlocks(body)
    .flatMap(splitList)
    .map((text) => ({
      text,
      lines: /^<details/.test(text) ? 2 : estimateLines(text),
      heading: /^#{3,} /.test(text),
      big: /^(```|\|)/.test(text),
    }));
  const pages: string[] = [];
  let cur: Block[] = [];
  const flush = () => {
    if (cur.length) pages.push(cur.map((b) => b.text).join("\n\n"));
    cur = [];
  };
  for (const b of blocks) {
    const used = cur.reduce((s, x) => s + x.lines, 0);
    const onlyIntro = cur.every((x) => x.heading) || (b.big && used <= 3); // 「次のコードを見よ」とコードは離さない
    if (cur.length && (b.heading || (used + b.lines > MAX_LINES && !onlyIntro))) flush();
    cur.push(b);
  }
  flush();
  return pages;
}
