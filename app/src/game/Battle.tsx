"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { answerQuestion, getQuestion, getTalk, submitFlag, type Question, type Update } from "@/lib/actions";
import type { Monster } from "./maps";
import { monsterSprite } from "./monsterArt";
import { sound } from "./sound";
import { LORD_LINES } from "./speech";
import { battleBackdrop } from "./tileArt";
import type { TopicInfo } from "./types";
import { CanvasPic, useKeys, useTypewriter } from "./ui";

export type BattleResult = { won: boolean; update?: Update; damage: number };

type Phase =
  | { at: "say"; lines: ReactNode[]; then: () => void }
  | { at: "ask" }
  | { at: "wait" };

/** モンスター1匹との戦い。出る問題は1つだけで、答えたら決着がつく */
export function Battle({ m, topic, terrain, hp, maxHp, level, onHurt, onEnd }: {
  m: Monster; topic: TopicInfo; terrain: string; hp: number; maxHp: number; level: number;
  onHurt: (dmg: number) => void;
  onEnd: (r: BattleResult) => void;
}) {
  const [phase, setPhase] = useState<Phase>({ at: "wait" });
  const [q, setQ] = useState<Question | null>(null);
  const [intro, setIntro] = useState<ReactNode[]>([]);
  const [fx, setFx] = useState<"" | "slash" | "dead" | "attack">("");
  const [hurt, setHurt] = useState(0);
  // はじめは何も選ばない(メッセージ送りの連打で答えてしまわないように)
  const [cur, setCur] = useState(-1);
  const [flag, setFlag] = useState("");
  const [error, setError] = useState("");
  const backdrop = useMemo(() => battleBackdrop(terrain, 640, 360), [terrain]);
  const sprite = useMemo(() => monsterSprite(m.look, 192), [m]);
  const ended = useRef(false);
  // 決着のメッセージを読んでいる間に HP などが変わるので、終わりの処理は最新のものを呼ぶ
  const onEndRef = useRef(onEnd);
  onEndRef.current = onEnd;
  const end = (r: BattleResult) => {
    if (ended.current) return;
    ended.current = true;
    onEndRef.current(r);
  };
  const talk = (lines: ReactNode[], then: () => void) => setPhase({ at: "say", lines, then });

  useEffect(() => {
    let live = true;
    const load = m.question
      ? getQuestion(m.slug, m.question).then((r) => live && setQ(r))
      : m.flag && !m.flag.ura
        ? getTalk(m.slug, "lab", topic.lab.findIndex((s) => s.startsWith("フラグを提出"))).then((r) => live && setIntro(r.pages)).catch(() => {})
        : Promise.resolve();
    load.catch(() => live && setError("つうしんに しっぱいした。にげて もういちど ためそう。"));
    const cry = m.lord ? LORD_LINES : [m.line];
    talk([`${m.name}が あらわれた!`, ...cry.map((l) => `「${l}」`)], () => setPhase({ at: "ask" }));
    return () => void (live = false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const flee = () => {
    sound.se("back");
    talk(["ゆうしゃは にげだした!"], () => end({ won: false, damage: 0 }));
  };

  const beaten = (update: Update | undefined, extra: ReactNode[]) => {
    sound.se("hit");
    setFx("slash");
    setTimeout(() => {
      setFx("dead");
      sound.se("win");
      const xp = update?.reward.xp ?? 0;
      talk([`${m.name}を たおした!${xp > 0 ? ` けいけんち ${xp}を かくとく!` : ""}`, ...extra], () => end({ won: true, update, damage: 0 }));
    }, 620);
  };
  const struck = (extra: ReactNode[]) => {
    sound.se("miss");
    talk(["ゆうしゃの こうげき! しかし こうげきは はずれた……"], () => {
      const dmg = Math.max(1, Math.round((4 + m.level * 2) * (0.85 + Math.random() * 0.3)));
      setFx("attack");
      setHurt((n) => n + 1);
      sound.se("damage");
      onHurt(dmg);
      talk([`${m.name}の こうげき! ゆうしゃは ${dmg}の ダメージを うけた!`, ...extra], () => end({ won: false, damage: dmg }));
    });
  };

  const answer = async (i: number) => {
    if (!q || phase.at !== "ask") return;
    setPhase({ at: "wait" });
    sound.se("attack");
    try {
      const r = await answerQuestion(m.slug, m.question!, i);
      const note = (
        <div className={`explain ${r.correct ? "ok" : "ng"}`}>
          <p>{r.correct ? "✓ 正解" : `✗ 不正解。正しい答え: ${q.choices[r.answer]}`}</p>
          <p>{r.explanation}</p>
        </div>
      );
      if (r.correct) beaten(r.update, [note]);
      else struck([note]);
    } catch {
      setError("つうしんに しっぱいした。もういちど こたえよう。");
      setPhase({ at: "ask" });
    }
  };
  const throwFlag = async () => {
    if (!flag.trim() || phase.at !== "ask") return;
    setPhase({ at: "wait" });
    sound.se("attack");
    try {
      const r = await submitFlag(m.slug, m.flag!.id, flag, m.flag!.ura);
      if (r.result === "ok") beaten(r.update, [r.message]);
      else if (r.result === "other") talk([r.message], () => setPhase({ at: "ask" }));
      else struck([r.message]);
    } catch {
      setError("つうしんに しっぱいした。もういちど ためそう。");
      setPhase({ at: "ask" });
    }
  };

  const options = q ? q.choices.length + 1 : 0;
  useKeys((k) => {
    if (phase.at !== "ask" || !q) return;
    if (k === "ok") {
      if (cur === q.choices.length) flee();
      else if (cur >= 0) void answer(cur);
    }
    else if (k === "up" || k === "down") sound.se("cursor"), setCur((c) => (k === "down" ? (c + 1) % options : c <= 0 ? options - 1 : c - 1));
    else if (k === "back" || k === "close") setCur(q.choices.length);
  }, phase.at === "ask");

  return (
    <div className={`battle ${hurt ? `shake${hurt % 2}` : ""}`} role="dialog" aria-label={`${m.name}との たたかい`}>
      <div className="battle-stage">
        <CanvasPic src={() => backdrop} className="battle-bg" />
        <CanvasPic src={() => sprite} className={`battle-foe ${m.lord ? "lord" : ""} ${fx}`} />
        {fx === "slash" && <div className="slash" aria-hidden />}
        <div className="win battle-hud">
          <p>ゆうしゃ</p>
          <p>
            HP <b className={hp <= maxHp * 0.3 ? "low" : ""}>{hp}</b>/{maxHp}
          </p>
          <p>Lv {level}</p>
        </div>
        <div className="win battle-name">{m.name}</div>
      </div>
      <div className="win battle-win">
        {error && <p className="ng">{error}</p>}
        {phase.at === "say" && <Lines key={String(phase.lines[0])} lines={phase.lines} then={phase.then} />}
        {phase.at === "ask" && m.question && (q ? (
          <>
            <p className="q-text">{q.question}</p>
            <ul className="cmd-list">
              {[...q.choices, "にげる"].map((c, i) => (
                <li key={i} className={i === q.choices.length ? "flee" : ""}>
                  <button
                    type="button" className={i === cur ? "on" : ""} onMouseEnter={() => setCur(i)}
                    ref={(el) => { if (i === cur) el?.scrollIntoView({ block: "nearest" }); }}
                    onClick={() => (i === q.choices.length ? flee() : void answer(i))}
                  >
                    {c}
                  </button>
                </li>
              ))}
            </ul>
          </>
        ) : <p>…… <button type="button" className="btn" onClick={flee}>にげる</button></p>)}
        {phase.at === "ask" && m.flag && (
          <form className="flag-form" onSubmit={(e) => { e.preventDefault(); void throwFlag(); }}>
            <p className="talk-title">◆ {m.flag.label}</p>
            {intro}
            <div className="flag-row">
              <input autoFocus value={flag} onChange={(e) => setFlag(e.target.value)} placeholder="A12{...}" autoComplete="off" spellCheck={false} aria-label="フラグ" />
              <button className="btn" disabled={!flag.trim()}>フラグを しめす</button>
              <button type="button" className="btn" onClick={flee}>にげる</button>
            </div>
          </form>
        )}
        {phase.at === "wait" && <p>……</p>}
      </div>
    </div>
  );
}

/** 戦闘中のメッセージ。キーかクリックで1つずつ進む */
function Lines({ lines, then }: { lines: ReactNode[]; then: () => void }) {
  const [n, setN] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const { done, finish } = useTypewriter(box, n);
  const next = () => {
    if (!done) return finish();
    sound.se("cursor");
    if (n < lines.length - 1) setN(n + 1);
    else then();
  };
  useKeys((k) => (k === "ok" || k === "right") && next());
  return (
    <div className="lines" onClick={() => !getSelection()?.toString() && next()}>
      <div ref={box}>{typeof lines[n] === "string" ? <p>{lines[n]}</p> : lines[n]}</div>
      <button type="button" className="next" aria-label="つぎへ">{done ? <b className="blink">▼</b> : "▼"}</button>
    </div>
  );
}
