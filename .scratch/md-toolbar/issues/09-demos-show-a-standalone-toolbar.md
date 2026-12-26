# 09: The demos show a standalone toolbar

**What to build:** A reader of the demo sees what the new element is
for. The client demo gets a section with a standalone
`<md-toolbar for>` that holds three authored buttons, beside a bare
`<markdown-area>`. The server demo shows the same pair, rendered
through `MdToolbar.render()` and taken over by the hydrate build.

See "Documents" in `.scratch/md-toolbar/spec.md`.

**Blocked by:** 02, 06, 08

**Touches:** `example/index.html`, `example/index.ts`,
`example-ssr/page.ts`, `example-ssr/client.ts`, `example-ssr/server.ts`,
`test/_package.d.ts`

**Status:** ready-for-agent

## Acceptance criteria

- [ ] The page of `npm start` has a section with a standalone toolbar of
      three command buttons and a bare editor that its `for` names.
- [ ] A click on each of the three buttons formats the bare editor.
- [ ] The three buttons are one tab stop, and the arrow keys move
      between them.
- [ ] The page of `npm run start:ssr` has the same pair in the HTML that
      the server sends, written through `MdToolbar.render()` with three
      `buttonHtml()` children.
- [ ] On that page the toolbar works after the client script loads, and
      the console shows no error.
- [ ] The existing sections of both demos work as before, and the page
      guard in `example/index.html` is unchanged.
- [ ] `node --test test/chaos/host-env-demo.test.ts
      test/chaos/host-env-demo-ssr.test.ts` passes on Chromium.
- [ ] `npm test` and `npm run lint` exit 0.

## Notes

- Do not write tests that read the demo's text. The criteria above are
  checked by hand in a browser, and by the two chaos files that already
  load the demos.
- `example-ssr/` imports the package by name and needs a build:
  `npm run start:ssr` does both, on port 8889 or `PORT`. Its files
  import each other as `./name.ts`.
- `test/_package.d.ts` declares the package for `example-ssr/`. Add the
  exports that the demo uses and that ticket 07 did not add.
- `copyRepo()` in the chaos suite copies the files git knows, so
  `git add` a new file before you run the two chaos files.
- Change only what the new section needs in `example/style.css`, or
  nothing.
- Stop every server you start.
