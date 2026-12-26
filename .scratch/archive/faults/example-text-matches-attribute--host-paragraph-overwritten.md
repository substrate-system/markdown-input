# An `example` update overwrites a paragraph that the host added

- **Property:** `example-text-matches-attribute` -- whenever the element is rendered, its paragraph shows exactly the `example` attribute or the default
- **Catalog status:** violated
- **Kind:** logic
- **Severity:** Medium, host content is destroyed without an error
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/serialization.test.ts`
- **Test id:** `example-text-matches-attribute-host-nodes`

## Repro

```sh
CHAOS_REPRO='example-text-matches-attribute-host-nodes=AXicY2dgYGBkZOBiZEBiMLKASAMQCwgBBVcAWg==' node --test test/chaos/serialization.test.ts
```

## Hegel blob

`AXicY2dgYGBkZOBiZEBiMLKASAMQCwgBBVcAWg==`

Trace: `.scratch/faults/traces/example-text-matches-attribute-host-nodes.hegel.txt`

## Minimal counterexample

```ts
const case_1 = {
    nodes: [{ tag: "span", nested: true, where: "prepend", text: "0" }],
    value: "",
};
```

## Observed

```
AssertionError [ERR_ASSERTION]: a host node was rewritten
+ actual - expected

  [
+   '{"el":"http://www.w3.org/1999/xhtml SPAN","attrs":[],"kids":[{"el":"http://www.w3.org/1999/xhtml P","attrs":[],"kids":[],"shadow":null}],"shadow":null}'
-   '{"el":"http://www.w3.org/1999/xhtml SPAN","attrs":[],"kids":[{"el":"http://www.w3.org/1999/xhtml P","attrs":[],"kids":["0"],"shadow":null}],"shadow":null}'
  ]
```

## Expected

The update changes the template paragraph and nothing else. ADR-003 leaves the
light DOM open to the consumer.

## Cause

`handleChange_example` looks up its target with `this.qs('p')`
(`src/index.ts:95`), the first `p` anywhere below the element. A host node
placed before the template paragraph wins. The comment above the lookup only
considers the not-rendered case.

## Fault injection

None: no injected fault is needed.

## Notes

It also happens when the host paragraph is nested in another element. The template
paragraph goes stale at the same time. Overwriting an authored paragraph before
the first render is `authored-content-conserved--paragraph.md`; two nested
instances are `instance-update-isolation--prepended-instance.md`.
