/**
 * Fails the second esbuild call of `npm run build` in a throwaway copy
 * of the repo, then asks `npm pack` whether it would accept what is
 * left. Exits 1 when a failed build leaves a packable `dist`.
 */
import path from 'node:path'
import {
    copyRepo,
    discard,
    listFiles,
    npm
} from '../../../test/chaos/package/lib.ts'

const repo = copyRepo('inject-build', {
    tsc: { mend: true },
    esbuild: { failAt: 1, mode: 'before' }
})
try {
    const built = await npm(repo, ['run', 'build'])
    const left = listFiles(path.join(repo.dir, 'dist'))
    const pack = await npm(repo, ['pack', '--dry-run', '--ignore-scripts'])
    console.log(`build exit ${built.code}`)
    console.log(`left in dist: ${left.join(' ') || '(nothing)'}`)
    console.log(`npm pack exit ${pack.code}`)
    process.exitCode =
        built.code !== 0 && left.length && pack.code === 0 ? 1 : 0
} finally {
    discard(repo.base)
}
