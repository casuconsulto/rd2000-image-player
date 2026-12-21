# rd2000-image-player

reader + multisample player/simulator for roland rd-exp `.bin`
expansion images (rd-2000 wave expansion slots). reliable sample
triggering as a verification harness: on-screen keyboard, typing
keyboard (trackist modes), webmidi — with a readout showing mode,
root/octave, active notes, and which sample each note resolved to.

the image holds waveforms only; tone definitions live in rd-2000
firmware, so this plays raw multisamples (key splits, root-key
pitch, loop points), not the piano's presets. files are processed
locally in the browser; nothing uploads. no roland binaries or
extracted audio in this repo.

## run

    node tools/serve.mjs        # http://localhost:8377/
    node --test "tests/*.test.ts"
    node tools/cli.ts <image.bin> [--sample N]
    node tools/build-web.mjs    # after editing core/*.ts

core is pure typescript, zero dependencies (`core/`); web and cli
are adapters. see SPEC.md.

## slice 2: meme board + slicer

the player hosts a built-in demo we synthesized ourselves: 20 meme
archetypes sliced slicex-style across keyzones of a master multi
(dropdown in the player, `.bin` downloadable — it's ours, so it can
be hosted; roland images can't). regenerate deterministically with
`node tools/make-meme-image.ts`.

for actual clips: the slicer section takes your own audio files,
decoded locally in the browser and never uploaded, slices them
(silence/transient/equal/manual/per-file) across keyzones, previews
each slice, and exports a custom `.bin`. root-key convention:
board slices are native at their zone center; each individual
per-sound multi is native at C4, so the same note means the same
relative pitch whichever sound is selected. user-supplied clips,
processed locally — your clips, your machine, your bin. exported
images have never touched hardware; any piano load needs the
owner's explicit go and a recovery plan.

## install-shaped exports

slicer exports (and the hosted meme board) are shaped to install
as a chosen rd-exp identity, exp01 by default: exact filename
(`RD-EXP01.BIN`..`RD-EXP06.BIN`), tables padded to that identity's
official multi/sample counts with audible pad multis, and the
image's 16-bit word-sum tuned to the value the piano's install
gate expects (mapped from firmware disassembly; no signature or
license check on wave slots). the picker and readout in the
slicer show the target filename, word-sum, and counts. hardware
is still unproven — no custom image has touched a piano, and any
load needs the owner's explicit go plus a recovery plan.
