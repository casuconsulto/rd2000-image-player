import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { SrxImage } from "../core/image.ts";
import { encodeSample } from "../core/dpcm.ts";
import { buildImage, ImageWriteError } from "../core/write.ts";

const SR = 44100;
function tone(freq: number, secs: number, amp = 0.8): Float32Array {
  const n = Math.floor(SR * secs);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    out[i] = amp * Math.sin((2 * Math.PI * freq * i) / SR) * Math.min(1, i / 200);
  }
  return out;
}
function noise(secs: number, seed = 12345): Float32Array {
  const n = Math.floor(SR * secs);
  const out = new Float32Array(n);
  let s = seed;
  let lp = 0;
  for (let i = 0; i < n; i++) {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    const w = s / 0x40000000 - 1;
    lp += 0.2 * (w - lp);
    out[i] = lp * 1.5;
  }
  return out;
}

const IDENTITY = {
  title: "MEME BOARD v1   ",
  romId: "RD2000 EXP01 b03",
  date: "2026-12-21",
  shortName: "RDex1",
  idByte: 0x3c,
};

test("encoder roundtrip: tone + noise within error bounds", () => {
  for (const pcm of [tone(440, 0.5), tone(55, 0.5), noise(0.5)]) {
    const img = SrxImage.open(
      buildImage({
        identity: IDENTITY,
        samples: [{ pcm, rootKey: 60 }],
        multis: [{ name: "T", keys: [{ hiKey: 127, sampleIndex: 0 }] }],
      }),
    );
    const back = img.decodeSample(0);
    let errSq = 0;
    let sigSq = 0;
    let peakErr = 0;
    for (let i = 0; i < pcm.length; i++) {
      const e = back[i] - pcm[i] * (30000 / 32768);
      errSq += e * e;
      sigSq += pcm[i] * pcm[i];
      peakErr = Math.max(peakErr, Math.abs(e));
    }
    const snrDb = 10 * Math.log10(sigSq / Math.max(errSq, 1e-12));
    assert.ok(snrDb > 25, `snr ${snrDb.toFixed(1)} dB`);
    assert.ok(peakErr < 0.05, `peak err ${peakErr}`);
  }
});

test("encodeSample pads to whole frames", () => {
  const enc = encodeSample(new Float32Array(100));
  assert.equal(enc.deltas.length, 112);
  assert.equal(enc.exponents.length, 7);
});

test("writer->reader roundtrip: identity, counts, keyzones", () => {
  const samples = [220, 330, 440, 550].map((f, i) => ({
    pcm: tone(f, 0.25),
    rootKey: 38 + 4 * i,
  }));
  const raw = buildImage({
    identity: IDENTITY,
    samples,
    multis: [
      {
        name: "MEME BOARD",
        keys: samples.map((_, i) => ({ hiKey: 39 + 4 * i, sampleIndex: i })),
      },
      ...samples.map((_, i) => ({
        name: `SOUND ${i}`,
        keys: [{ hiKey: 127, sampleIndex: i }],
      })),
    ],
  });
  assert.equal(raw.length, 33554432);
  const img = SrxImage.open(raw);
  assert.equal(img.identity.title.trim(), "MEME BOARD v1");
  assert.equal(img.identity.romId, "RD2000 EXP01 b03");
  assert.equal(img.identity.shortName, "RDex1");
  assert.equal(img.identity.idByte, 0x3c);
  assert.equal(img.samples.length, 4);
  assert.equal(img.multis.length, 5);
  assert.equal(img.multis[0].name, "MEME BOARD");
  assert.equal(img.patchTable, null);
  // zone centers and boundaries resolve to the right slice
  const board = img.multis[0];
  assert.equal(img.sampleForNote(board, 36)?.index, 0);
  assert.equal(img.sampleForNote(board, 39)?.index, 0);
  assert.equal(img.sampleForNote(board, 40)?.index, 1);
  assert.equal(img.sampleForNote(board, 51)?.index, 3);
  assert.equal(img.sampleForNote(board, 52)?.index, 3); // above top zone: last
  for (const s of img.samples) {
    assert.equal(s.sampleRate, 44100);
    assert.equal(s.loopType, 2);
    assert.ok(s.lengthSamples >= SR / 4);
  }
});

test("writer is deterministic", () => {
  const build = () =>
    buildImage({
      identity: IDENTITY,
      samples: [{ pcm: noise(0.3, 999), rootKey: 60 }],
      multis: [{ name: "N", keys: [{ hiKey: 127, sampleIndex: 0 }] }],
    });
  const h = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");
  assert.equal(h(build()), h(build()));
});

test("writer rejects oversize sample and bad references", () => {
  assert.throws(
    () =>
      buildImage({
        identity: IDENTITY,
        samples: [{ pcm: new Float32Array(1100000), rootKey: 60 }],
        multis: [{ name: "X", keys: [{ hiKey: 127, sampleIndex: 0 }] }],
      }),
    ImageWriteError,
  );
  assert.throws(
    () =>
      buildImage({
        identity: IDENTITY,
        samples: [{ pcm: tone(440, 0.1), rootKey: 60 }],
        multis: [{ name: "X", keys: [{ hiKey: 127, sampleIndex: 5 }] }],
      }),
    ImageWriteError,
  );
});
