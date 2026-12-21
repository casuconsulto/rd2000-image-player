import { test } from "node:test";
import assert from "node:assert/strict";
import {
  noteForKey, isScaleMode, isMappedKey, transposeRoot, clampOctave,
  TypingKeyboard,
} from "../core/keyboard.ts";
import { scaleById, customScale, SCALES } from "../core/scales.ts";

// mapping expectations ported from trackist tools/test-keyboard.js
const note = (code: string, over: object = {}) =>
  noteForKey(code, {
    scaleId: "phrygian", scale: scaleById("phrygian"), root: 6, octave: 4, ...over,
  } as never);

test("scale rows: z row degrees from root, zaq1 successive octave roots", () => {
  assert.equal(
    ["KeyZ", "KeyX", "KeyC", "KeyV", "KeyB", "KeyN", "KeyM", "Comma", "Period", "Slash"]
      .map((c) => note(c)).join(","),
    "54,55,57,59,61,62,64,66,67,69",
  );
  assert.equal(note("KeyZ"), 54);
  assert.equal(note("KeyA"), 66);
  assert.equal(note("KeyQ"), 78);
  assert.equal(note("Digit1"), 90);
  assert.equal(note("KeyS"), 67);
  assert.equal(note("Quote"), 83);
  assert.equal(note("BracketRight"), 97);
  assert.equal(note("Equal"), 109);
});

test("scale rows: pentatonic wraps, custom scale drives rows", () => {
  const over = { scaleId: "minor-pentatonic", scale: scaleById("minor-pentatonic"), root: 0 };
  assert.equal(
    ["KeyZ", "KeyX", "KeyC", "KeyV", "KeyB", "KeyN", "KeyM", "Comma", "Period", "Slash"]
      .map((c) => note(c, over)).join(","),
    "48,51,53,55,58,60,63,65,67,70",
  );
  assert.equal(
    note("KeyX", { scaleId: "custom:x", scale: customScale("x", ["1", "5"]), root: 0 }),
    55,
  );
});

test("flat chromatic: straight semitone rows", () => {
  const flat = scaleById("chromatic-flat");
  assert.ok(flat);
  assert.equal(flat.notes.map((n) => n.cents).join(","), "0,100,200,300,400,500,600,700,800,900,1000,1100");
  const over = { scaleId: "chromatic-flat", scale: flat, root: 0 };
  assert.equal(
    ["KeyZ", "KeyX", "KeyC", "KeyV", "KeyB", "KeyN", "KeyM", "Comma"]
      .map((c) => note(c, over)).join(","),
    "48,49,50,51,52,53,54,55",
  );
  assert.equal(note("KeyQ", over), 72);
  assert.equal(note("Digit1", over), 84);
  assert.equal(note("Equal", over), 95);
});

test("regular piano: extended two octaves, shared base", () => {
  const reg = (code: string, over: object = {}) =>
    note(code, { scaleId: "chromatic", scale: scaleById("chromatic"), root: 0, ...over });
  assert.equal(
    ["KeyZ", "KeyX", "KeyC", "KeyV", "KeyB", "KeyN", "KeyM", "Comma", "Period", "Slash"]
      .map((c) => reg(c)).join(","),
    "48,50,52,53,55,57,59,60,62,64",
  );
  assert.equal(
    ["KeyS", "KeyD", "KeyG", "KeyH", "KeyJ", "KeyL", "Semicolon"]
      .map((c) => reg(c)).join(","),
    "49,51,54,56,58,61,63",
  );
  assert.equal(
    ["KeyQ", "KeyW", "KeyE", "KeyR", "KeyT", "KeyY", "KeyU", "KeyI", "KeyO", "KeyP"]
      .map((c) => reg(c)).join(","),
    "60,62,64,65,67,69,71,72,74,76",
  );
  assert.equal(
    ["Digit2", "Digit3", "Digit5", "Digit6", "Digit7", "Digit9", "Digit0"]
      .map((c) => reg(c)).join(","),
    "61,63,66,68,70,73,75",
  );
  assert.equal(reg("KeyZ", { root: 6 }), 54);
  assert.equal(reg("KeyA"), null);
  assert.equal(reg("Digit1"), null);
});

test("range guard, transpose wrap, octave clamp", () => {
  assert.equal(note("Equal", { octave: 8 }), null);
  assert.equal(note("KeyZ", { octave: 0, root: 0 }), 0);
  assert.deepEqual(transposeRoot(11, 4, 1), { root: 0, octave: 5 });
  assert.deepEqual(transposeRoot(0, 4, -1), { root: 11, octave: 3 });
  assert.deepEqual(transposeRoot(11, 8, 1), { root: 0, octave: 8 });
  assert.equal(clampOctave(-1), 0);
  assert.equal(clampOctave(9), 8);
  assert.ok(isScaleMode("phrygian") && !isScaleMode("chromatic"));
  assert.ok(isMappedKey("KeyL", "chromatic") && isMappedKey("KeyL", "phrygian"));
  assert.equal(SCALES.length, 50);
});

test("reliable triggering: held note survives mode/octave switch", () => {
  const kb = new TypingKeyboard("chromatic", 0, 4);
  assert.deepEqual(kb.keyDown("KeyZ"), { type: "noteOn", code: "KeyZ", midi: 48 });
  assert.deepEqual(kb.keyDown("KeyZ", true), { type: "ignore" }); // repeat
  kb.setScale("phrygian");
  assert.deepEqual(kb.keyDown("Numpad8"), { type: "octave", delta: 1 });
  assert.deepEqual(kb.keyDown("Numpad6"), { type: "transpose", delta: 1 });
  // keyup releases the note that sounded, not the remapped one
  assert.deepEqual(kb.keyUp("KeyZ"), { type: "noteOff", code: "KeyZ", midi: 48 });
  assert.equal(kb.keyUp("KeyZ"), null);
  // polyphony + allNotesOff
  kb.keyDown("KeyZ"); kb.keyDown("KeyX"); kb.keyDown("KeyC");
  assert.equal(kb.heldNotes.length, 3);
  assert.equal(kb.allNotesOff().length, 3);
  assert.equal(kb.heldNotes.length, 0);
  // unmapped falls through
  assert.equal(kb.keyDown("F1"), null);
});
