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
