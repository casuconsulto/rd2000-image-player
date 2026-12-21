# rd2000-image-player

open a roland rd-exp expansion image locally in your browser: inspect identity, sample and multisample tables, and play the multisamples. waveforms only — firmware tones are not in the image.

live: https://rd2000.casuconsulto.click/
preview: https://rd2000.preview.casuconsulto.click/

type: static · tier: personal-canonical · hosting: cloudzy-generic-preview

static site, no build step unless a build script sits beside this file.
deployments go through the casu deploy driver (deploy-budget registry,
manifest slug `rd2000-image-player`); success = driver token observed live, never a
hand copy. agents: read `index.md` first where present — it carries the
registry facts and directory map. casu plug-in declaration: `casu-plugin.js`
where present; embed identity: `casu.json` where present.

this directory is the web adapter; the repo root (`../README.md`, `../SPEC.md`) carries the core, cli, and tests. build with `node ../tools/build-web.mjs` after editing `../core/*.ts`.

## files

```
app.js
casu.json
core
favicon.svg
index.html
manifest.webmanifest
meme.bin
og.svg
style.css
```

readme generated 2026-12-21 (casu doctor missing-docs batch) from
verified registry + index.md facts; edit freely, facts over prose.
