/**
 * Runs `npm version patch` in a throwaway copy of the repo after
 * someone else has pushed a commit to the release branch of its bare
 * git remote. Exits 1 when the remote then holds a tag whose commit is
 * not on the branch, or that has no published version.
 */
import { judgeTags, release } from '../../../test/chaos/package/release.ts'

const seen = await release({
    bump: 'patch',
    fault: 'remote-ahead',
    retry: false,
    mend: ['stylelint', 'tsc']
})
console.log(`npm version exit: ${seen.exits[0]}`)
console.log(`publish requests: ${seen.puts}`)
const bad = judgeTags(seen)
for (const line of bad) console.log(line)
process.exitCode = bad.length ? 1 : 0
