import { after, before, test } from 'node:test'
import { spawn } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { BROWSER_NAME, REPO_ROOT } from './harness/index.ts'
import type { ChaosServer } from './harness/index.ts'
import { startPages } from './bombadil/serve.ts'

/**
 * Bombadil explores pages through the user interface and checks the
 * temporal properties of one specification per test. It exits with 0
 * when the time limit passes without a violation, 2 on a violation and
 * 1 when it could not run.
 *
 * With `CHAOS_TRACE_DIR` set, each run keeps its trace there as
 * `<id>.bombadil.bin`. Exploration is random and has no seed, so the
 * trace is what makes a failure repeatable.
 */

interface Run {
    id:string;
    name:string;
    spec:string;
    page:string;
    limit:string;
}

const runs:Run[] = [
    {
        id: 'bombadil-reconnect-render-fixed-point',
        name: 'moving an empty instance leaves it unchanged',
        spec: 'reconnect',
        page: '/ops.html?ops=reappend,move',
        limit: '30s'
    },
    {
        id: 'bombadil-reconnect-authored-children',
        name: 'moving an instance with content leaves it unchanged',
        spec: 'reconnect',
        page: '/ops.html?authored=textarea&ops=reappend,move',
        limit: '20s'
    },
    {
        id: 'bombadil-rendered-output-rerender-fixed-point',
        name: 'cloned and reparsed instances stay bounded',
        spec: 'bounded',
        page: '/ops.html?authored=text&ops=clone,reparse,add,clear',
        limit: '30s'
    },
    {
        id: 'bombadil-moves-stay-bounded',
        name: 'moves with changing content stay bounded',
        spec: 'bounded',
        page: '/ops.html?authored=text&ops=reappend,move,add,clear',
        limit: '20s'
    },
    {
        id: 'bombadil-hostile-debug-uncaught-error',
        name: 'no host operation raises an uncaught error',
        spec: 'errors',
        page: '/ops.html?authored=text',
        limit: '60s'
    },
    {
        // The run above without the DEBUG value. When only that one
        // fails, the value is the cause.
        id: 'bombadil-host-operations-raise-no-error',
        name: 'no operation raises an error while DEBUG is unset',
        spec: 'errors',
        page: '/ops.html?authored=text' +
            '&ops=set,reappend,move,clone,reparse,add,clear',
        limit: '20s'
    },
    {
        id: 'bombadil-example-page-revealed',
        name: 'the example page is revealed',
        spec: 'example-revealed',
        page: '/example/',
        limit: '20s'
    },
    {
        id: 'bombadil-example-page-revealed-late-script',
        name: 'the example page is revealed after a late script',
        spec: 'example-revealed',
        page: '/example-late/',
        limit: '20s'
    },
    {
        id: 'bombadil-example-page-revealed-lost-script',
        name: 'the example page is revealed when its script is lost',
        spec: 'example-revealed',
        page: '/example-lost/',
        limit: '30s'
    },
    {
        id: 'bombadil-example-page-quiet',
        name: 'the example page has no errors and keeps its parts',
        spec: 'example-quiet',
        page: '/example/',
        limit: '30s'
    },
    {
        id: 'bombadil-editing-surface-is-reachable',
        name: 'exploration reaches the editor and types into it',
        spec: 'editing',
        page: '/ops.html?ops=',
        limit: '90s'
    },
    {
        // Positive control: the same input and the same reading must
        // notice an edit in a bare editor, or a failure of the test
        // above would say nothing about the wrapper.
        id: 'bombadil-editing-probe-control',
        name: 'the editing probe notices an edit in a bare editor',
        spec: 'editing-control',
        page: '/ops.html?ops=&bare=1',
        limit: '60s'
    }
]

// The installed version, not one that happens to be on the PATH.
const BOMBADIL = path.join(REPO_ROOT, 'node_modules/.bin/bombadil')

let server:ChaosServer
let scratch:string

before(async () => {
    server = await startPages()
    scratch = mkdtempSync(path.join(tmpdir(), 'bombadil-'))
})

after(async () => {
    await server?.close()
    if (scratch) rmSync(scratch, { recursive: true, force: true })
})

function explore (run:Run):Promise<{ code:number|null, log:string }> {
    const dir = path.resolve(process.env.CHAOS_TRACE_DIR ?? scratch)
    mkdirSync(dir, { recursive: true })
    const spec = `test/chaos/bombadil/${run.spec}.spec.ts`
    const child = spawn(BOMBADIL, [
        'browser', 'test',
        '--headless',
        '--exit-on-violation',
        '--time-limit', run.limit,
        '--output-path', path.join(dir, `${run.id}.bombadil.bin`),
        '--output-path-overwrite',
        server.url(run.page),
        spec
    ], { cwd: REPO_ROOT, stdio: ['ignore', 'pipe', 'pipe'] })
    let log = ''
    child.stdout.on('data', data => { log += data })
    child.stderr.on('data', data => { log += data })
    return new Promise((resolve, reject) => {
        child.once('error', reject)
        child.once('close', code => resolve({ code, log }))
    })
}

for (const run of runs) {
    const skip = BROWSER_NAME !== 'chromium' &&
        'Bombadil drives Chromium only'
    test(`${run.id}: ${run.name}`, { skip, timeout: 180_000 }, async () => {
        const { code, log } = await explore(run)
        if (code === 0) return
        // The action log can be thousands of lines. The verdict and
        // the state that violated the property are at the end.
        const verdict = log.split('\n')
            .filter(line => !/^\d\d:\d\d\.\d+ /.test(line))
            .filter(line => !line.includes('failed to instrument'))
            .join('\n')
        throw new Error(`bombadil exited with ${code}\n${verdict}`)
    })
}
