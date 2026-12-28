# ADR-024: Render an `<md-toolbar>` and an editor into light DOM

**Date:** 2026-12-26

Supersedes [ADR-012](ADR-012-light-dom-refs.md). Follows
`markdown-area`'s ADR-003 and ADR-010.

## Context

ADR-012 chose light DOM, so that a page can style the element with its
own CSS, and labels and form relationships work without crossing a shadow
boundary. It also chose to render at most once, because an editor holds
text that a user typed, and not at all when the markup came from a server.
Neither reason has changed.

What has changed is the toolbar. It was an element with
`role="toolbar"`, and is now an `<md-toolbar>`
([ADR-023](ADR-023-md-toolbar-element.md)).

## Decision

`<md-input>` renders into light DOM. The render function in
`src/render.ts` returns two children of the host:

1. the toolbar, one `<md-toolbar>`
2. the editor, one `<markdown-area>`

Both are declared as `r.one` refs in `src/element.ts`, with selectors
that match only children of the host:

```ts
toolbar: r.one<MdToolbarElement>(':scope > md-toolbar'),
editor: r.one<MarkdownAreaElement>(':scope > markdown-area')
```

The refs are how `microtags` tells server markup from a host that it has
to render. When a host connects and both refs resolve, the host is
rendered already, and it upgrades in place. When the host is empty, or
has content and a ref does not resolve, the render function runs once.
There is no attribute or comment that marks a rendered host.

The render function writes the toolbar through `MdToolbar.render()`, with
its nine buttons, `role`, `aria-label` and, with `input-id`,
`aria-controls`. The toolbar's setup then has nothing to write.

`<md-toolbar>` renders into light DOM too. It declares no refs, so a
toolbar with any content is left as it is, and only an empty one is
rendered. It is defined before `<md-input>`.

## Consequences

Server markup, a clone of a rendered host and rendered markup that was
parsed again all have both children, so none of them is rendered again.
The same holds for a host that is moved.

A page can find the parts with `querySelector`, and its CSS reaches them.
The toolbar's stylesheet scopes its rules under `md-toolbar`, because
nothing else keeps them from leaking.

The hydrate build has no render function
([ADR-020](ADR-020-conditional-builds.md)). There, an `<md-input>` with a
ref that does not resolve throws the missing-refs error of `microtags`.

Server markup from 0.0.1 has a `<span role="toolbar">`, which the ref
does not match. A newer client treats such a host as one that lost its
toolbar ([ADR-022](ADR-022-host-that-lost-a-part.md)) and builds it again.
Server markup and the client script must come from the same version.

Rendered markup has no block element. In HTML text a `<div>` closes a
`<p>` around the host, which would split it. A custom element does not.
