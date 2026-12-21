// web adapter: file loading, tables/multis ui, sample inspector,
// and reliable triggering (on-screen + typing keyboard + webmidi).
// all domain logic lives in core/ (served from web/core/, generated).

import { SrxImage, pitchRatio } from "./core/image.js";
import { TypingKeyboard, noteName, NOTE_NAMES } from "./core/keyboard.js";
import { SCALES, scaleById } from "./core/scales.js";
import { detectSilenceSlices, detectTransientSlices, equalSlices, slicesToImage } from "./core/slice.js";
import { TARGET_IDENTITIES, imageWordSum } from "./core/write.js";

const $ = (id) => document.getElementById(id);
const els = {
  file: $("file"), drop: $("drop"), status: $("status"), app: $("app"),
  identityTitle: $("identity-title"), identity: $("identity"),
  directory: $("directory"), multiTitle: $("multi-title"),
  keyboard: $("keyboard"), octLabel: $("oct-label"),
  multis: $("multis"), multiCount: $("multi-count"), search: $("search"),
  waveform: $("waveform"), inspector: $("inspector"),
  volume: $("volume"), release: $("release"), honorVolume: $("honor-volume"),
  mode: $("mode"), midiDevice: $("midi-device"), midiEnable: $("midi-enable"),
  midiStatus: $("midi-status"), typingVelocity: $("typing-velocity"),
  typingVelocityVal: $("typing-velocity-val"),
  roMode: $("ro-mode"), roRoot: $("ro-root"), roActive: $("ro-active"),
  roLast: $("ro-last"),
};

let image = null;
let selectedMulti = 0;
let inspectedSample = null;
let audioCtx = null;
let masterGain = null;
const bufferCache = new Map();
// voices keyed by trigger source id -> { note, source, gain }
const voices = new Map();
const typing = new TypingKeyboard("chromatic", 0, 4);
let screenBase = 48; // on-screen keyboard lowest note (C3)

const LOOP_NAMES = { 0: "forward", 1: "alternate (played as forward)", 2: "one-shot", 6: "reverse" };

function setStatus(msg, isError = false) {
  els.status.textContent = msg;
  els.status.classList.toggle("error", isError);
}

function dl(el, pairs) {
  el.innerHTML = "";
  for (const [k, v] of pairs) {
    const dt = document.createElement("dt");
    dt.textContent = k;
    const dd = document.createElement("dd");
    dd.textContent = v;
    el.append(dt, dd);
  }
}

// ---------- loading ----------
async function loadFile(file) {
  if (!file) return;
  setStatus(`reading ${file.name} (${file.size.toLocaleString()} bytes)…`);
  try {
    loadBytes(new Uint8Array(await file.arrayBuffer()), file.name);
  } catch (err) {
    image = null;
    els.app.hidden = true;
    setStatus(`could not read that file: ${err.message}`, true);
  }
}

function loadBytes(bytes, name) {
  try {
    image = SrxImage.open(bytes);
    bufferCache.clear();
    allNotesOff();
    selectedMulti = 0;
    renderIdentity();
    renderMultis();
    selectMulti(0, false);
    els.app.hidden = false;
    setStatus(
      `loaded ${name}: ${image.identity.romId}, ` +
      `${image.multis.length} multisamples, ${image.samples.length} samples. ` +
      `processed locally, nothing uploaded.`,
    );
  } catch (err) {
    image = null;
    els.app.hidden = true;
    setStatus(`could not read ${name}: ${err.message}`, true);
  }
}

$("builtin").addEventListener("change", async (e) => {
  const url = e.target.value;
  if (!url) return;
  setStatus(`fetching built-in demo ${url} (32 MiB, synthesized by us)…`);
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`http ${res.status}`);
    loadBytes(new Uint8Array(await res.arrayBuffer()), url);
  } catch (err) {
    setStatus(`could not fetch demo: ${err.message}`, true);
  }
});

els.file.addEventListener("change", () => loadFile(els.file.files[0]));
for (const ev of ["dragover", "dragenter"]) {
  els.drop.addEventListener(ev, (e) => { e.preventDefault(); els.drop.classList.add("over"); });
}
for (const ev of ["dragleave", "drop"]) {
  els.drop.addEventListener(ev, (e) => { e.preventDefault(); els.drop.classList.remove("over"); });
}
els.drop.addEventListener("drop", (e) => loadFile(e.dataTransfer.files[0]));

// ---------- identity / tables ----------
function renderIdentity() {
  const id = image.identity;
  els.identityTitle.textContent = id.title.trim() || id.romId;
  dl(els.identity, [
    ["rom id", id.romId],
    ["short name", id.shortName],
    ["id byte", "0x" + id.idByte.toString(16).padStart(2, "0")],
    ["build date", id.date],
    ["samples", String(image.samples.length)],
    ["multisamples", String(image.multis.length)],
    ["patch table", image.patchTable
      ? `${image.patchTable.count} × ${image.patchTable.recordSize}B legacy (ignored — tones are firmware-side)`
      : "none (tones are firmware-side)"],
  ]);
  const rates = new Map();
  const loops = new Map();
  for (const s of image.samples) {
    rates.set(s.sampleRate, (rates.get(s.sampleRate) ?? 0) + 1);
    loops.set(s.loopType, (loops.get(s.loopType) ?? 0) + 1);
  }
  dl(els.directory, [
    ...image.directory.map((e) => [
      `dir ${e.typeHex}`,
      `offset ${e.offset.toLocaleString()}, ${e.length.toLocaleString()} B`,
    ]),
    ["sample rates", [...rates].map(([r, n]) => `${r} Hz ×${n}`).join(", ")],
    ["loop types", [...loops].map(([t, n]) => `${LOOP_NAMES[t] ?? t} ×${n}`).join(", ")],
  ]);
}

// ---------- multis list ----------
function renderMultis() {
  const q = els.search.value.trim().toLowerCase();
  els.multis.innerHTML = "";
  let shown = 0;
  for (const m of image.multis) {
    if (q && !m.name.toLowerCase().includes(q) && String(m.index) !== q) continue;
    shown++;
    const li = document.createElement("li");
    const btn = document.createElement("button");
    btn.type = "button";
    btn.setAttribute("aria-current", m.index === selectedMulti ? "true" : "false");
    const name = document.createElement("span");
    name.textContent = `${m.index}. ${m.name || "(unnamed)"}`;
    const meta = document.createElement("span");
    meta.className = "meta";
    meta.textContent = `${m.keys.length} splits`;
    btn.append(name, meta);
    btn.addEventListener("click", () => selectMulti(m.index, true));
    li.append(btn);
    els.multis.append(li);
  }
  els.multiCount.textContent = `(${shown} of ${image.multis.length})`;
}
els.search.addEventListener("input", () => image && renderMultis());

function selectMulti(index, audition) {
  selectedMulti = index;
  const m = image.multis[index];
  els.multiTitle.textContent = `multisample ${m.index}: ${m.name || "(unnamed)"}`;
  renderMultis();
  renderKeyboard();
  const mid = image.sampleForNote(m, 60);
  if (mid) inspectSample(mid.index);
  if (audition) {
    const note = mid ? mid.rootKey : 60;
    noteOn(`audition:${index}`, note, Number(els.typingVelocity.value));
    setTimeout(() => noteOff(`audition:${index}`), 900);
  }
}

// ---------- inspector ----------
function inspectSample(index) {
  inspectedSample = index;
  const rec = image.samples[index];
  const pcm = image.decodeSample(index);
  const stats = image.sampleStats(index);
  dl(els.inspector, [
    ["sample", `#${rec.index}`],
    ["root key", `${noteName(rec.rootKey)} (${rec.rootKey})`],
    ["sample rate", `${rec.sampleRate} Hz`],
    ["length", `${rec.lengthSamples.toLocaleString()} samples (${(rec.lengthSamples / rec.sampleRate).toFixed(2)} s)`],
    ["loop", `${LOOP_NAMES[rec.loopType] ?? rec.loopType}, start ${rec.loopStartSample.toLocaleString()}`],
    ["volume", `${rec.volume}/127`],
    ["fine tune", `${rec.fineTuneCents.toFixed(1)} cents`],
    ["peak / rms", `${stats.peak.toFixed(3)} / ${stats.rms.toFixed(3)}`],
  ]);
  drawWaveform(pcm, rec);
}

function drawWaveform(pcm, rec) {
  const canvas = els.waveform;
  const ctx = canvas.getContext("2d");
  const { width: w, height: h } = canvas;
  ctx.fillStyle = "#171d24";
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = "#2a333d";
  ctx.beginPath(); ctx.moveTo(0, h / 2); ctx.lineTo(w, h / 2); ctx.stroke();
  ctx.strokeStyle = "#3ecf8e";
  ctx.beginPath();
  const per = Math.max(1, Math.floor(pcm.length / w));
  for (let x = 0; x < w; x++) {
    let lo = 1, hi = -1;
    const start = x * per;
    for (let i = start; i < Math.min(start + per, pcm.length); i++) {
      if (pcm[i] < lo) lo = pcm[i];
      if (pcm[i] > hi) hi = pcm[i];
    }
    if (hi < lo) continue;
    ctx.moveTo(x, (1 - hi) * h / 2);
    ctx.lineTo(x, (1 - lo) * h / 2 + 1);
  }
  ctx.stroke();
  // loop start marker: dashed line + label (not color alone)
  if (rec.loopType !== 2 && rec.loopStartSample > 0) {
    const x = (rec.loopStartSample / pcm.length) * w;
    ctx.strokeStyle = "#ffb454";
    ctx.setLineDash([5, 4]);
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = "#ffb454";
    ctx.font = "12px monospace";
    ctx.fillText("loop →", Math.min(x + 4, w - 52), 14);
  }
}

// ---------- audio engine ----------
function ensureAudio() {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    masterGain = audioCtx.createGain();
    masterGain.connect(audioCtx.destination);
  }
  if (audioCtx.state === "suspended") audioCtx.resume();
  masterGain.gain.value = Number(els.volume.value) / 100;
  return audioCtx;
}

function bufferFor(rec) {
  let buf = bufferCache.get(rec.index);
  if (buf) return buf;
  const pcm = image.decodeSample(rec.index);
  buf = audioCtx.createBuffer(1, pcm.length, rec.sampleRate);
  const data = buf.getChannelData(0);
  if (rec.loopType === 6) {
    for (let i = 0; i < pcm.length; i++) data[i] = pcm[pcm.length - 1 - i];
  } else {
    data.set(pcm);
  }
  if (bufferCache.size > 64) bufferCache.clear();
  bufferCache.set(rec.index, buf);
  return buf;
}

function noteOn(sourceId, note, velocity) {
  if (!image) return;
  noteOff(sourceId, true);
  ensureAudio();
  const multi = image.multis[selectedMulti];
  const rec = image.sampleForNote(multi, note);
  if (!rec) return;
  const source = audioCtx.createBufferSource();
  source.buffer = bufferFor(rec);
  const ratio = pitchRatio(note, rec);
  source.playbackRate.value = ratio;
  if (rec.loopType === 0 || rec.loopType === 1) {
    source.loop = true;
    source.loopStart = rec.loopStartSample / rec.sampleRate;
    source.loopEnd = rec.lengthSamples / rec.sampleRate;
  }
  const gain = audioCtx.createGain();
  const velGain = Math.pow(Math.max(1, velocity) / 127, 1.5);
  const volGain = els.honorVolume.checked ? rec.volume / 127 : 1;
  gain.gain.value = velGain * volGain;
  source.connect(gain).connect(masterGain);
  source.start();
  voices.set(sourceId, { note, source, gain });
  inspectSample(rec.index);
  els.roLast.textContent =
    `${noteName(note)} (${note}) vel ${velocity} → multi ${multi.index} ` +
    `"${multi.name}", sample ${rec.index}, root ${noteName(rec.rootKey)} ` +
    `(${rec.rootKey}), ratio ${ratio.toFixed(3)}×`;
  updateReadout();
  markKeys();
}

function noteOff(sourceId, immediate = false) {
  const voice = voices.get(sourceId);
  if (!voice) return;
  voices.delete(sourceId);
  const release = immediate ? 0.01 : Number(els.release.value) / 1000;
  const t = audioCtx.currentTime;
  voice.gain.gain.cancelScheduledValues(t);
  voice.gain.gain.setValueAtTime(voice.gain.gain.value, t);
  voice.gain.gain.exponentialRampToValueAtTime(0.0001, t + release);
  voice.source.stop(t + release + 0.05);
  updateReadout();
  markKeys();
}

function allNotesOff() {
  for (const id of [...voices.keys()]) noteOff(id, true);
  typing.allNotesOff();
  updateReadout();
  markKeys();
}
window.addEventListener("blur", allNotesOff);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) allNotesOff();
});

// ---------- readout ----------
function updateReadout() {
  const scale = scaleById(typing.state.scaleId);
  els.roMode.textContent = scale ? scale.name : typing.state.scaleId;
  els.roRoot.textContent =
    `${NOTE_NAMES[typing.state.root]} · octave ${typing.state.octave}` +
    ` (z = ${noteName(typing.state.octave * 12 + typing.state.root)})`;
  const active = [...voices.values()].map((v) => noteName(v.note));
  els.roActive.textContent = active.length ? active.join(" ") : "—";
}

// ---------- on-screen keyboard ----------
const WHITE = [0, 2, 4, 5, 7, 9, 11];
function renderKeyboard() {
  els.keyboard.innerHTML = "";
  els.octLabel.textContent =
    `${noteName(screenBase)}–${noteName(screenBase + 23)}`;
  const multi = image?.multis[selectedMulti];
  // split boundaries: first note where a new sample takes over
  const boundaries = new Map();
  if (multi) {
    let prev = null;
    for (let n = 0; n <= 127; n++) {
      const rec = image.sampleForNote(multi, n);
      if (rec && rec.index !== prev) {
        if (prev !== null) boundaries.set(n, rec.index);
        prev = rec.index;
      }
    }
  }
  for (let i = 0; i < 24; i++) {
    const note = screenBase + i;
    const pc = note % 12;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "key " + (WHITE.includes(pc) ? "white" : "black");
    btn.dataset.note = note;
    btn.setAttribute("aria-label", `play ${noteName(note)}`);
    if (pc === 0 || i === 0) {
      const label = document.createElement("span");
      label.className = "note-label";
      label.textContent = noteName(note);
      btn.append(label);
    }
    if (boundaries.has(note)) {
      const mark = document.createElement("span");
      mark.className = "split-mark";
      mark.textContent = `▲${boundaries.get(note)}`;
      mark.title = `sample ${boundaries.get(note)} takes over here`;
      btn.append(mark);
    }
    const id = `screen:${note}`;
    btn.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      btn.setPointerCapture(e.pointerId);
      noteOn(id, note, Number(els.typingVelocity.value));
    });
    for (const ev of ["pointerup", "pointercancel"]) {
      btn.addEventListener(ev, () => noteOff(id));
    }
    els.keyboard.append(btn);
  }
  markKeys();
}

function markKeys() {
  const active = new Set([...voices.values()].map((v) => v.note));
  for (const btn of els.keyboard.children) {
    btn.classList.toggle("active", active.has(Number(btn.dataset.note)));
  }
}
$("oct-down").addEventListener("click", () => {
  screenBase = Math.max(12, screenBase - 12);
  renderKeyboard();
});
$("oct-up").addEventListener("click", () => {
  screenBase = Math.min(96, screenBase + 12);
  renderKeyboard();
});

// ---------- typing keyboard (trackist modes) ----------
for (const scale of SCALES) {
  const opt = document.createElement("option");
  opt.value = scale.id;
  opt.textContent = scale.id === "chromatic"
    ? "regular piano"
    : scale.id === "chromatic-flat"
      ? "chromatic (flat rows)"
      : `scale rows: ${scale.name}`;
  els.mode.append(opt);
}
els.mode.value = "chromatic";
els.mode.addEventListener("change", () => {
  typing.setScale(els.mode.value);
  updateReadout();
});
els.typingVelocity.addEventListener("input", () => {
  els.typingVelocityVal.textContent = els.typingVelocity.value;
});

function typingContextOk(e) {
  const t = e.target;
  return !(t instanceof HTMLInputElement || t instanceof HTMLSelectElement ||
           t instanceof HTMLTextAreaElement || t.isContentEditable);
}
window.addEventListener("keydown", (e) => {
  if (!image || e.metaKey || e.ctrlKey || e.altKey || !typingContextOk(e)) return;
  const action = typing.keyDown(e.code, e.repeat);
  if (!action) return;
  e.preventDefault();
  if (action.type === "noteOn") {
    noteOn(`typing:${action.code}`, action.midi, Number(els.typingVelocity.value));
  } else if (action.type === "octave" || action.type === "transpose") {
    updateReadout();
  }
});
window.addEventListener("keyup", (e) => {
  const action = typing.keyUp(e.code);
  if (action?.type === "noteOff") noteOff(`typing:${action.code}`);
});

// ---------- webmidi ----------
let midiAccess = null;
function refreshMidiDevices() {
  const current = els.midiDevice.value;
  els.midiDevice.innerHTML = "";
  const all = document.createElement("option");
  all.value = "";
  all.textContent = "(all inputs)";
  els.midiDevice.append(all);
  if (midiAccess) {
    for (const input of midiAccess.inputs.values()) {
      const opt = document.createElement("option");
      opt.value = input.id;
      opt.textContent = input.name || input.id;
      els.midiDevice.append(opt);
    }
  }
  els.midiDevice.value = [...els.midiDevice.options].some((o) => o.value === current)
    ? current : "";
  attachMidi();
}
function attachMidi() {
  if (!midiAccess) return;
  for (const input of midiAccess.inputs.values()) {
    input.onmidimessage = (els.midiDevice.value === "" || els.midiDevice.value === input.id)
      ? onMidiMessage
      : null;
  }
}
function onMidiMessage(e) {
  const [status, note, velocity] = e.data;
  const cmd = status & 0xf0;
  const channel = status & 0x0f;
  if (cmd === 0x90 && velocity > 0) {
    noteOn(`midi:${channel}:${note}`, note, velocity);
  } else if (cmd === 0x80 || (cmd === 0x90 && velocity === 0)) {
    noteOff(`midi:${channel}:${note}`);
  } else if (cmd === 0xb0 && (note === 120 || note === 123)) {
    allNotesOff();
  }
}
els.midiDevice.addEventListener("change", attachMidi);
els.midiEnable.addEventListener("click", async () => {
  if (!navigator.requestMIDIAccess) {
    els.midiStatus.textContent = "webmidi not available in this browser — typing and on-screen keys still work.";
    return;
  }
  try {
    midiAccess = await navigator.requestMIDIAccess();
    midiAccess.onstatechange = refreshMidiDevices;
    refreshMidiDevices();
    const count = midiAccess.inputs.size;
    els.midiStatus.textContent = count
      ? `midi on: ${count} input${count === 1 ? "" : "s"} found.`
      : "midi on, but no input devices found — plug one in and it will appear.";
  } catch (err) {
    els.midiStatus.textContent = `midi access denied (${err.name}) — typing and on-screen keys still work.`;
  }
});

renderKeyboard();
updateReadout();

// ---------- slicer: user clips -> slices -> exported .bin ----------
// clips are user-supplied, decoded locally via webaudio, never uploaded.
const clipEls = {
  file: $("clip-file"), drop: $("clip-drop"), status: $("clip-status"),
  mode: $("slice-mode"), count: $("slice-count"), points: $("slice-points"),
  boardName: $("board-name"), zoneWidth: $("zone-width"), baseNote: $("base-note"),
  list: $("slice-list"), exportBin: $("export-bin"), exportLoad: $("export-load"),
  exportStatus: $("export-status"), targetIdentity: $("target-identity"),
  exportShape: $("export-shape"),
};

function currentTarget() {
  return TARGET_IDENTITIES[clipEls.targetIdentity.value] ?? TARGET_IDENTITIES.exp01;
}
function hex16(v) {
  return "0x" + v.toString(16).padStart(4, "0");
}
function updateExportShape() {
  const t = currentTarget();
  const multis = clipSlices.length ? clipSlices.length + 1 : 0;
  const over = multis > t.multiCount;
  clipEls.exportShape.textContent =
    `${t.filename} · word-sum target ${hex16(t.wordSum)} · ` +
    `padded to ${t.multiCount} multis / ${t.sampleCount.toLocaleString()} samples` +
    (over
      ? ` · ⚠ board + individual multis (${multis}) exceeds ${t.key}'s ${t.multiCount} — fewer slices or a larger identity`
      : "");
}
let clipPcm = null; // mono float32 at 44100, files concatenated
let clipFileRanges = []; // per-file ranges in clipPcm
let clipSlices = [];

async function loadClips(files) {
  if (!files.length) return;
  clipEls.status.textContent = `decoding ${files.length} clip(s) locally…`;
  try {
    ensureAudio();
    const decodeCtx = new OfflineAudioContext(1, 44100, 44100);
    const parts = [];
    clipFileRanges = [];
    let pos = 0;
    for (const file of files) {
      const buf = await decodeCtx.decodeAudioData(await file.arrayBuffer());
      // resample/mixdown to mono 44100 via offline render
      const len = Math.ceil(buf.duration * 44100);
      const off = new OfflineAudioContext(1, len, 44100);
      const src = off.createBufferSource();
      src.buffer = buf;
      src.connect(off.destination);
      src.start();
      const rendered = await off.startRendering();
      const mono = rendered.getChannelData(0).slice();
      parts.push(mono);
      clipFileRanges.push({ start: pos, end: pos + mono.length, name: file.name });
      pos += mono.length;
    }
    clipPcm = new Float32Array(pos);
    let at = 0;
    for (const part of parts) { clipPcm.set(part, at); at += part.length; }
    if (files.length > 1) clipEls.mode.value = "files";
    clipEls.status.textContent =
      `${files.length} clip(s), ${(pos / 44100).toFixed(2)} s total at 44.1 kHz mono. ` +
      `decoded locally, nothing uploaded.`;
    reslice();
  } catch (err) {
    clipEls.status.textContent = `could not decode clip: ${err.message}`;
  }
}
clipEls.file.addEventListener("change", () => loadClips([...clipEls.file.files]));
for (const ev of ["dragover", "dragenter"]) {
  clipEls.drop.addEventListener(ev, (e) => { e.preventDefault(); clipEls.drop.classList.add("over"); });
}
for (const ev of ["dragleave", "drop"]) {
  clipEls.drop.addEventListener(ev, (e) => { e.preventDefault(); clipEls.drop.classList.remove("over"); });
}
clipEls.drop.addEventListener("drop", (e) => loadClips([...e.dataTransfer.files]));

function computeSlices() {
  if (!clipPcm) return [];
  switch (clipEls.mode.value) {
    case "files":
      return clipFileRanges.map((r) => ({ start: r.start, end: r.end }));
    case "transient":
      return detectTransientSlices(clipPcm, 44100);
    case "equal":
      return equalSlices(clipPcm.length, Math.max(1, Number(clipEls.count.value) || 8));
    case "manual": {
      const points = clipEls.points.value.split(/[,\s]+/).filter(Boolean)
        .map(Number).filter((n) => Number.isFinite(n) && n > 0)
        .map((sec) => Math.floor(sec * 44100)).sort((a, b) => a - b);
      const starts = [0, ...points.filter((p) => p < clipPcm.length)];
      return starts.map((start, i) => ({
        start, end: i + 1 < starts.length ? starts[i + 1] : clipPcm.length,
      }));
    }
    default:
      return detectSilenceSlices(clipPcm, 44100);
  }
}

function sliceNames() {
  return clipSlices.map((_, i) => {
    const input = clipEls.list.children[i]?.querySelector("input");
    return (input?.value || `SLICE ${i + 1}`).slice(0, 12);
  });
}

function reslice() {
  clipSlices = computeSlices();
  const base = Number(clipEls.baseNote.value) || 36;
  const width = Number(clipEls.zoneWidth.value) || 4;
  clipEls.list.innerHTML = "";
  clipSlices.forEach((sl, i) => {
    const li = document.createElement("li");
    const lo = base + i * width;
    const hi = Math.min(127, lo + width - 1);
    const root = lo + Math.floor(width / 2);
    const label = document.createElement("span");
    label.textContent =
      `${noteName(lo)}–${noteName(hi)} (root ${noteName(root)}) · ` +
      `${(sl.start / 44100).toFixed(2)}–${(sl.end / 44100).toFixed(2)} s `;
    const name = document.createElement("input");
    name.type = "text";
    name.maxLength = 12;
    name.value = clipEls.mode.value === "files" && clipFileRanges[i]
      ? clipFileRanges[i].name.replace(/\.[^.]+$/, "").slice(0, 12)
      : `SLICE ${i + 1}`;
    name.setAttribute("aria-label", `name for slice ${i + 1}`);
    const play = document.createElement("button");
    play.type = "button";
    play.textContent = "▶ preview";
    play.addEventListener("click", () => previewSlice(sl));
    const del = document.createElement("button");
    del.type = "button";
    del.textContent = "✕";
    del.setAttribute("aria-label", `delete slice ${i + 1}`);
    del.addEventListener("click", () => {
      clipSlices.splice(i, 1);
      renderSliceListOnly();
    });
    li.append(label, name, play, del);
    clipEls.list.append(li);
  });
  const ok = clipSlices.length > 0;
  updateExportShape();
  clipEls.exportBin.disabled = !ok;
  clipEls.exportLoad.disabled = !ok;
  if (clipPcm) {
    clipEls.exportStatus.textContent = ok
      ? `${clipSlices.length} slice(s) → keyzones from ${noteName(base)}, ${width} semitones each.`
      : "no slices found — try another mode or threshold-friendly clip.";
  }
}
// re-render after delete without recomputing ranges
function renderSliceListOnly() {
  const keep = clipSlices;
  const mode = clipEls.mode.value;
  clipEls.mode.value = "manual";
  const saved = clipPcm;
  // render via reslice would recompute; instead rebuild list manually
  clipSlices = keep;
  const base = Number(clipEls.baseNote.value) || 36;
  const width = Number(clipEls.zoneWidth.value) || 4;
  const names = sliceNames();
  clipEls.list.innerHTML = "";
  clipSlices.forEach((sl, i) => {
    const li = document.createElement("li");
    const lo = base + i * width;
    const label = document.createElement("span");
    label.textContent = `${noteName(lo)}–${noteName(Math.min(127, lo + width - 1))} · ${(sl.start / 44100).toFixed(2)}–${(sl.end / 44100).toFixed(2)} s `;
    const name = document.createElement("input");
    name.type = "text"; name.maxLength = 12; name.value = names[i] ?? `SLICE ${i + 1}`;
    const play = document.createElement("button");
    play.type = "button"; play.textContent = "▶ preview";
    play.addEventListener("click", () => previewSlice(sl));
    const del = document.createElement("button");
    del.type = "button"; del.textContent = "✕";
    del.addEventListener("click", () => { clipSlices.splice(i, 1); renderSliceListOnly(); });
    li.append(label, name, play, del);
    clipEls.list.append(li);
  });
  clipEls.mode.value = mode;
  clipPcm = saved;
  clipEls.exportBin.disabled = clipSlices.length === 0;
  clipEls.exportLoad.disabled = clipSlices.length === 0;
  updateExportShape();
}

function previewSlice(sl) {
  ensureAudio();
  const len = sl.end - sl.start;
  const buf = audioCtx.createBuffer(1, len, 44100);
  buf.getChannelData(0).set(clipPcm.subarray(sl.start, sl.end));
  const src = audioCtx.createBufferSource();
  src.buffer = buf;
  src.connect(masterGain);
  src.start();
}

function exportImage() {
  const board = (clipEls.boardName.value || "MY BOARD").slice(0, 12);
  const target = currentTarget();
  return slicesToImage(clipPcm, clipSlices, {
    identity: {
      title: (board + "        ").slice(0, 16),
      romId: target.romId,
      date: new Date().toISOString().slice(0, 10),
      shortName: target.shortName,
      idByte: target.idByte,
    },
    target: target.key,
    boardName: board,
    names: sliceNames(),
    baseNote: Number(clipEls.baseNote.value) || 36,
    zoneWidth: Number(clipEls.zoneWidth.value) || 4,
    sampleRate: 44100,
  });
}
clipEls.exportBin.addEventListener("click", () => {
  try {
    const target = currentTarget();
    const bytes = exportImage();
    const blob = new Blob([bytes], { type: "application/octet-stream" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = target.filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    clipEls.exportStatus.textContent =
      `exported ${target.filename}: ${bytes.length.toLocaleString()} bytes, ` +
      `word-sum ${hex16(imageWordSum(bytes))} (target ${hex16(target.wordSum)}), ` +
      `${target.multiCount} multis / ${target.sampleCount.toLocaleString()} samples. ` +
      `built locally from your clips; never loaded on hardware — ` +
      `piano load needs the owner's go + recovery plan.`;
  } catch (err) {
    clipEls.exportStatus.textContent = `export failed: ${err.message}`;
  }
});
clipEls.exportLoad.addEventListener("click", () => {
  try {
    loadBytes(exportImage(), `your exported board (${currentTarget().filename})`);
    document.getElementById("app").scrollIntoView({ behavior: "smooth" });
  } catch (err) {
    clipEls.exportStatus.textContent = `export failed: ${err.message}`;
  }
});
clipEls.targetIdentity.addEventListener("change", updateExportShape);
updateExportShape();
$("reslice").addEventListener("click", reslice);
for (const el of [clipEls.mode, clipEls.zoneWidth, clipEls.baseNote]) {
  el.addEventListener("change", () => clipPcm && reslice());
}
