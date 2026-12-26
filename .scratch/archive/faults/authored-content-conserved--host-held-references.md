# A host loses control of its children after the first render

- **Property:** `authored-content-conserved` -- a host that keeps references to its children can go on inserting, removing, reordering, editing and listening to them, as it can in a `<div>`.
- **Catalog status:** not in catalog
- **Kind:** logic
- **Severity:** High, updates are lost without an error or throw NotFoundError, with no move involved
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/rerender-host.test.ts`
- **Test id:** `authored-content-conserved--host-held-references`

## Repro

```sh
CHAOS_REPRO='authored-content-conserved--host-held-references=AXicY2dgYGBkZGEAUUAGAxcjmAWmgDQAAs8AKQ==' node --test test/chaos/rerender-host.test.ts
CHAOS_REPRO='authored-content-conserved--host-held-click=AAYAAAABAQQAAAAAAQABAQAKAQAAAAABAA==' node --test test/chaos/rerender-host.test.ts
CHAOS_REPRO='authored-content-conserved--host-held-text=AXicY2dgYGBkZGEAUUAGAxcjiMkCIg3AYgAD/ABS' node --test test/chaos/rerender-host.test.ts
CHAOS_REPRO='authored-content-conserved--host-held-remove=AAYAAAABAQQAAAAAAQABAQAKAQAAAAABAA==' node --test test/chaos/rerender-host.test.ts
CHAOS_REPRO='authored-content-conserved--host-held-insert=AXicY2dgYGBkZGEAUTAGAxcjhA8AAjcAIQ==' node --test test/chaos/rerender-host.test.ts
CHAOS_REPRO='authored-content-conserved--host-held-reorder=AXicY2dgYGBkZGEAUUAGAxcjiAmlGBkAAsUAKA==' node --test test/chaos/rerender-host.test.ts
```

## Hegel blob

`AXicY2dgYGBkZGEAUUAGAxcjmAWmgDQAAs8AKQ==`

Trace: `.scratch/faults/traces/authored-content-conserved--host-held-references.hegel.txt`

Trace: `.scratch/faults/traces/authored-content-conserved--host-held-click.hegel.txt`

Trace: `.scratch/faults/traces/authored-content-conserved--host-held-text.hegel.txt`

Trace: `.scratch/faults/traces/authored-content-conserved--host-held-remove.hegel.txt`

Trace: `.scratch/faults/traces/authored-content-conserved--host-held-insert.hegel.txt`

Trace: `.scratch/faults/traces/authored-content-conserved--host-held-reorder.hegel.txt`

## Minimal counterexample

```
const authored_1 = [""];
const ops_1 = [{ op: "remove", at: 0 }];
```

## Observed

The same operations run on an `<md-input>` and on a `<div>`, through the
nodes the host created. The element is connected once and never moved.
Every kind of operation differs, and each was found by its own property:

| Operation on a held child | In a `<div>` | In `<md-input>` |
|---|---|---|
| `el.removeChild(child)` | child is gone | throws `NotFoundError`, child stays visible |
| `el.insertBefore(node, child)` | node is inserted | throws `NotFoundError` |
| `el.insertBefore(child, other)` to reorder | order changes | throws `NotFoundError`, or a second copy appears |
| `child.textContent = 'x'` | text shows | old text stays, nothing is thrown |
| user clicks the child | listener runs | listener does not run, nothing is thrown |

## Expected

Both twins show the same content, run the same listeners and throw the same
errors after each step. ADR-004 says "The component works from plain HTML
and from a framework that assigns properties, without a separate adapter".
A framework that renders keyed children works through held references.

## Cause

`src/index.ts:53-55` captures the children as `outerHTML` strings, and
`src/index.ts:102-105` parses the strings into new nodes. The nodes the host
holds are detached and are not used again. A fix has to decide whether
authored nodes are moved into the template or copied.

## Fault injection

None: no injected fault is needed.

## Notes

- Raised by the swarm's reviewer, who also confirmed it with `preact` doing
  keyed updates. The test uses plain DOM operations only.
- Distinct from `post-capture-changes-survive-rerender.md`, which needs a
  second connect.
- `authored-content-conserved--host-late-children` passes: a host that
  starts empty and inserts every child after the render keeps control,
  because no child was there to be replaced.
- `wild-dom` owns listener loss as a property of its own.
