// generated from core/dpcm.ts by tools/build-web.mjs — do not edit
// fce-dpcm decoder, our own implementation from format facts:
// - audio lives in 1 MiB banks; delta bytes start at bank+32768,
//   exponent coefficient nibbles at bank+1024.
// - a frame is 16 samples; each sample is one signed delta byte.
// - the frame's exponent is a nibble in the coefficient region:
//   frame f (counted from the bank's delta region) uses byte f/2,
//   low nibble for even f, high nibble for odd f.
// - decoded value is a running accumulator: value += delta << exp.
// amplitude lands at roughly 16-bit scale; we return float32 in
// [-1, 1] by dividing by 32768 and clamping.

                                               

export const BANK_SIZE = 1048576;
export const COEF_OFFSET = 1024;
export const DELTA_OFFSET = 32768;
export const FRAME_SAMPLES = 16;

export function decodeSample(logical            , rec              )               {
  const n = Math.max(0, rec.lengthSamples);
  const out = new Float32Array(n);
  const bankBase = rec.start & ~(BANK_SIZE - 1);
  const coefBase = bankBase + COEF_OFFSET;
  let value = 0;
  let currentFrame = -1;
  let exp = 0;
  for (let i = 0; i < n; i++) {
    const addr = rec.start + i;
    const frame = ((addr - bankBase - DELTA_OFFSET) / FRAME_SAMPLES) | 0;
    if (frame !== currentFrame) {
      currentFrame = frame;
      const coef = logical[coefBase + (frame >> 1)];
      exp = frame & 1 ? coef >> 4 : coef & 15;
    }
    let delta = logical[addr];
    if (delta >= 128) delta -= 256;
    value += delta << exp;
    const f = value / 32768;
    out[i] = f > 1 ? 1 : f < -1 ? -1 : f;
  }
  return out;
}

                                
               
              
             
                                                                     
                   
 

export function waveformStats(pcm              , loopStartSample        )                {
  let peak = 0;
  let sum = 0;
  let sumSq = 0;
  for (let i = 0; i < pcm.length; i++) {
    const v = pcm[i];
    const a = Math.abs(v);
    if (a > peak) peak = a;
    sum += v;
    sumSq += v * v;
  }
  const n = Math.max(1, pcm.length);
  const loopJump =
    loopStartSample > 0 && loopStartSample < pcm.length
      ? Math.abs(pcm[loopStartSample] - pcm[pcm.length - 1])
      : 0;
  return { peak, rms: Math.sqrt(sumSq / n), dc: sum / n, loopJump };
}
