# Children lose listeners, canvas pixels and other live state at upgrade

- **Property:** `wild-dom-child-live-state-survives` -- a child that the host set up before the upgrade is the same after it.
- **Catalog status:** not in catalog
- **Kind:** logic
- **Severity:** High, a slotted button stops working when the script arrives after the host attached its handler
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/wild-dom-fresh.test.ts`
- **Test id:** `wild-dom-child-live-state-survives`

## Repro

```sh
CHAOS_REPRO='wild-dom-child-live-state-survives=AAEAAAAACgEAAAAB' node --test test/chaos/wild-dom-fresh.test.ts
```

## Hegel blob

`AAEAAAAACgEAAAAB`

Trace: `.scratch/faults/traces/wild-dom-child-live-state-survives.hegel.txt`

## Minimal counterexample

```
const state_1 = "property";
```

The same fault, found by test id `wild-dom-child-listener-survives`:

```
const state_1 = "listener";
```

```sh
CHAOS_REPRO='wild-dom-child-listener-survives=AAEAAAAACgEAAAAB' node --test test/chaos/wild-dom-fresh.test.ts
```

Trace: `.scratch/faults/traces/wild-dom-child-listener-survives.hegel.txt`

## Observed

Each kind of state was also checked on its own in Chromium. The `<div>` twin kept all of them:

| State of the child | After the upgrade |
|---|---|
| JavaScript property | gone |
| click listener | never runs |
| canvas pixels | blank |
| rules added with `insertRule` | gone |
| scroll position | 0 |
| running animation | gone |
| text selection | empty |

## Expected

ADR-003 renders into light DOM so that the consumer can work with it. Ordinary expectation: loading a component does not swap the nodes the host already holds, as a `<div>` twin shows.

## Cause

`src/index.ts:53-55` captures each child as `outerHTML`, and `src/index.ts:102-107` parses those strings back with `innerHTML`. The result is new nodes. Anything that is not in the markup is lost, and references held by the host point at detached nodes.

## Fault injection

None: no injected fault is needed.

## Notes

Shadow roots and open dialogs have reports of their own (`wild-dom-child-shadow-root-survives`, `wild-dom-child-top-layer-survives`). The state of form controls and focus belong to `live-form-state-survives-render`. The `rerender` agent covers held references under later updates (`authored-content-conserved--host-held-references`), and `wild-env` covers text selection when the script is late.
