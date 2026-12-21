// meme sound archetypes, synthesized procedurally in code.
// no downloaded audio, no voice samples, nothing copyrighted —
// every sound is oscillators/noise/envelopes rendered here.
// deterministic: seeded noise, fixed parameters.

export const MEME_SR = 44100;

class Rng {
  private s: number;
  constructor(seed: number) {
    this.s = seed >>> 0 || 1;
  }
  next(): number {
    this.s = (this.s * 1664525 + 1013904223) >>> 0;
    return this.s / 0x80000000 - 1;
  }
}

type Gen = (t: number, i: number) => number;

function render(secs: number, gen: Gen): Float32Array {
  const n = Math.floor(secs * MEME_SR);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = gen(i / MEME_SR, i);
  // gentle overall fade in/out to avoid clicks
  const fade = Math.min(256, Math.floor(n / 4));
  for (let i = 0; i < fade; i++) {
    out[i] *= i / fade;
    out[n - 1 - i] *= i / fade;
  }
  return out;
}

const env = (t: number, attack: number, decay: number): number =>
  t < attack ? t / attack : Math.exp(-(t - attack) / decay);

function lowpassNoise(seed: number, coef: number): () => number {
  const rng = new Rng(seed);
  let lp = 0;
  return () => {
    lp += coef * (rng.next() - lp);
    return lp;
  };
}

export interface MemeSound {
  /** <=12 chars, multi name */
  name: string;
  pcm: Float32Array;
}

function airhorn(): Float32Array {
  // stacked detuned saws-ish (odd harmonics), hard sustain, pitch sag
  return render(1.1, (t) => {
    const f = 466 * (1 - 0.03 * Math.min(1, t * 2)) * (t < 0.03 ? 0.94 + 2 * t : 1);
    let v = 0;
    for (const [mult, amp] of [[1, 0.5], [2.003, 0.32], [2.996, 0.2], [4.01, 0.12]] as const) {
      const ph = (f * mult * t) % 1;
      v += amp * (2 * ph - 1);
    }
    const gate = t < 0.95 ? 1 : Math.max(0, 1 - (t - 0.95) / 0.15);
    return v * 0.55 * gate * Math.min(1, t / 0.015);
  });
}

function vineBoom(): Float32Array {
  return render(1.6, (t) => {
    const f = 110 * Math.exp(-t * 2.2) + 34;
    const ph = 2 * Math.PI * (110 * (1 - Math.exp(-t * 2.2)) / 2.2 + 34 * t);
    return Math.sin(ph) * 0.95 * env(t, 0.004, 0.55) + Math.sin(ph * 2) * 0.18 * env(t, 0.004, 0.2);
  });
}

function sadTrombone(): Float32Array {
  const notes = [233.1, 220, 207.7, 196]; // Bb3 A3 Ab3 G3, last one long + sag
  const starts = [0, 0.42, 0.84, 1.26];
  return render(2.6, (t) => {
    let idx = 0;
    for (let i = 0; i < 4; i++) if (t >= starts[i]) idx = i;
    const lt = t - starts[idx];
    const sag = idx === 3 ? Math.exp(-Math.max(0, lt - 0.5) * 0.55) : 1;
    const f = notes[idx] * sag * (1 + 0.006 * Math.sin(2 * Math.PI * 5.5 * t));
    let v = 0;
    for (let h = 1; h <= 6; h++) v += Math.sin(2 * Math.PI * f * h * t) / (h * h);
    const wah = 0.65 + 0.35 * Math.sin(2 * Math.PI * 2.2 * lt);
    const e = idx === 3 ? env(lt, 0.05, 1.1) : Math.min(1, lt / 0.04) * (lt > 0.36 ? Math.max(0.25, 1 - (lt - 0.36) / 0.06) : 1);
    return v * 1.5 * wah * e;
  });
}

function recordScratch(): Float32Array {
  const noise = lowpassNoise(777, 0.35);
  return render(0.9, (t) => {
    // back-and-forth chirp gating the noise
    const sweep = Math.sin(2 * Math.PI * (2.2 * t + 1.5 * t * t));
    const gate = Math.max(0, sweep) ** 1.5;
    const toneF = 900 + 1400 * Math.abs(Math.sin(2 * Math.PI * 2.2 * t));
    return (noise() * 1.6 + Math.sin(2 * Math.PI * toneF * t) * 0.25) * gate * env(t, 0.01, 0.8);
  });
}

function coin(): Float32Array {
  return render(0.7, (t) => {
    const f = t < 0.09 ? 987.8 : 1318.5; // B5 -> E6 square blip
    const ph = (f * t) % 1;
    return (ph < 0.5 ? 0.5 : -0.5) * env(t, 0.002, t < 0.09 ? 0.2 : 0.28);
  });
}

function powerup(): Float32Array {
  const notes = [523.3, 659.3, 784, 1046.5, 1318.5, 1568];
  return render(0.85, (t) => {
    const idx = Math.min(notes.length - 1, Math.floor(t / 0.09));
    const f = notes[idx];
    const ph = (f * t) % 1;
    return (ph < 0.5 ? 0.45 : -0.45) * env(t - idx * 0.09, 0.002, 0.16);
  });
}

function laserPew(): Float32Array {
  return render(0.55, (t) => {
    const f = 2400 * Math.exp(-t * 7) + 180;
    const ph = 2 * Math.PI * (2400 * (1 - Math.exp(-t * 7)) / 7 + 180 * t);
    return Math.sign(Math.sin(ph)) * 0.4 * env(t, 0.003, 0.22);
  });
}

function boing(): Float32Array {
  return render(0.9, (t) => {
    const f = 90 + 260 * Math.exp(-t * 4) * Math.abs(Math.sin(2 * Math.PI * 3.2 * t));
    return Math.sin(2 * Math.PI * f * t + 2.2 * Math.sin(2 * Math.PI * 6 * t) * Math.exp(-t * 3)) * 0.8 * env(t, 0.005, 0.4);
  });
}

function fart(): Float32Array {
  const noise = lowpassNoise(4242, 0.08);
  return render(0.95, (t) => {
    const f = 78 - 26 * t + 9 * Math.sin(2 * Math.PI * 13 * t);
    const buzz = Math.sign(Math.sin(2 * Math.PI * f * t)) * 0.5;
    const sputter = 0.55 + 0.45 * Math.sin(2 * Math.PI * (24 - 10 * t) * t);
    return (buzz + noise() * 0.9) * sputter * env(t, 0.02, 0.55);
  });
}

function dunDunDun(): Float32Array {
  const hits = [0, 0.34, 0.68];
  const freqs = [196, 185, 98];
  return render(1.9, (t) => {
    let v = 0;
    hits.forEach((start, i) => {
      const lt = t - start;
      if (lt < 0) return;
      const f = freqs[i];
      v += (Math.sin(2 * Math.PI * f * lt) + 0.6 * Math.sin(2 * Math.PI * f * 1.5 * lt) +
        0.4 * Math.sin(2 * Math.PI * f * 2.02 * lt)) * env(lt, 0.004, i === 2 ? 0.55 : 0.16);
    });
    return v * 0.55;
  });
}

function failBuzzer(): Float32Array {
  return render(1.0, (t) => {
    const f = 185;
    const ph = (f * t) % 1;
    const saw = 2 * ph - 1;
    const gate = t < 0.82 ? 1 : Math.max(0, 1 - (t - 0.82) / 0.18);
    return (saw * 0.5 + Math.sin(2 * Math.PI * f * 2 * t) * 0.2) * gate * Math.min(1, t / 0.01);
  });
}

function dialup(): Float32Array {
  const rng = new Rng(31337);
  const seq: number[] = [];
  for (let i = 0; i < 40; i++) seq.push(600 + Math.abs(rng.next()) * 1800);
  return render(1.7, (t) => {
    if (t < 0.35) {
      // dtmf-ish beeps
      const idx = Math.floor(t / 0.09);
      const f1 = [697, 770, 852, 941][idx % 4];
      const f2 = [1209, 1336, 1477, 1209][idx % 4];
      return (Math.sin(2 * Math.PI * f1 * t) + Math.sin(2 * Math.PI * f2 * t)) * 0.28;
    }
    const lt = t - 0.35;
    const idx = Math.min(seq.length - 1, Math.floor(lt / 0.034));
    const f = seq[idx];
    return (Math.sin(2 * Math.PI * f * t) * 0.4 +
      Math.sign(Math.sin(2 * Math.PI * (f * 0.5) * t)) * 0.14) * env(lt, 0.01, 1.4);
  });
}

function glassBreak(): Float32Array {
  const rng = new Rng(9001);
  const shards: { at: number; f: number; amp: number }[] = [];
  for (let i = 0; i < 46; i++) {
    shards.push({ at: Math.abs(rng.next()) * 0.55, f: 2400 + Math.abs(rng.next()) * 5200, amp: 0.12 + Math.abs(rng.next()) * 0.3 });
  }
  const noise = lowpassNoise(5150, 0.7);
  return render(1.1, (t) => {
    let v = noise() * 0.7 * env(t, 0.002, 0.09);
    for (const s of shards) {
      const lt = t - s.at;
      if (lt >= 0) v += Math.sin(2 * Math.PI * s.f * lt) * s.amp * Math.exp(-lt / 0.07);
    }
    return v;
  });
}

function jump8bit(): Float32Array {
  return render(0.5, (t) => {
    const f = 300 + 900 * Math.min(1, t / 0.28) ** 1.6;
    const ph = (f * t) % 1;
    return (ph < 0.5 ? 0.42 : -0.42) * env(t, 0.003, 0.3);
  });
}

function explosion(): Float32Array {
  const noise = lowpassNoise(666, 0.05);
  const noise2 = lowpassNoise(667, 0.3);
  return render(1.8, (t) => {
    const sub = Math.sin(2 * Math.PI * (70 * Math.exp(-t * 2.5) + 30) * t) * 0.7 * env(t, 0.003, 0.5);
    return (sub + noise() * 2.4 * env(t, 0.002, 0.42) + noise2() * 0.8 * env(t, 0.002, 0.12)) * 0.55;
  });
}

function goatBleat(): Float32Array {
  return render(1.15, (t) => {
    const vib = 1 + 0.09 * Math.sin(2 * Math.PI * 24 * t);
    const f = 620 * vib * (1 - 0.12 * Math.min(1, t));
    // formant-ish: harmonics weighted toward 900/1400 Hz
    let v = 0;
    for (let h = 1; h <= 8; h++) {
      const hf = f * h;
      const w = Math.exp(-((hf - 950) ** 2) / (2 * 420 ** 2)) + 0.6 * Math.exp(-((hf - 1500) ** 2) / (2 * 500 ** 2));
      v += Math.sin(2 * Math.PI * hf * t) * w / h;
    }
    const trem = 0.7 + 0.3 * Math.sin(2 * Math.PI * 24 * t + 1);
    return v * 0.75 * trem * env(t, 0.04, 0.85);
  });
}

function cowbell(): Float32Array {
  return render(0.8, (t) =>
    (Math.sin(2 * Math.PI * 587 * t) * 0.5 + Math.sin(2 * Math.PI * 845 * t) * 0.42 +
      Math.sin(2 * Math.PI * 1175 * t) * 0.2) * env(t, 0.002, 0.22));
}

function rimshot(): Float32Array {
  const noise = lowpassNoise(2024, 0.55);
  const hits: [number, number][] = [[0, 0.5], [0.17, 0.65], [0.34, 1]];
  return render(1.15, (t) => {
    let v = 0;
    for (const [at, amp] of hits) {
      const lt = t - at;
      if (lt < 0) continue;
      const isCrash = at > 0.3;
      v += noise() * amp * (isCrash ? 0.55 : 0.85) * Math.exp(-lt / (isCrash ? 0.34 : 0.045));
      if (!isCrash) v += Math.sin(2 * Math.PI * 190 * lt) * amp * 0.5 * Math.exp(-lt / 0.05);
    }
    return v;
  });
}

function ding(): Float32Array {
  return render(1.2, (t) =>
    (Math.sin(2 * Math.PI * 1568 * t) * 0.55 + Math.sin(2 * Math.PI * 3136 * t) * 0.22 +
      Math.sin(2 * Math.PI * 4704 * t) * 0.08) * env(t, 0.002, 0.42));
}

function errorBuzz(): Float32Array {
  return render(0.75, (t) => {
    const on = (t % 0.24) < 0.15;
    if (!on) return 0;
    const ph = (233 * t) % 1;
    return (ph < 0.5 ? 0.42 : -0.42) + Math.sin(2 * Math.PI * 466 * t) * 0.15;
  });
}

export function memeSounds(): MemeSound[] {
  const defs: [string, () => Float32Array][] = [
    ["AIRHORN", airhorn],
    ["VINE BOOM", vineBoom],
    ["SAD TROMBN", sadTrombone],
    ["REC SCRATCH", recordScratch],
    ["COIN", coin],
    ["POWERUP", powerup],
    ["LASER PEW", laserPew],
    ["BOING", boing],
    ["FART", fart],
    ["DUN DUN DUN", dunDunDun],
    ["FAIL BUZZ", failBuzzer],
    ["DIALUP", dialup],
    ["GLASS BRK", glassBreak],
    ["8BIT JUMP", jump8bit],
    ["EXPLOSION", explosion],
    ["GOAT BLEAT", goatBleat],
    ["COWBELL", cowbell],
    ["RIMSHOT", rimshot],
    ["DING!", ding],
    ["ERROR BUZZ", errorBuzz],
  ];
  return defs.map(([name, fn]) => ({ name, pcm: fn() }));
}

/**
 * one long meme-collage buffer: sounds concatenated with 150 ms
 * silence gaps, plus the slice ranges at sound boundaries —
 * slicex-style, one collection sliced into the master multi.
 */
export function memeCollage(): { pcm: Float32Array; slices: { start: number; end: number }[]; names: string[] } {
  const sounds = memeSounds();
  const gap = Math.floor(0.15 * MEME_SR);
  const total = sounds.reduce((a, s) => a + s.pcm.length + gap, 0);
  const pcm = new Float32Array(total);
  const slices: { start: number; end: number }[] = [];
  let pos = 0;
  for (const s of sounds) {
    pcm.set(s.pcm, pos);
    slices.push({ start: pos, end: pos + s.pcm.length });
    pos += s.pcm.length + gap;
  }
  return { pcm, slices, names: sounds.map((s) => s.name) };
}
