# The paragraph shows a decoded version of the attribute value

- **Property:** `example-text-matches-attribute` -- whenever the element is rendered, its paragraph shows exactly the `example` attribute or the default
- **Catalog status:** violated
- **Kind:** logic
- **Severity:** Medium, ordinary text such as `&amp;` displays wrongly
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/serialization.test.ts`
- **Test id:** `example-text-matches-attribute-references`

## Repro

```sh
CHAOS_REPRO='example-text-matches-attribute-references=AXicY2cAAi5GEMkIBBAmI0wECAEDxgAw' node --test test/chaos/serialization.test.ts
```

## Hegel blob

`AXicY2cAAi5GEMkIBBAmI0wECAEDxgAw`

Trace: `.scratch/faults/traces/example-text-matches-attribute-references.hegel.txt`

## Minimal counterexample

```ts
const case_1 = { start: "created", first: "&amp;", ops: [] };
```

## Observed

```
AssertionError [ERR_ASSERTION]: text differs from the attribute at step 0 (start)

'&' !== '&amp;'
```

## Expected

The paragraph shows the attribute value. ADR-004: "Attributes are the source of
truth." The change handler already shows it literally, so one value displays in
two ways depending on when it arrived.

## Cause

`render` puts the value into an HTML string with no escaping
(`src/index.ts:103`). The parser then decodes
references and builds elements. `handleChange_example` uses `textContent`
(`src/index.ts:98`).

## Fault injection

None: no injected fault is needed.

## Notes

The full-domain test `example-text-matches-attribute` fails for the same reason
and shrinks to `</p>`, which leaves the paragraph empty. Values with no `<`,
`&`, NUL or CR pass in every order (`example-text-matches-attribute-plain`).
Script execution is reported in `attribute-value-stays-inert.md`.
