# ADR-018: Keep the undefined host visible

**Date:** 2026-12-24

Supersedes [ADR-006](ADR-006-fouce-mitigation.md). Follows
`markdown-area`'s ADR-020.

## Context

ADR-006 had two layers against a flash of undefined content. The
stylesheet hid the element until it was defined, and a page could hide
itself until all of its components were.

The first layer does harm here. A page can put a fallback `<textarea>`
between the tags ([ADR-014](ADR-014-content-model.md)), so that people
can write and submit when the script never arrives. A rule that hides
`md-input:not(:defined)` hides that textarea, and leaves a form with a
field that nobody can see.

The second layer had a weakness too. Its timeout was in the module that
the page was waiting for. When that module was lost or threw, the
timeout did not run and the page stayed blank.

## Decision

**No rule in the stylesheet hides `md-input`** before it is defined.
Until the script arrives the page shows the fallback textarea, the plain
text, or the server's markup.

**The page guard belongs to the page.** It is not in the package. The
README recommends it for a page that wants its components to appear
together, and `example/index.html` shows it. It has these parts:

- A class on `<html>`, and an inline style that hides the page while the
  class is there.
- An inline classic script in the `<head>`, before the component script,
  that removes the class after two seconds, whatever happens to the
  module.
- A `<noscript>` style that shows the page when scripts are off.
- Optionally, code in the module that removes the class as soon as
  `md-input` is defined. It only reveals the page sooner.

## Consequences

An undefined host is always visible and its fallback textarea is always
usable.

Without a page guard, a page can show the plain content for a moment
before the toolbar appears, and the layout moves when it does. Server
markup avoids that without a guard.

The timer in the guard has to stay inline. In the module, or in a file
of its own, it can be lost together with the thing it guards against.
