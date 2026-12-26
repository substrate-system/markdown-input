# An attribute in a namespace changes the displayed text

- **Property:** `example-text-matches-attribute` -- whenever the element is rendered, its paragraph shows exactly the `example` attribute or the default
- **Catalog status:** violated
- **Kind:** logic
- **Severity:** Low, namespaced attributes are rare in HTML
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/serialization.test.ts`
- **Test id:** `example-text-matches-attribute-namespaced`

## Repro

```sh
CHAOS_REPRO='example-text-matches-attribute-namespaced=AAUAAAABAQAKAQAAAAAACgEAAAABAQABAA==' node --test test/chaos/serialization.test.ts
```

## Hegel blob

`AAUAAAABAQAKAQAAAAAACgEAAAABAQABAA==`

Trace: `.scratch/faults/traces/example-text-matches-attribute-namespaced.hegel.txt`

## Minimal counterexample

```ts
const ops_1 = [{ op: "set-namespaced", value: "" }];
```

## Observed

```
AssertionError [ERR_ASSERTION]: text differs from the attribute at step 0 (set-namespaced)

'' !== 'example'
```

## Expected

Only the `example` attribute drives the text (ADR-004). A namespaced attribute
with that local name is a different attribute: `getAttribute('example')` and
`el.example` do not see it.

## Cause

The platform passes the namespace as a fourth argument.
`attributeChangedCallback (name, oldValue, newValue)` in
`node_modules/@substrate-system/web-component/dist/index.js` ignores it and
dispatches by local name to `handleChange_example` (`src/index.ts:92-99`).

## Fault injection

None: no injected fault is needed.

## Notes

Raised by the swarm reviewer, who confirmed one hand-written case in Chromium.
Removing the namespaced attribute also resets the text to the default while the
real attribute still has a value. The cause is in the base class package.
The catalog has the property but not this input class.
