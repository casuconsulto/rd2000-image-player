// generate the hosted meme-board demo image: synthesized meme
// archetypes (tools/meme-sounds.ts) rendered as one collage buffer,
// sliced at sound boundaries into a slicex-style master multi
// (consecutive 4-semitone keyzones from C2, root at zone center)
// plus one multi per sound. deterministic: same bytes every run.
//
// identity: shaped to install as exp01 (target: "exp01") — rom id
// / short name / id byte are exp01's, tables padded to exp01's
// official counts (170 multis / 1,981 samples), word-sum tuned to
// exp01's install-gate value 0xa0be. label bytes honest: raw
// header title "MEME BOARD v1" and multi names say what it is.
// no roland audio anywhere in it; this image has never touched
// hardware and any piano load stays gated on the owner's go.
//
// usage: node tools/make-meme-image.ts [out.bin]  (default web/meme.bin)
import { writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { slicesToImage } from "../core/slice.ts";
import { memeCollage, MEME_SR } from "./meme-sounds.ts";

export const MEME_IDENTITY = {
  title: "MEME BOARD v1   ",
  romId: "RD2000 EXP01 b03",
  date: "2026-12-21",
  shortName: "RDex1",
  idByte: 0x3c,
};
export const MEME_BASE_NOTE = 36;
export const MEME_ZONE_WIDTH = 4;

export function buildMemeImage(): Uint8Array {
  const { pcm, slices, names } = memeCollage();
  return slicesToImage(pcm, slices, {
    identity: MEME_IDENTITY,
    target: "exp01",
    boardName: "MEME BOARD",
    names,
    baseNote: MEME_BASE_NOTE,
    zoneWidth: MEME_ZONE_WIDTH,
    sampleRate: MEME_SR,
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const out = process.argv[2] ?? new URL("../web/meme.bin", import.meta.url).pathname;
  const img = buildMemeImage();
  writeFileSync(out, img);
  console.log(
    `${out}: ${img.length} bytes sha256 ${createHash("sha256").update(img).digest("hex")}`,
  );
}
