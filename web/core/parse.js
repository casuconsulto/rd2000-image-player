// generated from core/parse.ts by tools/build-web.mjs — do not edit
// parser for the descrambled (logical) srx rom view.
// plain data out, typed errors on malformed input. no dom, no node.

export class ImageParseError extends Error {}

                           
                                                                             
                
                                                                    
                
                                       
               
                                              
                    
                                                                          
                 
 

                                 
               
                  
                 
                 
 

                                     

                               
                
                          
                                                                    
                               
                        
                        
                           
                                                              
                                              
                                                   
                        
                                               
 

                                
                
                      
 

                              
                
               
                        
 

                                 
                
                     
                    
 

                              
                     
                              
                          
                        
                                    
 

export const IMAGE_SIZE = 33554432;
export const TYPE_SAMPLE_TABLE = 0x00010004;
export const TYPE_MULTI_TABLE = 0x00020003;
export const TYPE_PATCH_TABLE = 0x00040006;

function ascii(bytes            , start        , length        )         {
  let s = "";
  for (let i = 0; i < length; i++) {
    const b = bytes[start + i];
    s += b >= 32 && b < 127 ? String.fromCharCode(b) : " ";
  }
  return s;
}

function u16be(b            , o        )         {
  return (b[o] << 8) | b[o + 1];
}

function u32be(b            , o        )         {
  return ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0;
}

function tuneCents(raw        )         {
  // 1024 = center, 1024 units = 100 cents
  return ((raw - 1024) * 100) / 1024;
}

/**
 * parse identity + directory + tables from the logical (descrambled)
 * image. `rawTitle` comes from the scrambled header bytes 16..32.
 */
export function parseLogical(logical            , rawTitle        )              {
  if (logical.length < 256) {
    throw new ImageParseError(`image too small: ${logical.length} bytes`);
  }
  const identity           = {
    title: rawTitle,
    romId: ascii(logical, 32, 16).trimEnd(),
    date: ascii(logical, 48, 10),
    shortName: ascii(logical, 58, 5).trimEnd(),
    idByte: logical[65],
  };
  const dirCount = logical[67];
  if (dirCount === 0 || dirCount > 16) {
    throw new ImageParseError(`implausible directory count ${dirCount}`);
  }
  const directory                   = [];
  for (let i = 0; i < dirCount; i++) {
    const o = 128 + 16 * i;
    const type = u32be(logical, o);
    directory.push({
      type,
      typeHex: type.toString(16).padStart(8, "0"),
      offset: u32be(logical, o + 4),
      length: u32be(logical, o + 8),
    });
  }

  const find = (type        )                             =>
    directory.find((e) => e.type === type);
  const sampleEntry = find(TYPE_SAMPLE_TABLE);
  const multiEntry = find(TYPE_MULTI_TABLE);
  if (!sampleEntry) throw new ImageParseError("no sample table in directory");
  if (!multiEntry) throw new ImageParseError("no multisample table in directory");
  for (const e of directory) {
    if (e.offset + e.length > logical.length) {
      throw new ImageParseError(
        `directory entry ${e.typeHex} runs past end of image`,
      );
    }
  }

  // sample table: u16 count, 12-byte header, 24-byte records
  const sOff = sampleEntry.offset;
  const sampleCount = u16be(logical, sOff);
  if (12 + sampleCount * 24 > sampleEntry.length) {
    throw new ImageParseError("sample table shorter than its count claims");
  }
  const samples                 = [];
  for (let i = 0; i < sampleCount; i++) {
    const o = sOff + 12 + 24 * i;
    const start = u32be(logical, o + 12);
    const loopStart = u32be(logical, o + 16);
    const end = u32be(logical, o + 20);
    samples.push({
      index: i,
      volume: logical[o],
      loopType: logical[o + 1],
      rootKey: logical[o + 2],
      fineTuneCents: tuneCents(u16be(logical, o + 6)),
      loopTuneCents: tuneCents(u16be(logical, o + 8)),
      sampleRate: u16be(logical, o + 10) * 100,
      start,
      loopStart,
      end,
      lengthSamples: end - start + 1,
      loopStartSample: loopStart - start,
    });
  }

  // multisample table: u16 count, 12-byte header, 8-byte index
  // (offset, length), records = 12-char name + 4 zero + 4-byte keys
  const mOff = multiEntry.offset;
  const multiCount = u16be(logical, mOff);
  if (12 + multiCount * 8 > multiEntry.length) {
    throw new ImageParseError("multisample table shorter than its count claims");
  }
  const multis                = [];
  for (let i = 0; i < multiCount; i++) {
    const recOff = mOff + u32be(logical, mOff + 12 + 8 * i);
    const recLen = u32be(logical, mOff + 16 + 8 * i);
    if (recOff + recLen > mOff + multiEntry.length || recLen < 16) {
      throw new ImageParseError(`multisample ${i} record out of bounds`);
    }
    const keys                  = [];
    for (let k = 16; k + 4 <= recLen; k += 4) {
      const hiKey = logical[recOff + k];
      const sampleIndex = u16be(logical, recOff + k + 2);
      if (hiKey === 0x7f && sampleIndex === 0xffff) continue; // terminator padding
      keys.push({ hiKey, sampleIndex });
    }
    multis.push({ index: i, name: ascii(logical, recOff, 12).trim(), keys });
  }

  // legacy patch table (exp06 only): reported, never interpreted here.
  // tone definitions for the rd-2000 live in firmware, not the image.
  let patchTable                        = null;
  const patchEntry = find(TYPE_PATCH_TABLE);
  if (patchEntry && patchEntry.length >= 14) {
    const o = patchEntry.offset;
    patchTable = {
      count: u16be(logical, o),
      recordSize: u16be(logical, o + 10),
      bankBytes:
        logical[o + 12].toString(16).padStart(2, "0") +
        " " +
        logical[o + 13].toString(16).padStart(2, "0"),
    };
  }

  return { identity, directory, samples, multis, patchTable };
}

/** title from the raw (scrambled) header, bytes 16..32 */
export function rawTitle(raw            )         {
  return ascii(raw, 16, 16);
}

/** check the raw header magic: "Roland SRX  " + 4f b0 58 a7 */
export function hasSrxMagic(raw            )          {
  if (raw.length < 32) return false;
  const magic = "Roland SRX  ";
  for (let i = 0; i < magic.length; i++) {
    if (raw[i] !== magic.charCodeAt(i)) return false;
  }
  return raw[12] === 0x4f && raw[13] === 0xb0 && raw[14] === 0x58 && raw[15] === 0xa7;
}
