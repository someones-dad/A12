"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { sound } from "./sound";

/** 文字入力中や、リンク・ヒントの開閉にフォーカスがある間は、ゲームのキー操作を止める */
export function typing(e: KeyboardEvent): boolean {
  const t = e.target as HTMLElement | null;
  if (!t?.closest) return false;
  if (t.closest("input, textarea")) return true;
  return (e.key === "Enter" || e.key === " ") && !!t.closest("summary, a[href]");
}

export type Key = "ok" | "back" | "close" | "up" | "down" | "left" | "right";
const KEYS: Record<string, Key> = {
  z: "ok", Enter: "ok", " ": "ok", x: "back", Backspace: "back", Escape: "close",
  ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right", w: "up", s: "down", a: "left", d: "right",
};

/** 画面が開いている間のキー操作。押しっぱなしの連打は上下だけ受け付ける */
export function useKeys(fn: (k: Key) => void, enabled = true) {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    if (!enabled) return;
    const on = (e: KeyboardEvent) => {
      const k = KEYS[e.key.length === 1 ? e.key.toLowerCase() : e.key];
      if (!k || e.metaKey || e.ctrlKey || e.altKey || typing(e)) return;
      e.preventDefault();
      if (e.repeat && k !== "up" && k !== "down") return;
      ref.current(k);
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, [enabled]);
}

export function CanvasPic({ src, className, scale }: { src: () => HTMLCanvasElement; className?: string; scale?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const c = src();
    const d = ref.current!;
    d.width = c.width;
    d.height = c.height;
    if (scale) d.style.width = `${c.width * scale}px`;
    d.getContext("2d")!.drawImage(c, 0, 0);
  });
  return <canvas ref={ref} className={`pixelated ${className ?? ""}`} aria-hidden />;
}

/**
 * 文字を1文字ずつ見せる。DOM は最初から全文あり、まだの部分を CSS Highlight で透明にする
 * (コピーや読み上げのじゃまをせず、表やコードの位置も動かない)。対応していないブラウザでは全文をすぐ出す。
 */
export function useTypewriter(box: React.RefObject<HTMLElement | null>, key: unknown, speed = 85) {
  const [done, setDone] = useState(false);
  const finish = useRef(() => {});
  useLayoutEffect(() => {
    const el = box.current;
    setDone(false);
    const can = typeof Highlight !== "undefined" && !!CSS.highlights && !matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!el || !can) {
      setDone(true);
      return;
    }
    const nodes: Text[] = [];
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    while (w.nextNode()) nodes.push(w.currentNode as Text);
    const total = nodes.reduce((n, t) => n + t.length, 0);
    let raf = 0;
    const end = () => {
      cancelAnimationFrame(raf);
      CSS.highlights.delete("unread");
      setDone(true);
    };
    finish.current = end;
    const t0 = performance.now();
    const step = () => {
      let n = Math.floor(((performance.now() - t0) / 1000) * speed);
      if (n >= total) return end();
      for (const t of nodes) {
        if (n < t.length) {
          const r = new Range();
          r.setStart(t, n);
          r.setEndAfter(el.lastChild!);
          CSS.highlights.set("unread", new Highlight(r));
          break;
        }
        n -= t.length;
      }
      raf = requestAnimationFrame(step);
    };
    step();
    return () => {
      cancelAnimationFrame(raf);
      CSS.highlights.delete("unread");
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, speed]);
  return { done, finish: useCallback(() => finish.current(), []) };
}

export type DialogSpec = {
  speaker?: string;
  title?: string;
  pages: ReactNode[];
  /** 最後のページで出す選択肢。なければ閉じるだけ */
  choices?: { label: string; onPick: () => void }[];
  /** 最後まで読んだとき */
  onEnd?: () => void;
};

/** 画面下の会話ウィンドウ */
export function Dialog({ spec, onClose }: { spec: DialogSpec; onClose: (finished: boolean) => void }) {
  const [page, setPage] = useState(0);
  // 連打でうっかり「はい」を選ばないよう、最後の選択肢から始める
  const [cur, setCur] = useState((spec.choices?.length ?? 1) - 1);
  const body = useRef<HTMLDivElement>(null);
  const loading = page >= spec.pages.length;
  const { done, finish } = useTypewriter(body, `${page}/${loading}`);
  const last = page >= spec.pages.length - 1;
  const asking = done && last && !loading && !!spec.choices;

  useEffect(() => {
    body.current?.scrollTo({ top: 0 });
  }, [page]);

  const pick = (i: number) => {
    sound.se("ok");
    onClose(true);
    spec.choices![i].onPick();
  };
  const next = () => {
    if (loading) return;
    if (!done) return finish();
    if (asking) return pick(cur);
    sound.se("talk");
    if (last) onClose(true);
    else setPage(page + 1);
  };
  const prev = () => {
    if (page > 0) sound.se("back"), setPage(page - 1);
  };
  useKeys((k) => {
    if (k === "ok") next();
    else if (k === "right" && !asking) next();
    else if (k === "back" || k === "left") prev();
    else if (k === "close") onClose(false);
    else if (asking) sound.se("cursor"), setCur((c) => (c + (k === "down" ? 1 : spec.choices!.length - 1)) % spec.choices!.length);
    else body.current?.scrollBy({ top: k === "down" ? 90 : -90 });
  });

  return (
    <div className="talk" role="dialog" aria-label={spec.speaker ?? "メッセージ"}>
      {spec.speaker && <div className="win talk-name">{spec.speaker}</div>}
      <div className="win talk-win">
        <div
          className="talk-body"
          ref={body}
          onClick={(e) => {
            // 本文のリンク・ヒント・コードの操作や、文字の選択では先へ進めない
            if ((e.target as HTMLElement).closest("a, summary, details, pre, button") || getSelection()?.toString()) return;
            if (!asking) next();
          }}
        >
          {spec.title && page > 0 && <p className="talk-title">◆ {spec.title}</p>}
          {loading ? <p>……</p> : spec.pages[page]}
          {asking && (
            <ul className="cmd-list">
              {spec.choices!.map((c, i) => (
                <li key={c.label}>
                  <button type="button" className={i === cur ? "on" : ""} onMouseEnter={() => setCur(i)} onClick={() => pick(i)}>
                    {c.label}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="talk-foot">
          <button type="button" onClick={prev} disabled={page === 0}>◀ まえ</button>
          <span>{spec.pages.length > 1 && !loading ? `${page + 1} / ${spec.pages.length}` : ""}</span>
          <button type="button" onClick={() => onClose(false)}>やめる</button>
          <button type="button" className="next" onClick={next} aria-label="つぎへ">
            {done && !asking ? <b className="blink">▼</b> : "▼"} {last ? "とじる" : "つぎ"}
          </button>
        </div>
      </div>
    </div>
  );
}

/** 文章だけのページ。\n で改行 */
export const say = (...lines: string[]): ReactNode[] => lines.map((l, i) => <p key={i} className="line">{l}</p>);
