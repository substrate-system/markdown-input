# On a slow CPU the same failing test turns from red to green

- **Property:** `green-test-run-means-assertions-ran` -- if the test command exits 0, every registered test ran to completion, at least one assertion was evaluated and none failed
- **Catalog status:** violated
- **Kind:** chaos
- **Severity:** High, the verdict of a broken component depends on machine speed
- **Engines:** chromium: reproduced, webkit: not run (`npm test` only uses chromium)
- **Test file:** `test/chaos/tooling.test.ts`
- **Test id:** `green-test-run-means-assertions-ran-throttled`

## Repro

```sh
CHAOS_REPRO='green-test-run-means-assertions-ran-throttled=AAIAAAAACgEAAAABAAoBAAAADA==' node --test test/chaos/tooling.test.ts
```

## Hegel blob

`AAIAAAAACgEAAAABAAoBAAAADA==`

Trace: `.scratch/faults/traces/green-test-run-means-assertions-ran-throttled.hegel.txt`

## Minimal counterexample

```ts
const cpuSlowdown_1 = 12;
```

## Observed

The test does about 200 ms of plain computation in 20 steps, waits for no
timer of its own, and then fails. At full speed `npm test` exits 1 with
`not ok 1`. With the CPU slowed 12 times (16 in the script) it exits 0,
with no assertion and no plan in the output.

## Expected

A failing test is red at any speed. The catalog names CPU throttling as a
way to cross the cutoff and marks it "not run"; this is that run.

## Cause

The cutoff in
`node_modules/@substrate-system/tapout/dist/test-runner.html` is wall-clock
time since the last log line, so slow progress looks the same as being
done. See `green-test-run-means-assertions-ran.md`.

## Fault injection

Script: `.scratch/faults/inject/green-test-run-means-assertions-ran--cpu-throttle.ts`. Run it with
`node .scratch/faults/inject/green-test-run-means-assertions-ran--cpu-throttle.ts`. It exits 1 when the
fault reproduces.

The script starts the browser of `tapout` with a DevTools port and slows the
page with `Emulation.setCPUThrottlingRate`. The mechanism is `runThrottled`
in `test/chaos/tooling/lib.ts`.

```ts
/**
 * Runs one failing test with `npm test` in a throwaway copy of the
 * repo, first at full CPU speed and then slowed 16 times through the
 * DevTools protocol. Exits 1 when the slow run passes without having
 * evaluated the assertion.
 *
 * Usage: node <this file> [slowdown]
 */
import { discard } from '../../../test/chaos/package/lib.ts'
import { Project, runThrottled } from '../../../test/chaos/tooling/lib.ts'

const slowdown = Number(process.argv[2] ?? 16)
const project = new Project()
try {
    let last
    for (const rate of [1, slowdown]) {
        last = await runThrottled(project, rate)
        console.log(`CPU slowed ${rate}x: npm test exit ${last.code}, ` +
            `${last.ok} ok, ${last.notOk} not ok, ` +
            `plan ${last.plan === null ? 'missing' : '1..' + last.plan}`)
    }
    process.exitCode = last!.code === 0 && last!.notOk === 0 ? 1 : 0
} finally {
    discard(project.repo.base)
}
```

## Notes

Slowdowns between 1 and 12 are left out of the generator on purpose: near
the cutoff the outcome would depend on the machine. The test page waits
until the throttle is applied before it starts to compute, so the
slowdown is the only difference between the two runs.
