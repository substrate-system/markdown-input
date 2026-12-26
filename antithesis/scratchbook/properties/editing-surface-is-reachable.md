# editing-surface-is-reachable

## What led here
README.md:12 calls this "A web component for editing markdown text". No
other property can notice that nothing is editable: they all hold, or
fail, on an element that is a paragraph and a list. sut-analysis.md leaves
editing properties out because invariants about them would be vacuous. A
reachability goal is not vacuous. It is unmet today and becomes met when
the feature exists, which is also the signal to add value and form
properties.

## Property
In at least one explored state, a user using only the keyboard can focus
something inside a rendered `<md-input>`, type, and change its content.

## Evidence (ran it)
`exp-pd-wildcard/run2.cjs`, page with one empty `<md-input>`, rendered:
one Tab press did not land inside the element; no `textarea`, `input` or
`contenteditable` inside; no `value` property; not form associated.

By reading, `src/index.ts` imports none of `@substrate-system/markdown-area`,
`microtags` or `@github/markdown-toolbar-element`, though package.json
lists all three as dependencies.

Current code: NOT REACHED.

## Instrumentation (all MISSING, per existing-assertions.md)
- Workload, on an instance with no authored children (an authored
  `<textarea>` would satisfy the check by accident): press Tab, type a
  random token, `assertSometimes(tokenIsInComponent, 'keyboard input
  changed the content of an md-input')`. Read the token from control
  values as well as text.
- Do not use `assertReachable` in `render`: it would pass today.

## Angle
No faults. One keyboard step in the ordinary driver.

## Open Questions

- Does the owner want a catalog entry that is expected to fail until the
  rewrite lands? If not, hold it back and add it with the editor. If yes,
  the triage notes should mark it as a known gap, not a regression.
  `(needs human input)`
- What will the public value API be (`value`, form association, an
  event)? The probe here avoids that by typing. The follow-up properties
  need the answer. `(partial: README says it builds on markdown-area,
  which has value, form association and input/change events; md-input's
  own API is not stated)`

### Investigation Log

#### Does the owner want an entry that is expected to fail?

- Examined: README, `docs/`, AGENTS.md, `WIP.md`.
- Found: README.md:12 claims the component edits markdown, so the
  property tests a documented claim.
- Not found: any statement about known-failing checks.
- Conclusion: needs human input.

#### What will the public value API be?

- Examined: README "Attributes" and "Events", ADR-004,
  `node_modules/@substrate-system/markdown-area/README.md`.
- Found: both README sections are placeholders. ADR-004 makes attributes
  the public state interface. markdown-area exposes `value`,
  `defaultValue` (from text content), is form associated and fires
  `input` and `change`.
- Not found: whether `md-input` forwards or copies that API.
- Conclusion: partial.
