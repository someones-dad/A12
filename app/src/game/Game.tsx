"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { completeDefense, getTalk, hearTalk, type Update } from "@/lib/actions";
import { Battle, type BattleResult } from "./Battle";
import type { Dir } from "./charArt";
import { Engine } from "./engine";
import { auditWorld, buildWorld, START, WALKABLE, type GameMap, type Monster, type Npc, type Seal, type Sign, type Spot } from "./maps";
import { Menu } from "./Menu";
import { sound } from "./sound";
import { greeting, KING_END, KING_FALLEN, KING_MID, KING_START } from "./speech";
import { Title } from "./Title";
import type { GameState, TopicInfo } from "./types";
import { Dialog, say, typing, type DialogSpec } from "./ui";

const SAVE = "a12-rpg";
type Save = { spot: Spot; hp: number };

const MOVE: Record<string, Dir> = {
  ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right", w: "up", s: "down", a: "left", d: "right",
};
const maxHpOf = (level: number) => 20 + level * 8;

export function Game({ topics, initial }: { topics: TopicInfo[]; initial: GameState }) {
  const [state, setState] = useState(initial);
  const [mode, setMode] = useState<"title" | "play">("title");
  const [ready, setReady] = useState(false);
  const [hp, setHp] = useState(maxHpOf(initial.level));
  const [dialogs, setDialogs] = useState<(DialogSpec & { key: number })[]>([]);
  const [battle, setBattle] = useState<{ m: Monster; terrain: string } | null>(null);
  const [menu, setMenu] = useState(false);
  const [place, setPlace] = useState<{ name: string; n: number } | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const engine = useRef<Engine | null>(null);
  const seq = useRef(0);
  const world = useMemo(() => {
    const w = buildWorld(topics);
    // 教材を足したときに、行けない場所や重なりができていないかを開発中に知らせる
    if (process.env.NODE_ENV !== "production") auditWorld(w).forEach((m) => console.warn(`[地図] ${m}`));
    return w;
  }, [topics]);
  const bySlug = useMemo(() => new Map(topics.map((t) => [t.slug, t])), [topics]);

  const maxHp = maxHpOf(state.level);
  const items = useMemo(() => new Map(Object.entries(state.topics).map(([k, v]) => [k, new Set(v.items)])), [state]);
  const has = (slug: string, item: string) => !!items.get(slug)?.has(item);
  const defeated = (m: Monster) => (m.question ? has(m.slug, `kill:${m.question}`) : has(m.slug, `${m.flag!.ura ? "ura:" : ""}flag:${m.flag!.id}`));
  const roaming = useMemo(() => world.field.entities.filter((e): e is Monster => e.kind === "monster"), [world]);
  const lord = useMemo(() => world.demon.entities.find((e): e is Monster => e.kind === "monster" && !!e.lord)!, [world]);
  const left = roaming.filter((m) => !defeated(m)).length;
  const started = state.xp > 0;

  const open = useCallback((...specs: DialogSpec[]) => setDialogs((d) => [...d, ...specs.map((s) => ({ ...s, key: ++seq.current }))]), []);

  /** 進捗の変化を反映し、レベルアップなどを知らせる */
  const apply = (u: Update | undefined, showXp: boolean) => {
    if (!u) return;
    setState(u.state);
    const r = u.reward;
    const lines: string[] = [];
    if (showXp && r.xp > 0) lines.push(`けいけんち ${r.xp}を かくとくした!`);
    if (r.levelAfter > r.levelBefore) {
      sound.se("levelup");
      setHp(maxHpOf(r.levelAfter));
      lines.push(`ゆうしゃは レベル ${r.levelAfter}に あがった!`);
      lines.push(`さいだいHPが ${maxHpOf(r.levelAfter)}に なった! 称号「${r.title}」`);
    }
    if (r.unlocked.length) lines.push(`どこかで ふういんの とける おとが した……。まおうの城 地下の 裏ステージ${r.unlocked.length > 2 ? `(${r.unlocked.length}テーマ)` : r.unlocked.map((t) => `「${t}」`).join("")}に いけるように なった!`);
    if (lines.length) open({ pages: say(...lines) });
  };

  const talk = (n: Npc) => {
    sound.se("talk");
    if (n.role === "king") {
      const pages = defeated(lord) ? KING_END : started ? KING_MID : KING_START;
      open({ speaker: n.name, pages: say(...pages) });
      if (hp < maxHp) setHp(maxHp);
      return;
    }
    if (!n.talk) return open({ speaker: n.name, pages: say(...(n.lines ?? [])) });
    const { slug, file, index } = n.talk;
    const topic = bySlug.get(slug)!;
    const known = { explain: topic.explain, defense: topic.defense, lab: topic.lab, ura: [] as string[] }[file][index];
    const num = Number(/\d+$/.exec(n.id)?.[0] ?? 0) + topic.number * 3;
    const key = ++seq.current;
    const finish = async () => {
      const item = `talk:${file}:${index}`;
      if (!has(slug, item)) apply(await hearTalk(slug, file, index), true);
      if (n.captain && !has(slug, "defense")) {
        open({
          speaker: n.name,
          pages: say("ラボの しゅうりは おわりましたか? check_defense.py が すべて ✓ に なったことを たしかめましたか?"),
          choices: [
            { label: "はい、防御チェックに 合格した", onPick: async () => { apply(await completeDefense(slug), true); open({ speaker: n.name, pages: say(`おみごと! 「${topic.title}」の まもりは かんぺきです!`) }); } },
            { label: "まだ これから", onPick: () => open({ speaker: n.name, pages: say("しゅうりが おわったら また はなしかけて ください。") }) },
          ],
        });
      }
    };
    // 待っている間に閉じられていたら、開き直さない
    const replace = (x: DialogSpec & { key: number }) => setDialogs((d) => d.map((q) => (q.key === key ? x : q)));
    void getTalk(slug, file, index).then(
      (t) => {
        const first = say(greeting(file, num, t.title, topic));
        replace({ key, speaker: n.name, title: t.title, pages: [...first, ...t.pages], onEnd: finish });
      },
      () => replace({ key, speaker: n.name, pages: say("……。(つうしんに しっぱいした。アプリが うごいているか たしかめよう)") }),
    );
    // 届くまでの間に歩き出さないよう、先に空の会話を開いておく
    setDialogs((d) => [...d, { key, speaker: n.name, title: known, pages: [] }]);
  };

  const seal = (s: Seal) => {
    sound.se("seal");
    if (s.stairs) return open({ pages: say("地下への かいだんは、まおうの ちからで ふういんされている……。", "魔王ゼロデイを たおせば とけるようだ。") });
    if (!s.slug) return open({ pages: say(`ぎょくざの間は つよい ふういんで とざされている……。`, `フィールドの モンスターを すべて たおすと とけるようだ。のこり ${left}匹。`) });
    const t = bySlug.get(s.slug)!;
    const p = state.topics[s.slug];
    const mark = (ok: boolean) => (ok ? "✓" : "□");
    open({
      pages: [
        <div key="s" className="line">
          <p>この扉は かたく ふういんされている。『{t.ura!.title}』 ふういんを とく じょうけん:</p>
          <p>
            {mark(defeated(lord))} 魔王ゼロデイを たおす
            <br />
            {mark(p.cleared)} テーマ{t.number}の本編を クリアする(町の話 {mark(p.done.explain)} / モンスター {mark(p.done.quiz)} / フラグ {mark(p.done.lab)} / 防御 {mark(p.done.defense)})
            <br />
            {mark(state.level >= t.ura!.requiredLevel)} Lv {t.ura!.requiredLevel} 以上に なる(今は Lv {state.level})
          </p>
        </div>,
      ],
    });
  };

  const encounter = (m: Monster, terrain: string) => {
    sound.se("encounter");
    sound.duck(true);
    setBattle({ m, terrain });
  };

  const arrive = (map: GameMap) => {
    sound.se("stairs");
    sound.place(map.id);
    setPlace({ name: map.name, n: ++seq.current });
    if ((map.id === "town" || map.id === "castle") && hp < maxHp) {
      sound.se("heal");
      setHp(maxHp);
    }
    save();
  };

  const save = () => {
    const e = engine.current;
    if (!e) return;
    try {
      localStorage.setItem(SAVE, JSON.stringify({ spot: { map: e.map.id, x: e.x, y: e.y, dir: e.dir }, hp } satisfies Save));
    } catch {}
  };

  const endBattle = (r: BattleResult) => {
    const m = battle!.m;
    setBattle(null);
    sound.duck(false);
    engine.current?.rest(m.id);
    const slain = r.won && m.lord;
    if (slain) {
      open({ pages: say("魔王ゼロデイは ひかりの なかに きえていった……。", "くにじゅうの けいほうが なりやみ、せかいに へいわが もどった!", "まおうの城の 入口ちかくで、地下への かいだんの ふういんが とける おとが した……。", "おしろの おうさまに ほうこくしよう。") });
    }
    apply(r.update, false);
    if (!slain && hp <= 0) {
      open({
        pages: say("ゆうしゃは ちからつきた……。"),
        onEnd: () => {
          setHp(maxHp);
          engine.current?.travel(START);
          setTimeout(() => open({ speaker: "おうさま", pages: say(...KING_FALLEN) }), 600);
        },
      });
    }
  };

  // エンジンからは、いつも最新の画面の状態を見る
  const live = useRef({ talk, seal, encounter, arrive, defeated, has, left, state });
  live.current = { talk, seal, encounter, arrive, defeated, has, left, state };
  const saveRef = useRef(save);
  saveRef.current = save;

  useEffect(() => {
    sound.load();
    setReady(true);
  }, []);

  useEffect(() => {
    if (mode !== "play") return;
    let from = START;
    let first = true;
    try {
      const s = JSON.parse(localStorage.getItem(SAVE) ?? "null") as Save | null;
      const m = s && world[s.spot.map];
      const free = m && !m.entities.some((e) => e.x === s.spot.x && e.y === s.spot.y && !(e.kind === "monster" && e.wander));
      if (s && free && WALKABLE.has(m.tiles[s.spot.y]?.[s.spot.x])) {
        from = s.spot;
        first = false;
        if (s.hp > 0) setHp(Math.min(maxHpOf(live.current.state.level), s.hp));
      }
    } catch {}
    const e = new Engine(canvas.current!, world, from, {
      talk: (n) => live.current.talk(n),
      sign: (s: Sign) => (sound.se("talk"), open({ speaker: s.title, pages: say(s.text) })),
      seal: (s) => live.current.seal(s),
      battle: (m, t) => live.current.encounter(m, t),
      arrive: (m) => live.current.arrive(m),
    }, {
      alive: (m) => !live.current.defeated(m),
      unheard: (n) => !!n.talk && !live.current.has(n.talk.slug, `talk:${n.talk.file}:${n.talk.index}`),
      sealed: (s) => (s.stairs ? !live.current.defeated(lord) : s.slug ? !["open", "cleared"].includes(live.current.state.topics[s.slug].ura) : live.current.left > 0),
    });
    engine.current = e;
    e.start();
    sound.place(e.map.id);
    setPlace({ name: e.map.name, n: ++seq.current });
    if (first) open({ speaker: "おうさま", pages: say(...(Object.values(live.current.state.topics).some((t) => t.items.length) ? KING_MID : KING_START)) });
    const timer = setInterval(() => saveRef.current(), 2000);
    const bye = () => saveRef.current();
    window.addEventListener("pagehide", bye);
    return () => {
      bye();
      window.removeEventListener("pagehide", bye);
      clearInterval(timer);
      e.stop();
      engine.current = null;
      sound.place(null);
    };
  }, [mode, world, lord, open]);

  const busy = dialogs.length > 0 || !!battle || menu;
  useEffect(() => {
    const e = engine.current;
    if (!e) return;
    e.paused = busy;
    if (busy) e.release();
  }, [busy, mode]);

  useEffect(() => {
    if (mode !== "play" || busy) return;
    const name = (e: KeyboardEvent) => (e.key.length === 1 ? e.key.toLowerCase() : e.key);
    const down = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || typing(e)) return;
      const k = name(e);
      if (MOVE[k]) e.preventDefault(), !e.repeat && engine.current?.press(MOVE[k]);
      else if (k === "z" || k === "Enter" || k === " ") e.preventDefault(), !e.repeat && engine.current?.act();
      else if (k === "x" || k === "Escape") e.preventDefault(), !e.repeat && (sound.se("ok"), setMenu(true));
    };
    const up = (e: KeyboardEvent) => MOVE[name(e)] && engine.current?.release(MOVE[name(e)]);
    const blur = () => engine.current?.release();
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
    };
  }, [mode, busy]);

  if (mode === "title") {
    return (
      <Title
        started={started} ready={ready} level={state.level}
        onStart={() => {
          sound.unlock();
          sound.se("ok");
          setMode("play");
        }}
      />
    );
  }

  const dialog = dialogs[0];
  const e = engine.current;
  const pad = (d: Dir) => ({
    onPointerDown: (ev: React.PointerEvent) => (ev.preventDefault(), !busy && engine.current?.press(d)),
    onPointerUp: () => engine.current?.release(d),
    onPointerLeave: () => engine.current?.release(d),
    onContextMenu: (ev: React.MouseEvent) => ev.preventDefault(),
  });
  return (
    <main className="game">
      <h1 className="sr-only">ハッキングクエスト</h1>
      <canvas ref={canvas} className="field" />
      {!battle && (
        <div className="win hud">
          <p>Lv <b>{state.level}</b></p>
          <p>HP <b className={hp <= maxHp * 0.3 ? "low" : ""}>{hp}</b>/{maxHp}</p>
          <p>EXP {state.xp}{state.nextLevelXp ? `/${state.nextLevelXp}` : ""}</p>
        </div>
      )}
      {!battle && !menu && <button type="button" className="win menu-button" onClick={(ev) => (ev.currentTarget.blur(), sound.se("ok"), !busy && setMenu(true))}>メニュー(X)</button>}
      {place && <div key={place.n} className="win place-name" aria-live="polite">{place.name}</div>}
      {!busy && (
        <div className="pad">
          <div className="pad-dir">
            <button type="button" className="u" aria-label="うえ" {...pad("up")}>▲</button>
            <button type="button" className="l" aria-label="ひだり" {...pad("left")}>◀</button>
            <button type="button" className="r" aria-label="みぎ" {...pad("right")}>▶</button>
            <button type="button" className="d" aria-label="した" {...pad("down")}>▼</button>
          </div>
          <button type="button" className="pad-a" onPointerDown={(ev) => (ev.preventDefault(), engine.current?.act())}>はなす</button>
        </div>
      )}
      {battle && (
        <Battle
          key={battle.m.id} m={battle.m} terrain={battle.terrain} topic={bySlug.get(battle.m.slug)!} hp={hp} maxHp={maxHp} level={state.level}
          onHurt={(d) => setHp((h) => Math.max(0, h - d))} onEnd={endBattle}
        />
      )}
      {menu && e && (
        <Menu
          topics={topics} state={state} hp={hp} maxHp={maxHp} map={e.map} pos={{ x: e.x, y: e.y }}
          onState={setState} onClose={() => setMenu(false)} onTitle={() => (setMenu(false), setMode("title"))}
          onTravel={(to) => (setMenu(false), engine.current?.travel(to))}
          onWiped={(s) => {
            setState(s);
            setHp(maxHpOf(1));
            setMenu(false);
            engine.current?.travel(START);
            setTimeout(() => open({ speaker: "おうさま", pages: say(...KING_START) }), 700);
          }}
        />
      )}
      {!battle && dialog && (
        <Dialog
          key={`${dialog.key}${dialog.pages.length ? "" : "-loading"}`} spec={dialog}
          onClose={(finished) => {
            setDialogs((d) => d.filter((x) => x.key !== dialog.key));
            if (finished) dialog.onEnd?.();
          }}
        />
      )}
    </main>
  );
}
