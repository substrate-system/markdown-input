# ADR-017: Emit no custom events in v1

**Date:** 2026-12-24

Supersedes [ADR-005](ADR-005-namespaced-events.md). Follows
`markdown-area`'s ADR-015.

## Context

The template emitted namespaced custom events from the host. For this
element the only thing to report is that the text changed, and the
editor reports that already, with the native events a `<textarea>`
fires. An `md-input:change` beside them would tell a page the same thing
twice.

## Decision

The host emits no events of its own in v1.

The editor's native `input` and `change` events bubble through the host.
A page listens on the host, on the editor or on the form. The target of
the event is the editor:

```ts
document.querySelector('md-input').addEventListener('input', ev => {
    console.log(ev.target.value)
})
```

A click on a toolbar button that changes the value fires one `input`
event, from the editor's `format()`.

The editor's one custom event, `markdown-area:submit` on Ctrl+Enter or
Cmd+Enter, bubbles through the host too. It keeps the editor's name.

## Consequences

A listener written for a `<textarea>` works, as long as it reads the
value from `ev.target` and not from `ev.currentTarget`.

A page cannot tell from the event whether the user typed or used the
toolbar.

If a later version needs an event of its own, it is named with the tag
as its prefix, `md-input:<name>`, as `markdown-area` does.
