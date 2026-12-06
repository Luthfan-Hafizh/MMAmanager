// The game's sound: every sound is made here, in code, with the browser's own audio (no files to
// download or keep offline). A master volume and one for each kind of sound, as a game's audio
// settings have them: the music, the crowd and the gym, the fight's effects (the bell, the shots,
// the slams), the referee's voice, the results and the inbox, and the menus' clicks. The browser
// lets sound start only after the first click or key, so it wakes then.

import { useSyncExternalStore } from "react";

// ---------- settings ----------

export type Bus = "crowd" | "fx" | "alerts" | "voice" | "ui" | "music";
const BUSES: Bus[] = ["crowd", "fx", "alerts", "voice", "ui", "music"];

export interface SoundSettings {
  on: boolean;
  master: number;
  crowd: number;
  /** The fight: the bell, the shots, knockdowns and slams. */
  fx: number;
  /** Results, the inbox and the milestones: the stings and the chimes. */
  alerts: number;
  /** The referee's voice. */
  voice: number;
  /** The menus: clicks, options, switches and pages. */
  ui: number;
  music: number;
  /** Music on quietly in a career, not only on the title screen. */
  gameMusic: boolean;
  /** Quiet while the game's window isn't the one in front. */
  bgMute: boolean;
}

const KEY = "mmam:sound";
export const SOUND_DEFAULTS: SoundSettings = { on: true, master: 0.7, crowd: 0.7, fx: 0.8, alerts: 0.7, voice: 0.8, ui: 0.45, music: 0.5, gameMusic: false, bgMute: true };

function load(): SoundSettings {
  try {
    const raw = typeof localStorage !== "undefined" ? localStorage.getItem(KEY) : null;
    if (raw) {
      const old = JSON.parse(raw) as Partial<SoundSettings>;
      // Settings from before the results and the referee had volumes of their own: they keep
      // the effects' level, and the menus, which were off then, come on.
      if (old.alerts === undefined) {
        const fx = old.fx ?? SOUND_DEFAULTS.fx;
        return { ...SOUND_DEFAULTS, ...old, alerts: fx, voice: fx, ui: old.ui || SOUND_DEFAULTS.ui };
      }
      return { ...SOUND_DEFAULTS, ...old };
    }
  } catch {
    /* private mode */
  }
  return { ...SOUND_DEFAULTS };
}

let settings: SoundSettings = load();
const listeners = new Set<() => void>();

export function useSound(): SoundSettings {
  return useSyncExternalStore(
    (f) => (listeners.add(f), () => listeners.delete(f)),
    () => settings,
    () => settings,
  );
}

export function soundSettings(): SoundSettings {
  return settings;
}

export function setSound(p: Partial<SoundSettings>): void {
  settings = { ...settings, ...p };
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    /* private mode: this session only */
  }
  applyLevels();
  refreshMusic();
  listeners.forEach((f) => f());
}

// ---------- the audio graph ----------

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
const buses = {} as Record<Bus, GainNode>;
let noiseBuf: AudioBuffer | null = null;
let hidden = false;

const level = (b: Bus) => (settings.on ? settings.master * settings[b] : 0);

function applyLevels(): void {
  if (!ctx || !master) return;
  const t = ctx.currentTime;
  master.gain.setTargetAtTime(settings.on && !(hidden && settings.bgMute) ? settings.master : 0, t, 0.08);
  for (const b of BUSES) buses[b].gain.setTargetAtTime(settings[b] * (b === "crowd" ? 0.9 : b === "music" ? 0.55 : 1), t, 0.08);
}

/** A hall's echo, made rather than recorded: early reflections, then a tail that dies away, wider in stereo. */
function hallEcho(c: AudioContext, sec: number): AudioBuffer {
  const n = Math.floor(c.sampleRate * sec);
  const buf = c.createBuffer(2, n, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < n; i++) {
      const x = i / n;
      d[i] = (Math.random() * 2 - 1) * Math.pow(1 - x, 3.2) * (x < 0.004 ? x / 0.004 : 1) * 0.5;
    }
    // A few early reflections off the walls and the roof.
    for (const ms of [11, 19, 27, 41, 58]) {
      const i = Math.floor(((ms + (ch ? 3 : 0)) / 1000) * c.sampleRate);
      if (i < n) d[i] += (ch ? -1 : 1) * 0.5 * (1 - ms / 80);
    }
  }
  return buf;
}

/** Wake the audio (it may only start from a click or a key). */
export function unlockAudio(): void {
  if (typeof window === "undefined") return;
  if (!ctx) {
    const C = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!C) return;
    ctx = new C();
    master = ctx.createGain();
    // A soft limiter on the way out, so a knockout over a roaring crowd never clips.
    const lim = ctx.createDynamicsCompressor();
    lim.threshold.value = -10;
    lim.knee.value = 8;
    lim.ratio.value = 6;
    lim.attack.value = 0.004;
    lim.release.value = 0.25;
    master.connect(lim).connect(ctx.destination);
    for (const b of BUSES) {
      buses[b] = ctx.createGain();
      buses[b].connect(master);
    }
    // The arena: a hall's echo under the crowd, the fight and the fanfares (never the menus),
    // so nothing sounds as if it were played in an empty cupboard.
    const hall = ctx.createConvolver();
    hall.buffer = hallEcho(ctx, 2.6);
    hall.connect(master);
    for (const [b, v] of [["crowd", 0.14], ["fx", 0.28], ["alerts", 0.16], ["music", 0.12]] as [Bus, number][]) {
      const send = ctx.createGain();
      send.gain.value = v;
      buses[b].connect(send).connect(hall);
    }
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    applyLevels();
    refreshMusic();
    refreshAmbience();
  }
  if (ctx.state === "suspended") void ctx.resume();
}

/** The context, when sound can play and the bus is heard. */
function ready(b: Bus): AudioContext | null {
  if (!ctx || ctx.state !== "running" || level(b) <= 0.001) return null;
  return ctx;
}

const rand = (a: number, b: number) => a + Math.random() * (b - a);

function env(g: AudioParam, t: number, a: number, peak: number, d: number, hold = 0): void {
  g.setValueAtTime(0.0001, t);
  g.linearRampToValueAtTime(peak, t + a);
  if (hold) g.setValueAtTime(peak, t + a + hold);
  g.exponentialRampToValueAtTime(0.0001, t + a + hold + d);
}

interface ToneOpts {
  type?: OscillatorType;
  to?: number;
  glide?: number;
  a?: number;
  d?: number;
  hold?: number;
  peak?: number;
  lp?: number;
  vib?: number;
  detune?: number;
  /** Left (-1) to right (1). */
  pan?: number;
}

function tone(c: AudioContext, bus: Bus, f: number, t: number, o: ToneOpts = {}): void {
  const osc = c.createOscillator();
  osc.type = o.type ?? "sine";
  osc.frequency.setValueAtTime(f, t);
  if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + (o.glide ?? 0.1));
  if (o.detune) osc.detune.value = o.detune;
  const g = c.createGain();
  const a = o.a ?? 0.005;
  const d = o.d ?? 0.2;
  env(g.gain, t, a, o.peak ?? 0.3, d, o.hold ?? 0);
  let node: AudioNode = osc;
  if (o.lp) {
    const lp = c.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = o.lp;
    node.connect(lp);
    node = lp;
  }
  if (o.vib) {
    const lfo = c.createOscillator();
    const lg = c.createGain();
    lfo.frequency.value = rand(4.5, 6.5);
    lg.gain.value = o.vib;
    lfo.connect(lg).connect(osc.frequency);
    lfo.start(t);
    lfo.stop(t + a + (o.hold ?? 0) + d + 0.05);
  }
  node.connect(g).connect(out(c, bus, o.pan));
  osc.start(t);
  osc.stop(t + a + (o.hold ?? 0) + d + 0.05);
}

interface NoiseOpts {
  type?: BiquadFilterType;
  f?: number;
  to?: number;
  q?: number;
  a?: number;
  d?: number;
  hold?: number;
  peak?: number;
  pan?: number;
}

/** Where a sound goes: its bus, through a panner when it has a place left or right. */
function out(c: AudioContext, bus: Bus, pan?: number): AudioNode {
  if (!pan || !c.createStereoPanner) return buses[bus];
  const p = c.createStereoPanner();
  p.pan.value = Math.max(-1, Math.min(1, pan));
  p.connect(buses[bus]);
  return p;
}

function noise(c: AudioContext, bus: Bus, t: number, o: NoiseOpts = {}): void {
  const src = c.createBufferSource();
  src.buffer = noiseBuf;
  src.loop = true;
  const flt = c.createBiquadFilter();
  flt.type = o.type ?? "bandpass";
  flt.frequency.setValueAtTime(o.f ?? 1000, t);
  const a = o.a ?? 0.002;
  const d = o.d ?? 0.1;
  if (o.to) flt.frequency.exponentialRampToValueAtTime(o.to, t + a + (o.hold ?? 0) + d);
  flt.Q.value = o.q ?? 1;
  const g = c.createGain();
  env(g.gain, t, a, o.peak ?? 0.3, d, o.hold ?? 0);
  src.connect(flt).connect(g).connect(out(c, bus, o.pan));
  src.start(t, Math.random() * 2);
  src.stop(t + a + (o.hold ?? 0) + d + 0.05);
}

// ---------- the crowd and the gym ----------

interface Bed {
  stop: (fade?: number) => void;
  set: (v: number, ramp?: number) => void;
}

/** The arena's bed: a hall full of people, never silent. Not a wash of noise rising and falling
 * (that is the sea): a steady air in the voices' band, and over it a murmur of many voices, each
 * a short vowel at its own pitch and place, more of them and louder as the fight heats up. */
function arenaBed(c: AudioContext): Bed {
  const out = c.createGain();
  out.gain.value = 0.0001;
  out.connect(buses.crowd);
  let lvl = 0.4;
  let alive = true;
  let timer = 0;
  // The air of the hall: noise kept to where voices live, the boom and the hiss taken off.
  const src = c.createBufferSource();
  src.buffer = noiseBuf;
  src.loop = true;
  const hp = c.createBiquadFilter();
  hp.type = "highpass";
  hp.frequency.value = 240;
  const body = c.createBiquadFilter();
  body.type = "peaking";
  body.frequency.value = 900;
  body.Q.value = 0.7;
  body.gain.value = 6;
  const lp = c.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.value = 2600;
  const air = c.createGain();
  air.gain.value = 0.16;
  src.connect(hp).connect(body).connect(lp).connect(air).connect(out);
  src.start(0, Math.random() * 2);
  // One voice: a buzz at a speaking pitch through two vowel formants, a fraction of a second.
  const VOWELS: [number, number][] = [[730, 1090], [530, 1840], [270, 2290], [570, 840], [440, 1020], [660, 1720], [490, 1350]];
  const voice = (t: number) => {
    const o = c.createOscillator();
    o.type = "sawtooth";
    const f0 = rand(95, 240) * (Math.random() < 0.35 ? 1.6 : 1);
    o.frequency.setValueAtTime(f0, t);
    const len = rand(0.12, 0.4) * (1.2 - lvl * 0.4);
    o.frequency.linearRampToValueAtTime(f0 * rand(0.9, 1.12 + lvl * 0.15), t + len);
    const [f1, f2] = VOWELS[Math.floor(Math.random() * VOWELS.length)];
    const g = c.createGain();
    env(g.gain, t, len * 0.3, rand(0.5, 1) * (0.006 + 0.01 * lvl), len * 0.7);
    const sum = c.createGain();
    for (const [fr, q, gain] of [[f1, 6, 1], [f2, 8, 0.6]] as [number, number, number][]) {
      const bp = c.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.value = fr * rand(0.92, 1.08);
      bp.Q.value = q;
      const fg = c.createGain();
      fg.gain.value = gain;
      o.connect(bp).connect(fg).connect(sum);
    }
    // Each voice at its own place in the hall.
    const pan = c.createStereoPanner();
    pan.pan.value = rand(-0.9, 0.9);
    sum.connect(g).connect(pan).connect(out);
    o.start(t);
    o.stop(t + len + 0.05);
  };
  const pace = () => {
    if (!alive) return;
    // Ahead by a beat, so a busy page never leaves a gap: 8 voices a second when it's calm, 40 when it roars.
    const t0 = c.currentTime + 0.05;
    const n = Math.round((8 + 32 * lvl) * 0.12 * rand(0.6, 1.4));
    for (let k = 0; k < n; k++) voice(t0 + Math.random() * 0.12);
    timer = window.setTimeout(pace, 120);
  };
  pace();
  return {
    set(v, ramp = 1.2) {
      lvl = v;
      const t = c.currentTime;
      out.gain.setTargetAtTime(0.03 + 0.5 * v, t, ramp / 3);
      // A louder crowd is a brighter one: more of the shouting band.
      lp.frequency.setTargetAtTime(2200 + 1400 * v, t, ramp / 3);
      body.frequency.setTargetAtTime(800 + 500 * v, t, ramp / 3);
    },
    stop(fade = 1.2) {
      alive = false;
      window.clearTimeout(timer);
      const t = c.currentTime;
      out.gain.setTargetAtTime(0.0001, t, fade / 4);
      src.stop(t + fade + 0.1);
    },
  };
}

/** The gym: the room, a bag being worked, a rope, the plates, a coach's whistle now and then. */
function gymBed(c: AudioContext): Bed {
  const out = c.createGain();
  out.gain.value = 0.0001;
  out.connect(buses.crowd);
  const room = c.createBufferSource();
  room.buffer = noiseBuf;
  room.loop = true;
  const rf = c.createBiquadFilter();
  rf.type = "lowpass";
  rf.frequency.value = 260;
  const rg = c.createGain();
  rg.gain.value = 0.12;
  room.connect(rf).connect(rg).connect(out);
  room.start();
  let alive = true;
  let timer = 0;
  const hit = (t: number, peak: number) => {
    // A heavy bag: a thud and the chain's rattle.
    const o = c.createOscillator();
    o.frequency.setValueAtTime(95, t);
    o.frequency.exponentialRampToValueAtTime(48, t + 0.12);
    const g = c.createGain();
    env(g.gain, t, 0.003, peak, 0.16);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + 0.25);
    const n = c.createBufferSource();
    n.buffer = noiseBuf;
    const f = c.createBiquadFilter();
    f.type = "bandpass";
    f.frequency.value = 1400;
    const ng = c.createGain();
    env(ng.gain, t, 0.002, peak * 0.5, 0.05);
    n.connect(f).connect(ng).connect(out);
    n.start(t, Math.random() * 2);
    n.stop(t + 0.1);
  };
  const tick = (t: number, f: number, peak: number, d: number) => {
    const n = c.createBufferSource();
    n.buffer = noiseBuf;
    const fl = c.createBiquadFilter();
    fl.type = "bandpass";
    fl.frequency.value = f;
    fl.Q.value = 4;
    const g = c.createGain();
    env(g.gain, t, 0.001, peak, d);
    n.connect(fl).connect(g).connect(out);
    n.start(t, Math.random() * 2);
    n.stop(t + d + 0.05);
  };
  const plate = (t: number) => {
    for (const [f, p] of [[523, 0.12], [1247, 0.07], [2210, 0.04]] as [number, number][]) {
      const o = c.createOscillator();
      o.frequency.value = f * rand(0.97, 1.03);
      const g = c.createGain();
      env(g.gain, t, 0.002, p, 0.5);
      o.connect(g).connect(out);
      o.start(t);
      o.stop(t + 0.6);
    }
  };
  const next = () => {
    if (!alive) return;
    const t = c.currentTime + 0.05;
    const r = Math.random();
    if (r < 0.45) {
      // A combination on the bag.
      const n = 2 + Math.floor(Math.random() * 4);
      for (let k = 0; k < n; k++) hit(t + k * rand(0.16, 0.3), rand(0.25, 0.5));
    } else if (r < 0.65) {
      // The skipping rope.
      for (let k = 0; k < 14; k++) tick(t + k * 0.36, 3200, 0.08, 0.03);
    } else if (r < 0.82) {
      // Pads: a coach calling the shots.
      for (let k = 0; k < 3; k++) tick(t + k * 0.22, 900, 0.3, 0.06);
    } else if (r < 0.95) plate(t);
    else {
      const o = c.createOscillator();
      o.type = "triangle";
      o.frequency.value = 2900;
      const g = c.createGain();
      env(g.gain, t, 0.01, 0.05, 0.35, 0.25);
      o.connect(g).connect(out);
      o.start(t);
      o.stop(t + 0.7);
    }
    timer = window.setTimeout(next, rand(1400, 4200));
  };
  timer = window.setTimeout(next, 600);
  return {
    set(v, ramp = 1) {
      out.gain.setTargetAtTime(0.5 * v, c.currentTime, ramp / 3);
    },
    stop(fade = 1) {
      alive = false;
      window.clearTimeout(timer);
      out.gain.setTargetAtTime(0.0001, c.currentTime, fade / 4);
      room.stop(c.currentTime + fade + 0.1);
    },
  };
}

type AmbienceKind = "arena" | "gym";
const ambStack: { id: number; kind: AmbienceKind; level: number }[] = [];
let amb: { kind: AmbienceKind; bed: Bed } | null = null;
let ambId = 0;

function refreshAmbience(): void {
  const top = ambStack[ambStack.length - 1];
  if (!ctx || !noiseBuf) return;
  if (amb && (!top || top.kind !== amb.kind)) {
    amb.bed.stop();
    amb = null;
  }
  if (top && !amb) amb = { kind: top.kind, bed: top.kind === "arena" ? arenaBed(ctx) : gymBed(ctx) };
  if (top && amb) amb.bed.set(top.level);
}

/** Start the arena or the gym under a page; the function it returns takes it away. */
export function pushAmbience(kind: AmbienceKind, lvl = 0.4): () => void {
  const id = ++ambId;
  ambStack.push({ id, kind, level: lvl });
  refreshAmbience();
  return () => {
    const i = ambStack.findIndex((x) => x.id === id);
    if (i >= 0) ambStack.splice(i, 1);
    refreshAmbience();
  };
}

/** How loud the arena is now, 0..1. */
export function setCrowd(v: number, ramp = 1.2): void {
  const top = ambStack[ambStack.length - 1];
  if (top?.kind === "arena") top.level = Math.max(0, Math.min(1, v));
  if (amb?.kind === "arena") amb.bed.set(Math.max(0, Math.min(1, v)), ramp);
}

/** Cheering voices: a few rising "woo"s over the noise. */
function voices(c: AudioContext, t: number, n: number, lo: number, hi: number, peak: number, d: number, up: number): void {
  for (let k = 0; k < n; k++) {
    const f = rand(lo, hi);
    tone(c, "crowd", f, t + rand(0, 0.35), { type: "sawtooth", to: f * up, glide: d * 0.6, a: rand(0.08, 0.2), d, hold: d * 0.2, peak, lp: 1100, vib: f * 0.04, pan: rand(-0.8, 0.8) });
  }
}

/** The crowd roars: a knockdown, a big shot, the finish. 0..1. */
export function roar(power = 0.6): void {
  const c = ready("crowd");
  if (!c) return;
  const t = c.currentTime;
  const d = 1.4 + 2.6 * power;
  noise(c, "crowd", t, { type: "bandpass", f: 700, to: 1100, q: 0.6, a: 0.12, hold: d * 0.3, d, peak: 0.25 + 0.45 * power });
  noise(c, "crowd", t + 0.05, { type: "highpass", f: 2200, q: 0.5, a: 0.2, hold: d * 0.2, d: d * 0.8, peak: 0.05 + 0.12 * power });
  noise(c, "crowd", t, { type: "lowpass", f: 400, q: 0.5, a: 0.1, hold: d * 0.3, d, peak: 0.2 + 0.3 * power });
  voices(c, t, 3 + Math.round(power * 6), 300, 650, 0.012 + 0.02 * power, d * 0.7, 1.35);
}

/** "Ooh": a near miss, a submission locked in, a big slam. */
export function ooh(power = 0.5): void {
  const c = ready("crowd");
  if (!c) return;
  const t = c.currentTime;
  noise(c, "crowd", t, { type: "bandpass", f: 420, to: 700, q: 2.5, a: 0.25, hold: 0.3, d: 1.2, peak: 0.2 + 0.3 * power });
  voices(c, t, 4 + Math.round(power * 4), 180, 320, 0.015 + 0.015 * power, 1.2, 1.5);
}

/** The boos: a round with nothing in it, or the wrong fighter in the wrong town. */
export function boo(power = 0.5): void {
  const c = ready("crowd");
  if (!c) return;
  const t = c.currentTime;
  noise(c, "crowd", t, { type: "lowpass", f: 300, q: 0.7, a: 0.5, hold: 1.2, d: 1.2, peak: 0.25 + 0.3 * power });
  for (let k = 0; k < 6 + Math.round(power * 6); k++) {
    const f = rand(95, 170);
    tone(c, "crowd", f, t + rand(0, 0.5), { type: "sawtooth", to: f * 0.85, glide: 2, a: 0.4, hold: 1, d: 1, peak: 0.012 + 0.012 * power, lp: 520, vib: 3, pan: rand(-0.8, 0.8) });
  }
}

/** Hands together: between rounds, after a decision. */
export function applause(sec = 2.5, power = 0.6): void {
  const c = ready("crowd");
  if (!c) return;
  const t0 = c.currentTime;
  const n = Math.round(sec * (25 + 50 * power));
  for (let k = 0; k < n; k++) {
    const t = t0 + Math.pow(Math.random(), 1.4) * sec;
    noise(c, "crowd", t, { type: "bandpass", f: rand(900, 2600), q: rand(0.8, 1.6), a: 0.001, d: rand(0.03, 0.07), peak: rand(0.25, 0.6) * power, pan: rand(-0.9, 0.9) });
  }
}

// ---------- the fight ----------

/** The bell: one ring to start a round, three to end it. */
export function bell(times = 1): void {
  const c = ready("fx");
  if (!c) return;
  for (let k = 0; k < times; k++) {
    const t = c.currentTime + k * 0.42;
    for (const [r, p, d] of [[1, 0.3, 2.4], [2.76, 0.12, 1.4], [5.4, 0.06, 0.8], [8.93, 0.03, 0.5]] as [number, number, number][]) tone(c, "fx", 760 * r, t, { a: 0.002, d, peak: p });
    noise(c, "fx", t, { type: "highpass", f: 4000, a: 0.001, d: 0.03, peak: 0.15 });
  }
}

/** The ten-second clapper: wood on wood. */
export function clapper(): void {
  const c = ready("fx");
  if (!c) return;
  for (let k = 0; k < 6; k++) {
    const t = c.currentTime + k * 0.13;
    noise(c, "fx", t, { type: "bandpass", f: 2300, q: 3, a: 0.001, d: 0.05, peak: 1.2 });
    tone(c, "fx", 1650, t, { type: "triangle", a: 0.001, d: 0.06, peak: 0.25 });
  }
}

/** A clean shot landing. power 0..1; a kick has more slap. */
export function strike(power = 0.5, kick = false, delay = 0): void {
  const c = ready("fx");
  if (!c) return;
  const t = c.currentTime + delay;
  const pan = rand(-0.35, 0.35);
  // The snap on the skin, the thud of the body behind it, and the air it pushes.
  noise(c, "fx", t, { type: "highpass", f: kick ? 3200 : 2400, a: 0.0005, d: kick ? 0.035 : 0.02, peak: 0.18 + 0.3 * power, pan });
  tone(c, "fx", rand(95, 125), t, { to: 42, glide: 0.11, a: 0.002, d: 0.14, peak: 0.25 + 0.5 * power, pan });
  noise(c, "fx", t, { type: "bandpass", f: kick ? 2600 : 1500, to: kick ? 1200 : 700, q: 1.2, a: 0.001, d: kick ? 0.08 : 0.05, peak: 0.12 + 0.25 * power + (kick ? 0.1 : 0), pan });
  noise(c, "fx", t, { type: "lowpass", f: 500, a: 0.001, d: 0.09, peak: 0.15 + 0.2 * power, pan });
}

/** A knockdown: the shot, and the body hitting the canvas. */
/** A shot that misses: the air it moves, a quick sweep. */
export function whoosh(delay = 0): void {
  const c = ready("fx");
  if (!c) return;
  const t = c.currentTime + delay;
  noise(c, "fx", t, { type: "bandpass", f: 500, to: 1800, q: 1.4, a: 0.04, d: 0.12, peak: 0.1, pan: rand(-0.3, 0.3) });
}

export function knockdown(): void {
  const c = ready("fx");
  strike(1);
  if (c) {
    const t = c.currentTime + 0.32;
    tone(c, "fx", 70, t, { to: 32, glide: 0.25, a: 0.003, d: 0.35, peak: 0.6 });
    noise(c, "fx", t, { type: "lowpass", f: 300, a: 0.003, d: 0.3, peak: 0.4 });
  }
  roar(0.9);
}

/** A takedown slam on the mat. */
export function slam(power = 0.6): void {
  const c = ready("fx");
  if (!c) return;
  const t = c.currentTime;
  tone(c, "fx", 78, t, { to: 34, glide: 0.28, a: 0.004, d: 0.4, peak: 0.35 + 0.4 * power });
  noise(c, "fx", t, { type: "lowpass", f: 260, a: 0.004, d: 0.35, peak: 0.3 + 0.3 * power });
  noise(c, "fx", t + 0.02, { type: "bandpass", f: 900, q: 1, a: 0.002, d: 0.12, peak: 0.12 });
}

// ---------- stings, chimes and milestones ----------

const NOTE = (n: string): number => {
  const m = /^([A-G])(#|b)?(\d)$/.exec(n)!;
  const semis = { C: -9, D: -7, E: -5, F: -4, G: -2, A: 0, B: 2 }[m[1] as "C"]! + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0);
  return 440 * Math.pow(2, (semis + (Number(m[3]) - 4) * 12) / 12);
};

/** A brass-like note: two detuned saws, the filter opening as it swells. */
function brass(c: AudioContext, bus: Bus, f: number, t: number, len: number, peak = 0.12): void {
  for (const det of [-7, 7]) {
    const o = c.createOscillator();
    o.type = "sawtooth";
    o.frequency.value = f;
    o.detune.value = det;
    const lp = c.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(500, t);
    lp.frequency.linearRampToValueAtTime(2800, t + 0.08);
    lp.frequency.exponentialRampToValueAtTime(900, t + len);
    const g = c.createGain();
    env(g.gain, t, 0.04, peak, Math.max(0.2, len * 0.6), len * 0.4);
    o.connect(lp).connect(g).connect(buses[bus]);
    o.start(t);
    o.stop(t + len + 0.3);
  }
}

function timpani(c: AudioContext, t: number, n: number): void {
  for (let k = 0; k < n; k++) {
    const tt = t + k * 0.07;
    tone(c, "fx", 82, tt, { to: 70, glide: 0.2, a: 0.003, d: 0.5, peak: 0.12 + 0.02 * k });
    noise(c, "fx", tt, { type: "lowpass", f: 350, a: 0.002, d: 0.12, peak: 0.08 });
  }
}

export type StingKind = "win" | "loss" | "draw" | "title";

/** When the last result played: the belt's message right after doesn't play the fanfare twice. */
let lastSting = 0;

/** The result: a win, a loss, a draw, a belt. */
export function sting(kind: StingKind): void {
  const c = ready("alerts");
  if (!c) return;
  lastSting = Date.now();
  const t = c.currentTime + 0.05;
  if (kind === "win") {
    ["C4", "E4", "G4"].forEach((n, k) => brass(c, "alerts", NOTE(n), t + k * 0.12, 0.25));
    for (const n of ["C4", "G4", "C5", "E5"]) brass(c, "alerts", NOTE(n), t + 0.38, 1.6, 0.08);
  } else if (kind === "title") {
    timpani(c, t, 10);
    ["G4", "G4", "G4", "C5"].forEach((n, k) => brass(c, "alerts", NOTE(n), t + 0.75 + [0, 0.14, 0.28, 0.45][k], k === 3 ? 0.4 : 0.12));
    ["E5", "D5"].forEach((n, k) => brass(c, "alerts", NOTE(n), t + 1.3 + k * 0.22, 0.2));
    for (const n of ["C3", "C4", "E4", "G4", "C5", "E5", "G5"]) brass(c, "alerts", NOTE(n), t + 1.78, 2.6, 0.06);
    tone(c, "alerts", NOTE("C6"), t + 1.78, { type: "triangle", a: 0.002, d: 2.2, peak: 0.05 });
  } else if (kind === "loss") {
    ["A3", "G3", "F3", "E3"].forEach((n, k) => tone(c, "alerts", NOTE(n), t + k * 0.42, { type: "triangle", a: 0.06, d: k === 3 ? 2 : 0.5, hold: 0.15, peak: 0.14, lp: 1200 }));
    tone(c, "alerts", NOTE("A2"), t, { type: "sine", a: 0.3, hold: 1, d: 2, peak: 0.1 });
  } else {
    for (const n of ["C4", "D4", "G4"]) tone(c, "alerts", NOTE(n), t, { type: "triangle", a: 0.08, hold: 0.6, d: 1.4, peak: 0.09, lp: 1800 });
  }
}

export type ChimeKind = "message" | "offer" | "sponsor" | "bad" | "contract" | "rankUp" | "rankDown" | "belt" | "record";

/** The inbox and the milestones: a sound for what came in. */
export function chime(kind: ChimeKind): void {
  const c = ready("alerts");
  if (!c) return;
  if ((kind === "belt" || kind === "rankUp" || kind === "rankDown") && Date.now() - lastSting < 20000) return;
  const t = c.currentTime + 0.02;
  const bellNote = (n: string, at: number, peak = 0.1, d = 0.9) => {
    tone(c, "alerts", NOTE(n), t + at, { a: 0.003, d, peak });
    tone(c, "alerts", NOTE(n) * 2.01, t + at, { a: 0.003, d: d * 0.5, peak: peak * 0.3 });
  };
  switch (kind) {
    case "message":
      bellNote("E6", 0, 0.07);
      bellNote("B6", 0.11, 0.06);
      break;
    case "offer":
      ["C6", "E6", "G6"].forEach((n, k) => bellNote(n, k * 0.09, 0.07));
      break;
    case "sponsor":
      // A coin.
      tone(c, "alerts", NOTE("B5"), t, { type: "square", a: 0.002, d: 0.08, peak: 0.05, lp: 4000 });
      tone(c, "alerts", NOTE("E6"), t + 0.08, { type: "square", a: 0.002, d: 0.5, peak: 0.05, lp: 4000 });
      break;
    case "bad":
      tone(c, "alerts", NOTE("D4"), t, { type: "triangle", a: 0.02, d: 0.5, hold: 0.1, peak: 0.13, lp: 1400 });
      tone(c, "alerts", NOTE("C#4"), t + 0.28, { type: "triangle", a: 0.02, d: 1.1, hold: 0.1, peak: 0.13, lp: 1200, vib: 3 });
      tone(c, "alerts", NOTE("D3"), t, { a: 0.05, d: 1.2, hold: 0.2, peak: 0.08 });
      break;
    case "contract":
      // The pen, then a short fanfare.
      for (let k = 0; k < 5; k++) noise(c, "alerts", t + k * 0.05, { type: "bandpass", f: rand(3000, 5000), q: 3, a: 0.004, d: 0.04, peak: 0.05 });
      ["G4", "C5", "E5"].forEach((n, k) => brass(c, "alerts", NOTE(n), t + 0.35 + k * 0.1, k === 2 ? 0.8 : 0.15, 0.06));
      break;
    case "rankUp":
      ["C5", "E5", "G5", "C6"].forEach((n, k) => bellNote(n, k * 0.08, 0.07, 0.7));
      break;
    case "rankDown":
      ["G5", "E5", "C5"].forEach((n, k) => bellNote(n, k * 0.12, 0.05, 0.7));
      break;
    case "belt":
      sting("title");
      break;
    case "record":
      ["C6", "E6", "G6", "C7", "E7"].forEach((n, k) => tone(c, "alerts", NOTE(n), t + k * 0.06, { type: "triangle", a: 0.002, d: 0.6, peak: 0.05 }));
      break;
  }
}

// ---------- the referee ----------

/** A line from the referee, in the system's own voice (where there is one). */
export function referee(text: string): void {
  if (typeof window === "undefined" || !("speechSynthesis" in window) || level("voice") <= 0.01 || !ctx || ctx.state !== "running") return;
  try {
    const u = new SpeechSynthesisUtterance(text);
    const v = window.speechSynthesis.getVoices().filter((x) => x.lang.startsWith("en"));
    const male = v.find((x) => /david|mark|guy|male|daniel|george|alex/i.test(x.name));
    if (male ?? v[0]) u.voice = (male ?? v[0])!;
    u.rate = 1.05;
    u.pitch = 0.75;
    u.volume = Math.min(1, level("voice") * (hidden && settings.bgMute ? 0 : 1.2));
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(u);
  } catch {
    /* no voice */
  }
}

// ---------- the interface ----------

export type UiSound = "click" | "select" | "on" | "off" | "slide" | "back" | "page" | "continue";

let lastUi = 0;

/**
 * The menus: a button's click, an option picked (a tab, a tile, a choice in a list), a switch
 * turned on or off, a slider's tick, Back, a page turning, Continue.
 */
export function uiSound(kind: UiSound): void {
  const c = ready("ui");
  if (!c) return;
  const t = c.currentTime;
  // A slider dragged ticks, but never faster than the ear can take.
  if (kind === "slide") {
    if (performance.now() - lastUi < 45) return;
  }
  lastUi = performance.now();
  // A press: a soft tap with a little weight under it, as a good menu has, never a beep.
  const tap = (at: number, f: number, peak: number, body: number) => {
    noise(c, "ui", at, { type: "bandpass", f, q: 2.2, a: 0.0008, d: 0.022, peak });
    tone(c, "ui", body, at, { to: body * 0.7, glide: 0.04, a: 0.001, d: 0.045, peak: peak * 0.55 });
  };
  if (kind === "click") tap(t, 3000, 0.22, 420);
  else if (kind === "select") {
    tap(t, 3600, 0.18, 640);
    tone(c, "ui", 1760, t + 0.012, { a: 0.002, d: 0.09, peak: 0.035 });
  } else if (kind === "on") {
    tap(t, 3200, 0.18, 520);
    tone(c, "ui", 1320, t + 0.01, { a: 0.002, d: 0.06, peak: 0.03 });
    tone(c, "ui", 1980, t + 0.06, { a: 0.002, d: 0.1, peak: 0.03 });
  } else if (kind === "off") {
    tap(t, 2400, 0.16, 380);
    tone(c, "ui", 1320, t + 0.01, { a: 0.002, d: 0.06, peak: 0.028 });
    tone(c, "ui", 880, t + 0.06, { a: 0.002, d: 0.1, peak: 0.028 });
  } else if (kind === "slide") noise(c, "ui", t, { type: "bandpass", f: 4200, q: 4, a: 0.0005, d: 0.012, peak: 0.1 });
  else if (kind === "back") {
    tap(t, 2200, 0.18, 340);
    noise(c, "ui", t, { type: "bandpass", f: 1800, to: 700, q: 1.2, a: 0.01, d: 0.09, peak: 0.05 });
  }
  else if (kind === "page") noise(c, "ui", t, { type: "bandpass", f: 600, to: 2400, q: 1.5, a: 0.03, d: 0.14, peak: 0.08 });
  else {
    tone(c, "ui", 90, t, { to: 45, glide: 0.15, a: 0.003, d: 0.2, peak: 0.35 });
    noise(c, "ui", t, { type: "lowpass", f: 600, a: 0.002, d: 0.1, peak: 0.12 });
  }
}

// ---------- music ----------

interface Song {
  bpm: number;
  /** Four chords a loop, each a bar: the notes of the pad. */
  chords: string[][];
  /** The bass note under each chord. */
  bass: string[];
  /** Sixteen steps a bar: x a hit. */
  kick: string;
  snare: string;
  hat: string;
  /** How loud the pad sits, and how bright. */
  pad: number;
  bright: number;
  /** A low drone under everything (the stare-down). */
  drone?: string;
}

const SONGS: Record<string, Song> = {
  title: { bpm: 88, chords: [["A3", "C4", "E4"], ["F3", "A3", "C4"], ["C4", "E4", "G4"], ["G3", "B3", "D4"]], bass: ["A1", "F1", "C2", "G1"], kick: "x.....x...x.....", snare: "....x.......x...", hat: "..x...x...x...x.", pad: 0.05, bright: 1400 },
  game: { bpm: 80, chords: [["A3", "C4", "E4"], ["F3", "A3", "C4"], ["D3", "F3", "A3"], ["E3", "G#3", "B3"]], bass: ["A1", "F1", "D2", "E1"], kick: "x...............", snare: "................", hat: "....x.......x...", pad: 0.04, bright: 900 },
  calm: { bpm: 92, chords: [["D3", "F3", "A3"], ["Bb2", "D3", "F3"], ["C3", "E3", "G3"], ["A2", "C#3", "E3"]], bass: ["D1", "Bb0", "C1", "A0"], kick: "x.......x.......", snare: "....x.......x...", hat: "x.x.x.x.x.x.x.x.", pad: 0.04, bright: 1000 },
  crowd: { bpm: 126, chords: [["E3", "G3", "B3"], ["C3", "E3", "G3"], ["D3", "F#3", "A3"], ["B2", "D#3", "F#3"]], bass: ["E1", "C1", "D1", "B0"], kick: "x...x...x...x...", snare: "....x.......x..x", hat: "..x...x...x...x.", pad: 0.05, bright: 2200 },
  stare: { bpm: 70, chords: [["C3", "Eb3", "G3"], ["C3", "Eb3", "Ab3"], ["C3", "Eb3", "G3"], ["B2", "D3", "G3"]], bass: ["C1", "Ab0", "C1", "G0"], kick: "x.....x.x.......", snare: "........x.......", hat: "................", pad: 0.05, bright: 700, drone: "C2" },
};

let song: { id: string; timer: number; step: number; next: number; out: GainNode; drone?: OscillatorNode } | null = null;
const musicStack: { id: number; song: string }[] = [];
let musicId = 0;

function startSong(id: string): void {
  if (!ctx || !noiseBuf) return;
  const c = ctx;
  const s = SONGS[id];
  const out = c.createGain();
  out.gain.value = 0.0001;
  out.gain.setTargetAtTime(id === "game" ? 0.45 : 1, c.currentTime, 0.6);
  out.connect(buses.music);
  const cur = { id, timer: 0, step: 0, next: c.currentTime + 0.1, out, drone: undefined as OscillatorNode | undefined };
  if (s.drone) {
    const o = c.createOscillator();
    o.type = "sawtooth";
    o.frequency.value = NOTE(s.drone);
    const lp = c.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 220;
    const g = c.createGain();
    g.gain.value = 0.06;
    o.connect(lp).connect(g).connect(out);
    o.start();
    cur.drone = o;
  }
  const spb = 60 / s.bpm / 4;
  const sched = () => {
    while (cur.next < c.currentTime + 0.25) {
      const t = cur.next;
      const st = cur.step % 16;
      const bar = Math.floor(cur.step / 16) % 4;
      const out2 = cur.out;
      const hitTo = (fn: (g: GainNode) => void) => {
        const g = c.createGain();
        g.connect(out2);
        fn(g);
      };
      if (s.kick[st] === "x") hitTo((g) => {
        const o = c.createOscillator();
        o.frequency.setValueAtTime(120, t);
        o.frequency.exponentialRampToValueAtTime(40, t + 0.12);
        env(g.gain, t, 0.002, 0.5, 0.22);
        o.connect(g);
        o.start(t);
        o.stop(t + 0.3);
      });
      if (s.snare[st] === "x") hitTo((g) => {
        const n = c.createBufferSource();
        n.buffer = noiseBuf;
        const f = c.createBiquadFilter();
        f.type = "bandpass";
        f.frequency.value = 1800;
        env(g.gain, t, 0.001, 0.18, 0.14);
        n.connect(f).connect(g);
        n.start(t, Math.random() * 2);
        n.stop(t + 0.2);
      });
      if (s.hat[st] === "x") hitTo((g) => {
        const n = c.createBufferSource();
        n.buffer = noiseBuf;
        const f = c.createBiquadFilter();
        f.type = "highpass";
        f.frequency.value = 7000;
        env(g.gain, t, 0.001, 0.05, 0.04);
        n.connect(f).connect(g);
        n.start(t, Math.random() * 2);
        n.stop(t + 0.08);
      });
      if (st === 0) {
        const len = spb * 16;
        for (const n of s.chords[bar]) {
          for (const det of [-6, 6]) {
            const o = c.createOscillator();
            o.type = "sawtooth";
            o.frequency.value = NOTE(n);
            o.detune.value = det;
            const lp = c.createBiquadFilter();
            lp.type = "lowpass";
            lp.frequency.value = s.bright;
            const g = c.createGain();
            env(g.gain, t, len * 0.25, s.pad, len * 0.45, len * 0.3);
            o.connect(lp).connect(g).connect(out2);
            o.start(t);
            o.stop(t + len + 0.1);
          }
        }
      }
      if (st % 4 === 0 || (s.bpm > 110 && st % 2 === 0)) {
        const o = c.createOscillator();
        o.type = "triangle";
        o.frequency.value = NOTE(s.bass[bar]) * (st % 8 === 6 ? 2 : 1);
        const g = c.createGain();
        env(g.gain, t, 0.005, 0.22, spb * 3);
        o.connect(g).connect(out2);
        o.start(t);
        o.stop(t + spb * 4);
      }
      cur.step++;
      cur.next += spb;
    }
  };
  sched();
  cur.timer = window.setInterval(sched, 60);
  song = cur;
}

function stopSong(): void {
  if (!song || !ctx) return;
  const s = song;
  window.clearInterval(s.timer);
  s.out.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.3);
  s.drone?.stop(ctx.currentTime + 1.5);
  window.setTimeout(() => s.out.disconnect(), 1800);
  song = null;
}

function refreshMusic(): void {
  if (!ctx) return;
  const want = [...musicStack].reverse().find((x) => x.song !== "game" || settings.gameMusic)?.song ?? null;
  const play = settings.on && settings.music > 0 ? want : null;
  if (song?.id === play) return;
  stopSong();
  if (play) startSong(play);
}

/** Music under a page (the title, a walkout, the career): the newest wins; the function it returns takes it away. */
export function pushMusic(id: "title" | "game" | "calm" | "crowd" | "stare"): () => void {
  const n = ++musicId;
  musicStack.push({ id: n, song: id });
  refreshMusic();
  return () => {
    const i = musicStack.findIndex((x) => x.id === n);
    if (i >= 0) musicStack.splice(i, 1);
    refreshMusic();
  };
}

// ---------- start ----------

/** Wake on the first click or key; the interface's sounds; quiet in the background. */
export function startSound(): void {
  if (typeof window === "undefined") return;
  const wake = () => unlockAudio();
  window.addEventListener("pointerdown", wake, true);
  window.addEventListener("keydown", wake, true);
  // Every control has its sound: an option picked, a switch, a slider, Back, any other button.
  window.addEventListener(
    "click",
    (e) => {
      const el = (e.target as HTMLElement | null)?.closest?.("button, a, [role=tab], [role=radio], [role=option], [role=menuitem], .tile, summary");
      if (!el || (el as HTMLButtonElement).disabled || el.getAttribute("aria-disabled") === "true") return;
      if (el.closest("[data-snd=continue]")) return uiSound("continue");
      if (el.closest("[data-snd=none]")) return;
      const role = el.getAttribute("role");
      if (role === "tab" || role === "radio" || role === "option" || el.classList.contains("tile") || el.closest(".seg, .tabs, [role=tablist], [role=radiogroup]")) return uiSound("select");
      if (el.getAttribute("aria-pressed") !== null) return uiSound(el.getAttribute("aria-pressed") === "true" ? "off" : "on");
      if (/^\s*(back|cancel|close)\b/i.test(el.textContent ?? "") || el.getAttribute("aria-label")?.match(/^(back|close)/i)) return uiSound("back");
      uiSound("click");
    },
    true,
  );
  window.addEventListener(
    "change",
    (e) => {
      const el = e.target as HTMLInputElement | HTMLSelectElement | null;
      if (!el || el.closest("[data-snd=none]")) return;
      if (el instanceof HTMLInputElement && el.type === "checkbox") uiSound(el.checked ? "on" : "off");
      else if (el instanceof HTMLInputElement && el.type === "radio") uiSound("select");
      else if (el instanceof HTMLSelectElement) uiSound("select");
    },
    true,
  );
  window.addEventListener(
    "input",
    (e) => {
      const el = e.target as HTMLInputElement | null;
      if (el instanceof HTMLInputElement && el.type === "range" && !el.closest("[data-snd=none]")) uiSound("slide");
    },
    true,
  );
  window.addEventListener("hashchange", () => uiSound("page"));
  const away = () => {
    hidden = document.hidden || !document.hasFocus();
    applyLevels();
  };
  document.addEventListener("visibilitychange", away);
  window.addEventListener("blur", away);
  window.addEventListener("focus", away);
}
