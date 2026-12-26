import '../../../src/engine.ts'
import 'microtags/render-support'
import { define } from 'microtags/generic'

/**
 * A stand-in for a later release of the package: the same tag name and
 * export, built with microtags too, with different markup and a prop
 * that this release does not have. No later release exists, so this is
 * what the version skew cases load as "the other build".
 */
export const MdInput:CustomElementConstructor = define('md-input')
    .withProps(p => ({ rows: p.string() }))
    .withRefs(r => ({
        area: r.one<HTMLTextAreaElement>(':scope > textarea')
    }))
    .render(() => '<textarea></textarea>')
    .setup(ctx => {
        ctx.refs.area.dataset.build = 'v2'
    })
