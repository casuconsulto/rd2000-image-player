import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { SrxImage, pitchRatio } from "../core/image.ts";
import { descramble, scramble } from "../core/descramble.ts";

// --- synthetic fixture: a minimal valid image built in code, no
// roland data. one bank of audio, 2 samples, 1 multisample. ---

function buildSynthetic(): Uint8Array {
  const logical = new Uint8Array(33554432);
  const put = (off: number, s: string) => {
    for (let i = 0; i < s.length; i++) logical[off + i] = s.charCodeAt(i);
  };
  const u16 = (off: number, v: number) => {
    logical[off] = v >> 8;
    logical[off + 1] = v & 255;
  };
  const u32 = (off: number, v: number) => {
    logical[off] = v >>> 24;
    logical[off + 1] = (v >>> 16) & 255;
    logical[off + 2] = (v >>> 8) & 255;
    logical[off + 3] = v & 255;
  };
  put(32, "TEST EXP01      ");
  put(48, "2026-12-21");
  put(58, "TST01");
  logical[65] = 0x3c;
  logical[67] = 2;

  // audio: sample 0 = 32 samples ramping +256/sample (delta 1, exp 8),
  // sample 1 = 16 samples of silence. deltas at bank0+32768.
  const deltaBase = 32768;
  const coefBase = 1024;
  // frame 0,1 exponent 8 -> coef byte0 = 0x88; frame 2 exponent 0
  logical[coefBase] = 0x88;
  logical[coefBase + 1] = 0x00;
  for (let i = 0; i < 32; i++) logical[deltaBase + i] = 1;

  // tables near end of image
  const sampleTableOff = 33554432 - 4096;
  const multiTableOff = sampleTableOff - 4096;
  // directory
  u32(128, 0x00010004); u32(132, sampleTableOff); u32(136, 12 + 2 * 24);
  u32(144, 0x00020003); u32(148, multiTableOff); u32(152, 12 + 8 + 16 + 8);
  // sample table
  u16(sampleTableOff, 2);
  u32(sampleTableOff + 4, 12); u32(sampleTableOff + 8, 24);
  const rec = (i: number, vol: number, loopType: number, root: number,
               rate: number, start: number, loop: number, end: number) => {
    const o = sampleTableOff + 12 + 24 * i;
    logical[o] = vol; logical[o + 1] = loopType; logical[o + 2] = root;
    logical[o + 4] = 2;
    u16(o + 6, 1024); u16(o + 8, 1024); u16(o + 10, rate);
    u32(o + 12, start); u32(o + 16, loop); u32(o + 20, end);
  };
  rec(0, 127, 0, 60, 441, deltaBase, deltaBase + 16, deltaBase + 31);
  rec(1, 100, 2, 72, 320, deltaBase + 32, deltaBase + 47, deltaBase + 47);
  // multi table: 1 multi "TestMulti", keys: <=65 -> sample0, <=127 -> sample1
  u16(multiTableOff, 1);
  u32(multiTableOff + 4, 12); u32(multiTableOff + 8, 8);
  u32(multiTableOff + 12, 20); u32(multiTableOff + 16, 24);
  const m = multiTableOff + 20;
  put(m, "TestMulti   ");
  logical[m + 16] = 65; u16(m + 18, 0);
  logical[m + 20] = 127; u16(m + 22, 1);

  const raw = scramble(logical);
  // raw header magic + title (unscrambled region)
  const magic = "Roland SRX  ";
  for (let i = 0; i < 12; i++) raw[i] = magic.charCodeAt(i);
  raw[12] = 0x4f; raw[13] = 0xb0; raw[14] = 0x58; raw[15] = 0xa7;
  const title = "Test Expansion  ";
  for (let i = 0; i < 16; i++) raw[16 + i] = title.charCodeAt(i);
  for (let i = 32; i < 64; i++) raw[i] = 0;
  return raw;
}

test("synthetic image parses: identity, tables, keys", () => {
  const img = SrxImage.open(buildSynthetic());
  assert.equal(img.identity.title.trim(), "Test Expansion");
  assert.equal(img.identity.romId, "TEST EXP01");
  assert.equal(img.identity.idByte, 0x3c);
  assert.equal(img.samples.length, 2);
  assert.equal(img.multis.length, 1);
  assert.equal(img.multis[0].name, "TestMulti");
  assert.equal(img.patchTable, null);
  const s0 = img.samples[0];
  assert.equal(s0.rootKey, 60);
  assert.equal(s0.sampleRate, 44100);
  assert.equal(s0.lengthSamples, 32);
  assert.equal(s0.loopStartSample, 16);
  assert.equal(img.sampleForNote(img.multis[0], 60)?.index, 0);
  assert.equal(img.sampleForNote(img.multis[0], 90)?.index, 1);
});

test("synthetic decode: ramp accumulates delta<<exp", () => {
  const img = SrxImage.open(buildSynthetic());
  const pcm = img.decodeSample(0);
  assert.equal(pcm.length, 32);
  assert.ok(Math.abs(pcm[0] - 256 / 32768) < 1e-9);
  assert.ok(Math.abs(pcm[31] - (32 * 256) / 32768) < 1e-9);
  const silence = img.decodeSample(1);
  assert.ok(silence.every((v) => v === 0));
});

test("descramble/scramble roundtrip on synthetic", () => {
  const raw = buildSynthetic();
  const img = SrxImage.open(raw);
  const back = img.toRawBytes();
  // header region 0..64 is stored unscrambled in real files, so the
  // roundtrip is exact everywhere except the magic/title we stamped
  // after scrambling; compare from offset 64 on.
  assert.deepEqual(back.subarray(64), raw.subarray(64));
  assert.deepEqual(scramble(descramble(raw)), raw);
});

test("pitchRatio: root key = 1, octave = 2", () => {
  const img = SrxImage.open(buildSynthetic());
  assert.equal(pitchRatio(60, img.samples[0]), 1);
  assert.ok(Math.abs(pitchRatio(72, img.samples[0]) - 2) < 1e-12);
});

test("rejects non-srx input", () => {
  assert.throws(() => SrxImage.open(new Uint8Array(1024)), /32 MiB/);
  const junk = new Uint8Array(33554432);
  assert.throws(() => SrxImage.open(junk), /magic/);
});

// --- specimen tests: local roland files, skipped when absent ---

const SPECIMEN_DIR =
  process.env.RD2000_SPECIMENS ??
  join(process.cwd(), "..", "rd2000-bin-probe", "data");

const EXPECTED: Record<string, { id: number; samples: number; multis: number }> = {
  "RD-EXP01": { id: 0x3c, samples: 1981, multis: 170 },
  "RD-EXP02": { id: 0x3d, samples: 1415, multis: 32 },
  "RD-EXP03": { id: 0x3e, samples: 2156, multis: 94 },
  "RD-EXP04": { id: 0x3f, samples: 1552, multis: 36 },
  "RD-EXP05": { id: 0x40, samples: 707, multis: 77 },
  "RD-EXP06": { id: 0x41, samples: 2186, multis: 222 },
};

for (const [name, exp] of Object.entries(EXPECTED)) {
  const path = join(SPECIMEN_DIR, `${name}.bin`);
  test(`specimen ${name}`, { skip: !existsSync(path) && "specimen absent" }, () => {
    const raw = new Uint8Array(readFileSync(path));
    const img = SrxImage.open(raw);
    assert.equal(img.identity.idByte, exp.id);
    assert.equal(img.samples.length, exp.samples);
    assert.equal(img.multis.length, exp.multis);
    // exact roundtrip proves the permutation
    assert.deepEqual(img.toRawBytes(), raw);
    // decoder sanity across a spread of samples: bounded, not silent
    // everywhere, near-zero dc on forward loops, small loop jump
    let audible = 0;
    let checked = 0;
    const dcs: number[] = [];
    const jumps: number[] = [];
    for (let i = 0; i < img.samples.length; i += 97) {
      const rec = img.samples[i];
      if (rec.lengthSamples < 64) continue;
      const stats = img.sampleStats(i);
      assert.ok(stats.peak <= 1, `sample ${i} peak ${stats.peak}`);
      if (stats.rms > 0.001) audible++;
      if (rec.loopType === 0 && rec.lengthSamples > 4096) {
        dcs.push(Math.abs(stats.dc));
        jumps.push(stats.loopJump);
      }
      checked++;
    }
    assert.ok(checked > 5 && audible > checked / 2, `${name}: ${audible}/${checked} audible`);
    // median-based: individual asymmetric waveforms can carry real dc,
    // but a wrong decoder would show dc/jump everywhere
    const median = (a: number[]) => a.sort((x, y) => x - y)[Math.floor(a.length / 2)];
    if (dcs.length > 3) {
      assert.ok(median(dcs) < 0.01, `${name} median |dc| ${median(dcs)}`);
      assert.ok(median(jumps) < 0.02, `${name} median loopJump ${median(jumps)}`);
    }
  });
}

test("specimen exp06 legacy patch table reported", {
  skip: !existsSync(join(SPECIMEN_DIR, "RD-EXP06.bin")) && "specimen absent",
}, () => {
  const img = SrxImage.open(new Uint8Array(readFileSync(join(SPECIMEN_DIR, "RD-EXP06.bin"))));
  assert.deepEqual(img.patchTable, { count: 25, recordSize: 646, bankBytes: "5d 1b" });
});
