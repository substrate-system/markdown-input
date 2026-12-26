# Setting example before connect rewrites an authored paragraph, setting it after does not

- **Property:** `attribute-connect-order-commutes` -- setting `example` before the element connects, or after, gives the same DOM, and neither order rewrites an authored `<p>`.
- **Catalog status:** violated
- **Kind:** logic
- **Severity:** Medium, the loss is permanent but needs both the attribute and an authored paragraph
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/rerender-content.test.ts`
- **Test id:** `attribute-connect-order-commutes`

## Repro

```sh
CHAOS_REPRO='attribute-connect-order-commutes=AXicVcixDQAACAIwSJz0Gf+/TmAThgYGAImmfchUKe/NdQj+AG4=' node --test test/chaos/rerender-content.test.ts
```

## Hegel blob

`AXicVcixDQAACAIwSJz0Gf+/TmAThgYGAImmfchUKe/NdQj+AG4=`

Trace: `.scratch/faults/traces/attribute-connect-order-commutes.hegel.txt`

## Minimal counterexample

```
const children_1 = [{ kind: "element", tag: "p", note: null, kids: [] }];
const writes_1 = ["0"];
```

## Observed

Two instances with one empty authored `<p>` and one write, `example = '0'`:

- write, then append: the list holds `<li><p>0</p></li>`.
- append, then write: the list holds `<li><p></p></li>`.

The template's own paragraph shows `0` in both.

## Expected

The same DOM in both orders. ADR-004 makes the attribute the source of
truth, so the result depends on its value and not on when it was written.

## Cause

`handleChange_example` uses `this.qs('p')` (`src/index.ts:95`), the first
`<p>` of the subtree. After a render that is the template's. Before the
first render it is an authored one.

## Fault injection

None: no injected fault is needed.

## Notes

- Same line as `authored-content-conserved--paragraph.md`. That report is
  about the lost content, this one about the order.
- `attribute-connect-order-commutes--no-paragraph` and
  `attribute-connect-order-commutes--after` pass: without an authored `<p>`
  the orders agree, and a write after connect spares authored content.
- `host-env` covers the same write on an element whose render failed, as
  `renders-under-trusted-types--authored-paragraph-overwritten`.
- Question for the owner: is an authored `<p>` legitimate input?
