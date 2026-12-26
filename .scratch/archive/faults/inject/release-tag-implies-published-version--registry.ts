/**
 * Runs `npm version patch` in a throwaway copy of the repo, against a
 * bare git remote on disk and a stub registry on 127.0.0.1 that answers
 * 503 to every publish. Then releases again with a healthy registry.
 * Exits 1 when a pushed tag has no published version.
 *
 * Usage: node <this file> [down-503|reset|denied]
 */
import { judgeTags, release } from '../../../test/chaos/package/release.ts'
import type { ReleaseFault } from '../../../test/chaos/package/release.ts'

const seen = await release({
    bump: 'patch',
    fault: (process.argv[2] ?? 'down-503') as ReleaseFault,
    retry: true,
    mend: ['stylelint', 'tsc']
})
console.log(`npm version exits: ${seen.exits.join(', then ')}`)
for (const { tag, published } of seen.tags) {
    console.log(`${tag}: pushed, ${published ? '' : 'NOT '}published`)
}
process.exitCode = judgeTags(seen).length ? 1 : 0
