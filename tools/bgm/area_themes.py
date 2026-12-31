#!/usr/bin/env python3
"""町・城・魔王の城・裏ステージの曲を合成して app/public/bgm/ に書き出す。

- 4曲ともこのアプリのためのオリジナル(既存曲の旋律は使っていない)。
- 音源と和声の作りかたはフィールド曲(field_theme.py)と同じ。同時発音8声の制約も守る。
  町「ひだまりの市」      ヘ長調・木管とピチカートののどかな曲
  城「しろがねの広間」    ハ長調・歩く低音とチェンバロのバロック風の曲
  魔王の城「よどみの玉座」ハ短調・半音階と減七の和音の重い曲
  裏ステージ「ときわすれの回廊」ホ短調・遠い調の和音へうつろう神秘的な曲

使い方: python3 tools/bgm/area_themes.py [town castle demon ura]   (numpy と ffmpeg が必要)
"""
import re
import subprocess
import sys

import numpy as np

import field_theme as ft
from field_theme import SR, closest, hz, mel, midi

# ---------------------------------------------------------------- 和音
QUAL = {"": (0, 4, 7), "m": (0, 3, 7), "7": (0, 4, 7, 10), "m7": (0, 3, 7, 10), "maj7": (0, 4, 7, 11), "dim": (0, 3, 6, 9),
        "m7b5": (0, 3, 6, 10), "m6": (0, 3, 7, 9), "sus": (0, 5, 7), "7b9": (1, 4, 7, 10)}


def pc(name):
    return midi(name + "4") % 12


def chord(name):
    """'Bb7/D' -> (低音, 構成音)"""
    head, _, low = name.partition("/")
    root, q = re.fullmatch(r"([A-G][#b]?)(.*)", head).groups()
    return pc(low or root), [(pc(root) + i) % 12 for i in QUAL[q]]


# ---------------------------------------------------------------- 楽譜
TOWN = {
    "A": ("F F/A | Bb C7 | Am7 Dm7 | Gm7 C7 | F F7/Eb | Bb/D Bdim | F/C D7 | Gm7 C7",
          """C5:1.5 D5:.5 C5:.5 A4:.5 F4:1 | D5:1 F5:1 E5:1.5 D5:.5 | C5:1 E5:.5 G5:.5 F5:2 | D5:.5 C5:.5 Bb4:1 G4:1 C5:1 |
          A5:1.5 G5:.5 F5:1 C5:1 | F5:1 D5:1 Ab5:1 F5:1 | A5:1 G5:.5 F5:.5 F#5:1 A5:1 | G5:1.5 F5:.5 E5:2"""),
    "A1": ("F F/A | Bb C7 | Am7 Dm7 | Gm7 C7 | Bb Bbm6 | F/A D7 | Gm7 C7 | F F",
           """C5:1.5 D5:.5 C5:.5 A4:.5 F4:1 | D5:1 F5:1 E5:1.5 D5:.5 | C5:1 E5:.5 G5:.5 F5:2 | D5:.5 C5:.5 Bb4:1 G4:1 C5:1 |
           F5:1.5 D5:.5 Db5:1 G5:1 | F5:1 C5:1 D5:.5 F#5:.5 A5:1 | Bb5:1 A5:.5 G5:.5 E5:1 G5:1 | F5:3 -:1"""),
    "B": ("Dm Dm/C | Bb F/A | Gm7 C7 | F A7/E | Dm G7/B | C C7/Bb | Am7 Bdim/Ab | Gm7 C7",
          """F5:2 E5:.5 D5:.5 A4:1 | D5:1.5 C5:.5 C5:1 F5:1 | Bb5:1.5 A5:.5 G5:1 E5:1 | F5:2 E5:1 C#5:1 |
          D5:1 F5:1 G5:1 B5:1 | C6:2 Bb5:1 G5:1 | A5:1 E5:1 F5:1 D5:1 | Bb4:1 D5:1 C5:2"""),
    "A2": ("F F/A | Bb C7 | Am7 Dm7 | Gm7 C7 | Bb Bbm6 | F/A D7 | Gm7 C7 | F C7",
           """C5:1.5 D5:.5 C5:.5 A4:.5 F4:1 | D5:1 F5:1 E5:1.5 D5:.5 | C5:1 E5:.5 G5:.5 A5:1 F5:1 | D5:.5 C5:.5 Bb4:1 G4:1 C5:1 |
           D5:1 F5:1 Bb5:1 G5:1 | A5:1 F5:1 F#5:1 D5:1 | Bb5:1 A5:.5 G5:.5 E5:1 G5:1 | F5:3 -:1"""),
}
CASTLE = {
    "A": ("C F/C | G/B C | F D7/F# | G G7/F | C/E A7/C# | Dm B7/D# | E7 Am | D7/F# G7",
          """E5:1.5 D5:.25 C5:.25 F5:1 C5:1 | D5:1.5 E5:.25 F5:.25 E5:1 G5:1 | A5:1.5 G5:.25 F5:.25 F#5:1 D5:1 | G5:1 B4:1 D5:1.5 F5:.5 |
          E5:1 G5:1 A5:1.5 G5:.5 | F5:1 A5:1 B5:1.5 A5:.5 | G#5:1 E5:1 C6:1.5 B5:.5 | A5:1 F#5:1 G5:2"""),
    "A2": ("C F/C | G/B C | F D7/F# | G G7/F | C/E F | F#dim C/G | Dm7 G7 | C C",
           """E5:1.5 D5:.25 C5:.25 F5:1 C5:1 | D5:1.5 E5:.25 F5:.25 E5:1 G5:1 | A5:1.5 G5:.25 F5:.25 F#5:1 D5:1 | G5:1 B4:1 D5:1.5 F5:.5 |
           G5:1.5 E5:.5 A5:1 C6:1 | C6:1.5 A5:.5 G5:1 C6:1 | A5:.5 G5:.5 F5:1 D5:1 B4:1 | C5:3 -:1"""),
    "B": ("Am Dm7 | G7 Cmaj7 | Fmaj7 Bm7b5 | E7/G# Am | A7/C# Dm | G7/B C | F#dim B7/D# | E7 G7",
          """E5:2 F5:1.5 E5:.5 | D5:2 E5:1.5 D5:.5 | C5:2 D5:1.5 C5:.5 | B4:1 E5:1 A4:2 |
          G5:2 F5:1 A5:1 | F5:2 E5:1 G5:1 | Eb5:1 C5:1 D#5:1 F#5:1 | G#5:1 B5:1 G5:2"""),
    "C": ("C C/E | F Fm6/Ab | C/G A7 | Dm7 G7 | Ab Eb/G | F Fm6 | Gsus G7 | C C",
          """E5:1.5 D5:.25 C5:.25 G5:1 E5:1 | A5:1.5 C6:.5 Ab5:1 F5:1 | E5:1 G5:1 C#6:1 A5:1 | D6:1.5 C6:.5 B5:1 G5:1 |
          C6:1.5 Ab5:.5 Bb5:1 G5:1 | A5:1 F5:1 Ab5:1 D5:1 | G5:2 F5:.5 D5:.5 B4:1 | C5:3 -:1"""),
}
DEMON = {
    "A": ("Cm Cm | Ab/C Ab/C | F#dim/C F#dim/C | Cm G7/B | Cm/Bb Am7b5 | Ab Ab7 | Db Db | G7 G7b9",
          """G4:2.5 Ab4:.5 G4:.5 Eb4:.5 | Eb5:3 C5:1 | C5:1.5 Eb5:.5 A4:2 | G4:2 B4:1 D5:1 |
          Eb5:2.5 D5:.5 C5:1 | Ab4:1 C5:1 Eb5:1 Gb5:1 | F5:2 Db5:1 Ab4:1 | G4:2 B4:1 D5:1"""),
    "A2": ("Cm Cm | Ab/C Ab/C | F#dim/C F#dim/C | Cm G7/B | Fm Fm/Eb | Db F#dim | Cm/G Ab7 | G7 G7b9",
           """G4:2.5 Ab4:.5 G4:.5 Eb4:.5 | Eb5:3 C5:1 | C5:1.5 Eb5:.5 A4:2 | G4:2 B4:1 D5:1 |
           Ab5:2 G5:.5 F5:.5 C5:1 | F5:2 Eb5:1 C5:1 | Eb5:1.5 D5:.5 C5:1 Gb5:1 | G5:3 -:1"""),
    "B": ("Cm Abm | Cm F#m | Dm Bbm | Dm Abm | Em Cm | F#dim F#dim | Fm Ddim | G7 G7b9",
          """C5:2 B4:1 Eb5:1 | G5:2 F#5:1 C#5:1 | D5:2 Db5:1 F5:1 | A5:2 Ab5:1 Eb5:1 |
          E5:2 Eb5:1 G5:1 | F#5:1 A5:1 C6:2 | C6:1 Ab5:1 F5:1 D5:1 | B4:4"""),
    "C": ("Cm Cm/Bb | Ab Fm | G7 Cm | Db G7 | Cm C7/E | Fm F#dim | Cm/G G7 | Cm G7",
          """C6:1.5 B5:.5 C6:.5 G5:.5 Eb5:1 | Eb5:1 Ab5:1 C6:1.5 Ab5:.5 | D6:1.5 B5:.5 C6:1 G5:1 | Ab5:1 F5:1 B4:1 D5:1 |
          Eb5:1 G5:1 Bb5:1.5 G5:.5 | Ab5:1 C6:1 Eb6:1.5 C6:.5 | G5:1 Eb5:1 D5:1 B4:1 | C5:2 -:2"""),
}

URA = {
    "A": ("Em Em/G | Cm/G Cm/G | F#m7b5 B7 | Em Em/D | C Am6 | G/B Gm/Bb | Am7 F#dim | B7 B7b9",
          """B4:1.5 C5:.5 B4:1 G4:1 | C5:1 Eb5:2 D5:1 | E5:1 C5:1 D#5:1 F#5:1 | G5:3 F#5:.5 E5:.5 |
          E5:1.5 D5:.5 C5:1 F#5:1 | D5:1.5 B4:.5 Bb4:1 D5:1 | C5:1 E5:1 D#5:1 A4:1 | B4:2 C5:1 D#5:1"""),
    "A2": ("Em Em/G | Cm/G Cm/G | F#m7b5 B7 | Em Em/D | C Am6 | G/B Cm6 | Em/B B7 | Em Em",
           """B4:1.5 C5:.5 B4:1 G4:1 | C5:1 Eb5:2 D5:1 | E5:1 C5:1 D#5:1 F#5:1 | G5:3 F#5:.5 E5:.5 |
           E5:1.5 G5:.5 F#5:1 A5:1 | B5:1.5 G5:.5 A5:1 Eb5:1 | E5:1 G5:1 F#5:1 D#5:1 | E5:3 -:1"""),
    "B": ("G Eb | G D/F# | F Db | F C/E | Am Fm/Ab | C/G F#dim | Em/G A7 | F#m7b5 B7",
          """D5:2 Eb5:1 G5:1 | D5:1.5 B4:.5 A4:1 D5:1 | C5:2 Db5:1 F5:1 | C5:1.5 A4:.5 G4:1 C5:1 |
          E5:1.5 C5:.5 F5:1 Ab5:1 | G5:1.5 E5:.5 F#5:1 A5:1 | B5:1.5 A5:.5 G5:1 E5:1 | A5:1 F#5:1 D#5:1 F#5:1"""),
    "C": ("Em Em/D | C Am | F#m7b5 B7 | Em E7/G# | Am D7/F# | G Cmaj7 | F#m7b5 B7/D# | Em B7",
          """E5:1.5 B4:.5 E5:.5 F#5:.5 G5:1 | G5:1 E5:1 A5:1.5 G5:.5 | F#5:1 A5:1 B5:1.5 A5:.5 | G5:1 B5:1 D6:1 B5:1 |
          C6:1.5 B5:.5 A5:1 F#5:1 | B5:1.5 A5:.5 G5:1 E5:1 | A5:1 C6:1 B5:1 F#5:1 | E5:2 -:2"""),
}

# ---------------------------------------------------------------- 編曲の型
# lead/dbl=(楽器, 移調, 強さ) low=低音の型 inner=内声の型 fill=声6の型 extra=声7の型 swell=区間の強さ
THEMES = {
    "town": dict(title="ひだまりの市", bpm=106, lufs=-17, scale="F G A Bb C D E", sections=TOWN, style={
        "A": dict(lead=("flute", 0, .95), low="pizz", inner=("str", "hold", .26, 2), fill="harp", swell=.95),
        "A1": dict(lead=("oboe", 0, .92), dbl=("flute", 12, .3), low="pizz", inner=("pizz", "after", .3, 3), fill="harp", extra="horn", swell=1),
        "B": dict(lead=("str", 0, .95), dbl=("horn", -12, .5), low="bow", inner=("str", "hold", .36, 3), fill="harp", swell=1.05),
        "A2": dict(lead=("flute", 0, .9), dbl=("str", -12, .55), low="pizz", inner=("str", "hold", .32, 3), fill="harp", extra="horn", swell=1.1),
    }),
    "castle": dict(title="しろがねの広間", bpm=86, lufs=-15.5, scale="C D E F G A B", sections=CASTLE, style={
        "A": dict(lead=("str", 0, .95), dbl="counter", low="walk", inner=("str", "hold", .28, 2), fill="cemb", swell=.95),
        "A2": dict(lead=("tpt", 0, .8), dbl=("str", 0, .55), low="walk", inner=("str", "hold", .36, 3), fill="cemb", extra="timp", swell=1.1),
        "B": dict(lead=("oboe", 0, .95), dbl="counter", low="walk", inner=("str", "hold", .28, 2), fill="cemb", swell=.95),
        "C": dict(lead=("tpt", 0, .85), dbl=("str", 0, .7), low="walk", inner=("str", "detached", .46, 3), fill="horn", extra="timp", swell=1.05),
    }),
    "demon": dict(title="よどみの玉座", bpm=74, lufs=-15.5, scale="C D Eb F G Ab B", sections=DEMON, style={
        "A": dict(lead=("horn", 0, .85), low="throb", inner=("org", "hold", .34, 3), extra="toll", swell=.95),
        "A2": dict(lead=("oboe", 0, .9), dbl=("horn", -12, .6), low="throb", inner=("org", "hold", .36, 3), fill="stir", extra="toll", swell=1.05),
        "B": dict(lead=("flute", 0, .95), dbl="counter", low="bow", inner=("str", "tremolo", .5, 2), fill="harp", extra="roll", swell=.95),
        "C": dict(lead=("str", 0, 1), dbl=("tpt", 0, .6), low="throb", inner=("str", "march", .46, 3), fill="horn", extra="war", swell=1.3),
    }),
    "ura": dict(title="ときわすれの回廊", bpm=80, lufs=-15.5, scale="E F# G A B C D#", sections=URA, style={
        "A": dict(lead=("flute", 0, .95), low="bow", inner=("org", "hold", .34, 3), fill="drops", extra="toll", swell=.95),
        "A2": dict(lead=("oboe", 0, .9), dbl=("horn", -12, .55), low="pizz", inner=("str", "hold", .36, 3), fill="drops", extra="horn", swell=1.05),
        "B": dict(lead=("str", 0, .95), dbl="counter", low="bow", inner=("org", "hold", .32, 2), fill="harp", extra="roll", swell=1),
        "C": dict(lead=("str", 0, 1), dbl=("tpt", 0, .55), low="throb", inner=("str", "tremolo", .42, 3), fill="horn", extra="timp", swell=1.25),
    }),
}

ft.ENV.update({"org": (.09, 1, .9, .22, 5, .42), "cemb": (.001, 0, 1, .12, 0, .55), "cel": (.001, 0, 1, .4, 0, .5)})


def make_samples():
    s = ft.make_samples()
    n = 1024
    f = 8 * SR / n
    # オルガンと低い合唱の中間のような音
    s["org"] = (ft.brr(ft.additive([1, .75, .3, .5, .08, .22, .05, .16, .03, .03], 8, n)), f, True)
    t = np.arange(SR * 2) / SR
    f = 262.0
    s["cemb"] = (ft.brr(sum(k ** -.55 * (.5 if k % 7 == 0 else 1) * np.sin(2 * np.pi * f * k * t + k) * np.exp(-t * (2.2 + .45 * k))
                            for k in range(1, 26))), f, False)
    # 水晶のような鈴の音
    f = 523.0
    s["cel"] = (ft.brr(sum(a * np.sin(2 * np.pi * f * k * t) * np.exp(-t * d) for k, a, d in
                           [(1, 1, 2.6), (2, .22, 4), (4, .4, 6), (6.6, .16, 11)])), f, False)
    return s


def arrange(theme):
    scale = {pc(x) for x in theme["scale"].split()}
    ev, voc, horn, low = [], [midi("C4"), midi("E4"), midi("A4")], midi("A3"), 40
    names = list(theme["sections"])
    allch = [chord(c) for n in names for c in theme["sections"][n][0].replace("|", " ").split()]
    at = 0  # 何個目の和音か(1個=2拍)
    for name in names:
        prog, text = theme["sections"][name]
        st = theme["style"][name]
        cs = [chord(c) for c in prog.replace("|", " ").split()]
        tune = mel(text)
        assert sum(d for _, d in tune) == len(cs) * 2, name
        beat0 = at * 2

        def put(b, d, inst, m, vel, pan, voice):
            ev.append((b, d, inst, m, vel * st["swell"], pan, voice))

        b, sung = beat0, []
        for m, d in tune:
            if m is not None:
                ln = d * (.96 if d >= 1 else .9)
                inst, up, v = st["lead"]
                put(b, ln, inst, m + up, v, -.08, 0)
                if isinstance(st.get("dbl"), tuple):
                    inst, up, v = st["dbl"]
                    put(b, ln, inst, m + up, v, .22, 1)
                sung.append((b, m))
            b += d

        for i, (bp, pcs) in enumerate(cs):
            b = beat0 + i * 2
            nxt = allch[(at + i + 1) % len(allch)][0]
            low = closest([bp], (low + 40) // 2, 33, 47)
            upper = [p for p in pcs if p != bp] or pcs
            # 低音(声2)
            kind = st["low"]
            if kind == "pizz":
                put(b, .9, "pizz", low, .85, 0, 2)
                put(b + 1, .9, "pizz", closest(pcs, low + 7, low + 1, low + 12), .55, 0, 2)
            elif kind == "bow":
                put(b, 1.94, "str", low, .75, 0, 2)
            elif kind == "walk":  # 8分音符で歩き、次の和音の低音へ順次進行でつなぐ
                goal = closest([nxt], (low + 40) // 2, 33, 47)
                near = [m for m in (goal - 2, goal - 1, goal + 1, goal + 2) if m % 12 in scale | set(pcs) and m != low]
                last = min(near, key=lambda m: abs(m - low - 4))
                mid = closest(pcs, (low + last) // 2 + 3, 33, 52)
                for k, (m, v) in enumerate([(low, .8), (closest(upper, low + 4, low + 1, low + 12), .5), (mid, .6), (last, .5)]):
                    put(b + k * .5, .42, "str", m, v, 0, 2)
            elif kind == "throb":  # 心臓の音のような低い連打
                for k, v in ((0, 1.3), (.5, .75), (.75, .6), (1, 1), (1.5, .8)):
                    put(b + k, .3 if k in (0, 1) else .2, "str", low, v, 0, 2)
            # 内声(声3〜5)
            inst, how, vel, cnt = st["inner"]
            used, now = set(), []
            for v_i, prev in enumerate(voc):
                left = [q for q in (upper if len(pcs) > 3 else pcs) if q not in used] or pcs
                m = closest(left, prev, [50, 55, 59][v_i], [64, 67, 71][v_i])
                used.add(m % 12)
                now.append(m)
            voc = now
            hits = {"hold": [(0, 1.94, 1)], "after": [(.5, .4, 1), (1.5, .4, .85)], "detached": [(0, .85, 1), (1, .85, .8)],
                    "tremolo": [(k / 4, .2, 1 if k % 4 == 0 else .72) for k in range(8)],
                    "march": [(0, .4, 1), (.5, .2, .7), (.75, .2, .7), (1, .4, .9), (1.5, .3, .75)]}[how]
            for k, d, v in hits:
                for v_i in range(cnt):
                    put(b + k, d, inst, voc[v_i], vel * v, [-.45, .4, -.25][v_i], 3 + v_i)
            # 旋律に答える対旋律(声1): 旋律と逆の向きに、和音の中を4分音符で動く
            if st.get("dbl") == "counter":
                line = [m for x, m in sung if b <= x < b + 2] or [72]
                way = -1 if line[-1] >= line[0] else 1
                horn = closest([p for p in pcs if p != line[0] % 12] or pcs, horn, 57, 69)
                step = closest([p for p in pcs if p != horn % 12], horn + way * 3, 55, 71)
                inst, v = ("flute", .5) if name == "B" and st["lead"][0] == "oboe" else ("horn", .42) if st["lead"][0] == "flute" else ("oboe", .42)
                put(b, .95, inst, horn, v, .25, 1)
                put(b + 1, .92, inst, step, v * .9, .25, 1)
                horn = step
            # 分散和音など(声6)
            fill = st.get("fill")
            arp = sorted(m for m in range(57, 82) if m % 12 in pcs)
            if fill in ("harp", "cemb"):
                order = [0, 2, 1, 3] if i % 2 == 0 else [4, 2, 3, 1]
                for k, idx in enumerate(order):
                    put(b + k * .5, .5, fill, arp[idx % len(arp)], .5 if k else .62, .5, 6)
            elif fill == "drops":  # 裏ステージ: 高い所からしたたる水のような鈴
                for k, idx, v in ((0, 4, .5), (.75, 3, .38), (1.25, 1, .32), (1.5, 2, .28)):
                    put(b + k, .75, "cel", arp[(idx + i % 2) % len(arp)] + 12, v, .5, 6)
            elif fill == "stir":  # 魔王の城: 下でうごめく16分音符
                for k in range(8):
                    m = arp[[0, 1, 2, 1, 3, 2, 1, 2][k]] - 12
                    put(b + k / 4, .2, "str", m, .34 if k % 4 else .46, .5, 6)
            elif fill == "horn":
                horn = closest(upper, horn, 55, 67)
                put(b, 1.9, "horn", horn, .65, -.3, 6)
            # ホルン・打楽器(声7)
            extra = st.get("extra")
            drum = closest([bp], 43, 38, 50)
            if extra == "horn":
                horn = closest([p for p in pcs if p != voc[0] % 12], horn + (2 if i % 4 < 2 else -2), 55, 67)
                put(b, 1.9, "horn", horn, .42, -.35, 7)
            elif extra == "timp" and i % 2 == 0:
                put(b, 1, "timp", drum, .6, .1, 7)
                if i % 8 == 6:
                    for k, v in ((3, .35), (3.25, .3), (3.5, .45)):
                        put(b + k, .3, "timp", closest([allch[(at + i + 1) % len(allch)][0]], 43, 38, 50), v, .1, 7)
            elif extra == "toll" and i % 2 == 0:  # 2小節ごとに遠い鐘のような一打
                put(b, 2, "timp", drum, 1.1 if i % 4 == 0 else .6, .1, 7)
            elif extra == "roll" and i >= len(cs) - 2:
                for k in range(8):
                    put(b + k / 4, .25, "timp", drum, .15 + .05 * (k + 8 * (i - len(cs) + 2)) / 2, .1, 7)
            elif extra == "war":
                put(b, .7, "timp", drum, .85, .1, 7)
                for k, v in ((.75, .3), (1, .5), (1.5, .35), (1.75, .45)):
                    put(b + k, .2, "snare", 60, v, .15, 7)
        at += len(cs)
    return ev, at * 2


def loudness(path):
    log = subprocess.run(["ffmpeg", "-hide_banner", "-i", str(path), "-af", "ebur128", "-f", "null", "-"], capture_output=True, text=True).stderr
    return float(re.findall(r"I:\s+(-?[\d.]+) LUFS", log)[-1])


def main():
    samples = make_samples()
    for name in sys.argv[1:] or THEMES:
        th = THEMES[name]
        ev, total = arrange(th)
        mix, ls, le = ft.mixdown(samples, ev, total, 0, 60 / th["bpm"])
        ft.export(name, th["title"], mix, ls, le)
        # 場所が変わっても音量がそろうように合わせる(ピークは割らない)
        gain = 10 ** ((th["lufs"] - loudness(ft.OUT / f"{name}.mp3")) / 20)
        mix = mix * min(gain, .95 / np.max(np.abs(mix)))
        ft.export(name, th["title"], mix, ls, le)
        print("  音量", loudness(ft.OUT / f"{name}.mp3"), "LUFS")


if __name__ == "__main__":
    main()
