/**
 * Register alien-signals as the page's signal engine. Import this before
 * the generic entry, which registers none.
 */
import * as alien from 'alien-signals'
import { signals } from 'microtags/signals/alien'

signals(alien)
