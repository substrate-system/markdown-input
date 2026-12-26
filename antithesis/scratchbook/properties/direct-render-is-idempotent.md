# direct-render-is-idempotent

Calling `render()` (public in the TypeScript types) any number of times, at any point in the
lifecycle, gives the same DOM as connecting alone, and keeps authored
element children.

## What led here

`render` (`src/index.ts:101-108`) has no access modifier, so it is
public in the emitted declarations (`render(): void`), and it overwrites
`innerHTML` from `#slotted`. Capture happens only in `connectedCallback`
(`src/index.ts:52-56`). A call before the first connect renders an empty
list over the authored children, and the later connect then captures
that output as if it were authored.

## Observed (ran, headless Chromium shell 1255, built index.min.js)

- Connected `<md-input><em>a</em></md-input>`, `render()` x3:
  `innerHTML` identical. Satisfied after connect.
- `createElement('md-input')`, set `innerHTML = '<em>a</em>'`,
  `render()`, then append: after `render()` p=1 li=0 and zero `<em>`;
  after connect p=2 li=1 and still zero `<em>`. Violated before connect:
  the authored node is lost and the template nests.

## Failure scenario

A host or subclass calls `render()` to force a first paint on an element
it is still building. Content is lost with no error.

## Instrumentation (all MISSING, per existing-assertions.md)

- Workload: an operation "call `render()`" applicable to detached and
  connected instances, followed (once connected) by
  `assertAlwaysOrUnreachable(el.querySelectorAll('[data-wl-id]').length
  === authoredCount, "md-input direct render keeps authored elements",
  details)`. `AlwaysOrUnreachable` because the workload may choose not
  to issue direct renders.

No fault timing.

## Open Questions

- Is `render()` part of the public contract, or an internal hook that
  only the base class calls? If internal, drop this property. It is a
  method on an exported class with no private marker.
  `(needs human input)`

### Investigation Log

#### Is `render()` part of the public contract or an internal hook?

- Examined: README.md, docs/GLOSSARY.md, docs/adr/*, src/*, example/*, test/index.ts, package.json, CI workflows; `index.d.ts` and README of
  `@substrate-system/web-component`; the md-input declarations emitted in
  the throwaway build (`sut-copy/dist/src/index.d.ts`).
- Found: the base declares `abstract render():any` and md-input emits
  `render(): void`, neither `protected` nor `private`. ADR-001 says every
  component must implement `render` and that the base
  `connectedCallback` calls it. The md-input README "API" section does
  not list methods.
- Not found: any statement that `render()` is public API or internal, or
  that consumers may or may not call it.
- Conclusion: `(needs human input)`.
