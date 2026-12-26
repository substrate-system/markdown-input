# The example attribute overwrites an authored paragraph before first render

- **Property:** `authored-content-conserved` -- after the first render of a complete element, every authored element and every text that is not blank is present exactly once, in order.
- **Catalog status:** violated
- **Kind:** logic
- **Severity:** High, authored prose is destroyed and cannot be recovered
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/rerender-content.test.ts`
- **Test id:** `authored-content-conserved--elements`

## Repro

```sh
CHAOS_REPRO='authored-content-conserved--elements=AXicPci5CQBADANBLVx0kfuv1hZ+ULBoQhLo43aqwKnvjmcYTwu9AFE=' node --test test/chaos/rerender-content.test.ts
```

## Hegel blob

`AXicPci5CQBADANBLVx0kfuv1hZ+ULBoQhLo43aqwKnvjmcYTwu9AFE=`

Trace: `.scratch/faults/traces/authored-content-conserved--elements.hegel.txt`

## Minimal counterexample

```
const children_1 = [
    {
        kind: "element",
        tag: "p",
        note: null,
        kids: [{ kind: "element", tag: "span", note: null, kids: [] }],
    },
];
const example_1 = "";
const route_1 = "detached";
```

## Observed

An authored `<p>` that holds a `<span>`, on an element that also has
`example=""`, comes out as an empty `<p>`. The `<span>` is gone. With a
value, the paragraph's text becomes that value: `<md-input example="X">`
around `<p>mine</p>` lists `<p>X</p>`, and `mine` is nowhere.

## Expected

An attribute of the component does not edit the children the consumer
wrote. Evidence: the catalog entry, the doc comment at
`src/index.ts:38-41`, and the comment at `src/index.ts:85-87`, which expects
that before the first connect there is "nothing to query yet".

## Cause

The browser runs `attributeChangedCallback` before `connectedCallback`. At
that time `this.qs('p')` in `handleChange_example` (`src/index.ts:95`) can
only find an authored `<p>`, and `src/index.ts:98` replaces its content.
Capture (`src/index.ts:53`) runs afterwards and records the damaged
paragraph. A fix has to tell the template's own paragraph from an authored
one, or do nothing before the first render.

## Fault injection

None: no injected fault is needed.

## Notes

- The same handler makes the order of attribute and connect matter, see
  `attribute-connect-order-commutes.md`.
- `host-env` reports the same write after a failed connect as
  `renders-under-trusted-types--authored-paragraph-overwritten`.
- The report name says `--paragraph`, the test id says `--elements`: the
  property covers all element children and this is what it found.
