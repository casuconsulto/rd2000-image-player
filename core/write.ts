// image writer: assemble a 32 MiB srx-format expansion image from
// pcm samples + multisample definitions. pure, no dom/node.
// inverse of parse.ts + dpcm.ts decode; layout mimics the specimens:
// audio packed into 1 MiB banks (coef nibbles at bank+1024, deltas at
// bank+32768, samples frame-aligned and never crossing a bank),
// tables at the end of the image, directory at offset 128, raw
// header magic/title stamped unscrambled over bytes 0..64.

import { scramble } from "./descramble.ts";
import { encodeSample, BANK_SIZE, COEF_OFFSET, DELTA_OFFSET } from "./dpcm.ts";
import { IMAGE_SIZE, TYPE_SAMPLE_TABLE, TYPE_MULTI_TABLE } from "./parse.ts";

export class ImageWriteError extends Error {}

export interface WriteSample {
  pcm: Float32Array;
  rootKey: number;
  /**
   * reuse the placed audio of an earlier sample (same start/loop/end
   * addresses) with this record's own rootKey/volume/loop fields.
   * pcm is ignored for aliases. lets one sound carry different root
   * keys in different multis without duplicating audio.
   */
  aliasOf?: number;
  sampleRate?: number; // hz, stored as rate/100; default 44100
  volume?: number; // 0-127, default 127
  loopType?: number; // 0 forward, 2 one-shot (default)
  loopStartSample?: number; // for loopType 0
}

export interface WriteMulti {
  name: string; // truncated/padded to 12 chars
  keys: { hiKey: number; sampleIndex: number }[];
}

export interface WriteIdentity {
  /** 16-char raw header title */
  title: string;
  /** 16-char logical rom id at offset 32 */
  romId: string;
  /** 10-char date at offset 48 */
  date: string;
  /** 5-char short name at offset 58 */
  shortName: string;
  /** identity byte at offset 65 */
  idByte: number;
}

export const MAX_SAMPLE_BYTES = BANK_SIZE - DELTA_OFFSET; // 992 KiB

function putAscii(buf: Uint8Array, off: number, s: string, len: number): void {
  for (let i = 0; i < len; i++) {
    buf[off + i] = i < s.length ? s.charCodeAt(i) & 127 : 32;
  }
}
function putU16(buf: Uint8Array, off: number, v: number): void {
  buf[off] = (v >> 8) & 255;
  buf[off + 1] = v & 255;
}
function putU32(buf: Uint8Array, off: number, v: number): void {
  buf[off] = (v >>> 24) & 255;
  buf[off + 1] = (v >>> 16) & 255;
  buf[off + 2] = (v >>> 8) & 255;
  buf[off + 3] = v & 255;
}

export function buildImage(opts: {
  identity: WriteIdentity;
  samples: WriteSample[];
  multis: WriteMulti[];
}): Uint8Array {
  const { identity, samples, multis } = opts;
  if (samples.length === 0) throw new ImageWriteError("no samples");
  if (multis.length === 0) throw new ImageWriteError("no multisamples");
  if (samples.length > 0xffff || multis.length > 0xffff) {
    throw new ImageWriteError("table count overflow");
  }
  for (const m of multis) {
    if (m.keys.length === 0) throw new ImageWriteError(`multi "${m.name}" has no keys`);
    for (const k of m.keys) {
      if (k.sampleIndex < 0 || k.sampleIndex >= samples.length) {
        throw new ImageWriteError(`multi "${m.name}" references missing sample ${k.sampleIndex}`);
      }
      if (k.hiKey < 0 || k.hiKey > 127) {
        throw new ImageWriteError(`multi "${m.name}" hiKey ${k.hiKey} out of range`);
      }
    }
  }

  // table sizes; multi records padded with terminator entries to at
  // least 80 bytes, matching the common specimen record length
  const multiRecLens = multis.map((m) => Math.max(80, 16 + 4 * m.keys.length));
  const multiTableLen =
    12 + 8 * multis.length + multiRecLens.reduce((a, b) => a + b, 0);
  const sampleTableLen = 12 + 24 * samples.length;
  const sampleTableOff = IMAGE_SIZE - sampleTableLen;
  const multiTableOff = sampleTableOff - multiTableLen;

  const logical = new Uint8Array(IMAGE_SIZE);

  // pack audio bank by bank
  const placed: { start: number; end: number; loopStart: number }[] = [];
  let bank = 0;
  let cursor = DELTA_OFFSET; // offset within bank
  for (let i = 0; i < samples.length; i++) {
    const s = samples[i];
    if (s.aliasOf !== undefined) {
      if (s.aliasOf < 0 || s.aliasOf >= i) {
        throw new ImageWriteError(
          `sample ${i} aliases ${s.aliasOf}; alias target must be an earlier sample`,
        );
      }
      placed.push(placed[s.aliasOf]);
      continue;
    }
    const enc = encodeSample(s.pcm);
    if (enc.deltas.length > MAX_SAMPLE_BYTES) {
      throw new ImageWriteError(
        `sample ${i} is ${enc.deltas.length} bytes compressed; bank cap is ${MAX_SAMPLE_BYTES}`,
      );
    }
    if (cursor + enc.deltas.length > BANK_SIZE) {
      bank++;
      cursor = DELTA_OFFSET;
    }
    const bankBase = bank * BANK_SIZE;
    const start = bankBase + cursor;
    if (start + enc.deltas.length > multiTableOff) {
      throw new ImageWriteError("audio overruns table region; image full");
    }
    logical.set(enc.deltas, start);
    // exponent nibbles: frame f from bank delta region, low nibble even
    const firstFrame = (cursor - DELTA_OFFSET) / 16;
    for (let f = 0; f < enc.exponents.length; f++) {
      const frame = firstFrame + f;
      const coefOff = bankBase + COEF_OFFSET + (frame >> 1);
      if (frame & 1) logical[coefOff] = (logical[coefOff] & 15) | (enc.exponents[f] << 4);
      else logical[coefOff] = (logical[coefOff] & 240) | enc.exponents[f];
    }
    const end = start + enc.deltas.length - 1;
    const loopStart =
      (s.loopType ?? 2) === 0
        ? start + Math.min(s.loopStartSample ?? 0, enc.deltas.length - 1)
        : end;
    placed.push({ start, end, loopStart });
    cursor += enc.deltas.length;
  }

  // identity + directory
  putAscii(logical, 32, identity.romId, 16);
  putAscii(logical, 48, identity.date, 10);
  putAscii(logical, 58, identity.shortName, 5);
  logical[63] = 0;
  logical[64] = 0;
  logical[65] = identity.idByte;
  logical[66] = 0;
  logical[67] = 2;
  putU32(logical, 128, TYPE_SAMPLE_TABLE);
  putU32(logical, 132, sampleTableOff);
  putU32(logical, 136, sampleTableLen);
  putU32(logical, 144, TYPE_MULTI_TABLE);
  putU32(logical, 148, multiTableOff);
  putU32(logical, 152, multiTableLen);

  // sample table
  putU16(logical, sampleTableOff, samples.length);
  putU32(logical, sampleTableOff + 4, 12);
  putU32(logical, sampleTableOff + 8, 24);
  samples.forEach((s, i) => {
    const o = sampleTableOff + 12 + 24 * i;
    logical[o] = s.volume ?? 127;
    logical[o + 1] = s.loopType ?? 2;
    logical[o + 2] = s.rootKey;
    logical[o + 3] = 0;
    logical[o + 4] = 2; // constant in all specimens
    logical[o + 5] = 0;
    putU16(logical, o + 6, 1024); // fine tune center
    putU16(logical, o + 8, 1024); // loop tune center
    putU16(logical, o + 10, Math.round((s.sampleRate ?? 44100) / 100));
    putU32(logical, o + 12, placed[i].start);
    putU32(logical, o + 16, placed[i].loopStart);
    putU32(logical, o + 20, placed[i].end);
  });

  // multisample table
  putU16(logical, multiTableOff, multis.length);
  putU32(logical, multiTableOff + 4, 12);
  putU32(logical, multiTableOff + 8, 8);
  let recOff = 12 + 8 * multis.length;
  multis.forEach((m, i) => {
    putU32(logical, multiTableOff + 12 + 8 * i, recOff);
    putU32(logical, multiTableOff + 16 + 8 * i, multiRecLens[i]);
    const o = multiTableOff + recOff;
    putAscii(logical, o, m.name, 12);
    // bytes 12..16 zero; key entries then terminator padding
    const entries = (multiRecLens[i] - 16) / 4;
    for (let k = 0; k < entries; k++) {
      const ko = o + 16 + 4 * k;
      if (k < m.keys.length) {
        logical[ko] = m.keys[k].hiKey;
        logical[ko + 1] = 0;
        putU16(logical, ko + 2, m.keys[k].sampleIndex);
      } else {
        logical[ko] = 0x7f;
        logical[ko + 1] = 0;
        putU16(logical, ko + 2, 0xffff);
      }
    }
    recOff += multiRecLens[i];
  });

  const raw = scramble(logical);
  // stamp raw header: magic + title, zeros to 64 (specimen shape)
  putAscii(raw, 0, "Roland SRX  ", 12);
  raw[12] = 0x4f;
  raw[13] = 0xb0;
  raw[14] = 0x58;
  raw[15] = 0xa7;
  putAscii(raw, 16, identity.title, 16);
  raw.fill(0, 32, 64);
  return raw;
}
