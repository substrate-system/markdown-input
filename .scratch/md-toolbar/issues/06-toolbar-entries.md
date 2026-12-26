# 06: The `./toolbar` and `./toolbar/generic` entries

**What to build:** A page with a bare `<markdown-area>` imports
`@substrate-system/md-input/toolbar` and loads only the toolbar. The
entry resolves by export condition, as the existing entries do: a
server build with `MdToolbar.render()` for Node and Workers, a client
build for the browser, and a hydrate build with no render code.
`./toolbar/generic` is the same with no signal engine registered. The
main entries export the toolbar's names too, so a page that already
imports `<md-input>` needs no second import.

See "Entry points and files" in `.scratch/md-toolbar/spec.md`.

**Blocked by:** 02, 05

**Touches:** `src/toolbar.ts` (new: the client entry, engine first),
`src/toolbar-server.ts`, `src/toolbar-hydrate.ts`,
`src/toolbar-generic.ts`, `src/toolbar-generic-server.ts`,
`src/toolbar-generic-hydrate.ts` (all new), `src/define-full.ts` and
`src/define-hydrate.ts` (export the toolbar's names), `package.json`
(`exports`, `build-esm:min`), `scripts/build-cjs.mjs` (`esmOnly`),
`test/dist.ts` (`ENTRIES` and the code of its consumers),
`test/generic.ts`

**Status:** ready-for-agent

## Acceptance criteria

- [ ] `./toolbar` resolves to `dist/toolbar-server.js` under no
      condition, `node` and `workerd`, to `dist/toolbar.js` under
      `browser`, and to `dist/toolbar-hydrate.js` under `hydrate`.
      `./toolbar/generic` resolves the same way to the
      `toolbar-generic` files. The conditions are in the order of the
      existing entries.
- [ ] The server and client builds of both entries export `MdToolbar`
      with `render` and `renderParts`, `COMMANDS` and `buttonHtml`, and
      `MdToolbar.render({})` returns a string.
- [ ] The hydrate builds export `MdToolbar` without `render` and
      `renderParts`, export neither `COMMANDS` nor `buttonHtml`, and
      register no render support.
- [ ] `require()` of each entry loads its server build. Only the server
      builds have `.cjs` and `.d.cts` files.
- [ ] Every condition of both entries has its own types and its own
      module.
- [ ] A TypeScript consumer of each entry type-checks under `bundler`
      and `node16`, as an ES module and as CommonJS: `MdToolbar.render()`
      returns a string, a prop of the wrong type is an error, and the
      element's type is exported. Under `hydrate` the types say there is
      no `render`.
- [ ] `min/toolbar`, `min/toolbar-hydrate`, `min/toolbar-generic` and
      `min/toolbar-generic-hydrate` load as ES modules. Only the client
      ones have `render`.
- [ ] No shipped toolbar module imports
      `@substrate-system/markdown-area` at run time.
- [ ] `./toolbar/generic` loads no signal engine, and `./toolbar` loaded
      with `.` shares one engine with it.
- [ ] `.` and `./generic` export the same toolbar names as their own
      build of the toolbar entry, and `MdToolbar` from `.` is the class
      that `./toolbar` exports.
- [ ] On another signal engine, a standalone toolbar renders its nine
      buttons and a click formats its target.
- [ ] `npm test` exits 0.

## Notes

- `./toolbar` resolves today through the `./*` wildcard to the old
  helper module. Ticket 05 deleted that module. Put the two explicit
  exports before `./*`.
- `./toolbar` registers the Preact engine first, as `src/index.ts`
  does. The `toolbar-generic` modules never import `src/engine.js`.
- A client or hydrate entry goes in `esmOnly` in
  `scripts/build-cjs.mjs` and in `build-esm:min`. A hydrate entry goes
  in the `esbuild` call that has `--conditions=hydrate`. A server entry
  goes in neither.
- The per-entry checks in `test/dist.ts` name `MdInput` in the code they
  run. Give each row of `ENTRIES` the class it exports, so the same
  checks run for the toolbar rows.
- `test/generic.ts` is a bundle of its own. It imports
  `_alien-engine.js` before any element.
- The literal entry lists of the chaos package suites are updated in
  ticket 11, and `test/_package.d.ts` in tickets 07 and 09.
