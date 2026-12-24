# rd2000-image-player

open a roland rd-exp expansion image locally in your browser: inspect identity, sample and multisample tables, and play the multisamples. waveforms only — firmware tones are not in the image.

live: https://rd2000.casuconsulto.click/
preview: https://rd2000.preview.casuconsulto.click/

type: static · tier: personal-canonical · hosting: cloudzy-generic-preview

static site. deployments go through the casu deploy driver
(deploy-budget registry, manifest slug `rd2000-image-player`);
success = driver token observed live, never a hand copy. `index.md`
carries the registry facts and directory map; `casu-plugin.js` is
the casu plug-in declaration; `casu.json` is the embed identity.
`meme.bin` is the original demo board image — no roland binaries
are hosted here.

this directory is the web adapter; the repo root (`../README.md`, `../SPEC.md`) carries the core, cli, and tests. build with `node ../tools/build-web.mjs` after editing `../core/*.ts`.

## files

```
app.js            player ui
casu-plugin.js    casu plug-in declaration
casu.json         embed identity
core/             bundled core (built from ../core/*.ts)
favicon.svg
healthz.json      health probe payload
index.html
index.md          registry facts + directory map
manifest.webmanifest
meme.bin          original demo board image
og-image.png / og.svg
style.css
tests/            site smoke test
```
