# slotted-child-activates-once

## What led here
Capture and render (`src/index.ts:52-56`, `101-108`) destroy each authored
child and create a copy. Some elements do something when created or
connected: fetch, run an error handler, run `connectedCallback`. The copy
does it again. The markup before and after can be identical, so a
DOM-equality check cannot see this.

Related files: `slotted-component-load-order` compares the final tree for
different definition orders, and
`captured-content-reparse-adds-no-active-nodes` covers inert data that
becomes active and mentions replay in passing. This property counts
external effects of content that was active all along.

## Property
A child authored inside `<md-input>` causes the same number of external
effects as it would inside a plain `<div>` put through the same host
operations.

The `<div>` control matters. Moving any ancestor natively reloads an
iframe and reconnects a custom element, so "exactly once" is wrong after
a move.

## Evidence (ran it)
`exp-pd-wildcard/run3.cjs`, Chromium shell 1255. Children: a failing `img`
with a counting `onerror`, an `iframe` with requests counted, and a custom
element counting `connectedCallback`. Cumulative counts:

| Case | Settled: img, child connects, iframe | After one move |
|---|---|---|
| plain `<div>` control | 1, 1, 1 | 1, 2, 2 |
| `md-input` defined after the children activated | 2, 2, 2 | 3, 4, 4 |
| `md-input` defined first, markup inserted by `innerHTML` | 2, 1, 2 | 3, 3, 4 |

Current code: VIOLATED. The custom element count (2 versus 1) depends on
load order. The img and iframe counts are doubled in both orders.

## Failure scenario
An authored embed or tracking image is requested twice per page view. A
slotted component that opens a connection or posts on connect does so
twice, and again on each move.

## Instrumentation (all MISSING, per existing-assertions.md)
- Workload: give each child a unique URL and count element events in the
  page (`img` error or load, `iframe` load, `connectedCallback`), not
  requests at the server. Run the same operations on a `<div>` twin, then
  `assertAlways(countInMdInput === countInDiv, 'md-input does not repeat
  the external effects of slotted children')`, where the counts are the
  in-page counts.
- Workload: `assertSometimes(childEffectBeforeDefine, 'a slotted child had
  taken effect before md-input was defined')`.
- Server request counts are not usable under network faults. When the
  server closed the socket without answering the first request,
  Chromium 1255 retried: the server saw two requests for one element,
  while the page saw one `img` error or one `iframe` load. Script
  `scratchpad/exp-oq-c/retry.cjs`. Faults part way through a response
  were not tried.
- If server counts are also used (fault-free windows only), browser and
  proxy caches can hide repeat fetches, so serve with `no-store`.

## Open Questions
- Are active children (embeds, components) a supported payload? If the
  editor will only accept text, this applies only to content the component
  creates itself, and priority drops. `(needs human input)`
- Must children stay where they were authored? Relocating an active
  custom-element child connects it twice, even with `moveBefore`.
  `(needs human input)` (log: Evaluation refinements, below)

### Investigation Log

#### Are active children (embeds, components) a supported payload?

- Examined: README.md (its "Attributes" section is the unfilled
  placeholder `<all attributes here>`), docs/adr/, docs/GLOSSARY.md, the
  comments in src/index.ts, package.json, CHANGELOG.md (no entries),
  WIP.md, test/, example/.
- Found: src/index.ts:38-41 and ADR-003 speak of authored light DOM
  children in general. ADR-003 says they are destroyed on re-render
  unless the component reads them first. Nothing limits them to text or
  inert elements; current code captures element children only.
- Not found: a statement of what content the editor is meant to hold.
- Conclusion: `(needs human input)`.

#### Do browser retries under network faults inflate the server count?

- Examined: ran `scratchpad/exp-oq-c/retry.cjs` (Chromium 1255): `img` and
  `iframe`, fresh and reused connection, server destroys the socket on
  the first request for the URL.
- Found: server count 2 in all four cases; in-page events: one `error`
  for the `img`, one `load` for the `iframe`.
- Not found: behavior for truncated or delayed responses, other engines.
- Conclusion: resolved. Yes. Count in the page. Folded into
  Instrumentation.

## Evaluation refinements (2026-12-23)

Changes applied to this property after the evaluation pass (see
`evaluation/synthesis.md`). Where this section differs from the text
above it, this section and the catalog entry are current.

- Wildcard W6: priority rationale restated as severity; support is carried by the open question.
- Implementability I7.8: twin counts compared only after all loads settle; child URLs served `no-store`.
- Wildcard W3 (ran): see the table in evaluation/wildcard.md. With relocation of already-active children this property and a wrapper-per-child render cannot both hold. New open question added, needs human input.
