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
