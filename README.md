# Fastest Bulk IBAN Checksum Validator in Node

[![make.fun competition](https://make.fun/badge/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9.svg)](https://make.fun/bounty/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9)
[![make.fun rank](https://make.fun/badge/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9/lerrboyy/bulk-iban-validator-v2-20261217/rank.svg)](https://make.fun/bounty/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9)
[![make.fun reward](https://make.fun/badge/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9/lerrboyy/bulk-iban-validator-v2-20261217/reward.svg)](https://make.fun/bounty/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9)

Entry for the make.fun bounty
[Fastest Bulk IBAN Checksum Validator in Node](https://make.fun/bounty/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9).

## What it does

Reads candidate IBANs, one per line, from the single file in the input
directory (`/input/<id>.in`, or `$MAKEFUN_INPUT_DIR`), and writes one answer
per line to `/output/<id>.out` (or `$MAKEFUN_OUTPUT_DIR`): `CC VALID`,
`CC INVALID`, or `XX INVALID` when the line does not start with two ASCII
letters once spaces are removed. A line is valid when its stripped length is
15–34, it matches `^[A-Z]{2}\d{2}[A-Z0-9]+$`, and the rearranged number
(first four characters moved to the end, letters mapped A=10 … Z=35) is
1 mod 97.

## How it is fast

`main.ts` is a one-line import of `main.mjs`, as the kit prescribes. The
implementation makes a single pass over the raw input bytes — no string
decode, no split, no regex, no BigInt:

- A 256-entry table maps each byte to its IBAN numeric value (digit 0–9,
  letter of either case 10–35) or a sentinel for "not ASCII alphanumeric".
- A header fast path takes the common contiguous `CCdd` opening in four
  table lookups; anything else (spaces between header characters, odd
  leading characters) falls back to a general space-skipping walk.
- BBAN characters fold into a running decimal chunk
  (`chunk = chunk*10 + v` for digits, `chunk = chunk*100 + v` for letters),
  flushed into the mod-97 residue every ~14 decimal digits, always keeping
  intermediates exact in a double. The country letters and check digits
  fold last, as the rearrangement requires.
- A line whose answer is decided early (bad leading characters, a letter in
  the check digits, a non-alphanumeric byte, length past 34) is skipped with
  the native `Buffer.indexOf` memchr instead of a byte-by-byte scan.
- Answers are written as raw bytes into one preallocated buffer and flushed
  with a single `writeFileSync`.

## Run

```sh
node main.ts   # reads /input/<id>.in, writes /output/<id>.out
```

Node.js standard library only; no dependencies, no network.

## Verification

Checked byte-exact against all three public examples (including the
~95,000-line practice case), fuzzed against a naive BigInt reference over
60,000 generated lines (valid IBANs, single mutations, spaces anywhere,
mixed case, non-ASCII letters, punctuation, boundary lengths 13–36, empty
lines), and confirmed deterministic across repeated runs.

## License

MIT — see [LICENSE](LICENSE).
