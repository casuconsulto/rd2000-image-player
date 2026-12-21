// cli adapter: dump identity/tables/stats for a .bin path.
// usage: node tools/cli.ts <image.bin> [--sample N]
import { readFileSync } from "node:fs";
import { SrxImage } from "../core/image.ts";

const path = process.argv[2];
if (!path) {
  console.error("usage: node tools/cli.ts <image.bin> [--sample N]");
  process.exit(2);
}
const img = SrxImage.open(new Uint8Array(readFileSync(path)));
const id = img.identity;
console.log(`title:     ${id.title.trim()}`);
console.log(`rom id:    ${id.romId}`);
console.log(`short:     ${id.shortName}  date: ${id.date}  id byte: 0x${id.idByte.toString(16)}`);
console.log("directory:");
for (const e of img.directory) {
  console.log(`  ${e.typeHex}  offset ${e.offset}  length ${e.length}`);
}
console.log(`samples:   ${img.samples.length}`);
console.log(`multis:    ${img.multis.length}`);
console.log(
  `patch tbl: ${img.patchTable ? `${img.patchTable.count} x ${img.patchTable.recordSize}B (legacy, ignored)` : "none — tones are firmware-side"}`,
);
const rates = new Map<number, number>();
const loops = new Map<number, number>();
for (const s of img.samples) {
  rates.set(s.sampleRate, (rates.get(s.sampleRate) ?? 0) + 1);
  loops.set(s.loopType, (loops.get(s.loopType) ?? 0) + 1);
}
console.log(`rates:     ${[...rates].map(([r, n]) => `${r}Hz×${n}`).join(" ")}`);
console.log(`loop types:${[...loops].map(([t, n]) => ` ${t}×${n}`).join("")}`);
console.log("first multis:");
for (const m of img.multis.slice(0, 8)) {
  console.log(`  ${m.index}: "${m.name}" keys=${m.keys.length}`);
}
const sampleArg = process.argv.indexOf("--sample");
if (sampleArg >= 0) {
  const i = Number(process.argv[sampleArg + 1]);
  const rec = img.samples[i];
  const stats = img.sampleStats(i);
  console.log(`sample ${i}:`, rec);
  console.log(`  stats: peak=${stats.peak.toFixed(3)} rms=${stats.rms.toFixed(3)} dc=${stats.dc.toFixed(4)} loopJump=${stats.loopJump.toFixed(4)}`);
}
