# Live form state survives render

## What led here

`outerHTML` (`src/index.ts:54`) serializes attributes and child text, not
the live state of form controls (typed `value`, `checked`, selected
option). `render` (`src/index.ts:101-108`) rebuilds every slotted element
from those strings, and on reconnect uses the strings captured at first
connect.

## Property statement

For each form control in authored content, `value`, `checked` and
`selectedIndex` are the same after any component render as immediately
before it, including the first render at upgrade and every re-render on
reconnect.

## Failure scenarios

1. Late definition. Markup is parsed and visible, the script is slow, the
   user types, then the upgrade replaces the controls. For a human user
   this also needs the stylesheet to be missing or late: when it is
   delivered, `:not(:defined)` hides the controls until definition. The
   package ships CSS and JS as separate files by design (ADR-003:
   "Consumers must import the stylesheet separately from the JS";
   `src/index.ts` imports no CSS; `package.json` exports `./css`), so the
   two can arrive independently.
2. Move. A host page or framework moves the element
   (`connectedCallback` again), and everything typed reverts.

## Observed (ran it)

Scenario 1: page served with `input value="a"`, `textarea`, checkbox and
`select` inside `<md-input>`. Filled `typed`, `typed`, checked, option `2`,
then added the bundle. Before upgrade: `['typed','typed',true,'2']`.
After: `['a','a',false,'1']`.

Scenario 2: typed `user typed` into a slotted `input` after render, then
`document.body.append(el)`. Value after move: empty string.

The page in the experiment did not load `src/index.css`. The effect of
the stylesheet was run afterwards (see "Additional evidence"): when it is
delivered a user cannot reach the controls in scenario 1; a dropped or
late stylesheet with a late script reopens it. Script writes (form restoration, autofill, host code
setting `.value`) do not depend on visibility; browser form restoration
and autofill were not tried.

## Verdict

Violated by the current code (both scenarios).

## Instrumentation (all MISSING, per existing-assertions.md)

Workload: record control state, trigger a move or release the script
response, read again:
`assertAlways(same, 'md-input: slotted form control state is unchanged by a
render')`. Also `assertSometimes(typedBeforeDefinition, 'md-input: a
control was edited before the element was defined')` so the delayed-script
window is known to be exercised.
SUT side: at the top of `connectedCallback`, flag any descendant control
whose `value !== defaultValue` or `checked !== defaultChecked`:
`assertReachable('md-input: connect found dirty form state about to be
rendered over')`.

## Open Questions

- Are interactive controls expected as slotted children? If the component
  is meant to own its editor (markdown-area) and slot only static content,
  priority drops, but the same invariant applies to the editor's value.
  `(needs human input)`

## Additional evidence (focus: Wildcard)

Ran the stylesheet case, with the stylesheet linked in
`<head>`, the script delayed 1200 ms, and a `<textarea name=body>` inside
`<form><md-input>` (`exp-pd-wildcard/run.cjs`, section E1, Chromium 1255):

- Stylesheet connection dropped, script late: real click and keystrokes
  landed. Value `defaulttyped ` before definition, `default` after.
  `FormData` changed the same way, so a submit would silently send the old
  text. The textarea was a different node and focus was gone.
- Stylesheet delivered, script late: the click timed out, so the user could
  not type. Data was safe only because the control was hidden.
- Stylesheet dropped, script on time: typed text and focus were kept.

So the user-typed form of this violation needs two delivery outcomes at
once: stylesheet missing (or never linked) and script late. That
combination suits network faults better than either alone.

Two further checks (both MISSING): `assertAlways(focusedBefore ===
focusedAfter, 'md-input upgrade keeps keyboard focus in slotted content')`,
comparing a stable identifier rather than the node, and
`assertSometimes(cssFailed && typedBeforeDefinition, 'user typed into
md-input while its stylesheet was missing and its script was late')`.
Focus should be compared across upgrade only; whether a native DOM move
alone drops focus was not measured here.

### Investigation Log

#### Are interactive controls expected as slotted children?

- Examined: README.md, docs/GLOSSARY.md, docs/adr/*, src/*, example/*, test/index.ts, package.json, CI workflows; the README of the installed
  `@substrate-system/markdown-area` 0.0.5.
- Found: the md-input README says it is "a web component for editing
  markdown text" that "builds on markdown-area". `markdown-area` is a
  declared dependency that `src/` never imports. Its own README
  documents a child `<textarea>` as a pre-upgrade fallback whose
  `defaultValue` becomes the value, so light-DOM controls are a pattern
  in the dependency. The md-input README's "Example" block is empty.
- Not found: any md-input statement about what children are expected.
- Conclusion: `(needs human input)`.

#### Do deployments load the stylesheet separately from the script?

- Examined: README "Import CSS" and "pre-built", ADR-003, ADR-006,
  `package.json` `exports`, `src/index.ts` imports, `example/index.ts`.
- Found: yes, by design. The JS does not import or inject CSS; ADR-003
  says consumers must import the stylesheet separately, and the README
  shows a separate import or `<link>`.
- Not found: how any particular deployment serves them; not needed for
  the property.
- Conclusion: resolved. The user-typed form of scenario 1 is reachable
  when the stylesheet is missing or late and the script is late.

## Additional evidence (evaluation gap: browser-restored state and attribute writes)

Closes "browser form restoration ... not tried" above. Autofill is still not
tried. Scripts `b.cjs` and `d.cjs` in
`/private/tmp/claude-501/s/193664394812/scratchpad/exp-gap-editor-twin/`
(temporary), headless Chromium 159 (revision 1255) and WebKit 27.2
(revision 2388).

### Scenario 3: browser-restored state

A form with a `textarea`, `input`, checkbox and `select` inside
`<md-input>`. The user edits all four after the first render, navigates to
another page and goes back. The page records the control values at the
instant `md-input` is defined. Five runs per row, all five alike. "Held"
means the server held the script until 300 ms after the page was parsed.

| Engine | Script | Delivery | At definition | At the end |
|---|---|---|---|---|
| Chromium | `type=module` (README form) | held or prompt | not yet restored | restored, kept |
| Chromium | `type=module async` | held or prompt | restored | lost |
| WebKit | `type=module` (README form) | held or prompt | restored | lost |
| WebKit | `type=module async` | held or prompt | restored | lost |

A `<div>` in place of `<md-input>` kept the restored values in both engines.

- Chromium restores after the deferred script has run, so with the README's
  script tag the restored values reach the rendered controls. With an
  `async` script the restore came first, and the upgrade discarded it.
- WebKit had restored before even a deferred script ran, so the upgrade
  came later in every run. The loss
  there needs no delay, no async script and no missing stylesheet.
- Linking `src/index.css` (one run per engine with the README script form)
  did not change either result. Restoration does not need the
  controls to be visible, so `:not(:defined)` does not protect it.
- `Cache-Control: no-store` on the page (one run per engine, same form)
  did not change either result over HTTP.
- Reload, by driver or by `location.reload()`, restored nothing in either
  engine, `<div>` included. It cannot exercise this property here.
- `pageshow` reported `persisted` false in the back runs. A page returned
  whole from the back/forward cache does not upgrade again, so it would not
  show this. The driver must not enable that cache for this scenario.
- With a `markdown-area` in the wrapper (its script async, the `md-input`
  script deferred, one run per engine), going back kept `value` in both
  engines. In Chromium, where the `md-input` script was held, the restored
  text also became `defaultValue` (see `wrapped-editor-matches-bare-twin`).
- In those one-run WebKit cases the script came from the browser cache, so
  the hold had no effect. The five-run rows used a unique script URL.

`evaluation/implementability.md` I2 found that a stylesheet that is only
slow blocks rendering, so nobody can type before the upgrade. Restoration is
the easier route: it needs one visit with edits, then a back navigation, and
no stylesheet failure.

Oracle: read the controls when `customElements.define` is called, by
wrapping it in an init script, and again after the page settles. Assert only
when the first reading differs from the authored defaults. Otherwise the
Chromium deferred case counts as a pass that tested nothing.

`Sometimes` anchor, MISSING from the codebase (workload):
"browser-restored form values were present when md-input was defined". In Chromium it needs the
async page; the README script form never reached it in ten runs.

### Scenario 4: write `example` after typing

On a rendered element, all four controls were edited, the textarea kept
focus, then `example` was set three times and removed. Three runs per
engine: values, checked state, selection, focus and node identity were
unchanged, and in the first run, where it was read, the caret was too.
Satisfied today. `handleChange_example` (`src/index.ts:89-99`) only sets the
text of the template paragraph. It is a regression guard for the in-place
update that its comment describes.

`Sometimes` anchor, MISSING from the codebase (workload):
"example was set on an md-input holding an edited form control".

### Verdict

Scenario 3 is violated: in WebKit with any script form tried, in Chromium
with an async script. Scenario 4 is satisfied.

## Evaluation refinements (2026-12-23)

Changes applied to this property after the evaluation pass (see
`evaluation/synthesis.md`). Where this section differs from the text
above it, this section and the catalog entry are current.

- Gap fill (wildcard W8, coverage 9, fit 9, implementability I2): browser-restored form values after back navigation are now part of the property and have their own `Sometimes` anchor; they were lost in WebKit with any module script tried and in Chromium with an `async` one, while a `div` control kept them. Reload restored nothing in either engine. Setting `example` after typing kept values, focus and node identity, and has a coverage anchor. The typed-before-upgrade route now requires a failed or unlinked stylesheet: a merely slow stylesheet blocks rendering, so nobody can type.
- Wildcard W3: the focus assertion cannot hold in a design that relocates children with `append`; see the open question on slotted-child-activates-once.
- A `markdown-area` child is covered by the new property wrapped-editor-matches-bare-twin.
