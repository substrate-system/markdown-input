# A list of inputs built with innerHTML += grows with the square of its length

- **Property:** `rendered-output-rerender-fixed-point` -- a fresh instance built from a rendered element, by cloning or by parsing its HTML, renders to the same output.
- **Catalog status:** violated
- **Kind:** logic
- **Severity:** Medium, the page slows down and keeps every stale copy
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/rerender.test.ts`
- **Test id:** `rendered-output-rerender-fixed-point--growth`

## Repro

```sh
CHAOS_REPRO='rendered-output-rerender-fixed-point--growth=AAEAAAAACgEAAAAC' node --test test/chaos/rerender.test.ts
```

## Hegel blob

`AAEAAAAACgEAAAAC`

Trace: `.scratch/faults/traces/rendered-output-rerender-fixed-point--growth.hegel.txt`

## Minimal counterexample

```
const count_1 = 2;
elements inside 2 instances: 10
```

## Observed

After two appends the first instance holds 7 elements and the second 3. In
general the instance appended k steps ago has k extra copies of the
template. Measured in both engines, same numbers:

| Appends | Elements | HTML characters |
|---|---|---|
| 1 | 4 | 120 |
| 2 | 12 | 348 |
| 10 | 220 | 6060 |
| 40 | 3280 | 89040 |
| 160 | 51520 | 1392960 |

That is 2n^2 + 2n elements, where 4n would do.

## Expected

Every instance in the list is the size of the last one, which was never
rebuilt.

## Cause

`innerHTML +=` rebuilds every instance already in the container, and each
rebuild adds a level, see `rendered-output-rerender-fixed-point.md`
(`src/index.ts:52-55` and `src/index.ts:102`).

## Fault injection

None: no injected fault is needed.

## Notes

- Same cause as `rendered-output-rerender-fixed-point.md`. It has its own
  report because the consequence is a different one: cost, not shape.
- `test/index.ts:6` uses `document.body.innerHTML +=`.
