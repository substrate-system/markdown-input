<!-- redeye:review from=278e5fede82c1d713f3f7d8840327b446f174f6c to=2fc2a9ac6c051e97285e739a222644e81e49af1e status=fixed -->
## 2026-12-25 18:34 -- review 278e5fe..2fc2a9a -- 2 of 2 fixed
- [x] The README says every inherited key other than the four named ones is supported, which is false for at least `attributeFilter` and `inputType`
    README.md:301, "Any other inherited key is supported." On Chromium, with `Object.prototype.attributeFilter = 1` (also 'x', true or null) `<md-input>` is defined and rendered, but `MutationObserver.observe()` throws while the editor sets itself up: "Failed to read the 'attributeFilter' property from 'MutationObserverInit'". The editor then has no `setSelectionRange`, so it does not work. With `Object.prototype.inputType = 1` or `true`, a Bold click formats the text but an uncaught "itype?.startsWith is not a function" reaches the window. The property `wild-dom-polluted-prototype` (test/chaos/wild-dom-fresh.test.ts) draws only ten keys and neither of these, so nothing catches it. The sentence comes from the spec; narrow it to what is tested, for example "other common names, such as `name` or `extend`, do not stop it from being defined".
- [x] The README leaves out that a move inside one task does not rebuild a host that lost a part
    README.md:283, the paragraph and list on taking a part out. The spec requires the README to state both halves: a move inside one task leaves the host as the page left it, and only a connect after a lasting removal rebuilds it. The README says only that a host "later removed from the document and put back" builds the missing part. A page that takes the editor out and then runs `host.remove(); parent.append(host)` in one task fits those words, but the host stays without an editor, as the "renders nothing without the editor" tests in test/browser/moves.ts show for a same-task move. ADR-022 states both halves; the README should too.

### Fix
- attempts: 1 of 4
- effort: medium
- agent exit code: 0
- result: merged

# Notes: review fixes for fault-leftovers

Both findings are in README.md only. No source or test file changed.

1. Inherited keys: the sentence is narrowed to what
   `wild-dom-polluted-prototype` tests, and names `attributeFilter` and
   `inputType` as unsafe.
2. A host that lost a part: the README now states both halves of ADR-022.

TDD: no new test. The owner's rules forbid tests for docs, and the
behaviour is already pinned (`test/browser/moves.ts`, ADR-022) or is a
fault of a dependency, which the spec says not to pin. In place of a red
test, a throwaway probe (`.redeye/probe.ts`) reproduced both findings on
Chromium and WebKit: `attributeFilter` leaves the editor without
`setSelectionRange`, `inputType` raises uncaught errors on Bold (in WebKit
also for 'x' and null, a RangeError), the ten tested keys all work, and a
host without its editor stays so after a same-task move and has one
editor after a lasting removal.

AGENTS.md: nothing new to record; its notes already cover both rules.

Gate: every step of `npm test` exits 0 (run as separate steps in parallel,
with one shared build, not as one `npm test` command). Lint and the
`wild-dom-polluted-prototype` property (Chromium) pass too.
---
