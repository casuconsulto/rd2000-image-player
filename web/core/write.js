// generated from core/write.ts by tools/build-web.mjs — do not edit
// image writer: assemble a 32 MiB srx-format expansion image from
// pcm samples + multisample definitions. pure, no dom/node.
// inverse of parse.ts + dpcm.ts decode; layout mimics the specimens:
// audio packed into 1 MiB banks (coef nibbles at bank+1024, deltas at
// bank+32768, samples frame-aligned and never crossing a bank),
// tables at the end of the image, directory at offset 128, raw
// header magic/title stamped unscrambled over bytes 0..64.

import { scramble } from "./descramble.js";
import { encodeSample, BANK_SIZE, COEF_OFFSET, DELTA_OFFSET } from "./dpcm.js";
import { IMAGE_SIZE, TYPE_SAMPLE_TABLE, TYPE_MULTI_TABLE } from "./parse.js";

export class ImageWriteError extends Error {}

                              
                    
                  
     
                                                                     
                                                                  
                                                                    
                                                        
     
                   
                                                               
                                        
                                                       
                                             
 

                             
                                               
                                                 
 

                                
                                 
                
                                            
                
                                  
               
                                       
                    
                                   
                 
 

export const MAX_SAMPLE_BYTES = BANK_SIZE - DELTA_OFFSET; // 992 KiB

/**
 * a known rd-exp identity an image can be shaped to install as.
 * install gate (verified by firmware disassembly 2026-12-21, see
 * probe FINDINGS): basename strcmp'd exact against RD-EXP01.BIN..
 * RD-EXP06.BIN, then the big-endian u16 word-sum of the whole
 * 32 MiB image must equal that identity's table value. runtime
 * registration checks the raw header magic and registers by id
 * byte (no whitelist; duplicate id in the other slot silently
 * never registers). counts are the official images' table counts:
 * padding to them means firmware tones pointing at any official
 * multi/sample index land on a real record instead of running off
 * the end of a smaller table.
 */
                                                       
                                 
              
                                                    
                   
                                                    
                  
                                             
                     
                                               
                      
 

export const TARGET_IDENTITIES                                 = {
  exp01: {
    key: "exp01", filename: "RD-EXP01.BIN", wordSum: 0xa0be,
    multiCount: 170, sampleCount: 1981,
    title: "CUSTOM BOARD    ", romId: "RD2000 EXP01 b03",
    date: "2026-12-21", shortName: "RDex1", idByte: 0x3c,
  },
  exp02: {
    key: "exp02", filename: "RD-EXP02.BIN", wordSum: 0xd9de,
    multiCount: 32, sampleCount: 1415,
    title: "CUSTOM BOARD    ", romId: "RD2000 EXP02 b02",
    date: "2026-12-21", shortName: "RDex2", idByte: 0x3d,
  },
  exp03: {
    key: "exp03", filename: "RD-EXP03.BIN", wordSum: 0x0ab7,
    multiCount: 94, sampleCount: 2156,
    title: "CUSTOM BOARD    ", romId: "RD2000 EXP03 b02",
    date: "2026-12-21", shortName: "RDex3", idByte: 0x3e,
  },
  exp04: {
    key: "exp04", filename: "RD-EXP04.BIN", wordSum: 0x9496,
    multiCount: 36, sampleCount: 1552,
    title: "CUSTOM BOARD    ", romId: "RD2000 EXP04 b01",
    date: "2026-12-21", shortName: "RDex4", idByte: 0x3f,
  },
  exp05: {
    key: "exp05", filename: "RD-EXP05.BIN", wordSum: 0xd3a4,
    multiCount: 77, sampleCount: 707,
    title: "CUSTOM BOARD    ", romId: "RD Expansion 05 ",
    date: "2026-12-21", shortName: "VTW10", idByte: 0x40,
  },
  exp06: {
    key: "exp06", filename: "RD-EXP06.BIN", wordSum: 0xf123,
    multiCount: 222, sampleCount: 2186,
    title: "CUSTOM BOARD    ", romId: "EXP-11 VintSynth",
    date: "2026-12-21", shortName: "VntSy", idByte: 0x41,
  },
};

export function resolveTarget(
  target                         ,
)                 {
  if (typeof target !== "string") return target;
  const t = TARGET_IDENTITIES[target];
  if (!t) throw new ImageWriteError(`unknown target identity "${target}"`);
  return t;
}

/** big-endian u16 word-sum of the whole image, mod 2^16 */
export function imageWordSum(raw            )         {
  let s = 0;
  for (let i = 0; i + 1 < raw.length; i += 2) {
    s = (s + ((raw[i] << 8) | raw[i + 1])) & 0xffff;
  }
  return s;
}

/**
 * pad samples/multis to a target identity's official counts.
 * pad sample records are aliases (same audio, root C4); pad multis
 * ("PAD nnn") point at pad aliases, cycling the real sounds, so
 * every padded index is audible and native at C4. root-key
 * convention preserved: board zone centers untouched, individual
 * and pad multis native at C4. refuses to shrink: content already
 * over the target count is an error, not a truncation.
 */
export function padToTargetShape(
  samplesIn               ,
  multisIn              ,
  target                ,
)                                                   {
  if (samplesIn.length > target.sampleCount) {
    throw new ImageWriteError(
      `${samplesIn.length} samples exceeds ${target.key} shape (${target.sampleCount}); pick a larger identity or fewer sounds`,
    );
  }
  if (multisIn.length > target.multiCount) {
    throw new ImageWriteError(
      `${multisIn.length} multis exceeds ${target.key} shape (${target.multiCount}); pick a larger identity or fewer sounds`,
    );
  }
  const samples = [...samplesIn];
  const multis = [...multisIn];
  // pad sources: samples the individual multis reference (already
  // C4-rooted aliases in slicer exports), else everything the
  // board references. cycling these keeps pads audible.
  const referenced = (ms              ) => {
    const seen           = [];
    for (const m of ms) {
      for (const k of m.keys) {
        if (!seen.includes(k.sampleIndex)) seen.push(k.sampleIndex);
      }
    }
    return seen;
  };
  let sources = referenced(multis.slice(1));
  if (sources.length === 0) sources = referenced(multis);
  if (sources.length === 0) sources = [0];

  const firstPadSample = samples.length;
  for (let i = samples.length; i < target.sampleCount; i++) {
    const src = sources[(i - firstPadSample) % sources.length];
    samples.push({
      pcm: samples[src].pcm,
      rootKey: 60,
      sampleRate: samples[src].sampleRate,
      volume: samples[src].volume,
      loopType: samples[src].loopType,
      aliasOf: src,
    });
  }
  const padSampleCount = samples.length - firstPadSample;
  const existingC4 = samples.findIndex((s) => s.rootKey === 60);
  for (let m = multis.length; m < target.multiCount; m++) {
    const sampleIndex =
      padSampleCount > 0
        ? firstPadSample + ((m - multisIn.length) % padSampleCount)
        : existingC4 >= 0
          ? existingC4
          : sources[0];
    multis.push({
      name: `PAD ${String(m + 1).padStart(3, "0")}`,
      keys: [{ hiKey: 127, sampleIndex }],
    });
  }
  return { samples, multis };
}

function putAscii(buf            , off        , s        , len        )       {
  for (let i = 0; i < len; i++) {
    buf[off + i] = i < s.length ? s.charCodeAt(i) & 127 : 32;
  }
}
function putU16(buf            , off        , v        )       {
  buf[off] = (v >> 8) & 255;
  buf[off + 1] = v & 255;
}
function putU32(buf            , off        , v        )       {
  buf[off] = (v >>> 24) & 255;
  buf[off + 1] = (v >>> 16) & 255;
  buf[off + 2] = (v >>> 8) & 255;
  buf[off + 3] = v & 255;
}

export function buildImage(opts   
     
                                                             
                                                                  
                                                                   
     
                           
     
                                                           
                                                                   
                                                  
     
                                   
                         
                       
 )             {
  const target = opts.target ? resolveTarget(opts.target) : null;
  if (!target && !opts.identity) {
    throw new ImageWriteError("buildImage needs an identity or a target");
  }
  if (
    target && opts.identity &&
    (opts.identity.romId !== target.romId ||
      opts.identity.shortName !== target.shortName ||
      opts.identity.idByte !== target.idByte)
  ) {
    throw new ImageWriteError(
      `identity fields disagree with target ${target.key} (rom id / short name / id byte)`,
    );
  }
  const identity                = {
    ...(target ?? opts.identity ),
    title: opts.identity?.title ?? target .title,
    date: opts.identity?.date ?? target .date,
  };
  const { samples, multis } = target
    ? padToTargetShape(opts.samples, opts.multis, target)
    : opts;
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
  const placed                                                      = [];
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

  if (target) {
    // checksum tuning: one u16 in a designated safe region — the
    // first 512 KiB scramble block lying entirely between the last
    // audio bank and the tables. the scramble permutation repeats
    // every 512 KiB, so a fully unused logical block is a fully
    // unused raw block; writing there touches no audio, coef, or
    // table byte. verified on the final scrambled bytes.
    const BLOCK = 512 * 1024;
    const audioEnd = (bank + 1) * BANK_SIZE;
    const tuneOff = Math.ceil(audioEnd / BLOCK) * BLOCK;
    if (tuneOff + BLOCK > multiTableOff) {
      throw new ImageWriteError(
        "no unused 512 KiB block for checksum tuning; image too full to shape",
      );
    }
    if (raw[tuneOff] !== 0 || raw[tuneOff + 1] !== 0) {
      throw new ImageWriteError("tune word is not zero padding; refusing to overwrite data");
    }
    const delta = (target.wordSum - imageWordSum(raw)) & 0xffff;
    raw[tuneOff] = (delta >> 8) & 255;
    raw[tuneOff + 1] = delta & 255;
    if (imageWordSum(raw) !== target.wordSum) {
      throw new ImageWriteError("word-sum tuning failed");
    }
  }
  return raw;
}
