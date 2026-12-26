import { test } from 'node:test'
import { createHash } from 'node:crypto'
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import * as hegel from '@hegeldev/hegel'
import { BROWSER_NAME } from './browser.ts'

/**
 * One Hegel property, registered as one `node:test` test.
 *
 * Environment:
 *
 * - `CHAOS_CASES`: test cases per property when the property does not
 *   set its own count. Default 100.
 * - `CHAOS_SEED`: unset gives each property a fixed seed derived from
 *   its id, so a rerun explores the same cases and a failure is found
 *   again. `random` uses fresh entropy. A number is mixed into the
 *   derived seed, for a different but still repeatable run.
 * - `CHAOS_REPRO`: `<id>=<blob>`. Replays the failure that the blob
 *   encodes for the property with that id, and skips every other
 *   property.
 * - `CHAOS_TRACE_DIR`: when set, a failing property writes its Hegel
 *   report (draws, notes, blob, error, repro command) to
 *   `<dir>/<id>.hegel.txt`.
 */

export interface PropertyOptions {
    /** Unique, kebab-case. Names the trace file and the repro key. */
    id:string;
    /** Slug of the catalog entry this property checks. */
    property:string;
    cases?:number;
    timeoutMs?:number;
    settings?:hegel.Settings;
    /** Why the property is skipped. `CHAOS_REPRO` still replays it. */
    skip?:string;
}

type Body = (tc:hegel.TestCase)=>void|Promise<void>

const seen = new Set<string>()

function seedFor (id:string):bigint|null {
    const mode = process.env.CHAOS_SEED
    if (mode === 'random') return null
    const hash = createHash('sha256').update(id + ':' + (mode ?? ''))
    return hash.digest().readBigUInt64BE(0)
}

function reproFor (id:string):string|null|undefined {
    const repro = process.env.CHAOS_REPRO
    if (!repro) return undefined
    const cut = repro.indexOf('=')
    if (cut < 0) throw new Error('CHAOS_REPRO must be <id>=<blob>')
    return repro.slice(0, cut) === id ? repro.slice(cut + 1) : null
}

function testFile ():string {
    const entry = process.argv[1] ?? ''
    return path.relative(process.cwd(), entry) || entry
}

function writeTrace (
    opts:PropertyOptions,
    lines:string[],
    err:unknown,
    seed:bigint|null
) {
    const dir = process.env.CHAOS_TRACE_DIR
    if (!dir) return
    const report = lines.join('\n')
    const blob = /\.reproduceFailure\("([^"]+)"\)/.exec(report)?.[1]
    const file = testFile()
    const repro = blob ?
        `CHAOS_REPRO='${opts.id}=${blob}' node --test ${file}` :
        `node --test --test-name-pattern='${opts.id}' ${file}`
    const stack = err instanceof Error ? err.stack ?? err.message : String(err)
    const text = [
        `property: ${opts.property}`,
        `test id: ${opts.id}`,
        `test file: ${file}`,
        `browser: ${BROWSER_NAME}`,
        `node: ${process.version}`,
        `hegel engine: ${hegel.engineVersion()}`,
        `seed: ${seed === null ? 'random' : seed.toString()}`,
        `repro: ${repro}`,
        '',
        '--- hegel report ---',
        report,
        '',
        '--- error ---',
        stack,
        ''
    ].join('\n')
    mkdirSync(dir, { recursive: true })
    writeFileSync(path.join(dir, `${opts.id}.hegel.txt`), text)
}

export function property (name:string, opts:PropertyOptions, body:Body) {
    if (seen.has(opts.id)) {
        throw new Error(`duplicate property id: ${opts.id}`)
    }
    seen.add(opts.id)

    const blob = reproFor(opts.id)
    const skip = blob === undefined ? opts.skip : blob === null
    const timeout = opts.timeoutMs ?? 600_000

    test(`${opts.id}: ${name}`, { skip, timeout }, async () => {
        const seed = seedFor(opts.id)
        const run = new hegel.Hegel(body)
            .databaseKey(opts.id)
            .settings({
                testCases: opts.cases ??
                    Number(process.env.CHAOS_CASES ?? 100),
                seed,
                derandomize: false,
                database: hegel.Database.disabled,
                suppressHealthCheck: [hegel.HealthCheck.TooSlow],
                ...opts.settings
            })
        if (blob) run.reproduceFailure(blob)

        // Hegel reports a failure through `console.error`. Keep a copy
        // so the report can be saved next to the fault write-up.
        const lines:string[] = []
        const original = console.error
        console.error = (...args:unknown[]) => {
            lines.push(args.map(String).join(' '))
            original(...args)
        }
        try {
            await run.run()
        } catch (err) {
            writeTrace(opts, lines, err, seed)
            throw err
        } finally {
            console.error = original
        }
    })
}
