// generated from core/scales.ts by tools/build-web.mjs — do not edit
// scale library, ported faithfully from trackist
// (trackist-themes-build/renoise-tracker/js/scales.js, oz dec 2026):
// same ids, names, groups, degree definitions. a scale is notes of
// { degree, cents } — label plus offset from root in cents.
// 'chromatic' is the no-scale selection (regular piano geometry);
// 'chromatic-flat' is flat chromatic as straight degree rows.
// divergence from trackist: typescript types only; data identical.

                                                            
                                                                                      

const DEGREE_SEMITONES                         = {
  '1': 0, 'b2': 1, '2': 2, '#2': 3, 'b3': 3, '3': 4, 'b4': 4,
  '4': 5, '#4': 6, 'b5': 6, '5': 7, '#5': 8, 'b6': 8, '6': 9,
  '#6': 10, 'b7': 10, '7': 11,
};

export const CUSTOM_DEGREES              = [
  '1', 'b2', '2', 'b3', '3', '4', 'b5', '5', 'b6', '6', 'b7', '7',
].map((degree) => ({ degree, cents: DEGREE_SEMITONES[degree] * 100 }));

function defineScale(id        , name        , group        , degrees        )        {
  return {
    id, name, group,
    notes: degrees.split(' ').map((degree) => {
      if (!(degree in DEGREE_SEMITONES)) {
        throw new Error(`scale ${id}: unknown degree "${degree}"`);
      }
      return { degree, cents: DEGREE_SEMITONES[degree] * 100 };
    }),
  };
}

const MODES = 'Modes of major';
const MINOR = 'Minor variants and modes';
const HARMONIC = 'Harmonic major / double harmonic';
const PENTA = 'Pentatonic / blues / Japanese / folk';
const SYMMETRIC = 'Symmetric / jazz';

export const CHROMATIC        = defineScale(
  'chromatic', 'regular piano', 'chromatic',
  '1 b2 2 b3 3 4 b5 5 b6 6 b7 7');

export const CHROMATIC_FLAT        = defineScale(
  'chromatic-flat', 'chromatic (flat)', 'chromatic',
  '1 b2 2 b3 3 4 b5 5 b6 6 b7 7');

export const SCALES          = [
  CHROMATIC,
  CHROMATIC_FLAT,
  defineScale('ionian', 'Ionian / major', MODES, '1 2 3 4 5 6 7'),
  defineScale('dorian', 'Dorian', MODES, '1 2 b3 4 5 6 b7'),
  defineScale('phrygian', 'Phrygian', MODES, '1 b2 b3 4 5 b6 b7'),
  defineScale('lydian', 'Lydian', MODES, '1 2 3 #4 5 6 7'),
  defineScale('mixolydian', 'Mixolydian', MODES, '1 2 3 4 5 6 b7'),
  defineScale('aeolian', 'Aeolian / natural minor', MODES, '1 2 b3 4 5 b6 b7'),
  defineScale('locrian', 'Locrian', MODES, '1 b2 b3 4 b5 b6 b7'),
  defineScale('harmonic-minor', 'Harmonic minor', MINOR, '1 2 b3 4 5 b6 7'),
  defineScale('melodic-minor', 'Melodic minor', MINOR, '1 2 b3 4 5 6 7'),
  defineScale('dorian-b2', 'Dorian b2', MINOR, '1 b2 b3 4 5 6 b7'),
  defineScale('lydian-augmented', 'Lydian augmented', MINOR, '1 2 3 #4 #5 6 7'),
  defineScale('lydian-dominant', 'Lydian dominant', MINOR, '1 2 3 #4 5 6 b7'),
  defineScale('mixolydian-b6', 'Mixolydian b6 / Hindu', MINOR, '1 2 3 4 5 b6 b7'),
  defineScale('locrian-natural-2', 'Locrian natural 2 / half-diminished', MINOR, '1 2 b3 4 b5 b6 b7'),
  defineScale('altered', 'Altered / super Locrian', MINOR, '1 b2 b3 b4 b5 b6 b7'),
  defineScale('locrian-natural-6', 'Locrian natural 6', MINOR, '1 b2 b3 4 b5 6 b7'),
  defineScale('ionian-augmented', 'Ionian augmented', MINOR, '1 2 3 4 #5 6 7'),
  defineScale('ukrainian-dorian', 'Ukrainian Dorian / Romanian minor', MINOR, '1 2 b3 #4 5 6 b7'),
  defineScale('phrygian-dominant', 'Phrygian dominant / Spanish / Hijaz', MINOR, '1 b2 3 4 5 b6 b7'),
  defineScale('lydian-sharp-2', 'Lydian #2', MINOR, '1 #2 3 #4 5 6 7'),
  defineScale('harmonic-major', 'Harmonic major', HARMONIC, '1 2 3 4 5 b6 7'),
  defineScale('double-harmonic', 'Double harmonic / Byzantine', HARMONIC, '1 b2 3 4 5 b6 7'),
  defineScale('hungarian-minor', 'Hungarian minor', HARMONIC, '1 2 b3 #4 5 b6 7'),
  defineScale('hungarian-major', 'Hungarian major', HARMONIC, '1 #2 3 #4 5 6 b7'),
  defineScale('neapolitan-major', 'Neapolitan major', HARMONIC, '1 b2 b3 4 5 6 7'),
  defineScale('neapolitan-minor', 'Neapolitan minor', HARMONIC, '1 b2 b3 4 5 b6 7'),
  defineScale('persian', 'Persian', HARMONIC, '1 b2 3 4 b5 b6 7'),
  defineScale('arabian', 'Arabian', HARMONIC, '1 2 3 4 b5 6 b7'),
  defineScale('enigmatic', 'Enigmatic', HARMONIC, '1 b2 3 #4 #5 #6 7'),
  defineScale('prometheus', 'Prometheus', HARMONIC, '1 2 3 #4 6 b7'),
  defineScale('major-pentatonic', 'Major pentatonic', PENTA, '1 2 3 5 6'),
  defineScale('minor-pentatonic', 'Minor pentatonic', PENTA, '1 b3 4 5 b7'),
  defineScale('minor-blues', 'Minor blues', PENTA, '1 b3 4 b5 5 b7'),
  defineScale('major-blues', 'Major blues', PENTA, '1 2 b3 3 5 6'),
  defineScale('egyptian', 'Egyptian', PENTA, '1 2 4 5 b7'),
  defineScale('hirajoshi', 'Hirajoshi', PENTA, '1 2 b3 5 b6'),
  defineScale('in', 'In / Miyako-bushi', PENTA, '1 b2 4 5 b6'),
  defineScale('yo', 'Yo', PENTA, '1 2 4 5 6'),
  defineScale('iwato', 'Iwato', PENTA, '1 b2 4 b5 b7'),
  defineScale('kumoi', 'Kumoi', PENTA, '1 2 b3 5 6'),
  defineScale('whole-tone', 'Whole tone', SYMMETRIC, '1 2 3 #4 #5 b7'),
  defineScale('diminished-half-whole', 'Diminished half-whole', SYMMETRIC, '1 b2 b3 3 #4 5 6 b7'),
  defineScale('diminished-whole-half', 'Diminished whole-half', SYMMETRIC, '1 2 b3 4 b5 b6 6 7'),
  defineScale('augmented', 'Augmented', SYMMETRIC, '1 b3 3 5 #5 7'),
  defineScale('bebop-dominant', 'Bebop dominant', SYMMETRIC, '1 2 3 4 5 6 b7 7'),
  defineScale('bebop-major', 'Bebop major', SYMMETRIC, '1 2 3 4 5 #5 6 7'),
  defineScale('bebop-minor', 'Bebop minor', SYMMETRIC, '1 2 b3 3 4 5 6 b7'),
  defineScale('tritone', 'Tritone', SYMMETRIC, '1 b2 3 b5 5 b7'),
];

export function scaleById(id        )               {
  return SCALES.find((s) => s.id === id) ?? null;
}

export function customScale(name        , degreeLabels          )        {
  const wanted = new Set(degreeLabels || []);
  wanted.add('1');
  const notes = CUSTOM_DEGREES
    .filter((n) => wanted.has(n.degree))
    .map((n) => ({ degree: n.degree, cents: n.cents }));
  return { id: `custom:${name}`, name, group: 'Custom', notes };
}
