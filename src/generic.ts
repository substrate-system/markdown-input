/**
 * The generic entry's client build: registers no signal engine. The page
 * registers its own with microtags' `signals()`, in a module it imports
 * before this one, because hosts upgrade as soon as this loads.
 */
export * from './define-full.js'
