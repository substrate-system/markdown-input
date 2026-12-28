# ADR-020: Ship server, client and hydrate builds by export condition

**Date:** 2026-12-24

Supersedes [ADR-007](ADR-007-dual-format-distribution.md). Follows
`markdown-area`'s ADR-029 and ADR-031.

## Context

The template shipped one build in two formats. `<md-input>` has three
kinds of consumer that need different code: a server that renders
markup, a browser that renders and upgrades, and a browser where every
host comes from a server and the render code is dead weight.

`<markdown-area>` has the same three builds behind one import path. The
build of `<md-input>` that a consumer gets has to bring the matching
build of the editor.

## Decision

### Builds

| Build | `.` | `./generic` | `MdInput.render` | Format |
| --- | --- | --- | --- | --- |
| Server | `server` | `generic-server` | yes | ESM, CommonJS |
| Client | `index` | `generic` | yes | ESM |
| Hydrate | `hydrate` | `generic-hydrate` | no | ESM |

The server and client builds also have `MdInput.renderParts`. The
hydrate build has neither static, and its types say so. An empty
`<md-input>` is a usage error there, and throws the missing-refs error
of `microtags`.

`./generic` has the same three builds and registers no signal engine
([ADR-010](ADR-010-microtags-builder.md)).

The toolbar has two entries of its own
([ADR-023](ADR-023-md-toolbar-element.md)), with the same three builds:

| Build | `./toolbar` | `./toolbar/generic` | `MdToolbar.render` | Format |
| --- | --- | --- | --- | --- |
| Server | `toolbar-server` | `toolbar-generic-server` | yes | ESM, CommonJS |
| Client | `toolbar` | `toolbar-generic` | yes | ESM |
| Hydrate | `toolbar-hydrate` | `toolbar-generic-hydrate` | no | ESM |

Their server and client builds also export `COMMANDS` and `buttonHtml`.
The hydrate builds export neither. An empty `<md-toolbar>` is no error
there, and stays empty. None of these modules loads the editor.

`.` and `./generic` export what their own build of the toolbar entry
exports, so a page that imports one of them needs no toolbar entry.

### Conditions

`.`, `./generic`, `./toolbar` and `./toolbar/generic` resolve through
these conditions, in this order:

1. `workerd` -> server
2. `hydrate` -> hydrate
3. `browser` -> client
4. `node` -> server
5. `import` -> server
6. `require` -> server

The order matters, because the first match wins. `hydrate` is before
`browser`, so a bundler that sets both gets the hydrate build. `workerd`
is first, so a Worker always gets the server build. A consumer that sets
none of them gets the server build, which loads without a DOM.

Every condition has its own `types`. The server build has `.d.cts` types
for `require`.

CommonJS is for the server build only. Browser code goes through a
bundler or a `<script type="module">`, and both take ESM.

### Other paths

- `./css` and `./min/css` are the stylesheet, which includes the
  toolbar's and the editor's.
- `./toolbar/css` and `./min/toolbar/css` are the toolbar's stylesheet
  alone.
- All four have a `types` condition, so that an import for the side
  effect type-checks.
- `./min/*` holds the minified client and hydrate builds, bundled, as
  ESM only.
- `./package.json` is exported.
- `./*` reaches a file of `dist/` by name, for a tool that cannot set a
  condition.

### Dependencies

The runtime dependencies are exactly what the shipped code imports:
`@substrate-system/markdown-area`, `microtags` and
`@preact/signals-core`. The default entry does not load `preact`.

### Build and release

Compiled output stays out of git, and `files` limits the tarball to
`dist/`. A build that fails removes `dist/`, so that a partial one
cannot be published.

The release order is that of ADR-007. `npm version` runs it:

1. `preversion` lints the code and the stylesheet.
2. `version` updates the README's table of contents and the changelog.
3. `postversion` pushes the commit and the tag, then publishes.
4. `prepublishOnly` builds, as part of the publish.

## Consequences

One import works everywhere. A page that only hydrates sets one bundler
condition and changes no import.

Twelve builds and their types are many paths that can break without an
error at build time. `test/dist.ts` resolves and loads each of them in a
fresh process ([ADR-021](ADR-021-test-seams.md)).

A caret range on a `0.0.x` version matches that version only, so a new
`markdown-area` release needs an edit to `package.json`.

### Accepted release-order faults

The tag is pushed before the package is built and published. A release
that fails in between leaves a public tag with no package. The chaos
suite reported three ways to get there, in `.scratch/archive/faults/`:

- `release-tag-implies-published-version--build`: the build fails after
  the push.
- `release-tag-implies-published-version--branch`: the remote branch has
  moved ahead, so the tag is accepted and the branch is rejected.
- `release-tag-implies-published-version--registry`: the registry
  refuses the publish.

The owner decided on 2026-12-23 to keep the order and accept all three.
The tests for them were removed. To recover, publish by hand from the
tagged commit, or release the next version. Running `npm version` again
does not repair the stranded one, because it always moves to a new
version.
