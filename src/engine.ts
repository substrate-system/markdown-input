/**
 * Register Preact signals as the page's signal engine. Import this
 * before any module that calls `define()`.
 */
import {
    signal,
    computed,
    effect,
    batch,
    untracked
} from '@preact/signals-core'
import { signals } from 'microtags/signals/preact'

/** Where microtags keeps the engine that every copy of it runs on. */
const ENGINE = Symbol.for('microtags.engine')

interface EngineRecord {
    preact?:unknown;
    ops?:unknown;
}

const record = (globalThis as { [ENGINE]?:EngineRecord })[ENGINE]

// Another copy of this package, with its own copy of the signals
// library, may have registered Preact signals already. Registering a
// second copy throws, so this one runs on the first. An engine of
// another kind still throws.
//
// It gets the functions by name, not the module's namespace: a bundler
// builds a namespace object with `for...in`, which throws when a page
// has an enumerable property on `Object.prototype`.
if (!record?.preact || !record.ops) {
    signals({ signal, computed, effect, batch, untracked })
}
