# rd2000-image-player — spec

asked for by oz, 2026-12-21 ~02:12 cst: a roland rd-2000 expansion
image reader and player/simulator.

## what this is

a local, read-only tool that opens a roland axial rd-exp `.bin` image
(the 32 MiB srx-format wave-expansion files the rd-2000 loads into its
two expansion slots), shows what's inside — identity, directory,
sample table, multisample table — and plays the multisamples on an
on-screen keyboard using web audio.

files are processed locally in the browser. nothing is uploaded, ever.
no roland binaries or extracted audio are committed to this repo;
specimens live outside it and tests skip when they're absent.

## honest simulator scope

what the image contains is waveforms only. tone definitions —
envelopes, filters, velocity layers, partial structure, effects —
live in rd-2000 firmware keyed by expansion identity (verified
2026-12-21 across all six rd-exp images: five of six carry no patch
table at all yet present tones on the piano). so this player
simulates the **multisample layer**, not the instrument:

- plays: key-split sample selection, root-key pitch shifting,
  fine tune, loop points and loop type (forward / alternate /
  one-shot), sample volume, native sample rate.
- does not play: firmware tones, velocity layers, envelopes beyond a
  click-avoidance release, filters, effects, scenes/programs.
  the ui labels this plainly. a multisample here is raw material,
  not a preset.

## architecture: core / adapter

core worries only about the domain; adapters translate to a host.

- `core/` — pure typescript, zero dependencies, no dom, no node apis.
  - `descramble.ts` — srx address/data bit permutation, both ways.
  - `parse.ts` — header/identity, directory, sample table,
    multisample table, patch-table presence report. returns plain
    data; throws typed errors on malformed input.
  - `dpcm.ts` — fce-dpcm decoder: 16-sample frames, signed delta
    byte per sample, exponent nibble per frame from the per-bank
    coefficient region. own implementation from format facts.
  - `image.ts` — facade: `openImage(bytes)` → identity, tables,
    `decodeSample(i)`, `sampleForNote(multi, note)`.
- adapters:
  - `web/` — static site, no build step at serve time. file picker /
    drag-drop, identity + tables view, multisample list, sample
    inspector with waveform, on-screen keyboard (web audio).
    mobile-first, sensible desktop, no horizontal overflow at 390px,
    system fonts only, never color alone for meaning.
  - `tools/cli.ts` — node cli adapter: dump identity/tables/stats
    for a `.bin` path. (slice 1: minimal; grows as needed.)
- `tests/` — node:test. synthetic fixtures for parser/decoder logic
  (built in-code, no roland data); specimen tests against the six
  local rd-exp images when present, skipped gracefully when absent
  (ci has no roland files).

typescript without a toolchain: core is authored as erasable-syntax
`.ts`; node ≥22.13 runs it directly for tests/cli, and
`tools/build-web.mjs` strips types into `web/core/*.js` (committed)
so the static site needs no build step to serve.

## format facts relied on (verified 2026-12-21)

- image: exactly 33,554,432 bytes, 32 banks × 1 MiB.
- raw header: `Roland SRX  ` + `4f b0 58 a7` + 16-byte title.
- descrambled logical header: rom id at 32, date at 48, short name
  at 58, id byte at 65 (0x3c–0x41 for rd-exp01..06), directory count
  at 67. directory entries 16 B from offset 128: type/offset/length,
  big-endian.
- sample table (type `00010004`): u16 count, header 12 B, 24 B
  records — volume u8, loop type u8 (0 forward, 1 alternate,
  2 one-shot, 6 reverse), root key u8, fine tune u16 (1024 center,
  1024 units = 100 cents), loop tune u16, rate/100 u16, then
  start/loop/end as absolute image addresses (1 byte per sample,
  end inclusive).
- multisample table (type `00020003`): u16 count, header 12 B,
  8 B index entries (offset, length), records = 12-char name +
  4 zero bytes + 4 B key entries (hikey u8, 0, sample index u16);
  `7f00ffff` is terminator padding.
- audio: per 1 MiB bank, coefficient nibbles at bank+1024, delta
  bytes at bank+32768. frame = 16 samples; exponent for a frame is
  a nibble in the coefficient region (low nibble = even frame);
  decoded sample = accumulator += signedDelta << exponent.
  amplitude lands at roughly 16-bit scale.
- exp06 alone carries a legacy patch table (type `00040006`,
  25×646 B, fantom-x dialect); reader reports it, player ignores it.

prior art treated as documentation of format facts only:
PythonBlue/SRX (GPL-3.0) and hackyourlife srscramble. no code copied;
decoder and parser are our own implementations. roland's axial
license prohibits reverse engineering — flagged to oz 2026-12-21;
this is personal interoperability research, read-only, no
redistribution of roland data, no writes to any instrument.

## slices

1. **reader + multisample player** (this slice): spec, core parser +
   decoder with tests against all six specimens, web player with
   keyboard/inspector, cli dump. preview only, no prod deploy.
2. firmware tone research: if rd-2000 update packages are readable,
   map firmware tones → multisamples and simulate tones properly.
3. converter: soundfont/sfz → host-identity image writer (encoder),
   gated on owner consent for any hardware test.
4. midi input adapter for the web player; velocity → gain/filter
   approximation clearly labeled as approximation.

## non-goals

- no uploading, hosting, or redistributing roland images or audio.
- no writing to an rd-2000 or generating loadable images in slice 1.
- no claim of preset-faithful playback; see honest scope above.

## refinement — verification harness (oz, 2026-12-21 ~02:16 cst)

the point is reliable sample triggering as a verification harness:
trigger samples/multis dependably; piano-side stuff explicitly out
of scope. the readout is the verification surface: current mode,
octave/root, active notes, and which sample each note resolved to
(multi index, sample index, root key, pitch ratio).

triggering inputs, all polyphonic with correct note-off/release and
no stuck notes on mode/octave switch mid-hold:

- on-screen keyboard (touch/mouse).
- typing keyboard, all trackist modes: regular piano (extended
  z-/ + q-p with accidentals), flat chromatic, scale degree-rows
  (zaq1 roots of successive octaves, degree wrap), kp2/kp8 octave,
  kp4/kp6 transpose root. mapping logic is a pure shared module in
  core (`core/keyboard.ts` + `core/scales.ts`), ported faithfully
  from trackist `js/keyboard.js`/`js/scales.js` with divergences
  noted in-file. the typing keyboard will be a casu-deck submodule
  (oz correction 02:16) — the deck submodule and this web player
  consume the same core definitions; no silent fork.
- webmidi input: note on/off, velocity, device picker, graceful
  no-midi fallback. velocity from midi; fixed/configurable from
  typing keys.

## slice 2 — writer, meme board, slicer (oz, 2026-12-21 ~02:50 cst)

oz verified exp01 plays in the preview player and asked for a bespoke
custom image: meme sounds sliced across keyzones, slicex-style.
correction same night: he means actual meme clips — which we cannot
download or host. shape accepted:

- **hosted demo = synthesized archetypes.** `tools/meme-sounds.ts`
  renders 20 meme-sound archetypes procedurally (airhorn, vine-boom
  sub drop, sad trombone, coin, laser, boing, fart synth, dun-dun-dun,
  fail buzzer, dial-up chirps, glass break, 8-bit jump, explosion,
  goat bleat, cowbell, rimshot, ding, error buzz, record scratch,
  powerup). no downloaded or copyrighted audio, no voice samples.
  `tools/make-meme-image.ts` renders them as one collage buffer and
  slices at sound boundaries into a master multi "MEME BOARD":
  consecutive 4-semitone keyzones from C2 (36), root at zone center,
  plus one multi per sound. deterministic output; hosted in the
  player dropdown + download link because it is ours.
- **real clips = local slicer.** the player accepts user-supplied
  audio clips (wav/mp3/ogg/…), decoded locally via webaudio, never
  uploaded. slicing modes: silence gaps, transients, equal, manual
  points, one-slice-per-file. slices map across keyzones of a master
  multi (configurable base/width), preview per slice, export a
  custom `.bin` download built by the writer, or export+load into
  the player to trigger it. clips are user-supplied and processed
  locally; his clips, his machine, his bin.
- **private corpus bin.** a private instrument built from audio
  already on our disk (audio ransom note corpus, private_only),
  like ransom itself: gitignored, never committed, never hosted,
  delivered to oz as a local file only, provenance manifest beside
  it. not part of the repo or the deploy.

writer (`core/write.ts` + encoder in `core/dpcm.ts`): fce-dpcm
encoder derived as the inverse of our decoder (per-frame exponent
search minimizing squared error), bank packing (1 MiB banks, coef
nibbles at +1024, deltas at +32768, frame-aligned, ≤992 KiB/sample),
sample/multi table writers (multi records terminator-padded to
≥80 B like specimens), directory/header writer, scramble, raw
header stamp. identity bytes spoofed for shape: rom id
`RD2000 EXP01 b03`, short name `RDex1`, id byte `0x3c` (exp01's, so
firmware tones would point at these multis). label bytes honest:
raw title (e.g. `MEME BOARD v1`) and multi names say what it is.

this image has never touched hardware. any piano load remains gated
on goodmaki's explicit go plus a recovery plan (reload official
exp01, assumed unproven).

### root-key convention (bug fix, oz 2026-12-21 ~03:29 cst)

oz caught: per-sound multis inherited the board's zone-center root
keys (C2..G8 spread), so the same note pitch-shifted wildly from
sound to sound. convention now: **board samples root at zone
center** (native pitch at center, bends within zone); **every
individual per-sound multi roots at C4 (60)**, implemented as alias
sample records (same audio addresses, own root key — no duplicated
audio). same note = same relative pitch across all individual
multis, in the hosted meme board, slicer exports, and private bins.
regression test: every individual multi resolves note 60 at ratio
1.0; board zones resolve native at centers.

## slice 3 — install-shaped exports (oz, 2026-12-21 ~11:17 cst)

firmware dig (probe FINDINGS, same day) mapped the install gate by
disassembly: basename strcmp'd exact against `RD-EXP01.BIN`..
`RD-EXP06.BIN`, then the big-endian u16 word-sum of the whole
32 MiB image must equal that identity's table value (exp01
`0xa0be`, exp02 `0xd9de`, exp03 `0x0ab7`, exp04 `0x9496`, exp05
`0xd3a4`, exp06 `0xf123` — verified against all six official
bins). no signature, no crc, no license on wave slots. runtime
registration checks raw header `Roland` + magic `4f b0 58 a7`,
registers by id byte (no whitelist; duplicate id in the other
slot silently never registers), title/short name copied, never
compared. tone construction remains firmware-side and unproven
until hardware.

folded into the writer (`core/write.ts` `TARGET_IDENTITIES`,
`buildImage({target})`, slicer `target` option):

- **target identity** exp01..06: filename, rom id, short name, id
  byte, expected word-sum, official multi/sample counts.
- **shape padding**: tables padded to the target's official counts
  so firmware tones pointing at any official index land on a real
  record. pad sample records are aliases (same audio, root C4);
  pad multis `PAD nnn` point at pad aliases cycling the real
  sounds — audible, native at C4, root-key convention preserved
  (board zone centers untouched). content already over the target
  count is refused, never truncated (e.g. board + 20 individual
  multis cannot shrink into exp02's 32-multi shape).
- **checksum tuning**: one u16 written into the first 512 KiB
  scramble block lying entirely between the last audio bank and
  the tables (the scramble permutation repeats every 512 KiB, so
  a fully unused logical block is a fully unused raw block).
  never audio/coef/table bytes; tune word must start zero; sum
  verified on the final scrambled bytes.
- **slicer ui**: identity picker (default exp01), export filename
  exact per identity, shape readout (filename, word-sum target,
  padded counts, over-shape warning), export status shows actual
  word-sum vs target. honest labeling: gate mapped, hardware
  unproven, piano load needs the owner's explicit go.
- hosted meme board regenerated through this path: exp01-shaped
  (170 multis / 1,981 samples, sum `0xa0be`), download named
  `RD-EXP01.BIN`.

tests: every identity generated + reader roundtrip (sum == target,
counts == official, identity fields, board centers native,
individual + pad multis native at C4), determinism, oversize and
identity-mismatch refusal.
