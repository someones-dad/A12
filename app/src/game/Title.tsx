"use client";

import { Bgm } from "@/components/Bgm";
import { charSprite, HERO } from "./charArt";
import { monsterSprite } from "./monsterArt";
import { CanvasPic, useKeys } from "./ui";

export function Title({ started, ready, level, onStart }: { started: boolean; ready: boolean; level: number; onStart: () => void }) {
  useKeys((k) => k === "ok" && onStart(), ready);
  return (
    <main className="title-screen">
      <div className="starfield" aria-hidden>
        {Array.from({ length: 60 }).map((_, i) => <span key={i} className="star" style={starStyle(i)} />)}
      </div>
      <div className="title-inner">
        <p className="title-pre">A12</p>
        <h1 className="game-title">ハッキング<br />クエスト</h1>
        <p className="title-sub">〜 攻撃を知り、組織を守る 〜</p>
        <div className="title-cast" aria-hidden>
          {ready && (
            <>
              <CanvasPic src={() => monsterSprite({ painter: "eye", body: "#8a5ac8", accent: "#5a3a90" }, 128)} scale={0.75} />
              <CanvasPic src={() => charSprite(HERO, "down", 0)} scale={2.5} />
              <CanvasPic src={() => monsterSprite({ painter: "chest", body: "#a05a28", accent: "#c03838" }, 128)} scale={0.75} />
            </>
          )}
        </div>
        <button type="button" className="win start" onClick={onStart} disabled={!ready}>
          <b className="blink">▶</b> {started ? `ぼうけんの つづき(Lv ${level})` : "ぼうけんを はじめる"}
        </button>
        <p className="title-note">
          やじるしキー: あるく / Z・Enter: はなす / X: メニュー
        </p>
        <p className="title-legal">
          学んだ手法は、自分が管理する環境か、書面で許可を得た環境でのみ使ってください。許可のないシステムへの攻撃は不正アクセス禁止法などの法令違反になります。
        </p>
      </div>
      <Bgm />
    </main>
  );
}

// 星の位置・大きさ・またたきのタイミングを決める(擬似乱数で散らす)
function starStyle(i: number): React.CSSProperties {
  const rnd = (n: number) => {
    const x = Math.sin(i * 12.9898 + n * 78.233) * 43758.5453;
    return x - Math.floor(x);
  };
  const size = 1 + Math.round(rnd(3) * 2);
  return {
    left: `${(rnd(1) * 100).toFixed(2)}%`,
    top: `${(rnd(2) * 100).toFixed(2)}%`,
    width: `${size}px`,
    height: `${size}px`,
    animationDelay: `${(rnd(4) * 3).toFixed(2)}s`,
    animationDuration: `${(1.5 + rnd(5) * 2).toFixed(2)}s`,
  };
}
