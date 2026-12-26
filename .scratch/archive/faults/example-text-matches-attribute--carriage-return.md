# A carriage return in `example` becomes a newline when the element renders

- **Property:** `example-text-matches-attribute` -- whenever the element is rendered, its paragraph shows exactly the `example` attribute or the default
- **Catalog status:** violated
- **Kind:** logic
- **Severity:** Low, only affects carriage returns
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/serialization.test.ts`
- **Test id:** `example-text-matches-attribute-unmarked`

## Repro

```sh
CHAOS_REPRO='example-text-matches-attribute-unmarked=AXicY2cAAi5GEMkIBBAmI0wECAEDxgAw' node --test test/chaos/serialization.test.ts
```

## Hegel blob

`AXicY2cAAi5GEMkIBBAmI0wECAEDxgAw`

Trace: `.scratch/faults/traces/example-text-matches-attribute-unmarked.hegel.txt`

## Minimal counterexample

```ts
const case_1 = { start: "created", first: "\r", ops: [] };
```

## Observed

```
AssertionError [ERR_ASSERTION]: text differs from the attribute at step 0 (start)

'\n' !== '\r'
```

## Expected

The paragraph text equals the attribute (ADR-004), as it does when the same value
is written after the first render.

## Cause

`render` puts the value into an HTML string with no escaping
(`src/index.ts:103`). The HTML parser
normalizes CR and CRLF to LF. Escaping `<` and `&` alone would leave this
failure in place.

## Fault injection

None: no injected fault is needed.

## Notes

The generator has no `<` and no `&`, so this is separate from
`example-text-matches-attribute.md`. NUL is covered by `wild-dom`.
