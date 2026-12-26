# Setting `example` on an unrendered instance rewrites a nested instance

- **Property:** `instance-update-isolation` -- changing `example` on one instance never changes the DOM of another instance
- **Catalog status:** violated
- **Kind:** logic
- **Severity:** Low, it needs nested instances
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/serialization.test.ts`
- **Test id:** `instance-update-isolation-unrendered`

## Repro

```sh
CHAOS_REPRO='instance-update-isolation-unrendered=AXicbYqxDQAACMKKo4P/n6sODCayEGgLkEixOeX7pTIN7/EaFYUAfw==' node --test test/chaos/serialization.test.ts
```

## Hegel blob

`AXicbYqxDQAACMKKo4P/n6sODCayEGgLkEixOeX7pTIN7/EaFYUAfw==`

Trace: `.scratch/faults/traces/instance-update-isolation-unrendered.hegel.txt`

## Minimal counterexample

```ts
const moves_1 = [
    { op: "attach", who: 0 },
    { op: "append", who: 0, into: 1 },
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
(`src/index.ts:95`), the first `p` anywhere below the element. Before the
first render the element has no paragraph of its own, so the lookup finds the one
in the nested instance. The guard `if (!p) return  // not rendered yet` assumes it
finds nothing.

## Fault injection

None: no injected fault is needed.

## Notes

`instance-update-isolation-late` shows the same cause with page markup and a
script that arrives after it: an outer `example` attribute replaces the paragraph
authored inside the inner instance, and that text is lost. Is nesting supported?
