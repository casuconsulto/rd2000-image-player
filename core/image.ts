// facade over descramble + parse + decode. adapters talk to this.

import { descramble, scramble } from "./descramble.ts";
import {
  parseLogical,
  rawTitle,
  hasSrxMagic,
  ImageParseError,
  IMAGE_SIZE,
} from "./parse.ts";
import type {
  Identity,
  DirectoryEntry,
  SampleRecord,
  MultiRecord,
  PatchTableInfo,
} from "./parse.ts";
import { decodeSample, waveformStats } from "./dpcm.ts";
import type { WaveformStats } from "./dpcm.ts";

export { ImageParseError };
export type {
  Identity,
  DirectoryEntry,
  SampleRecord,
  MultiRecord,
  PatchTableInfo,
  WaveformStats,
};

export class SrxImage {
  readonly identity: Identity;
  readonly directory: DirectoryEntry[];
  readonly samples: SampleRecord[];
  readonly multis: MultiRecord[];
  readonly patchTable: PatchTableInfo | null;
  private readonly logical: Uint8Array;
  private readonly pcmCache = new Map<number, Float32Array>();

  private constructor(logical: Uint8Array, title: string) {
    const parsed = parseLogical(logical, title);
    this.logical = logical;
    this.identity = parsed.identity;
    this.directory = parsed.directory;
    this.samples = parsed.samples;
    this.multis = parsed.multis;
    this.patchTable = parsed.patchTable;
  }

  static open(raw: Uint8Array): SrxImage {
    if (raw.length !== IMAGE_SIZE) {
      throw new ImageParseError(
        `expected a ${IMAGE_SIZE}-byte (32 MiB) expansion image, got ${raw.length} bytes`,
      );
    }
    if (!hasSrxMagic(raw)) {
      throw new ImageParseError(
        'missing "Roland SRX" header magic — not an srx-format expansion image',
      );
    }
    return new SrxImage(descramble(raw), rawTitle(raw));
  }

  /** decode one sample to float32 pcm (cached) */
  decodeSample(index: number): Float32Array {
    let pcm = this.pcmCache.get(index);
    if (!pcm) {
      const rec = this.samples[index];
      if (!rec) throw new ImageParseError(`no sample ${index}`);
      pcm = decodeSample(this.logical, rec);
      if (this.pcmCache.size > 64) this.pcmCache.clear();
      this.pcmCache.set(index, pcm);
    }
    return pcm;
  }

  sampleStats(index: number): WaveformStats {
    const rec = this.samples[index];
    return waveformStats(this.decodeSample(index), rec.loopStartSample);
  }

  /**
   * which sample of a multisample sounds for a midi note:
   * first key entry whose hiKey covers the note.
   */
  sampleForNote(multi: MultiRecord, note: number): SampleRecord | null {
    for (const key of multi.keys) {
      if (note <= key.hiKey) {
        return this.samples[key.sampleIndex] ?? null;
      }
    }
    const last = multi.keys[multi.keys.length - 1];
    return last ? (this.samples[last.sampleIndex] ?? null) : null;
  }

  /** re-scramble the logical view; byte-identical to the input file */
  toRawBytes(): Uint8Array {
    return scramble(this.logical);
  }
}

/** playback rate multiplier for a note against a sample's root key */
export function pitchRatio(note: number, rec: SampleRecord): number {
  const semis = note - rec.rootKey + rec.fineTuneCents / 100;
  return Math.pow(2, semis / 12);
}
