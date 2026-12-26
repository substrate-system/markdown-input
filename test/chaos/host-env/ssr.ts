import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { copyRepo, discard } from '../package/lib.ts'

export interface SsrDemo {
    url:string;
    stop ():Promise<void>;
}

/** The build comes first, and the machine may be busy. */
const START_LIMIT_MS = 180_000

/**
 * Run `npm run start:ssr` in a copy of the repo, on a free port. It
 * settles when the server has printed its address. `stop` ends npm and
 * the server, and removes the copy.
 */
export async function startSsrDemo ():Promise<SsrDemo> {
    const repo = copyRepo('ssr')
    const child = spawn('npm', ['run', 'start:ssr'], {
        cwd: repo.dir,
        env: { ...repo.env, PORT: '0' },
        // A group of its own, so that `stop` reaches the server too.
        detached: true,
        stdio: ['ignore', 'pipe', 'pipe']
    })
    const closed = once(child, 'close')
    const kill = () => {
        try {
            process.kill(-child.pid!, 'SIGKILL')
        } catch {
            // the group is gone already
        }
    }
    process.once('exit', kill)
    const stop = async () => {
        kill()
        await closed
        process.off('exit', kill)
        discard(repo.base)
    }

    let out = ''
    try {
        const url = await new Promise<string>((resolve, reject) => {
            const timer = setTimeout(() => {
                reject(new Error('the server did not start:\n' + out))
            }, START_LIMIT_MS)
            const read = (chunk:Buffer) => {
                out += chunk
                const at = /http:\/\/(?:localhost|127\.0\.0\.1):\d+/.exec(out)
                if (!at) return
                clearTimeout(timer)
                resolve(at[0])
            }
            child.stdout.on('data', read)
            child.stderr.on('data', read)
            child.once('error', reject)
            child.once('close', code => {
                clearTimeout(timer)
                reject(new Error(`start:ssr exited with ${code}:\n${out}`))
            })
        })
        return { url, stop }
    } catch (err) {
        await stop()
        throw err
    }
}
