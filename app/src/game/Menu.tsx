"use client";

import { useEffect, useRef, useState } from "react";
import { WipeSaveButton } from "@/components/WipeSaveButton";
import { resetTopic } from "@/lib/actions";
import { TRAVEL, type GameMap, type Spot } from "./maps";
import { sound } from "./sound";
import { paintMini, placeSprite } from "./tileArt";
import type { GameState, TopicInfo } from "./types";
import { useKeys } from "./ui";

const TABS = ["つよさ", "ぼうけんのしょ", "ちず・いどう", "おと・そうさ", "セーブデータ", "タイトルへ", "とじる"] as const;

export function Menu({ topics, state, hp, maxHp, map, pos, onState, onTravel, onTitle, onWiped, onClose }: {
  topics: TopicInfo[]; state: GameState; hp: number; maxHp: number; map: GameMap; pos: { x: number; y: number };
  onState: (s: GameState) => void; onTravel: (to: Spot) => void; onTitle: () => void; onWiped: (s: GameState) => void; onClose: () => void;
}) {
  const [tab, setTab] = useState(0);
  const open = (i: number) => {
    if (TABS[i] === "とじる") return sound.se("back"), onClose();
    if (TABS[i] === "タイトルへ") return onTitle();
    setTab(i);
  };
  useKeys((k) => {
    if (k === "back" || k === "close") sound.se("back"), onClose();
    else if (k === "ok") open(tab);
    else if (k === "up" || k === "down") sound.se("cursor"), setTab((t) => (t + (k === "down" ? 1 : TABS.length - 1)) % TABS.length);
  });
  return (
    <div className="menu" role="dialog" aria-label="メニュー">
      <nav className="win menu-tabs">
        <ul className="cmd-list">
          {TABS.map((t, i) => (
            <li key={t}>
              <button type="button" className={i === tab ? "on" : ""} onClick={() => (sound.se("cursor"), open(i))}>{t}</button>
            </li>
          ))}
        </ul>
      </nav>
      <section className="win menu-body">
        {TABS[tab] === "つよさ" && <Strength state={state} topics={topics} hp={hp} maxHp={maxHp} />}
        {TABS[tab] === "ぼうけんのしょ" && <Journal topics={topics} state={state} onState={onState} />}
        {TABS[tab] === "ちず・いどう" && <MapView map={map} pos={pos} onTravel={onTravel} />}
        {TABS[tab] === "おと・そうさ" && <Settings />}
        {TABS[tab] === "セーブデータ" && (
          <>
            <h2>セーブデータ</h2>
            <p>進み具合は じどうで きろくされます。ひとつの テーマだけ やりなおすときは「ぼうけんのしょ」から。</p>
            <WipeSaveButton onWiped={onWiped} />
          </>
        )}
        {TABS[tab] === "タイトルへ" && <p>タイトル画面に もどります。(けってい で もどる)</p>}
        {TABS[tab] === "とじる" && <p>ぼうけんに もどります。</p>}
      </section>
    </div>
  );
}

function Strength({ state: s, topics, hp, maxHp }: { state: GameState; topics: TopicInfo[]; hp: number; maxHp: number }) {
  const rows: [string, string | number][] = [
    ["レベル", s.level], ["称号", s.title], ["HP", `${hp} / ${maxHp}`],
    ["こうげき力", s.stats.atk], ["ぼうぎょ力", s.stats.def], ["かしこさ", s.stats.int],
    ["けいけんち", s.xp], ["つぎの レベルまで", s.nextLevelXp ? s.nextLevelXp - s.xp : "さいこう レベル"],
  ];
  return (
    <>
      <h2>つよさ</h2>
      <dl className="stats">
        {rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
      </dl>
      <h3>スキル</h3>
      <ul className="skills">
        {topics.map((t) => {
          const n = state(s, t).stars;
          return <li key={t.slug}><span>{t.skill}</span><b aria-label={`5段階の ${n}`}>{"★".repeat(n)}<i>{"★".repeat(5 - n)}</i></b></li>;
        })}
      </ul>
    </>
  );
}

const state = (s: GameState, t: TopicInfo) => s.topics[t.slug];

const URA = { none: "—", lord: "ふういん中(まず 魔王を たおそう)", sealed: "ふういん中(本編クリアで とける)", locked: "ふういん中(レベル不足)", open: "ちょうせん できる!", cleared: "せいは!" };

function Journal({ topics, state: s, onState }: { topics: TopicInfo[]; state: GameState; onState: (s: GameState) => void }) {
  const [open, setOpen] = useState<string | null>(null);
  const [ask, setAsk] = useState<string | null>(null);
  return (
    <>
      <h2>ぼうけんのしょ</h2>
      <table className="journal">
        <thead><tr><th>テーマ</th><th>町の話</th><th>まもの</th><th>フラグ</th><th>城の話</th><th>まもり</th></tr></thead>
        <tbody>
          {topics.map((t) => {
            const p = state(s, t);
            const n = (re: RegExp) => p.items.filter((i) => re.test(i)).length;
            const cell = (a: number, b: number) => <td className={a >= b ? "full" : ""}>{a}/{b}</td>;
            return [
              <tr key={t.slug} className="row" onClick={() => setOpen(open === t.slug ? null : t.slug)}>
                <th scope="row"><button type="button" aria-expanded={open === t.slug}>{open === t.slug ? "▼" : "▶"} {t.number}. {t.title}{p.cleared && " 👑"}</button></th>
                {cell(n(/^talk:explain:/), t.explain.length)}
                {cell(n(/^kill:/), t.questionIds.length)}
                {cell(n(/^flag:/), t.flags.length)}
                {cell(n(/^talk:defense:/), t.defense.length)}
                {cell(p.done.defense ? 1 : 0, 1)}
              </tr>,
              open === t.slug && (
                <tr key={`${t.slug}-d`} className="detail">
                  <td colSpan={6}>
                    <p>めやす Lv {t.recommendedLevel} / ラボ: <a href={t.labUrl} target="_blank" rel="noreferrer">{t.labUrl}</a>(Dockerで 起動してから)</p>
                    <Heard name={`町 ${t.number}ばん通り`} titles={t.explain} heard={(i) => p.items.includes(`talk:explain:${i}`)} />
                    <Heard name={`城 ${t.number}の間`} titles={t.defense} heard={(i) => p.items.includes(`talk:defense:${i}`)} />
                    {t.ura && (
                      <p>裏ステージ『{t.ura.title}』(まおうの城 地下、Lv {t.ura.requiredLevel}〜): {URA[p.ura]}
                        {(p.ura === "open" || p.ura === "cleared") && ` フラグ ${n(/^ura:flag:/)}/${t.ura.flags.length}`}
                      </p>
                    )}
                    {ask === t.slug ? (
                      <p className="ng">この テーマの きろくと けいけんちを けします。{t === topics.at(-1) && "魔王も よみがえり、裏ステージは また ふういんされます。"}よろしいですか?{" "}
                        <button type="button" className="btn" onClick={async () => { onState(await resetTopic(t.slug)); setAsk(null); }}>はい</button>{" "}
                        <button type="button" className="btn" onClick={() => setAsk(null)}>いいえ</button>
                      </p>
                    ) : <button type="button" className="btn" onClick={() => setAsk(t.slug)}>この テーマを さいしょから やりなおす</button>}
                  </td>
                </tr>
              ),
            ];
          })}
        </tbody>
      </table>
    </>
  );
}

function Heard({ name, titles, heard }: { name: string; titles: string[]; heard: (i: number) => boolean }) {
  return (
    <div className="heard">
      <h4>{name}</h4>
      <ul>{titles.map((t, i) => <li key={i} className={heard(i) ? "got" : ""}>{heard(i) ? "✓" : "・"} {t}</li>)}</ul>
    </div>
  );
}

function MapView({ map, pos, onTravel }: { map: GameMap; pos: { x: number; y: number }; onTravel: (to: Spot) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const src = paintMini(map);
    const S = 8; // 略図の1マス
    const c = ref.current!;
    [c.width, c.height] = [src.width, src.height];
    const g = c.getContext("2d")!;
    g.drawImage(src, 0, 0);
    for (const p of map.places) g.drawImage(placeSprite(p.kind), (p.x + p.w / 2) * S - 26, (p.y + p.h / 2) * S - 30, 52, 56);
    const [x, y] = [(pos.x + 0.5) * S, (pos.y + 0.5) * S];
    g.fillStyle = "#fff";
    g.beginPath(), g.arc(x, y, 9, 0, 7), g.fill();
    g.fillStyle = "#e02838";
    g.beginPath(), g.arc(x, y, 6, 0, 7), g.fill();
  }, [map, pos]);
  return (
    <>
      <h2>{map.name}</h2>
      <div className="travel">
        {TRAVEL.map((t) => <button type="button" key={t.name} className="btn" onClick={() => onTravel(t.spot)}>{t.name}へ いどう</button>)}
      </div>
      <canvas ref={ref} className="minimap" role="img" aria-label={`${map.name}の ちず。赤い点が いまいる場所`} />
    </>
  );
}

function Settings() {
  const [, redraw] = useState(0);
  const flip = (f: () => void) => () => (f(), sound.se("ok"), redraw((n) => n + 1));
  return (
    <>
      <h2>おと</h2>
      <p>
        <button type="button" className="btn" onClick={flip(() => sound.setBgm(!sound.bgmOn))}>曲: {sound.bgmOn ? "ON" : "OFF"}</button>{" "}
        <button type="button" className="btn" onClick={flip(() => sound.setSe(!sound.seOn))}>効果音: {sound.seOn ? "ON" : "OFF"}</button>
      </p>
      <h2>そうさ</h2>
      <dl className="stats">
        <div><dt>あるく</dt><dd>やじるしキー / WASD</dd></div>
        <div><dt>はなす・けってい</dt><dd>Z / Enter / スペース</dd></div>
        <div><dt>メニュー・もどる</dt><dd>X / Esc</dd></div>
        <div><dt>会話を さかのぼる</dt><dd>X / ←</dd></div>
      </dl>
    </>
  );
}
