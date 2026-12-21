// generated from core/keyboard.ts by tools/build-web.mjs — do not edit
// typing -> audio keyboard mapping, ported faithfully from trackist
// (trackist-themes-build/renoise-tracker/js/keyboard.js, oz dec 13
// 2026). pure: key code + mode state -> midi note. this module is
// the shared definition the web player consumes now and the future
// casu-deck typing-keyboard submodule will consume later — one
// implementation, no silent fork.
//
// two geometries, chosen by scale selection:
//  - scale playing mode (any named/custom scale, incl. flat
//    chromatic): straight degree rows, zaq1 = root of successive
//    octaves; each key right is the next degree, wrapping octaves.
//  - regular piano (scale id 'chromatic'): piano geometry with
//    accidentals, z-/ lower octave, q-p upper.
// both share base/root + octave state: z sounds root at the current
// octave. kp4/kp6 transpose root, kp2/kp8 shift octave. keys are
// e.code physical positions. notes outside midi 0..119 never sound.
//
// divergences from trackist, deliberate:
//  - classifyKey (tracker lanes, hex typing, loop, note-OFF writes)
//    is not ported; it is tracker context, not mapping. adapters
//    decide context (e.g. ignore keys while typing in a search box).
//  - TypingKeyboard state machine added for reliable triggering:
//    the note a key sounded is captured at keydown, so keyup always
//    releases that exact note even if mode/octave/root changed
//    mid-hold. trackist auditions one-shot; a player must not stick.

import { scaleById } from "./scales.js";
                                         

export const MIDI_MIN = 0;
export const MIDI_MAX = 119;
export const OCTAVE_MIN = 0;
export const OCTAVE_MAX = 8;

export const SCALE_ROWS             = [
  ["KeyZ", "KeyX", "KeyC", "KeyV", "KeyB", "KeyN", "KeyM", "Comma", "Period", "Slash"],
  ["KeyA", "KeyS", "KeyD", "KeyF", "KeyG", "KeyH", "KeyJ", "KeyK", "KeyL", "Semicolon", "Quote"],
  ["KeyQ", "KeyW", "KeyE", "KeyR", "KeyT", "KeyY", "KeyU", "KeyI", "KeyO", "KeyP", "BracketLeft", "BracketRight"],
  ["Digit1", "Digit2", "Digit3", "Digit4", "Digit5", "Digit6", "Digit7", "Digit8", "Digit9", "Digit0", "Minus", "Equal"],
];

export const REGULAR_MAP                         = {
  KeyZ: 0, KeyS: 1, KeyX: 2, KeyD: 3, KeyC: 4, KeyV: 5, KeyG: 6,
  KeyB: 7, KeyH: 8, KeyN: 9, KeyJ: 10, KeyM: 11, Comma: 12,
  KeyL: 13, Period: 14, Semicolon: 15, Slash: 16,
  KeyQ: 12, Digit2: 13, KeyW: 14, Digit3: 15, KeyE: 16, KeyR: 17,
  Digit5: 18, KeyT: 19, Digit6: 20, KeyY: 21, Digit7: 22, KeyU: 23,
  KeyI: 24, Digit9: 25, KeyO: 26, Digit0: 27, KeyP: 28,
};

const SCALE_KEY_POS = new Map                                                       ();
SCALE_ROWS.forEach((row, octaveOffset) => {
  row.forEach((code, degreeIndex) => {
    SCALE_KEY_POS.set(code, { octaveOffset, degreeIndex });
  });
});

                                
                  
                      
                                 
                 
 

export function isScaleMode(scaleId        )          {
  return scaleId !== "chromatic";
}

export function clampOctave(octave        )         {
  return Math.max(OCTAVE_MIN, Math.min(OCTAVE_MAX, octave));
}

export function transposeRoot(
  root        ,
  octave        ,
  delta        ,
)                                   {
  let nextRoot = root + delta;
  let nextOctave = octave;
  while (nextRoot > 11) { nextRoot -= 12; nextOctave += 1; }
  while (nextRoot < 0) { nextRoot += 12; nextOctave -= 1; }
  return { root: nextRoot, octave: clampOctave(nextOctave) };
}

function inRange(midi        )                {
  return midi >= MIDI_MIN && midi <= MIDI_MAX ? midi : null;
}

export function noteForKey(code        , state               )                {
  const base = state.octave * 12 + state.root;
  if (!isScaleMode(state.scaleId)) {
    const semi = REGULAR_MAP[code];
    return semi === undefined ? null : inRange(base + semi);
  }
  const pos = SCALE_KEY_POS.get(code);
  const notes = state.scale?.notes;
  if (!pos || !notes || notes.length === 0) return null;
  const len = notes.length;
  const cents = notes[pos.degreeIndex % len].cents;
  return inRange(
    base +
      pos.octaveOffset * 12 +
      Math.floor(pos.degreeIndex / len) * 12 +
      Math.round(cents / 100),
  );
}

export function isMappedKey(code        , scaleId        )          {
  return isScaleMode(scaleId)
    ? SCALE_KEY_POS.has(code)
    : REGULAR_MAP[code] !== undefined;
}

                          
                                     
                                         

const KEYPAD                               = {
  Numpad2: { type: "octave", delta: -1 },
  Numpad8: { type: "octave", delta: 1 },
  Numpad4: { type: "transpose", delta: -1 },
  Numpad6: { type: "transpose", delta: 1 },
};

export function keypadAction(code        )                      {
  return KEYPAD[code] ?? null;
}

                          
                                                  
                                                   
                                     
                                        
                      
         

/**
 * stateful reliable-triggering wrapper. held notes are remembered
 * per physical code; mode/octave/root changes never orphan a held
 * note, and keyup releases exactly what keydown sounded.
 */
export class TypingKeyboard {
  state               ;
          held = new Map                ();

  constructor(scaleId = "chromatic", root = 0, octave = 4) {
    this.state = { scaleId, scale: scaleById(scaleId), root, octave };
  }

  setScale(scaleId        , scale               )       {
    this.state.scaleId = scaleId;
    this.state.scale = scale ?? scaleById(scaleId);
  }

  get heldNotes()           {
    return [...this.held.values()];
  }

  keyDown(code        , repeat = false)               {
    const pad = keypadAction(code);
    if (pad) {
      if (repeat) return { type: "ignore" };
      if (pad.type === "octave") {
        this.state.octave = clampOctave(this.state.octave + pad.delta);
      } else {
        const next = transposeRoot(this.state.root, this.state.octave, pad.delta);
        this.state.root = next.root;
        this.state.octave = next.octave;
      }
      return pad;
    }
    if (!isMappedKey(code, this.state.scaleId)) return null;
    if (repeat || this.held.has(code)) return { type: "ignore" };
    const midi = noteForKey(code, this.state);
    if (midi === null) return { type: "ignore" };
    this.held.set(code, midi);
    return { type: "noteOn", code, midi };
  }

  keyUp(code        )               {
    const midi = this.held.get(code);
    if (midi === undefined) return null;
    this.held.delete(code);
    return { type: "noteOff", code, midi };
  }

  /** release everything (window blur, panic) */
  allNotesOff()                                   {
    const released = [...this.held].map(([code, midi]) => ({ code, midi }));
    this.held.clear();
    return released;
  }
}

export const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
export function noteName(midi        )         {
  return NOTE_NAMES[((midi % 12) + 12) % 12] + (Math.floor(midi / 12) - 1);
}
