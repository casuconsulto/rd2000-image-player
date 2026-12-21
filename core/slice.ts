// slicex-style slicing, pure: pcm in, slice ranges out; slices ->
// samples -> keyzoned master multi + individual multis -> image.
// user clips are decoded by the adapter (webaudio) and never leave
// the machine; this module only sees float pcm.

import { buildImage } from "./write.ts";
import type {
  TargetIdentity,
  WriteIdentity,
  WriteMulti,
  WriteSample,
} from "./write.ts";

export interface SliceRange {
  /** start sample index, inclusive */
  start: number;
  /** end sample index, exclusive */
  end: number;
}

export function equalSlices(length: number, count: number): SliceRange[] {
  const out: SliceRange[] = [];
  for (let i = 0; i < count; i++) {
    out.push({
      start: Math.floor((i * length) / count),
      end: Math.floor(((i + 1) * length) / count),
    });
  }
  return out;
}

/** split on gaps of near-silence at least minGapMs long */
export function detectSilenceSlices(
  pcm: Float32Array,
  sampleRate: number,
  opts: { threshold?: number; minGapMs?: number; minSliceMs?: number } = {},
): SliceRange[] {
  const threshold = opts.threshold ?? 0.02;
  const minGap = Math.floor(((opts.minGapMs ?? 120) / 1000) * sampleRate);
  const minSlice = Math.floor(((opts.minSliceMs ?? 80) / 1000) * sampleRate);
  const slices: SliceRange[] = [];
  let start = -1;
  let gapStart = -1;
  for (let i = 0; i < pcm.length; i++) {
    const loud = Math.abs(pcm[i]) >= threshold;
    if (loud) {
      if (start < 0) start = i;
      gapStart = -1;
    } else if (start >= 0) {
      if (gapStart < 0) gapStart = i;
      if (i - gapStart >= minGap) {
        if (gapStart - start >= minSlice) slices.push({ start, end: gapStart });
        start = -1;
        gapStart = -1;
      }
    }
  }
  if (start >= 0 && pcm.length - start >= minSlice) {
    slices.push({ start, end: pcm.length });
  }
  return slices;
}

/** split at energy onsets (transients), at least minSliceMs apart */
export function detectTransientSlices(
  pcm: Float32Array,
  sampleRate: number,
  opts: { sensitivity?: number; minSliceMs?: number } = {},
): SliceRange[] {
  const sensitivity = opts.sensitivity ?? 3;
  const minSlice = Math.floor(((opts.minSliceMs ?? 120) / 1000) * sampleRate);
  const win = Math.max(64, Math.floor(sampleRate / 200)); // 5 ms windows
  const energies: number[] = [];
  for (let i = 0; i + win <= pcm.length; i += win) {
    let e = 0;
    for (let j = i; j < i + win; j++) e += pcm[j] * pcm[j];
    energies.push(e / win);
  }
  const onsets: number[] = [0];
  let lastOnsetWin = 0;
  for (let w = 2; w < energies.length; w++) {
    const prev = (energies[w - 1] + energies[w - 2]) / 2;
    const rise = energies[w] > prev * sensitivity && energies[w] > 1e-4;
    if (rise && (w - lastOnsetWin) * win >= minSlice) {
      onsets.push(w * win);
      lastOnsetWin = w;
    }
  }
  return onsets.map((start, i) => ({
    start,
    end: i + 1 < onsets.length ? onsets[i + 1] : pcm.length,
  }));
}

export interface SlicedImageOptions {
  /** header identity; optional when target is given */
  identity?: WriteIdentity;
  /**
   * shape the export to install as a known rd-exp identity
   * (exp01..exp06): padded to its official table counts and
   * word-sum tuned to its install-gate value. export filename
   * must be the target's filename.
   */
  target?: string | TargetIdentity;
  /** name for the master (slicex board) multi, <=12 chars */
  boardName: string;
  /** per-slice names, <=12 chars each */
  names: string[];
  /** first keyzone's lowest midi note; default 36 (C2) */
  baseNote?: number;
  /** semitones per keyzone; default 4. root key = zone center */
  zoneWidth?: number;
  sampleRate?: number;
  /** also emit one multi per slice after the board; default true */
  individualMultis?: boolean;
  /**
   * root key for individual per-slice multis; default 60 (C4).
   * root-key convention: board samples root at their zone center
   * (native pitch at center), but every individual multi roots at
   * this one shared key, so the same note means the same relative
   * pitch no matter which sound is selected.
   */
  individualRootKey?: number;
}

/**
 * slices of one pcm buffer -> image. slice i occupies keyzone
 * [base + i*width, base + (i+1)*width - 1] of the master multi,
 * root key at zone center so pitch is native there and bends
 * within the zone. individual per-slice multis alias the same
 * audio at one shared root (default C4/60). fade edges 2 ms.
 */
export function slicesToImage(
  pcm: Float32Array,
  slices: SliceRange[],
  opts: SlicedImageOptions,
): Uint8Array {
  const base = opts.baseNote ?? 36;
  const width = opts.zoneWidth ?? 4;
  const sr = opts.sampleRate ?? 44100;
  if (slices.length === 0) throw new Error("no slices");
  if (base + width * slices.length > 128) {
    throw new Error(
      `${slices.length} slices x ${width} semitones from note ${base} exceeds midi range; narrow the zones or lower the base`,
    );
  }
  const fade = Math.min(Math.floor(sr * 0.002), 256);
  const samples: WriteSample[] = slices.map((sl, i) => {
    const len = Math.max(1, sl.end - sl.start);
    const buf = new Float32Array(len);
    buf.set(pcm.subarray(sl.start, sl.start + len));
    for (let j = 0; j < Math.min(fade, len); j++) {
      buf[j] *= j / fade;
      buf[len - 1 - j] *= j / fade;
    }
    // normalize each slice to a consistent peak
    let peak = 0;
    for (const v of buf) peak = Math.max(peak, Math.abs(v));
    if (peak > 0.01) {
      const g = 0.92 / peak;
      for (let j = 0; j < len; j++) buf[j] *= g;
    }
    return {
      pcm: buf,
      rootKey: base + i * width + Math.floor(width / 2),
      sampleRate: sr,
      loopType: 2,
    };
  });
  const multis: WriteMulti[] = [
    {
      name: opts.boardName,
      keys: slices.map((_, i) => ({
        hiKey: Math.min(127, base + (i + 1) * width - 1),
        sampleIndex: i,
      })),
    },
  ];
  if (opts.individualMultis ?? true) {
    // alias records: same audio, shared root key. without these the
    // individual multis inherit the board's zone-center roots and
    // the same note pitch-shifts wildly from sound to sound.
    const rootKey = opts.individualRootKey ?? 60;
    slices.forEach((_, i) => {
      samples.push({
        pcm: samples[i].pcm,
        rootKey,
        sampleRate: sr,
        loopType: 2,
        aliasOf: i,
      });
      multis.push({
        name: opts.names[i] ?? `SLICE ${i + 1}`,
        keys: [{ hiKey: 127, sampleIndex: slices.length + i }],
      });
    });
  }
  return buildImage({
    identity: opts.identity,
    target: opts.target,
    samples,
    multis,
  });
}
