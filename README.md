# rd2000-image-player

a reader, player, and builder for Roland RD-EXP `.bin` expansion
images — the wave-expansion files for the Roland RD-2000 stage piano.
open an image in the browser and play its multisamples (a multisample
is a set of recorded samples mapped across the keyboard: key splits,
root-key pitch, loop points) from an on-screen keyboard, your typing
keyboard, or a Web MIDI keyboard, with a readout showing the mode,
root/octave, active notes, and which sample each note resolved to.

live: https://rd2000.casuconsulto.click/

important scope note: an RD-EXP image holds waveforms only. the tone
definitions (presets) live in the piano's firmware, so this plays the
raw multisamples, not the piano's named sounds. files are processed
locally in the browser; nothing uploads. no Roland binaries or
extracted audio are in this repo.

## what it does

- **inspect and play** an expansion image: identity, sample and
  multisample tables, keyboard/MIDI triggering with a verification
  readout.
- **built-in demo board**: a synthesized demo image (20 meme
  archetypes sliced across keyzones) hosted in the player and
  downloadable as a `.bin` — it's original audio made for this
  project, so it can be shared; Roland images can't.
- **slicer**: bring your own audio files, decoded locally and never
  uploaded. slice them (silence/transient/equal/manual/per-file)
  across keyzones, preview each slice, and export a custom `.bin`.
  root-key convention: board slices are native at their zone center;
  each per-sound multisample is native at C4, so the same note means
  the same relative pitch whichever sound is selected.
- **install-shaped exports**: slicer exports and the demo board are
  shaped to install as a chosen RD-EXP identity (exp01 by default):
  exact filename (`RD-EXP01.BIN`..`RD-EXP06.BIN`), tables padded to
  that identity's official multi/sample counts, and the image's
  16-bit word-sum tuned to the value the piano's install gate expects.
  the slicer readout shows the target filename, word-sum, and counts.

## run it

requires Node >= 22.13 (see `package.json`); zero dependencies.

```sh
node tools/serve.mjs        # http://localhost:8377/
node --test "tests/*.test.ts"
node tools/cli.ts <image.bin> [--sample N]   # inspect an image
node tools/build-web.mjs    # rebuild web bundle after editing core/*.ts
node tools/make-meme-image.ts   # regenerate the demo board image
```

## how it works / structure

the core is pure TypeScript with zero dependencies; the web player and
CLI are adapters over it.

- `core/` — image parsing, sample decoding (unscrambling roland's
  obfuscation and DPCM, a compressed-audio encoding), keyboard
  mapping and scales, slicing, and image writing
- `web/` — the browser player (static site; `web/README.md` has its
  deployment notes)
- `tools/` — CLI inspector, dev server, web bundler, demo-image maker
- `tests/` — core, keyboard, slice, and write tests
- `SPEC.md` — the format/design spec

## status

the reader/player and the export shaping are built and tested, but
exported images have never been loaded on actual hardware. any piano
load needs goodmaki's (the instrument owner's) explicit go-ahead and
a recovery plan first. roland expansion images are never hosted
here or anywhere in this project; the only `.bin` served is the
original demo board above.
