#!/usr/bin/env python3
"""フィールド曲「はじまりの地平」を合成して app/public/bgm/field.mp3 に書き出す。

- 曲はこのアプリのためのオリジナル(既存曲の旋律は使っていない)。
  クラシックの語法(副属七・分数コード・借用和音・対旋律)を使った、オーケストラ風のRPGフィールド曲。
- 音源はスーパーファミコン(SPC700/S-DSP)の制約をまねる:
  同時発音8声 / 32kHz / 4bit ADPCM(BRR相当)の短いループ波形 / 4点ガウス補間 / エコー。

使い方: python3 tools/bgm/field_theme.py   (numpy と ffmpeg が必要)
"""
import json
import subprocess
import wave
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "app" / "public" / "bgm"
SR = 32000
BPM = 100
BEAT = 60 / BPM
rng = np.random.default_rng(12)

# ---------------------------------------------------------------- 音名
STEP = {"C": 0, "D": 2, "E": 4, "F": 5, "G": 7, "A": 9, "B": 11}


def midi(name):
    n = STEP[name[0]]
    rest = name[1:]
    while rest and rest[0] in "#b":
        n += 1 if rest[0] == "#" else -1
        rest = rest[1:]
    return n + 12 * (int(rest) + 1)


def hz(m):
    return 440.0 * 2 ** ((m - 69) / 12)


# ---------------------------------------------------------------- 楽譜
def mel(text):
    """'E5:1.5 F5:.5 -:1' -> [(midi|None, 拍)]。小節線 | は拍数の検査に使う"""
    out = []
    for i, bar in enumerate(text.split("|")):
        total = 0.0
        for tok in bar.split():
            n, d = tok.split(":")
            total += float(d)
            out.append((None if n == "-" else midi(n), float(d)))
        assert abs(total - 4) < 1e-9, f"小節 {i + 1} が {total} 拍"
    return out


A = """E5:1.5 F5:.5 E5:.5 C5:.5 A4:1 | C5:2.5 B4:.5 A4:.5 C5:.5 | F5:1.5 E5:.5 D5:1 G5:1 | E5:3 G4:.5 C5:.5 |
A5:1.5 G5:.5 F5:1 D5:1 | E5:.5 F5:.5 G#5:1 B5:.5 A5:1.5 | F5:1 A5:.5 F5:.5 E5:1 C5:1 | D#5:1 F#5:1 E5:2"""
A2 = """E5:1.5 F5:.5 E5:.5 C5:.5 A4:1 | C5:2.5 B4:.5 A4:.5 C5:.5 | F5:1.5 E5:.5 D5:1 G5:1 | E5:3 G5:.5 A5:.5 |
A5:1.5 B5:.5 C6:1 A5:1 | G5:1.5 E5:.5 C#5:1 E5:1 | F5:1 E5:.5 D5:.5 C5:1 B4:1 | A4:3 G4:.5 C5:.5"""
B = """E5:2 D5:.5 C5:.5 G5:1 | D5:2.5 D5:.5 E5:.5 F5:.5 | G5:1.5 F5:.5 E5:1 B4:1 | C5:2 A4:.5 C5:.5 F5:1 |
Ab5:1.5 G5:.5 F5:1 D5:1 | E5:1.5 F5:.5 G5:1 A5:1 | A5:1.5 F5:.5 D5:1 F#5:1 | G5:3 G5:.5 A5:.5"""
C = """B5:2 G#5:.5 A5:.5 B5:1 | C6:2 B5:.5 A5:.5 E5:1 | A5:2 F#5:.5 G5:.5 A5:1 | B5:2 A5:.5 G5:.5 D5:1 |
G5:1 E5:.5 G5:.5 A5:1 C6:1 | Eb6:1 C6:.5 A5:.5 G5:1 E5:1 | F5:1.5 E5:.5 D5:1 F#5:1 | E5:2 G#5:1 B5:1"""
D = """E5:1.5 F5:.5 E5:.5 C5:.5 A4:1 | C5:2.5 B4:.5 A4:.5 C5:.5 | F5:1.5 E5:.5 D5:1 G5:1 | E5:3 G5:.5 A5:.5 |
A5:1.5 B5:.5 C6:1 Eb6:1 | D6:1 B5:.5 G#5:.5 B5:.5 A5:1.5 | F5:1 E5:.5 D5:.5 C5:1 B4:1 | A4:2 -:1 B4:.5 D5:.5"""
INTRO = "-:4 | -:4 | E5:2 D5:.5 C5:.5 B4:1 | G#4:2 B4:1 D5:1"

# 和音: (最低音, 構成音)。1小節に2つ(2拍ずつ)
CH = {
    "Am": "A C E", "Am/G": "A C E", "Am/E": "A C E", "F": "F A C", "Fmaj7": "F A C E", "Dm7": "D F A C",
    "Dm": "D F A", "G7": "G B D F", "G": "G B D", "G/B": "G B D", "G/F": "G B D", "Cmaj7": "C E G B", "C": "C E G",
    "C/E": "C E G", "C/G": "C E G", "Bm7b5": "B D F A", "E7": "E G# B D", "E7/G#": "E G# B D", "E": "E G# B",
    "Esus": "E A B", "Dm6/F": "D F A B", "B7/D#": "B D# F# A", "F#dim": "F# A C D#", "A7": "A C# E G",
    "A7/C#": "A C# E G", "Em/G": "E G B", "Am7": "A C E G", "Fm6": "F Ab C D", "D7/F#": "D F# A C",
    "Gsus": "G C D", "Ab7": "Ab C D F#",
}
PROG_A = "Am Am/G | Fmaj7 Fmaj7 | Dm7 G7 | Cmaj7 C/E | F Bm7b5 | E7/G# Am | Dm6/F Am/E | B7/D# E7"
PROG_A2 = "Am Am/G | Fmaj7 Fmaj7 | Dm7 G7 | Cmaj7 C/E | F F#dim | C/G A7/C# | Dm7 E7 | Am G"
PROG_B = "C C | G/B G/B | Am7 Em/G | Fmaj7 F | Fm6 Fm6 | C/G A7 | Dm7 D7/F# | Gsus G7"
PROG_C = "E7/G# E7 | Am Am/G | D7/F# D7/F# | G G/F | C/E F | F#dim C/G | Dm7 Ab7 | Esus E7"
PROG_D = "Am Am/G | Fmaj7 Fmaj7 | Dm7 G7 | Cmaj7 C/E | F F#dim | E7/G# Am | Dm7 E7 | Am E7"
PROG_I = "Am Am | Fmaj7 Fmaj7 | Dm7 Dm6/F | E7 E7"
PC = {"C": 0, "C#": 1, "D": 2, "D#": 3, "Eb": 3, "E": 4, "F": 5, "F#": 6, "G": 7, "G#": 8, "Ab": 8, "A": 9, "B": 11}


def chords(text):
    return [c for bar in text.split("|") for c in bar.split()]


def bass_pc(ch):
    if "/" in ch:
        return PC[ch.split("/")[1]]
    return PC[CH[ch].split()[0]]


SECTIONS = [  # 名前, 旋律, 和音
    ("I", INTRO, PROG_I), ("A", A, PROG_A), ("A2", A2, PROG_A2), ("B", B, PROG_B), ("C", C, PROG_C), ("D", D, PROG_D),
]

# ---------------------------------------------------------------- 音色(短いループ波形)
GAUSS_X = np.arange(4)


def brr(x):
    """4bit ADPCM で圧縮・展開したときの粗さを付ける(S-DSP の BRR に近い)"""
    x = np.clip(x / (np.max(np.abs(x)) + 1e-9), -1, 1) * 30000
    n = len(x) // 16 * 16
    out = np.zeros(n)
    p1 = p2 = 0.0
    for b in range(0, n, 16):
        best = None
        for a1, a2 in ((0, 0), (15 / 16, 0), (61 / 32, -15 / 16)):
            blk = x[b:b + 16]
            for shift in range(3, 13):
                q1, q2, err, dec = p1, p2, 0.0, []
                step = 2.0 ** shift
                for s in blk:
                    pred = a1 * q1 + a2 * q2
                    v = np.clip(np.round((s - pred) / step), -8, 7) * step + pred
                    v = max(-32768.0, min(32767.0, v))
                    err += (v - s) ** 2
                    dec.append(v)
                    q2, q1 = q1, v
                if best is None or err < best[0]:
                    best = (err, dec, q1, q2)
        out[b:b + 16] = best[1]
        p1, p2 = best[2], best[3]
    return out / 32768


def additive(harm, cycles, length, detune=(0,), spread=0.0):
    """倍音の重ね合わせで、ちょうど length サンプルでつながるループ波形を作る"""
    t = np.arange(length) / length
    y = np.zeros(length)
    for d in detune:
        for k, a in enumerate(harm, 1):
            y += a * np.sin(2 * np.pi * (k * cycles + d * max(1, round(k * spread or 1))) * t + rng.uniform(0, 2 * np.pi))
    return y


def formant(n, f0, peaks, tilt):
    """n 倍音までの強さ。peaks=(中心Hz, 幅, 強さ) の山を付ける"""
    out = []
    for k in range(1, n + 1):
        f = k * f0
        a = k ** -tilt * (0.25 + sum(g * np.exp(-(((f - c) / w) ** 2)) for c, w, g in peaks))
        out.append(a if f < 9000 else 0)
    return out


def make_samples():
    s = {}
    # (波形, 基準の周波数)
    L = 8192
    cyc = 113  # 弦は長めのループに、わずかにずれた周期を重ねて合奏の厚みを出す
    f0 = cyc * SR / L
    s["str"] = (additive(formant(20, f0, [(700, 500, 1.2), (2200, 1200, .8)], 1.05), cyc, L, detune=(-1, 0, 1), spread=.6), f0)
    L2 = 1024
    for name, cy, n, peaks, tilt in [
        ("oboe", 14, 18, [(1100, 350, 3.0), (2900, 700, 1.4)], .75),
        ("flute", 17, 6, [(600, 500, 1.5)], 2.1),
        ("horn", 9, 14, [(420, 300, 2.2)], 1.45),
        ("tpt", 14, 20, [(1300, 900, 2.0), (2600, 900, 1.0)], .85),
    ]:
        f = cy * SR / L2
        s[name] = (additive(formant(n, f, peaks, tilt), cy, L2), f)
    # ハープ・ピチカートは減衰音なので、ループしない1秒の波形にする
    t = np.arange(SR * 2) / SR
    f = 262.0
    s["harp"] = (sum(a * np.sin(2 * np.pi * f * k * t + k) * np.exp(-t * (1.6 + 1.5 * k)) for k, a in
                     enumerate([1, .55, .32, .2, .12, .06], 1)), f)
    f = 110.0
    s["pizz"] = (sum(a * np.sin(2 * np.pi * f * k * t + k) * np.exp(-t * (3.2 + 1.7 * k)) for k, a in
                     enumerate([1, .7, .4, .28, .15, .1, .05], 1)), f)
    f = 98.0
    s["timp"] = (sum(a * np.sin(2 * np.pi * f * r * t * (1 + .02 * np.exp(-t * 18))) * np.exp(-t * d) for r, a, d in
                     [(1, 1, 3.0), (1.5, .55, 4.5), (1.98, .35, 6), (2.44, .2, 8)])
                 + .25 * rng.normal(size=len(t)) * np.exp(-t * 70), f)
    n = rng.normal(size=len(t))
    n = n - np.convolve(n, np.ones(6) / 6, "same")
    s["snare"] = (n * np.exp(-t * 17) * .8 + np.sin(2 * np.pi * 190 * t) * np.exp(-t * 30) * .6, 1.0)
    return {k: (brr(v), f, k in ("str", "oboe", "flute", "horn", "tpt")) for k, (v, f) in s.items()}


# ---------------------------------------------------------------- 発音
def gauss_read(buf, pos, loop):
    """S-DSP と同じ考え方の4点ガウス補間(高域が丸くなる)"""
    i = np.floor(pos).astype(int)
    fr = pos - i
    out = np.zeros(len(pos))
    ws = [np.exp(-(((k - 1) - fr) ** 2) / (2 * .55 ** 2)) for k in range(4)]
    tot = sum(ws)
    for k in range(4):
        j = i + k - 1
        v = buf[j % len(buf)] if loop else np.where((j >= 0) & (j < len(buf)), buf[np.clip(j, 0, len(buf) - 1)], 0)
        out += v * ws[k] / tot
    return out


ENV = {  # attack秒, 減衰の速さ, 持続レベル, release秒, ビブラート(cent), 音量
    "str": (.07, 1.5, .8, .16, 9, .55), "oboe": (.035, 2, .8, .09, 15, .40), "flute": (.05, 2, .85, .1, 16, .44),
    "horn": (.06, 1.6, .75, .14, 6, .52), "tpt": (.03, 3, .72, .1, 11, .40), "harp": (.002, 0, 1, .5, 0, .55),
    "pizz": (.002, 0, 1, .12, 0, .8), "timp": (.001, 0, 1, .5, 0, .75), "snare": (.001, 0, 1, .05, 0, .5),
}


def note(samples, inst, m, dur, vel):
    buf, f0, loop = samples[inst]
    a, d, sus, r, vib, gain = ENV[inst]
    n = int((dur + r) * SR)
    t = np.arange(n) / SR
    f = np.full(n, f0 if inst == "snare" else hz(m))
    if vib:
        depth = np.clip((t - .22) / .3, 0, 1) * vib
        f = f * 2 ** (depth * np.sin(2 * np.pi * 5.4 * t) / 1200)
    pos = np.cumsum(f / f0) - f[0] / f0 + 1
    y = gauss_read(buf, pos, loop)
    env = np.minimum(1, t / a) * (sus + (1 - sus) * np.exp(-np.maximum(0, t - a) * d))
    env *= np.where(t > dur, np.exp(-(t - dur) / (r / 3)), 1)
    env[-64:] *= np.linspace(1, 0, 64)
    return y * env * vel * gain


# ---------------------------------------------------------------- 編曲
def closest(pcs, prev, lo, hi):
    """pcs の音のうち、前の音に一番近い高さを選ぶ(なめらかな声部進行)"""
    cand = [m for m in range(lo, hi + 1) if m % 12 in pcs]
    return min(cand, key=lambda m: (abs(m - prev), m))


# 区間ごとの強弱(Cが頂点)
SWELL = {"I": .9, "A": .95, "A2": 1, "B": 1.05, "C": 1.4, "D": 1.15}


def arrange():
    ev = []  # (開始拍, 長さ拍, 楽器, midi, 強さ, パン, 声番号)

    def put(b, d, inst, m, vel, pan, voice):
        ev.append((b, d, inst, m, vel * SWELL[name], pan, voice))

    beat0 = 0.0
    prev = [midi("C4"), midi("E4"), midi("A4")]
    horn_prev = midi("A3")
    marks = {}
    for name, text, prog in SECTIONS:
        marks[name] = beat0
        # 旋律(声0)と、その重ね(声1)
        b = beat0
        for m, d in mel(text):
            if m is not None:
                ln = d * (.96 if d >= 1 else .9)
                lead, dbl, off, v, v2 = {
                    "I": ("flute", None, 0, .8, 0), "A": ("oboe", None, 0, .95, 0), "A2": ("flute", "str", -12, .85, .62),
                    "B": ("str", "horn", -12, .95, .7), "C": ("tpt", "str", 0, .8, .75), "D": ("str", "oboe", 0, .95, .6),
                }[name]
                put(b, ln, lead, m, v, -.08, 0)
                if dbl:
                    put(b, ln, dbl, m + off, v2, .22, 1)
            b += d
        # 伴奏
        cs = chords(prog)
        for i, ch in enumerate(cs):
            b = beat0 + i * 2
            pcs = [PC[x] for x in CH[ch].split()]
            bp = bass_pc(ch)
            low = min((m for m in range(33, 46) if m % 12 == bp), key=lambda m: abs(m - 40))
            # 低音(声2): 静かな所はピチカート、広がる所は弓で
            if name in ("A", "A2"):
                put(b, .9, "pizz", low, .85, 0, 2)
                put(b + 1, .9, "pizz", low + 12 if i % 2 == 0 else closest(pcs, low + 7, low, low + 12), .55, 0, 2)
            elif name == "C":
                for k, v in ((0, .85), (.75, .5), (1, .7), (1.5, .55)):
                    put(b + k, .28, "str", low, v, 0, 2)
            else:
                put(b, 1.9, "str", low, .8, 0, 2)
            # 内声の弦(声3〜5)
            if name in ("A2", "B", "D", "I", "A"):
                inner = [p for p in pcs if len(pcs) < 4 or p != bp]
                voic, used = [], set()
                for v_i, p in enumerate(prev):
                    left = [q for q in inner if q not in used] or inner
                    m = closest(left, p, [50, 55, 59][v_i], [64, 67, 71][v_i])
                    used.add(m % 12)
                    voic.append(m)
                prev = voic
                vel = {"I": .42, "A": .3, "A2": .38, "B": .42, "D": .42}[name]
                for v_i, m in enumerate(voic[:2] if name == "A2" else voic):
                    put(b, 1.94, "str", m, vel, [-.45, .4, -.25][v_i], 3 + v_i)
            else:  # C: 弦のきざみ。2声
                voic = [closest(pcs, prev[0], 52, 64), closest([p for p in pcs if p != bp] or pcs, prev[1] + 3, 58, 70)]
                prev = [voic[0], voic[1], prev[2]]
                for k in (0, .5, .75, 1, 1.5):
                    for v_i, m in enumerate(voic):
                        put(b + k, .2, "str", m, .52 if k in (0, 1) else .38, [-.45, .4][v_i], 3 + v_i)
            # ハープの分散和音(声6)
            if name != "C":
                arp = sorted({m for m in range(57, 82) if m % 12 in pcs})
                base = [0, 2, 1, 3] if i % 2 == 0 else [4, 2, 3, 1]
                for k, idx in enumerate(base):
                    put(b + k * .5, .5, "harp", arp[idx % len(arp)], .5 if k else .62, .5, 6)
            else:
                horn_prev = closest([p for p in pcs if p != bp] or pcs, horn_prev, 55, 67)
                put(b, 1.9, "horn", horn_prev, .72, -.3, 6)
            # 対旋律のホルン・打楽器(声7)
            if name in ("A2", "D"):
                horn_prev = closest([p for p in pcs if p not in {v % 12 for v in prev[:1]}], horn_prev + (2 if i % 4 < 2 else -2), 55, 67)
                put(b, 1.9, "horn", horn_prev, .5, -.35, 7)
            if name == "C":
                tn = min((m for m in range(38, 51) if m % 12 == bp), key=lambda m: abs(m - 43))
                if i % 2 == 0:
                    put(b, 1, "timp", tn, .8, .1, 7)
                    for k, v in ((1, .5), (1.5, .3), (1.75, .35)):
                        put(b + k, .2, "snare", 60, v, .15, 7)
                else:
                    for k, v in ((0, .6), (.75, .3), (1, .5), (1.5, .4), (1.75, .5)):
                        put(b + k, .2, "snare", 60, v, .15, 7)
            if name == "B" and i in (0, 8):
                put(b, 1.5, "timp", low, .45, .1, 7)
            if name == "I" and i >= 4:
                put(b, 1.9, "horn", closest(pcs, midi("E3"), 52, 62), .45, -.35, 7)
        beat0 += len(cs) * 2
    return ev, marks, beat0


def mixdown(samples, ev, total, loop0, beat=BEAT):
    """音符の一覧を8声・エコー付きで鳴らし、(波形, ループ開始秒, ループ終了秒) を返す。

    loop0 拍目から total 拍目までを繰り返す曲として書き出す。町や城の曲(area_themes.py)も使う。
    """
    looplen = total - loop0
    # 2周目の頭まで続けて鳴らし、残響ごと自然につながる位置でループさせる
    ev = ev + [(b + looplen, *rest) for b, *rest in ev if b >= loop0 and b < loop0 + 16]
    # 8声を超えないことを確かめる(同じ声の中では前の音を打ち切る)
    voices = {}
    for e in sorted(ev, key=lambda e: e[0]):
        voices.setdefault(e[6], []).append(e)
    assert len(voices) <= 8
    end = int((total + 16 + 4) * beat * SR)
    dry = np.zeros((end, 2))
    cache = {}
    for vs in voices.values():
        for i, (b, d, inst, m, vel, pan, _) in enumerate(vs):
            if i + 1 < len(vs):
                d = min(d, vs[i + 1][0] - b)
            key = (inst, m, round(d, 4), vel)
            if key not in cache:
                cache[key] = note(samples, inst, m, d * beat, vel)
            y = cache[key]
            s = int(round(b * beat * SR))
            y = y[: end - s]
            dry[s:s + len(y), 0] += y * np.sqrt((1 - pan) / 2)
            dry[s:s + len(y), 1] += y * np.sqrt((1 + pan) / 2)
    # エコー: 176ms + 簡単な低域フィルター付きフィードバック(S-DSP のエコー/FIR に相当)
    D_ = int(.176 * SR)
    echo = np.zeros_like(dry)
    fir = np.array([.12, .2, .3, .22, .1])
    for s in range(D_, end, D_):
        e = min(end, s + D_)
        src = dry[s - D_:e - D_] * .55 + echo[s - D_:e - D_][:, ::-1] * .42
        for c in range(2):
            echo[s:e, c] = np.convolve(src[:, c], fir, "same")
    mix = dry + echo * .8
    mix *= .82 / np.max(np.abs(mix))
    margin = 8  # ループ開始は A の頭から8拍後(エコーが落ち着いた後)
    ls, le = (loop0 + margin) * beat, (loop0 + margin + looplen) * beat
    return mix[: int((le + 1.0) * SR)], ls, le


def export(name, title, mix, ls, le):
    OUT.mkdir(parents=True, exist_ok=True)
    pcm = (mix * 32767).astype("<i2")
    tmp = OUT / f"{name}.wav"
    with wave.open(str(tmp), "wb") as w:
        w.setnchannels(2), w.setsampwidth(2), w.setframerate(SR)
        w.writeframes(pcm.tobytes())
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(tmp), "-b:a", "160k", str(OUT / f"{name}.mp3")], check=True)
    tmp.unlink()
    (OUT / f"{name}.json").write_text(json.dumps({"title": title, "loopStart": round(ls, 4), "loopEnd": round(le, 4)}, ensure_ascii=False) + "\n")
    print(f"{title}: 長さ {len(mix) / SR:.1f}s ループ {ls:.2f}〜{le:.2f}s")


def main():
    ev, marks, total = arrange()
    export("field", "はじまりの地平", *mixdown(make_samples(), ev, total, marks["A"]))


if __name__ == "__main__":
    main()
