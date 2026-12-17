// Fastest bulk IBAN checksum validator.
//
// One pass over the raw input bytes: no string decode, no split, no regex,
// no BigInt. A 256-entry table maps each byte to its IBAN numeric value
// (digit 0-9, letter of either case 10-35) or 255 for "not ASCII alnum".
// BBAN characters fold into a decimal chunk that is flushed into the mod-97
// residue before it can stop being exact in a double; the country letters
// and check digits fold last, as the rearrangement requires. A line whose
// answer is decided early is skipped with the native memchr (indexOf).
// Answers are written as raw bytes into one preallocated buffer.

import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

const VAL = new Uint8Array(256).fill(255);
for (let b = 48; b <= 57; b++) VAL[b] = b - 48; // 0-9
for (let b = 65; b <= 90; b++) VAL[b] = b - 55; // A-Z -> 10-35
for (let b = 97; b <= 122; b++) VAL[b] = b - 87; // a-z -> 10-35

// 10^d mod 97 for d = 0..15, so a flush never multiplies the residue by a
// large power: rem = (rem * POW10MOD[digits] + chunk % 97) % 97. That lets
// the chunk grow to 15 decimal digits (still exact in a double) between
// flushes instead of 13.
const POW10MOD = [1, 10, 3, 30, 9, 90, 27, 76, 81, 34, 49, 5, 50, 15, 53, 45];

const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

let inName = '';
for (const name of readdirSync(inDir)) {
  if (name.endsWith('.in')) { inName = name; break; }
}
const buf = readFileSync(inDir + '/' + inName);
const n = buf.length;

// One answer line is at most 11 bytes ("XX INVALID\n"); size from the input
// and grow by doubling only if many near-empty lines demand it.
let cap = n + 1024;
let out = Buffer.allocUnsafe(cap);
let o = 0;

let i = 0;
while (i < n) {
  if (o + 11 > cap) {
    const grown = Buffer.allocUnsafe(cap * 2);
    out.copy(grown, 0, 0, o);
    out = grown;
    cap *= 2;
  }

  // Header fast path: the common layout starts with four contiguous bytes
  // (two letters, two check digits). Anything else takes the general path
  // below, which skips spaces between header characters.
  let cc1, cc1v, cc2, cc2v, d3, d4;
  let fast = false;
  if (i + 3 < n) {
    const a = VAL[buf[i]];
    const c = VAL[buf[i + 1]];
    const d = VAL[buf[i + 2]];
    const e = VAL[buf[i + 3]];
    if (a >= 10 && a <= 35 && c >= 10 && c <= 35 && d <= 9 && e <= 9) {
      cc1v = a; cc1 = a + 55;
      cc2v = c; cc2 = c + 55;
      d3 = d; d4 = e;
      i += 4;
      fast = true;
    }
  }
  if (!fast) {
  let b;
  do { b = i < n ? buf[i++] : 10; } while (b === 32);
  let v = VAL[b];
  if (v < 10 || v > 35) { // not an ASCII letter (or empty line)
    if (b !== 10) { const e = buf.indexOf(10, i); i = e < 0 ? n : e + 1; }
    out[o++] = 88; out[o++] = 88; // XX
    out[o++] = 32; out[o++] = 73; out[o++] = 78; out[o++] = 86;
    out[o++] = 65; out[o++] = 76; out[o++] = 73; out[o++] = 68;
    out[o++] = 10;
    continue;
  }
  cc1 = v + 55; // uppercase byte
  cc1v = v;
  do { b = i < n ? buf[i++] : 10; } while (b === 32);
  v = VAL[b];
  if (v < 10 || v > 35) {
    if (b !== 10) { const e = buf.indexOf(10, i); i = e < 0 ? n : e + 1; }
    out[o++] = 88; out[o++] = 88;
    out[o++] = 32; out[o++] = 73; out[o++] = 78; out[o++] = 86;
    out[o++] = 65; out[o++] = 76; out[o++] = 73; out[o++] = 68;
    out[o++] = 10;
    continue;
  }
  cc2 = v + 55;
  cc2v = v;

  // Two check digits.
  do { b = i < n ? buf[i++] : 10; } while (b === 32);
  d3 = VAL[b];
  if (d3 > 9) {
    if (b !== 10) { const e = buf.indexOf(10, i); i = e < 0 ? n : e + 1; }
    out[o++] = cc1; out[o++] = cc2;
    out[o++] = 32; out[o++] = 73; out[o++] = 78; out[o++] = 86;
    out[o++] = 65; out[o++] = 76; out[o++] = 73; out[o++] = 68;
    out[o++] = 10;
    continue;
  }
  do { b = i < n ? buf[i++] : 10; } while (b === 32);
  d4 = VAL[b];
  if (d4 > 9) {
    if (b !== 10) { const e = buf.indexOf(10, i); i = e < 0 ? n : e + 1; }
    out[o++] = cc1; out[o++] = cc2;
    out[o++] = 32; out[o++] = 73; out[o++] = 78; out[o++] = 86;
    out[o++] = 65; out[o++] = 76; out[o++] = 73; out[o++] = 68;
    out[o++] = 10;
    continue;
  }

  } // end general header path

  // Body: fold BBAN characters into a decimal chunk, flushing to the
  // mod-97 residue before the chunk could stop being exact in a double.
  let b, v;
  let count = 4; // stripped length so far
  let rem = 0;
  let chunk = 0;
  let digits = 0;
  let decided = false;
  while (i < n) {
    b = buf[i++];
    v = VAL[b];
    if (v === 255) {
      if (b === 32) continue;
      if (b === 10) break;
      const e = buf.indexOf(10, i);
      i = e < 0 ? n : e + 1;
      decided = true;
      break;
    }
    if (++count > 34) {
      const e = buf.indexOf(10, i);
      i = e < 0 ? n : e + 1;
      decided = true;
      break;
    }
    if (v > 9) {
      chunk = chunk * 100 + v;
      digits += 2;
    } else {
      chunk = chunk * 10 + v;
      digits += 1;
    }
    if (digits >= 14) {
      rem = (rem * POW10MOD[digits] + chunk % 97) % 97;
      chunk = 0;
      digits = 0;
    }
  }

  let valid = false;
  if (!decided && count >= 15) {
    if (digits > 0) rem = (rem * POW10MOD[digits] + chunk % 97) % 97;
    // Country letters (two decimal digits each) then the check digits.
    rem = (rem * 1000000 + (cc1v * 100 + cc2v) * 100 + d3 * 10 + d4) % 97;
    valid = rem === 1;
  }

  out[o++] = cc1; out[o++] = cc2; out[o++] = 32;
  if (valid) {
    out[o++] = 86; out[o++] = 65; out[o++] = 76;
    out[o++] = 73; out[o++] = 68; out[o++] = 10;
  } else {
    out[o++] = 73; out[o++] = 78; out[o++] = 86;
    out[o++] = 65; out[o++] = 76; out[o++] = 73; out[o++] = 68;
    out[o++] = 10;
  }
}

writeFileSync(outDir + '/' + inName.slice(0, -3) + '.out', out.subarray(0, o));
