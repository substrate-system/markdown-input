# A rendered instance writes into an instance placed before its own paragraph

- **Property:** `instance-update-isolation` -- changing `example` on one instance never changes the DOM of another instance
- **Catalog status:** violated
- **Kind:** logic
- **Severity:** Low, it needs nested instances
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/serialization.test.ts`
- **Test id:** `instance-update-isolation-rendered`

## Repro

```sh
CHAOS_REPRO='instance-update-isolation-rendered=AXicXYqxDQAACMKKo4P/n6sOJipLAzQACRedDc188V+bXkICFdsAgQ==' node --test test/chaos/serialization.test.ts
```

## Hegel blob

`AXicXYqxDQAACMKKo4P/n6sOJipLAzQACRedDc188V+bXkICFdsAgQ==`

Trace: `.scratch/faults/traces/instance-update-isolation-rendered.hegel.txt`

## Minimal counterexample

```ts
const moves_1 = [
    { op: "attach", who: 1 },
    { op: "prepend", who: 0, into: 1 },
    { op: "write", who: 1, value: "" },
];
```

## Observed

```
AssertionError [ERR_ASSERTION]: a write changed another instance
+ actual - expected

+ [
+   {
+     at: 2,
+     now: '<div>\n' +
+       '            <p></p>\n' +
+       '            <ul>\n' +
+       '                \n' +
+       '            </ul>\n' +
+       '        </div>',
+     was: '<div>\n' +
+       '            <p>start-0</p>\n' +
+       '            <ul>\n' +
+       '                \n' +
+       '            </ul>\n' +
+       '        </div>'
+   }
+ ]
- []
```

## Expected

A write on one element does not edit another component (ordinary expectation).

## Cause

`handleChange_example` looks up its target with `this.qs('p')`
(`src/index.ts:95`), the first `p` anywhere below the element. A nested instance
that comes first in the tree is found first. A check that the element has rendered
would not prevent this one, unlike
`instance-update-isolation--unrendered-outer.md`.

## Fault injection

None: no injected fault is needed.

## Notes

The full-domain test `instance-update-isolation` shrinks to this case too. With
both triggers left out, `instance-update-isolation-own-first` passes.
