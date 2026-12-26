import '../src/index.css'
import './style.css'
import '../src/index.js'

/**
 * Page level FOUCE guard -- reveal the page once the component is
 * defined. The inline script in `index.html` reveals it after two
 * seconds if this module does not get here.
 *
 * @see docs/adr/ADR-018-keep-undefined-host-visible.md
 */
await customElements.whenDefined('md-input')
document.documentElement.classList.remove('reduce-fouce')
