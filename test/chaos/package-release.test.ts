import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as gs from '@hegeldev/hegel/generators'
import { property } from './harness/index.ts'
import { remember, tail } from './package/lib.ts'
import { release } from './package/release.ts'

/**
 * The release, run for real against a throwaway remote and a stub
 * registry. See `package/release.ts` for the isolation.
 *
 * An ordinary release, with nothing going wrong between the push and
 * the publish, completes. What a failure in between leaves behind is
 * accepted as known, so it is not tested here.
 */

const reached = new Set<string>()
const releaseOnce = remember(release)

const bump = gs.sampledFrom(['patch', 'minor', 'major'] as const)

property('an ordinary release completes', {
    id: 'release-tag-implies-published-version-completes',
    property: 'release-tag-implies-published-version',
    cases: 2
}, async tc => {
    const seen = await releaseOnce(tc.draw(bump, 'bump'))
    if (seen.tags.some(t => t.published && t.onBranch)) {
        reached.add('published and pushed')
    }
    const [tag, ...others] = seen.tags
    const complete = tag && !others.length && tag.published &&
        tag.onBranch && tag.built && tag.documented
    if (seen.exit !== 0 || !complete) {
        throw new Error(`npm version exit ${seen.exit}, ` +
            `tags: ${JSON.stringify(seen.tags)}\n` + tail(seen.out, 14))
    }
})

test('a release was published from the release branch', {
    skip: !!process.env.CHAOS_REPRO
}, () => {
    assert.deepEqual([...reached], ['published and pushed'])
})
