import type { MapId } from "./maps";

/** 効果音と曲。効果音は Web Audio でその場合成、曲は tools/bgm/ のスクリプトで書き出したもの */
type Se = "cursor" | "ok" | "back" | "talk" | "encounter" | "attack" | "hit" | "miss" | "damage" | "win" | "levelup" | "stairs" | "heal" | "seal";

const KEY = "a12-sound";

type Track = "field" | "town" | "castle" | "demon" | "ura";
const TRACK: Record<MapId, Track> = { field: "field", town: "town", castle: "castle", demon: "demon", demonB1: "ura" };
type Loaded = { buf: AudioBuffer; start: number; end: number };
type Playing = { track: Track; source: AudioBufferSourceNode; gain: GainNode; at: number; startedAt: number };

class Sound {
  bgmOn = true;
  seOn = true;
  private ctx: AudioContext | null = null;
  private buffers = new Map<Track, Promise<Loaded>>();
  private now: Playing | null = null;
  private want: Track | null = null;
  private ducked = false;
  /** フィールドの曲だけは、町などから戻ったときに途中から続ける */
  private fieldAt = 0;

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
  /** いる場所の曲に切り替える。null で止める */
  place(map: MapId | null) {
    this.want = map && TRACK[map];
    this.apply();
  }
  /** 戦闘中は音量を下げる */
  duck(on: boolean) {
    this.ducked = on;
    this.apply();
  }

  private apply() {
    const { ctx, now } = this;
    if (!ctx) return;
    const track = this.bgmOn ? this.want : null;
    if (now && now.track !== track) {
      this.now = null;
      if (now.track === "field") this.fieldAt = now.at + ctx.currentTime - now.startedAt;
      now.gain.gain.cancelScheduledValues(ctx.currentTime);
      now.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.12);
      now.source.stop(ctx.currentTime + 0.7);
    }
    if (this.now) this.now.gain.gain.setTargetAtTime(this.volume(), ctx.currentTime, 0.25);
    else if (track) void this.start(ctx, track);
  }

  private volume() {
    return this.ducked ? 0.22 : 0.6;
  }

  private fetchTrack(ctx: AudioContext, track: Track) {
    let p = this.buffers.get(track);
    if (!p) {
      p = Promise.all([
        fetch(`/bgm/${track}.mp3`).then((r) => r.arrayBuffer()).then((b) => ctx.decodeAudioData(b)),
        fetch(`/bgm/${track}.json`).then((r) => r.json() as Promise<{ loopStart: number; loopEnd: number }>),
      ]).then(([buf, j]) => ({ buf, start: j.loopStart, end: j.loopEnd }));
      this.buffers.set(track, p);
      // 展開した曲は大きいので、フィールドと今の場所の分だけ持っておく
      for (const t of this.buffers.keys()) if (t !== track && t !== "field") this.buffers.delete(t);
    }
    return p;
  }

  private async start(ctx: AudioContext, track: Track) {
    let b: Loaded;
    try {
      b = await this.fetchTrack(ctx, track);
    } catch {
      this.buffers.delete(track); // 読み込めなくてもゲームは続けられる
      return;
    }
    // 読み込みを待つ間に、場所や設定が変わっていたら鳴らさない
    if (this.now || this.want !== track || !this.bgmOn) return;
    const source = ctx.createBufferSource();
    source.buffer = b.buf;
    source.loop = true;
    source.loopStart = b.start;
    source.loopEnd = b.end;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.gain.setTargetAtTime(this.volume(), ctx.currentTime, track === "field" ? 0.25 : 0.08);
    source.connect(gain).connect(ctx.destination);
    let at = track === "field" ? this.fieldAt : 0;
    if (at > b.end) at = b.start + ((at - b.start) % (b.end - b.start));
    source.start(0, at);
    this.now = { track, source, gain, at, startedAt: ctx.currentTime };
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
