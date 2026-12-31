/** 効果音とフィールド曲。効果音は Web Audio でその場合成、曲は tools/bgm/field_theme.py で書き出したもの */
type Se = "cursor" | "ok" | "back" | "talk" | "encounter" | "attack" | "hit" | "miss" | "damage" | "win" | "levelup" | "stairs" | "heal" | "seal";

const KEY = "a12-sound";

class Sound {
  bgmOn = true;
  seOn = true;
  private ctx: AudioContext | null = null;
  private bgmGain: GainNode | null = null;
  private buffer: Promise<{ buf: AudioBuffer; start: number; end: number }> | null = null;
  private source: AudioBufferSourceNode | null = null;
  private want = false;
  private ducked = false;
  /** 町から戻ったとき、曲を途中から続ける */
  private position = 0;
  private startedAt = 0;

  load() {
    try {
      const s = JSON.parse(localStorage.getItem(KEY) ?? "{}");
      this.bgmOn = s.bgm !== false;
      this.seOn = s.se !== false;
    } catch {}
  }
  private save() {
    try {
      localStorage.setItem(KEY, JSON.stringify({ bgm: this.bgmOn, se: this.seOn }));
    } catch {}
  }

  /** ブラウザの自動再生制限があるので、必ずボタンやキーの操作の中で呼ぶ */
  unlock() {
    if (!this.ctx) {
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      this.ctx = new Ctx();
      this.bgmGain = this.ctx.createGain();
      this.bgmGain.gain.value = 0;
      this.bgmGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
  }

  setBgm(on: boolean) {
    this.bgmOn = on;
    this.save();
    this.apply();
  }
  setSe(on: boolean) {
    this.seOn = on;
    this.save();
  }
  /** フィールドにいる間だけ true にする */
  field(on: boolean) {
    this.want = on;
    this.apply();
  }
  /** 戦闘中は音量を下げる */
  duck(on: boolean) {
    this.ducked = on;
    this.apply();
  }

  private apply() {
    const { ctx, bgmGain } = this;
    if (!ctx || !bgmGain) return;
    const play = this.want && this.bgmOn;
    bgmGain.gain.cancelScheduledValues(ctx.currentTime);
    bgmGain.gain.setTargetAtTime(play ? (this.ducked ? 0.22 : 0.6) : 0, ctx.currentTime, play ? 0.25 : 0.12);
    if (play && !this.source) void this.startBgm();
    if (!play && this.source) {
      const s = this.source;
      this.source = null;
      this.position += ctx.currentTime - this.startedAt;
      s.stop(ctx.currentTime + 0.6);
    }
  }

  private async startBgm() {
    const ctx = this.ctx!;
    this.buffer ??= Promise.all([
      fetch("/bgm/field.mp3").then((r) => r.arrayBuffer()).then((b) => ctx.decodeAudioData(b)),
      fetch("/bgm/field.json").then((r) => r.json() as Promise<{ loopStart: number; loopEnd: number }>),
    ]).then(([buf, j]) => ({ buf, start: j.loopStart, end: j.loopEnd }));
    let b;
    try {
      b = await this.buffer;
    } catch {
      this.buffer = null; // 読み込めなくてもゲームは続けられる
      return;
    }
    if (this.source || !(this.want && this.bgmOn)) return;
    const s = ctx.createBufferSource();
    s.buffer = b.buf;
    s.loop = true;
    s.loopStart = b.start;
    s.loopEnd = b.end;
    s.connect(this.bgmGain!);
    let at = this.position;
    if (at > b.end) at = b.start + ((at - b.start) % (b.end - b.start));
    this.position = at;
    this.startedAt = ctx.currentTime;
    s.start(0, at);
    this.source = s;
  }

  se(name: Se) {
    const ctx = this.ctx;
    if (!ctx || !this.seOn) return;
    const t0 = ctx.currentTime + 0.005;
    const tone = (type: OscillatorType, f0: number, f1: number, at: number, dur: number, vol: number) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(f0, t0 + at);
      if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t0 + at + dur);
      g.gain.setValueAtTime(vol, t0 + at);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + at + dur);
      o.connect(g).connect(ctx.destination);
      o.start(t0 + at);
      o.stop(t0 + at + dur + 0.02);
    };
    const noise = (at: number, dur: number, vol: number, freq: number) => {
      const n = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * dur), ctx.sampleRate);
      const d = n.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2;
      const s = ctx.createBufferSource();
      const f = ctx.createBiquadFilter();
      const g = ctx.createGain();
      f.type = "bandpass";
      f.frequency.value = freq;
      f.Q.value = 0.7;
      g.gain.value = vol;
      s.buffer = n;
      s.connect(f).connect(g).connect(ctx.destination);
      s.start(t0 + at);
    };
    const melody = (notes: [number, number, number][], vol: number) => {
      for (const [m, at, dur] of notes) {
        const f = 440 * 2 ** ((m - 69) / 12);
        tone("square", f, f, at, dur, vol);
        tone("triangle", f / 2, f / 2, at, dur, vol * 1.6);
      }
    };
    switch (name) {
      case "cursor": return tone("square", 880, 880, 0, 0.04, 0.04);
      case "ok": return tone("square", 988, 988, 0, 0.05, 0.05), tone("square", 1319, 1319, 0.05, 0.09, 0.05);
      case "back": return tone("square", 660, 440, 0, 0.09, 0.05);
      case "talk": return tone("triangle", 700, 900, 0, 0.07, 0.12);
      case "encounter": {
        for (let i = 0; i < 6; i++) tone("sawtooth", 220 * 2 ** (i / 6), 880 * 2 ** (i / 6), i * 0.07, 0.09, 0.06);
        return noise(0, 0.5, 0.12, 900);
      }
      case "attack": return noise(0, 0.16, 0.35, 2600);
      case "hit": return noise(0, 0.22, 0.5, 700), tone("square", 300, 60, 0, 0.2, 0.12);
      case "miss": return tone("triangle", 500, 260, 0, 0.18, 0.12);
      case "damage": return noise(0, 0.3, 0.55, 300), tone("sawtooth", 160, 45, 0, 0.3, 0.16);
      case "win": return melody([[67, 0, 0.12], [72, 0.12, 0.12], [76, 0.24, 0.12], [74, 0.36, 0.2], [77, 0.56, 0.14], [79, 0.72, 0.7]], 0.05);
      case "levelup": return melody([[65, 0, 0.1], [69, 0.1, 0.1], [72, 0.2, 0.1], [77, 0.3, 0.24], [75, 0.56, 0.12], [77, 0.7, 0.12], [81, 0.84, 0.8]], 0.055);
      case "stairs": return [0, 0.1, 0.2, 0.3].forEach((a) => noise(a, 0.07, 0.3, 500));
      case "heal": return melody([[72, 0, 0.1], [76, 0.08, 0.1], [79, 0.16, 0.1], [84, 0.24, 0.4]], 0.04);
      case "seal": return tone("sawtooth", 90, 60, 0, 0.35, 0.12);
    }
  }
}

export const sound = new Sound();
