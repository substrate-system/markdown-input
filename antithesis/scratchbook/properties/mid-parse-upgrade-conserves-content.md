# mid-parse-upgrade-conserves-content

## What led here
`render` (`src/index.ts:101-108`) assigns `this.innerHTML` while the HTML
parser may still have one of the host's descendants open. The capture at
52-56 serializes that half-built child with `outerHTML`. `innerHTML` then
detaches the original. The parser keeps its own reference to the open
element and appends the rest of the content into the detached node.

This is different from the "children outside the list" case: here the
remaining content is not anywhere in the document. sut-analysis.md does not
list it.

## Property
Every authored node inside `<md-input>` in the served HTML is present
somewhere in the document after load, however the response was chunked and
whenever the definition arrived.

## Failure scenario
A script that does not wait for parsing (see "Reachable load forms")
defines `md-input` while the response is paused in the middle of a child. The tail of that child is silently discarded.

## Evidence (ran it)
`/private/tmp/claude-501/s/193664394812/scratchpad/exp-pd-concurrency/run.cjs`,
headless Chromium 1255 shell, async module script, two chunks 400 ms apart.
- Sent `<md-input><ul><li>a</li>` + `<li>b</li></ul><i>c</i></md-input>`.
  Got `<li><ul><li>a</li></ul></li>` in the list, `<i>c</i>` outside it,
  and no `b` anywhere. No page error.
- Sent `<md-input><pre># title\n` + `second line\nthird line</pre></md-input>`.
  Got `<pre># title </pre>`. The two later lines were gone.

Current code: VIOLATES. For a markdown editor, `<pre>` or `<textarea>`
style initial text is a plausible payload, though the component does not
yet define what a payload is.

## Reachable load forms

`dist/index.min.js` is an ES module, unchanged here. Script in `<head>`,
response split inside a `<pre>` child, 500 ms apart
(`/private/tmp/claude-501/s/193664394812/scratchpad/exp-oq-a/run.cjs`, section A):

| Load form | `readyState` at define | Second line of `<pre>` |
|---|---|---|
| `<script type="module" async src>` | loading | lost |
| inline `<script type="module" async>` with `import` | loading | lost |
| classic inline script calling `import()` | loading | lost |
| module script element injected by a script | loading | lost |
| `<script type="module" src>` (README form) | interactive | kept |
| inline `<script type="module">` with `import` | interactive | kept |
| classic `<script src>` | never defined | kept, not upgraded |

So a real consumer of the shipped file can reach the loss without
re-bundling it. A consumer bundle built as a classic script is a further
route (not run). The README documents only the deferred form and a bare
`import`, whose timing depends on the consumer's bundler.

The loss needs the definition to arrive while a child of the host is still
open. A definition in place before the start tag does not lose content: the
children are appended to the host, outside the list.

## Implementation notes
- The server must flush HTML in chunks; see definition-timing-confluence.
- Put unique tokens in every text node and check each one against
  `document.body.textContent`.
- Where the split falls inside a tag or a text run, the parser buffers
  differently; randomize the byte offset of the flush.

## Suggested assertions (all MISSING, per existing-assertions.md)
- Workload: `assertAlways(missingTokens.length === 0, 'no authored md-input
  text is destroyed by upgrade during parsing', {offset, missingTokens})`.
- SUT side: `assertSometimes(document.readyState === 'loading' &&
  this.lastElementChild !== null, 'md-input rendered while the parser may
  hold an open child')` in `connectedCallback` before `super`.

## Open Questions

- Does the same detachment happen in Firefox? (WebKit: yes, see
  Evaluation refinements, below.) It affects
  priority, not the invariant. `(partial: confirmed in Chromium and
  WebKit; Firefox not run)`

### Investigation Log

#### Does the same detachment happen in Firefox and WebKit?

- Examined: the mechanism in `src/index.ts:52-56` and `101-108`; the run
  under "Reachable load forms".
- Found: Chromium loses the content. By reading, the HTML parsing standard
  has the parser keep inserting into the element on its stack of open
  elements even after script detaches it, so the same result is expected
  elsewhere.
- Not found: an observation in Firefox or WebKit. This investigation was
  limited to the Chromium headless shell.
- Conclusion: partial.

#### Can a real deployment load the definition mid-parse?

- Examined: `dist/index.min.js` from the throwaway build, eight load forms
  with a chunked response (`/private/tmp/claude-501/s/193664394812/scratchpad/exp-oq-a/run.cjs`, section A),
  README load instructions.
- Found: yes. Async module (`src` or inline), classic inline `import()` and
  an injected module script all defined the element while the document was
  loading and lost the tail of the child. The README's deferred module form
  did not.
- Not found: any data on how consumers actually load the package. That
  affects priority only.
- Conclusion: resolved. Removed from Open Questions.

## Evaluation refinements (2026-12-23)

Changes applied to this property after the evaluation pass (see
`evaluation/synthesis.md`). Where this section differs from the text
above it, this section and the catalog entry are current.

- Implementability I7.7: token check gated on an end-of-document sentinel and a finished response.
- Fit 12: the SUT-side anchor is also true for splits between children; the workload narrows it with the server split offset.
- Wildcard W9: one WebKit run (Playwright build 2388) kept all text, but the definition landed after parsing, so the risky state was not reached. Firefox builds in the cache failed to launch. Question stays partial.
- Gap fill (streaming): a later run did reach the risky state in WebKit (Playwright build 2388, definition by `import()`; a parser-inserted `async` module did not define the element there until the response ended) and lost the text, as in Chromium. See properties/host-operations-during-streaming-conserve-content.md. The open question is now about Firefox only: `(partial: confirmed in Chromium and WebKit; Firefox not run)`.
- Self-review: the `Always` is limited to tokens placed inside element children. Bare text is dropped at every first render (authored-content-conserved) and an authored `<p>` can be overwritten when `example` is set (attribute-connect-order-commutes); without the limit this check would report those defects under its own message. For the host-operations property the search is scoped to the original element.
