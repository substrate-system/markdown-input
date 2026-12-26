import * as gs from '@hegeldev/hegel/generators'
import type { Reply } from '../harness/index.ts'

/** A way for a script to not arrive intact. */
export interface Delivery {
    kind:'status'|'reset'|'truncate'|'short'|'hang';
    /** Where the body stops, in thousandths of its length. */
    at:number;
}

/**
 * Every fault at every point of the body. `at` stays below 1000, so at
 * least one byte is always missing.
 */
export function deliveries (
    kinds:Delivery['kind'][]
):gs.PrintableGenerator<Delivery> {
    return gs.record({
        kind: gs.sampledFrom(kinds),
        at: gs.integers({ minValue: 0, maxValue: 999 })
    })
}

export const allKinds:Delivery['kind'][] = [
    'status', 'reset', 'truncate', 'short', 'hang'
]

/** The faulty version of a good reply. */
export function broken (good:Reply, fault:Delivery):Reply {
    if (fault.kind === 'status') {
        return { status: 503, type: 'text/plain', body: 'unavailable' }
    }
    const size = Buffer.byteLength(good.body ?? '')
    return {
        ...good,
        fault: fault.kind,
        faultAt: Math.floor(size * fault.at / 1000)
    }
}
