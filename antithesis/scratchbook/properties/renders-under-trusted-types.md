# renders-under-trusted-types

## What led here
`render` assigns a plain string to `innerHTML` (src/index.ts:102). The
component creates no Trusted Types policy. A host page with
`require-trusted-types-for 'script'` blocks that sink.

## Invariant
On a page that enforces Trusted Types, a connected `md-input` renders its
template and throws nothing, and the component causes no CSP violation.

## What was run
`scratchpad/exp-pd-security/run.mjs`, response header
`content-security-policy: require-trusted-types-for 'script'`, built
minified bundle. With a child and without one: `md-input` was defined,
`innerHTML` kept only what was authored (`<em>k</em>`, or empty), and the
console showed a `TrustedHTML` block plus an uncaught `TypeError` from
`render`. Because the throw leaves `connectedCallback`, the
MutationObserver at src/index.ts:61-69 is not created (from reading).
Authored children are not lost, since the sink rejects before writing.
The FOUCE layers treat the element as defined, so it is shown unrendered.

Current code: VIOLATED (observed, Chromium only).

## Instrumentation (all MISSING)
- Workload: on a TT-enforcing page, listen for
  `securitypolicyviolation` and `error`;
  `assertAlways(rendered && violations === 0, 'md-input renders under
  enforced Trusted Types')`.
- `assertReachable('workload connected md-input on a Trusted Types
  page')` so the branch is known to run.

## Antithesis angle
Environment set up by the workload page. No fault timing needed.

## Open Questions

- Are Trusted Types hosts a supported target? If not, this becomes a
  documented limitation and the property should assert only that authored
  content survives (which was observed to hold here).
  `(needs human input)`
- May the fix path be a named policy that the host must allow-list? It
  matters because a policy that passes strings through would satisfy this
  property while leaving attribute-value-stays-inert violated.
  `(needs human input)`

## Additional evidence (focus: Failure Recovery)

A throw from the `innerHTML` setter leaves partial state: `#slotted` is
already filled. In the same failed state the change handler writes into
the first authored `<p>` (src/index.ts:95-98). After the fault clears, a
reconnect renders the old snapshot and drops later edits (ran it with a
patched setter, not a real policy). See
`failed-connect-recovery-keeps-current-content`.

### Investigation Log

#### Are Trusted Types hosts a supported target?

- Examined: README, `docs/adr/`, `docs/GLOSSARY.md`, `src/`, `_public/_headers`, `package.json`; searched for `trusted types`, `csp`, `content-security`.
- Found: No mention. ADR-003 decides that components render by assigning `this.innerHTML`, so the sink is deliberate, but it says nothing about CSP. `_public/_headers` sets only `X-Robots-Tag`.
- Not found: Any statement of supported host policies.
- Conclusion: Needs human input.

#### May the fix be a named policy the host must allow-list?

- Examined: Same files; `src/index.ts` for any existing policy.
- Found: The component creates no policy and no doc discusses one.
- Not found: Any constraint on what the component may ask of a host.
- Conclusion: Needs human input.

## Evaluation refinements (2026-12-23)

Changes applied to this property after the evaluation pass (see
`evaluation/synthesis.md`). Where this section differs from the text
above it, this section and the catalog entry are current.

- Wildcard W6: priority rationale restated as severity and narrowness.
- Wildcard W7: the entry now states that the property disagrees with ADR-003, which prescribes rendering by assigning `this.innerHTML`.
