# 03: An active button has the full border, a hovered one a lighter one

**What to build:** A user sees which formats are on. A button with
`aria-pressed="true"` has the `currentcolor` border that a button
under the pointer has today. A button under the pointer gets a lighter
border instead, so the two can be told apart. An active button under
the pointer keeps the full border, and a disabled button has none.

See "Stylesheet" in `.scratch/toolbar-active-state/spec.md`.

**Blocked by:** None

**Touches:** `src/toolbar.css`

**Status:** ready-for-agent

## Acceptance criteria

- [ ] The button rule in `src/toolbar.css` has a nested
      `[aria-pressed="true"]` rule with `border-color: currentcolor`.
- [ ] The hover rule has `border-color: color-mix(in srgb, currentcolor
      40%, transparent)`.
- [ ] A button that is both pressed and under the pointer has the full
      `currentcolor` border.
- [ ] A disabled button has a transparent border, whatever its
      `aria-pressed` says, pressed and under the pointer included.
- [ ] The focus outline rule is unchanged.
- [ ] After `npm run build`, the built toolbar stylesheet and the built
      main stylesheet, plain and minified, still hold `color-mix(` with
      `currentcolor`. No build step replaced it with a fixed color.
- [ ] `npx stylelint src/*.css` exits 0.
- [ ] `npm test` exits 0.

## Notes

- No test is written for this ticket. The project rules forbid tests
  that check CSS. Verify the criteria by reading the built files and
  by looking at the demo (`npx vite --open false --port <port>
  --strictPort`), with `aria-pressed="true"` written on a button by
  hand if ticket 01 is not merged yet. Stop the server afterwards.
- Not prototyped: that `lightningcss` keeps `color-mix()` with
  `currentcolor` as it is. It cannot be worked out ahead of time,
  because `currentcolor` is known only on the page. If a build lowers
  or drops it, say so in a comment here before changing the build.
- The rules need no new variable. Do not add a class or a `data-`
  attribute for the state.
- stylelint wants `currentcolor` in lower case.
- The order of the nested rules decides which border wins. The
  disabled rule stays last of the border rules.
- Change nothing else in the stylesheet, and nothing in
  `src/index.css`.
- No rule for forced colors, and no filled background. Both are out of
  scope.
