# event-namespace-agreement

## What led here

Protocol contracts lens. ADR-005 and ADR-001 promise that `emit`, `on`,
`off` and `event()` agree on `md-input:<type>`. `src/index.ts:12-19`
records the hazard (`static TAG` alone yields `:hello`).

## Code

- `WebComponent.create` sets static and instance `TAG`
  (`dist/index.js`).
- `emit` uses the instance `TAG`; `on`/`off` call `event` with the
  instance as `this`; `static event` reads the static `TAG`.
- The component emits no events today.

## Observed (run, headless Chromium, built `index.min.js`)

For types `change`, `a:b`, the empty string and `x y`: an `on` listener
and an `addEventListener(MarkdownInput.event(type))` listener each
received `emit(type)` exactly once, and neither fired after removal.
`emit('*')` threw. SATISFIED.

Edges, from reading: `el.on`/`el.emit` do not exist before upgrade
(plain `addEventListener` with the namespaced string does work), and
`HTMLElementEventMap` is not augmented, so `addEventListener` gets no
typed event. Neither is a documented promise.

## Instrumentation

MISSING from the codebase (per existing-assertions.md).

- Workload: attach both listener styles, call `emit` with random types
  across moves and reconnects, `assertAlways(onCount === 1 && addCount
  === 1)`, message "md-input on and event() listeners both receive each
  emitted event once".

## Antithesis angle

Random operation sequences only. Value is as a regression guard for the
rewrite, when real events (input, change) appear.

## Open Questions

- Which events will the component emit? Without any, this only tests the
  base class. Once they exist, the property should assert that each is
  emitted under the namespaced name at the right time. `(needs human
  input)`

## Note on `markdown-area`

README.md says the component "builds on markdown-area". The installed
`@substrate-system/markdown-area` README says that element fires native
`input` and `change` events. If `md-input` wraps it, those bubble through
`md-input` without the namespace, so whether they count as this
component's events is part of the open question.

### Investigation Log

#### Which events will the component emit?

- Examined: README "Events", ADR-005, `src/index.ts`,
  `node_modules/@substrate-system/markdown-area/README.md`.
- Found: the README Events section is the placeholder `<all events
  here>`. ADR-005 says to emit namespaced events by default. `src/` has
  no `emit` or `dispatch` call.
- Not found: any event name planned for `md-input`.
- Conclusion: needs human input.
