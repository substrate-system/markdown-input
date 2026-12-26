# release-tag-implies-published-version

## What led here

Lifecycle Transitions lens, the package release lifecycle. ADR-007
(`docs/adr/ADR-007-dual-format-distribution.md:36-38`) says "`npm
version` alone performs a full release: lint, document, tag, push,
build, publish" and that publishing unbuilt code takes deliberate effort.

## Code

`package.json` scripts, in the order npm runs them:

1. `preversion`: `npm run lint && stylelint src/*.css`
2. (npm writes the new version into `package.json`)
3. `version`: `npm run toc && auto-changelog ... && git add
   CHANGELOG.md README.md`
4. (npm commits and creates an annotated tag)
5. `postversion`: `git push --follow-tags && npm publish`
6. `prepublishOnly`: `npm run build` (inside `npm publish`)

The first time anything is built is step 6, after the tag is already
public. No step runs `npm test`. There is no `publishConfig` in
`package.json`.

## Property

Whenever the remote holds a release tag `vX` once a release attempt has
finished, the registry holds version `X`, built completely from the
tagged commit, and the tagged commit is on the release branch.

## Failure scenarios

1. Build fails at step 6. Push already happened. Publish aborts. Remote
   has the commit and tag, registry has nothing. The current tree would
   do this once `preversion` passes: the build exits 2 (ran the build in
   a scratch copy), and `preversion` currently fails on stylelint
   (reported as run in sut-analysis.md), which is what hides it today.
2. `npm publish` fails for a registry reason (network fault, auth, OTP,
   access). Same stranded tag. Running `npm version patch` again bumps to
   the next version, so `X` is never published unless someone runs
   `npm publish` by hand.
3. The release branch is behind the remote. `git push --follow-tags` is
   not atomic: the tag is accepted and the branch is rejected. `&&` then
   skips publish. The remote holds a tag for a commit that is not on
   `main`.

## What was run

No release or publish command was run.

Scenario 3 was reproduced with scratch repositories only
(`exp-pd-lifecycle/git`, a local bare remote and two clones, global git
config disabled): `git push --follow-tags` printed
`* [new tag] v1.0.0 -> v1.0.0` and `! [rejected] main -> main`, exit 1;
the bare remote then listed `v1.0.0` while its `main` lacked the commit.

Scenarios 1 and 2 are from reading the scripts and npm's hook order.

## Current status

Violated by design of the hook order (scenario 3 mechanism ran in
scratch git; 1 and 2 read). The release as a whole has not been executed.
Today it would stop earlier, at `preversion`.

## Suggested check (MISSING from the codebase, per existing-assertions.md)

Release harness, run only against throwaway infrastructure: a copy of the
repo, a bare git remote, and a stub npm registry in its own container.
Drive `npm version patch`, then:

- `assertAlways(!remoteHasTag(v) || registryHas(v), 'every pushed release
  tag has a published version')`, checked after the attempt finishes.
- `assertSometimes(publishFailedAfterPush, 'release attempt failed after
  the tag was pushed')` to confirm the failure window is reached.
- `assertSometimes(releaseCompleted, 'release attempt published and
  pushed')` so the first assertion is not satisfied only by releases that
  never get past `preversion`.

The registry must be pointed at the stub explicitly and no real
credentials may be present.

## Antithesis angle

Network faults between the client container and the git and registry
containers hit the gap between push and publish. A concurrent commit to
the remote (a second writer) produces scenario 3. The build failure needs
no faults.

## Open Questions

- Is releasing in scope for Antithesis testing at all? It is developer
  tooling, not the shipped component. A no would move this to a plain
  review item and drop it from the catalog. `(needs human input)`
- Is "tag without package" acceptable and repaired by hand? A yes would
  weaken the invariant to "eventually published or tag removed".
  `(needs human input)`
- Is the first publish of this scoped package expected to be public?
  Scoped packages default to restricted access, and no `publishConfig` or
  `--access` is set in the repo. If public is intended, the first publish
  is likely to fail or come out restricted (npm behavior from general
  knowledge, not checked here). `(partial: README tells anyone to
  npm i it, so public is intended; npm config outside the repo is
  unknown)`
- Should a release require tests? `preversion` runs lint only, so a
  component that fails its test can be released. `(needs human input)`

### Investigation Log

#### Is releasing in scope for Antithesis testing?

- Examined: ADR-007, README, AGENTS.md, `sut-analysis.md`,
  `deployment-topology.md`.
- Found: ADR-007 claims `npm version` alone performs a full release. The
  topology has no git remote or registry container.
- Not found: a statement on test scope for release tooling.
- Conclusion: needs human input. If it stays in, the topology needs the
  two extra services the suggested check describes.

#### Is "tag without package" acceptable and repaired by hand?

- Examined: ADR-007, `package.json` scripts, CI workflows,
  `CHANGELOG.md`.
- Found: ADR-007 says there is no separate release script and describes
  only the success path.
- Not found: any recovery procedure or retry step.
- Conclusion: needs human input.

#### Is the first publish expected to be public?

- Examined: README, `package.json`, `.npmrc`, `LICENSE` reference.
- Found: README shows `npm i -S @substrate-system/markdown-input` and
  npm size badges; ADR-007 says compiled code reaches npm. `.npmrc` sets
  only `package-lock=false`; there is no `publishConfig`.
- Not found: the publisher's user-level npm settings, which are outside
  this directory.
- Conclusion: partial.

#### Should a release require tests?

- Examined: ADR-007, ADR-008, `package.json` hooks,
  `.github/workflows/nodejs.yml`.
- Found: ADR-007 lists the gates as lint and build. CI runs `npm test`
  on every push, so it would run on the pushed tag, but it does not gate
  the `npm publish` in `postversion`.
- Not found: a statement that tests are deliberately left out.
- Conclusion: needs human input.

## Evaluation refinements (2026-12-23)

Changes applied to this property after the evaluation pass (see
`evaluation/synthesis.md`). Where this section differs from the text
above it, this section and the catalog entry are current.

- Implementability I4 and fit 10: marked not runnable in the planned topology (no git remote or stub registry). Both `Sometimes` anchors are unreachable today because the `preversion` stylelint step fails before any tag is created. (The build first runs in `prepublishOnly`, after the tag is pushed, so the build failure is part of the violation and not what blocks it. The catalog status now reads "violated by hook order, from reading", masked today by stylelint.)
- Wildcard W7: the entry now states that tagging before building is the order ADR-007 documents.
