/**
 * Stands in for one command line tool in the `.bin` directory of a repo
 * copy, and decides what each call of it does. The plan is a JSON file:
 *
 *     { "<tool>": { "failAt": 2, "mode": "before" } }
 *
 * The nth call (from 0) of the tool exits 1, `before` the real tool runs
 * or `after` it has written its output.
 *
 * Usage: node shim.mjs <tool> <real path> <plan file> [args...]
 */
import { spawnSync } from 'node:child_process'
import { appendFileSync, existsSync, readFileSync } from 'node:fs'

const [tool, real, planFile, ...args] = process.argv.slice(2)
const plan = JSON.parse(readFileSync(planFile, 'utf8'))[tool] ?? {}
const log = planFile + '.' + tool + '.calls'
const nth = existsSync(log) ? readFileSync(log, 'utf8').length : 0
appendFileSync(log, '.')

const faulted = plan.failAt === nth
if (faulted && plan.mode === 'before') {
    console.error(`injected: ${tool} call ${nth} failed before it ran`)
    process.exit(1)
}

const { status } = spawnSync(real, args, { stdio: 'inherit' })
if (faulted) {
    console.error(`injected: ${tool} call ${nth} failed after it ran`)
    process.exit(1)
}
process.exit(status ?? 1)
