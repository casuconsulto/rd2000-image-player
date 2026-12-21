// generated from core/descramble.ts by tools/build-web.mjs — do not edit
// srx rom scrambling: address-line and data-bit permutation.
// format facts documented by hackyourlife srscramble / PythonBlue SRX;
// this is our own implementation. roundtrip is byte-identical on all
// six rd-exp specimens (verified in tests when specimens are present).

// data byte: logical bit i is stored at scrambled bit DATA_OUT[i]
const DATA_OUT           = [2, 0, 4, 5, 7, 6, 3, 1];

function buildDataLuts()                                       {
  const fwd = new Uint8Array(256);
  const inv = new Uint8Array(256);
  for (let b = 0; b < 256; b++) {
    let s = 0;
    for (let i = 0; i < 8; i++) {
      if (b & (1 << i)) s |= 1 << DATA_OUT[i];
    }
    fwd[b] = s;
    inv[s] = b;
  }
  return { fwd, inv };
}

const DATA = buildDataLuts();

// address permutation touches only bits below 2^19, so it repeats
// every 512 KiB. precompute one block of logical->file offsets.
const BLOCK_BITS = 19;
const BLOCK_SIZE = 1 << BLOCK_BITS;
const BLOCK_MASK = BLOCK_SIZE - 1;
// bits passed through unchanged within the block
const PASSTHROUGH = 0x4400d; // bits 0, 2, 3, 14, 18 pass through unchanged

function scrambleAddrLow(a        )         {
  return (
    ((a & 2) << 3) +
    ((a & 16) >> 3) +
    ((a & 32) << 8) +
    ((a & 64) << 1) +
    ((a & 128) << 5) +
    ((a & 256) >> 3) +
    ((a & 512) << 1) +
    ((a & 1024) << 6) +
    ((a & 2048) >> 2) +
    ((a & 4096) >> 6) +
    ((a & 8192) >> 5) +
    ((a & 32768) << 2) +
    ((a & 65536) >> 5) +
    ((a & 131072) >> 2) +
    (a & PASSTHROUGH)
  );
}

let addrBlock                     = null;
function getAddrBlock()              {
  if (!addrBlock) {
    addrBlock = new Uint32Array(BLOCK_SIZE);
    for (let i = 0; i < BLOCK_SIZE; i++) addrBlock[i] = scrambleAddrLow(i);
  }
  return addrBlock;
}

/** scrambled file bytes -> logical rom bytes */
export function descramble(raw            )             {
  const out = new Uint8Array(raw.length);
  const addr = getAddrBlock();
  const inv = DATA.inv;
  for (let base = 0; base < raw.length; base += BLOCK_SIZE) {
    const n = Math.min(BLOCK_SIZE, raw.length - base);
    for (let i = 0; i < n; i++) {
      out[base + i] = inv[raw[base + addr[i]]];
    }
  }
  return out;
}

/** logical rom bytes -> scrambled file bytes (exact inverse) */
export function scramble(logical            )             {
  const out = new Uint8Array(logical.length);
  const addr = getAddrBlock();
  const fwd = DATA.fwd;
  for (let base = 0; base < logical.length; base += BLOCK_SIZE) {
    const n = Math.min(BLOCK_SIZE, logical.length - base);
    for (let i = 0; i < n; i++) {
      out[base + addr[i]] = fwd[logical[base + i]];
    }
  }
  return out;
}
