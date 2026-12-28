import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import net from 'node:net'
import path from 'node:path'
import * as gs from '@hegeldev/hegel/generators'
import { property } from './harness/index.ts'
import { copyRepo, discard, npm, remember, tail } from './package/lib.ts'
import {
    judgeGreen,
    outputFrom,
    Project,
    RUN_LIMIT_MS,
    runThrottled
} from './tooling/lib.ts'
import type { Tap } from './tooling/lib.ts'

/**
 * Properties of the project's own test command, `npm test`.
 *
 * `tapout` ends a run when the TAP plan is printed, or fails it at its
 * `--timeout`. Delays are drawn as a percentage of that timeout, and the
 * sum of a suite's delays stays clear of it on both sides, so machine
 * load does not decide a case. Every run writes its files into the same
 * copy of the repo, so `Project` runs them one at a time.
 */

let project:Project
const reached = new Set<string>()

before(() => { project = new Project() })
after(() => discard(project?.repo.base))

type Act = 'fail'|'throw'|'hang'|'absent'|'pass'

interface Step {
    act:Act;
    /** Wait before the act, as a percentage of the timeout. */
    delay:number;
}

interface Suite {
    steps:Step[];
    timeout:number;
}

const BODY:Record<Act, string> = {
    fail: "t.ok(false, 'broken')",
    throw: "throw new Error('broken')",
    hang: 'await new Promise(() => {})',
    absent: "t.ok(await waitFor('never-there'), 'found')",
    pass: "t.ok(true, 'fine')"
}

const runSteps = remember(({ steps, timeout }:Suite) => {
    const source = [
        "import { test } from '@substrate-system/tapzero'",
        "import { waitFor } from '@substrate-system/dom'",
        'void waitFor',
        ...steps.map(({ act, delay }, i) => {
            const ms = Math.round(timeout * delay / 100)
            return `test('test ${i}', async t => {
                await new Promise(resolve => setTimeout(resolve, ${ms}))
                ${BODY[act]}
            })`
        })
    ].join('\n')
    return project.runSuite(source, { args: ['--timeout', String(timeout)] })
})

/** Red exactly when a step fails, throws or is not done in time. */
function judgeSteps (steps:Step[], tap:Tap) {
    judgeGreen(tap)
    const broken = steps.some(({ act, delay }) => {
        return act !== 'pass' || delay > 100
    })
    if (broken && tap.code === 0) {
        throw new Error('a failing suite exited 0:\n' + tail(tap.out))
    }
    if (!broken && tap.code !== 0) {
        throw new Error('a passing suite failed:\n' + tail(tap.out))
    }
}

// Three steps with an early delay end by half of the timeout. A step
// with a late one is still waiting when the timeout comes.
const early = gs.integers({ minValue: 0, maxValue: 16 })
const late = gs.integers({ minValue: 150, maxValue: 250 })
const timeouts = gs.sampledFrom([4000, 6000])

// A case is one whole `npm test`. Machine load decides how long that
// takes, so a property gets the time its cases can take at the most.
const timeFor = (cases:number) => cases * RUN_LIMIT_MS

const FAILED_AFTER_WAIT = 'a step failed after a wait'
const PASSED_AFTER_WAIT = 'a passing suite waited'
const PAST_TIMEOUT = 'a step was due after the timeout'

// `npm test` exits 0 exactly when every registered test ran to the end
// and no assertion failed. Evidence: catalog, ADR-008 ("a suite that
// passes wrongly is worse than no suite").
property('a green run means the assertions ran', {
    id: 'green-test-run-means-assertions-ran',
    property: 'green-test-run-means-assertions-ran',
    cases: 15,
    timeoutMs: timeFor(15)
}, async tc => {
    const steps = tc.draw(gs.arrays(gs.record({
        act: gs.sampledFrom(Object.keys(BODY) as Act[]),
        delay: gs.oneOf(early, late)
    }), { minSize: 1, maxSize: 3 }), 'steps')
    const timeout = tc.draw(timeouts, 'timeout')
    if (steps.some(step => step.delay > 100)) reached.add(PAST_TIMEOUT)
    judgeSteps(steps, await runSteps({ steps, timeout }))
})

// The same for suites in which every step is due in time, so that the
// verdict is about the acts and not about the timeout.
property('a suite that ends in time gets the right verdict', {
    id: 'green-test-run-means-assertions-ran-prompt',
    property: 'green-test-run-means-assertions-ran',
    cases: 15,
    timeoutMs: timeFor(15)
}, async tc => {
    const steps = tc.draw(gs.arrays(gs.record({
        act: gs.sampledFrom(['fail', 'throw', 'pass', 'pass'] as Act[]),
        delay: early
    }), { minSize: 1, maxSize: 3 }), 'steps')
    const timeout = tc.draw(timeouts, 'timeout')
    if (steps.some(step => step.act !== 'pass' && step.delay > 0)) {
        reached.add(FAILED_AFTER_WAIT)
    }
    if (steps.every(step => step.act === 'pass' && step.delay > 0)) {
        reached.add(PASSED_AFTER_WAIT)
    }
    judgeSteps(steps, await runSteps({ steps, timeout }))
})

// Every run writes into the one copy. A test that gives up at its time
// limit leaves its runs going, so a run waits for the one before it.
// Both runs here are new ones: a remembered result would show nothing.
test('runs asked for together each get their own verdict', {
    skip: !!process.env.CHAOS_REPRO
}, async () => {
    const suite = (body:string) => `
        import { test } from '@substrate-system/tapzero'
        test('together', t => { ${body} })`
    const [green, red] = await Promise.all([
        project.runSuite(suite(BODY.pass)),
        project.runSuite(suite(BODY.fail))
    ])
    assert.equal(green.code, 0, tail(green.out))
    assert.equal(green.ok, 1, tail(green.out))
    assert.notEqual(red.code, 0, tail(red.out))
    assert.equal(red.notOk, 1, tail(red.out))
})

// The properties above draw an explicit `--timeout`, so they need the
// arguments to reach the runner.
test('npm test passes its arguments to the runner', {
    skip: !!process.env.CHAOS_REPRO
}, async () => {
    const green = await runSteps({
        steps: [{ act: 'pass', delay: 0 }],
        timeout: 4000
    })
    assert.equal(green.code, 0, tail(green.out))
    assert.equal(green.ok, 1, tail(green.out))

    // The script's own timeout is a minute, so an early end is ours. The
    // page says how long it has lived, because the time of the whole
    // command is mostly that of the builds and type checks.
    const hung = await project.runSuite(`
import { test } from '@substrate-system/tapzero'
test('hangs', async () => {
    for (;;) {
        console.log('# alive ' + Math.round(performance.now()))
        await new Promise(resolve => setTimeout(resolve, 250))
    }
})
`, { args: ['--timeout', '4000'] })
    assert.notEqual(hung.code, 0)
    assert.match(hung.out, /timed out/i)
    const lived = Array.from(hung.out.matchAll(/# alive (\d+)/g))
        .map(([, ms]) => Number(ms))
    assert.ok(lived.length > 0, 'the suite ran:\n' + tail(hung.out))
    assert.ok(Math.max(...lived) < 45_000, 'ended on the given timeout')
})

/**
 * Listen on a port, once whoever has it lets go. The port must be held
 * here: another program could release it in the middle of the run.
 */
async function holdPort (port:number):Promise<net.Server> {
    const deadline = Date.now() + 5 * 60_000
    for (;;) {
        const server = net.createServer(socket => socket.destroy())
        try {
            await new Promise<void>((resolve, reject) => {
                server.once('error', reject)
                server.listen(port, resolve)
            })
            return server
        } catch (err) {
            const { code } = err as NodeJS.ErrnoException
            if (code !== 'EADDRINUSE' || Date.now() > deadline) throw err
            await new Promise(resolve => setTimeout(resolve, 250))
        }
    }
}

// The runner picks a free port for each run. 8123 is the port it had
// before 0.1, and other programs may hold it.
test('npm test does not wait for port 8123', {
    skip: !!process.env.CHAOS_REPRO
}, async () => {
    const other = await holdPort(8123)
    try {
        const tap = await runSteps({
            steps: [{ act: 'pass', delay: 1 }],
            timeout: 6000
        })
        assert.equal(tap.code, 0, tail(tap.out))
        assert.equal(tap.ok, 1, tail(tap.out))
    } finally {
        await new Promise(resolve => other.close(resolve))
    }
})

// `test/` holds suites that run in Node beside the browser ones.
test('the type check accepts a suite that runs in Node', {
    skip: !!process.env.CHAOS_REPRO
}, async () => {
    const repo = copyRepo('types')
    try {
        writeFileSync(path.join(repo.dir, 'test/_node-suite.ts'), `
            import { readFileSync } from 'node:fs'
            export const text:string = readFileSync(process.argv[1], 'utf8')
        `)
        const { code, out } = await npm(repo, ['run', 'test:types'])
        assert.equal(code, 0, tail(out))
    } finally {
        discard(repo.base)
    }
})

const EMPTY = {
    'no tests registered': 'export {}',
    'every test skipped': `
        import { test } from '@substrate-system/tapzero'
        test.skip('later', t => { t.ok(false) })`,
    'a test without assertions': `
        import { test } from '@substrate-system/tapzero'
        test('empty', () => {})`
}
const runEmpty = remember((name:keyof typeof EMPTY) => {
    return project.runSuite(EMPTY[name])
})

// A run that evaluated no assertion is not green. Evidence: the catalog
// entry requires at least one evaluated assertion.
property('a run without assertions is not green', {
    id: 'green-test-run-means-assertions-ran-empty',
    property: 'green-test-run-means-assertions-ran',
    cases: 6,
    timeoutMs: timeFor(6),
    skip: 'tapout 0.1.1 passes a run with no assertion, filed at ' +
        '~/code/tapout/.scratch/md-input-chaos-faults/issues/' +
        '01-zero-assertion-run-passes.md'
}, async tc => {
    const names = Object.keys(EMPTY) as (keyof typeof EMPTY)[]
    judgeGreen(await runEmpty(tc.draw(gs.sampledFrom(names), 'suite')))
})

const throttled = remember((rate:number) => runThrottled(project, rate))

// A failing test stays red on a slow machine. The test only computes,
// and never waits for a timer of its own. Its failure has to be reported:
// a run that ends at the timeout is red without having seen it.
property('a failing test is red at any CPU speed', {
    id: 'green-test-run-means-assertions-ran-throttled',
    property: 'green-test-run-means-assertions-ran',
    cases: 6,
    timeoutMs: timeFor(6)
}, async tc => {
    const rate = tc.draw(
        gs.integers({ minValue: 1, maxValue: 20 }),
        'cpuSlowdown'
    )
    const tap = await throttled(rate)
    if (!/^# throttled$/m.test(tap.out)) {
        throw new Error('test bug: the throttle was not applied:\n' +
            tail(tap.out))
    }
    if (tap.code === 0 || tap.notOk !== 1) {
        throw new Error(`npm test exited ${tap.code} with ` +
            `${tap.notOk} not ok:\n` + tail(tap.out))
    }
})

interface Noise {
    message:string;
    call:string|null;
}

const runNoise = remember(({ message, call }:Noise) => {
    return project.runSuite(`
        import { test } from '@substrate-system/tapzero'
        test('noise', t => {
            ${call ? `console.${call}` : ''}
            t.ok(true, ${JSON.stringify(message)})
        })`)
})

async function judgeNoise (noise:Noise) {
    const { code, plan, ok, notOk, out } = await runNoise(noise)
    if (code !== 0 || plan !== 1 || ok !== 1 || notOk !== 0) {
        throw new Error(`npm test exited ${code} with plan 1..${plan}, ` +
            `${ok} ok, ${notOk} not ok:\n` + tail(out, 16))
    }
}

// The other direction: a run whose every assertion passed exits 0,
// whatever the assertions are called. Evidence: ordinary expectation of
// a TAP consumer. Not in the catalog.
property('the wording of a passing assertion does not fail the run', {
    id: 'green-test-run-means-assertions-ran-wording',
    property: 'green-test-run-means-assertions-ran',
    cases: 12,
    timeoutMs: timeFor(12)
}, async tc => {
    const subject = tc.draw(gs.sampledFrom([
        'saving', 'a login', 'the upload'
    ]), 'subject')
    const phrase = tc.draw(gs.sampledFrom([
        'works', 'is reported as an error', 'Failed is shown',
        'shows Error: none', 'leaves the FAIL state'
    ]), 'phrase')
    await judgeNoise({ message: `${subject} ${phrase}`, call: null })
})

// The same for any text at all.
property('other wording of a passing assertion is harmless', {
    id: 'green-test-run-means-assertions-ran-wording-other',
    property: 'green-test-run-means-assertions-ran',
    cases: 12,
    timeoutMs: timeFor(12)
}, async tc => {
    const message = tc.draw(gs.text({ minSize: 1, maxSize: 20 }), 'message')
    await judgeNoise({ message, call: null })
})

// And whatever harmless console method the code under test calls.
// `console.error` is left out: the runner treats it as a failure on
// purpose.
property('a console call in passing code does not fail the run', {
    id: 'green-test-run-means-assertions-ran-console',
    property: 'green-test-run-means-assertions-ran',
    cases: 14,
    timeoutMs: timeFor(14)
}, async tc => {
    await judgeNoise({
        message: 'fine',
        call: tc.draw(gs.sampledFrom([
            "log('x')", "info('x')", "debug('x')", "warn('x')",
            'dir({})', 'table([1])', "count('x')", "group('x')",
            'assert(true)', "trace('x')"
        ]), 'call')
    })
})

// The same without `warn` and `group`, whose Playwright names differ from
// the names of the methods, and with `clear`.
property('other console calls do not fail the run', {
    id: 'green-test-run-means-assertions-ran-console-other',
    property: 'green-test-run-means-assertions-ran',
    cases: 12,
    timeoutMs: timeFor(12)
}, async tc => {
    await judgeNoise({
        message: 'fine',
        call: tc.draw(gs.sampledFrom([
            "log('x')", "info('x')", "debug('x')", 'dir({})', 'table([1])',
            "count('x')", 'assert(true)', "trace('x')", 'clear()'
        ]), 'call')
    })
})

test('runner anchors were reached', {
    skip: !!process.env.CHAOS_REPRO
}, () => {
    assert.deepEqual([...reached].sort(), [
        FAILED_AFTER_WAIT,
        PASSED_AFTER_WAIT,
        PAST_TIMEOUT
    ].sort())
})

// -------------------------------------------------------------- mutants

interface Edit {
    file:string;
    /** Text that is in the file exactly once. */
    from:string;
    to:string;
}

/** One way to break the component. */
interface Mutant {
    name:string;
    edits:Edit[];
}

const MUTANTS:Mutant[] = [
    {
        name: 'never defined',
        edits: [{
            file: 'src/define-full.ts',
            from: '(renderMdInput)\n    .setup(setup) as MdInputClass',
            to: '(renderMdInput) as unknown as MdInputClass'
        }]
    },
    {
        name: 'renders nothing',
        edits: [{
            file: 'src/render.ts',
            from: 'return toolbar + editorHtml(editorAttrs(props), children)',
            to: "return ''"
        }]
    },
    {
        name: 'toolbar not wired',
        edits: [{
            file: 'src/toolbar-element.ts',
            from: '    wireButtons(ctx)\n    keepOneTabStop(ctx.host)\n' +
                '    followFocus(ctx)\n    wireKeys(ctx)\n',
            to: '    keepOneTabStop(ctx.host)\n'
        }]
    },
    {
        name: 'attributes not forwarded',
        edits: [{
            file: 'src/forward.ts',
            from: 'if (value !== null) attrs[editorName(name)] = value',
            to: ''
        }, {
            file: 'src/forward.ts',
            from: '    editor:HTMLElement\n):void {',
            to: '    editor:HTMLElement\n):void {\n    return'
        }]
    },
    {
        name: 'default value dropped',
        edits: [{
            file: 'src/render.ts',
            from: 'editorHtml(editorAttrs(props), children)',
            to: 'editorHtml(editorAttrs(props))'
        }]
    }
]

/** The sources a mutant changes, with its edits made. */
function mutate ({ name, edits }:Mutant):Record<string, string> {
    const files:Record<string, string> = {}
    for (const { file, from, to } of edits) {
        const parts = (files[file] ?? project.read(file)).split(from)
        if (parts.length !== 2) {
            throw new Error(`mutant did not apply: ${name}, ${file}`)
        }
        files[file] = parts.join(to)
    }
    return files
}

// Without this, a project that always fails would reject every mutant.
test('the project tests pass for the unchanged component', {
    skip: !!process.env.CHAOS_REPRO
}, async () => {
    const { code, out } = await project.run()
    assert.equal(code, 0, tail(out, 40))
})

// The project's test command rejects a broken component. Evidence:
// catalog, ADR-008. A mutant has to type-check, so that it is a suite
// that rejects it and not the compiler.
for (const mutant of MUTANTS) {
    const slug = mutant.name.replaceAll(' ', '-')
    test(`test-suite-rejects-broken-component-${slug}: ` +
        'the project tests reject the mutant', {
        skip: !!process.env.CHAOS_REPRO
    }, async () => {
        const { code, out } = await project.run({ files: mutate(mutant) })
        assert.notEqual(code, 0, `npm test passed with "${mutant.name}"`)
        assert.ok(outputFrom('test:ssr', out),
            'the mutant should type-check:\n' + tail(out))
    })
}
