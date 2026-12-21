import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { SrxImage, pitchRatio } from "../core/image.ts";
import {
  detectSilenceSlices,
  detectTransientSlices,
  equalSlices,
  slicesToImage,
} from "../core/slice.ts";
import { buildMemeImage } from "../tools/make-meme-image.ts";
import { imageWordSum } from "../core/write.ts";
import { memeCollage, memeSounds } from "../tools/meme-sounds.ts";

const SR = 44100;
const IDENTITY = {
  title: "SLICE TEST      ",
  romId: "RD2000 EXP01 b03",
  date: "2026-12-21",
  shortName: "RDex1",
  idByte: 0x3c,
};

/** synthetic "wav fixture": three tone bursts separated by silence */
function fixture(): Float32Array {
  const pcm = new Float32Array(SR * 2);
  const burst = (at: number, freq: number, secs: number) => {
    const start = Math.floor(at * SR);
    const n = Math.floor(secs * SR);
    for (let i = 0; i < n; i++) {
      pcm[start + i] = 0.7 * Math.sin((2 * Math.PI * freq * i) / SR);
    }
  };
  burst(0.1, 220, 0.3);
  burst(0.7, 440, 0.3);
  burst(1.3, 880, 0.3);
  return pcm;
}

test("silence slicing finds the three bursts", () => {
  const slices = detectSilenceSlices(fixture(), SR);
  assert.equal(slices.length, 3);
  assert.ok(Math.abs(slices[0].start / SR - 0.1) < 0.02);
  assert.ok(Math.abs(slices[2].start / SR - 1.3) < 0.02);
});

test("transient slicing finds onsets", () => {
  const slices = detectTransientSlices(fixture(), SR);
  assert.ok(slices.length >= 3, `got ${slices.length}`);
});

test("equal slices tile the buffer", () => {
  const slices = equalSlices(1000, 4);
  assert.deepEqual(
    slices.map((s) => [s.start, s.end]),
    [[0, 250], [250, 500], [500, 750], [750, 1000]],
  );
});

test("sliced fixture exports and re-reads with zone resolution", () => {
  const pcm = fixture();
  const slices = detectSilenceSlices(pcm, SR);
  const raw = slicesToImage(pcm, slices, {
    identity: IDENTITY,
    boardName: "TEST BOARD",
    names: ["LOW", "MID", "HIGH"],
    baseNote: 36,
    zoneWidth: 4,
  });
  const img = SrxImage.open(raw);
  assert.equal(img.samples.length, 6); // 3 board + 3 individual aliases
  assert.equal(img.multis.length, 4); // board + 3 individual
  assert.equal(img.multis[0].name, "TEST BOARD");
  const board = img.multis[0];
  // zone centers (root keys 38/42/46) and boundaries
  assert.equal(img.sampleForNote(board, 38)?.index, 0);
  assert.equal(img.sampleForNote(board, 39)?.index, 0);
  assert.equal(img.sampleForNote(board, 40)?.index, 1);
  assert.equal(img.sampleForNote(board, 42)?.index, 1);
  assert.equal(img.sampleForNote(board, 46)?.index, 2);
  assert.deepEqual(
    img.samples.map((s) => s.rootKey),
    [38, 42, 46, 60, 60, 60],
  );
  // regression (oz, 2026-12-21): individual multis must not inherit
  // zone-center roots — same note, same relative pitch per sound.
  for (let i = 1; i <= 3; i++) {
    const rec = img.sampleForNote(img.multis[i], 60);
    assert.equal(pitchRatio(60, rec), 1, `individual multi ${i} native at C4`);
    assert.equal(rec.start, img.samples[i - 1].start, "alias shares audio");
  }
  // board zones stay native at their centers
  for (const center of [38, 42, 46]) {
    assert.equal(pitchRatio(center, img.sampleForNote(board, center)), 1);
  }
  // decoded slice is audible, roughly the burst length
  const decoded = img.decodeSample(1);
  assert.ok(Math.abs(decoded.length / SR - 0.3) < 0.05);
  let peak = 0;
  for (const v of decoded) peak = Math.max(peak, Math.abs(v));
  assert.ok(peak > 0.5, `peak ${peak}`);
});

test("meme bank: 20 synthesized sounds, collage slices at boundaries", () => {
  const sounds = memeSounds();
  assert.equal(sounds.length, 20);
  for (const s of sounds) {
    assert.ok(s.name.length <= 12, s.name);
    let peak = 0;
    for (const v of s.pcm) peak = Math.max(peak, Math.abs(v));
    assert.ok(peak > 0.15 && peak < 1.6, `${s.name} peak ${peak}`);
  }
  const { slices, names } = memeCollage();
  assert.equal(slices.length, 20);
  assert.equal(names[0], "AIRHORN");
});

test("meme image: deterministic, board zones resolve in order", () => {
  const a = buildMemeImage();
  const b = buildMemeImage();
  const h = (x: Uint8Array) => createHash("sha256").update(x).digest("hex");
  assert.equal(h(a), h(b));
  const img = SrxImage.open(a);
  assert.equal(img.identity.title.trim(), "MEME BOARD v1");
  // exp01-shaped: padded to official counts, word-sum tuned
  assert.equal(img.samples.length, 1981);
  assert.equal(img.multis.length, 170);
  assert.equal(imageWordSum(a), 0xa0be);
  const board = img.multis[0];
  assert.equal(board.name, "MEME BOARD");
  assert.equal(board.keys.length, 20);
  for (let i = 0; i < 20; i++) {
    const center = 36 + i * 4 + 2;
    assert.equal(img.sampleForNote(board, center)?.index, i, `zone ${i}`);
    assert.equal(img.samples[i].rootKey, center);
  }
  assert.equal(img.multis[1].name, "AIRHORN");
  assert.equal(img.multis[20].name, "ERROR BUZZ");
  // every per-sound + pad multi native at C4, board native at centers
  for (let i = 1; i < img.multis.length; i++) {
    assert.equal(pitchRatio(60, img.sampleForNote(img.multis[i], 60)), 1, `multi ${i}`);
  }
});
