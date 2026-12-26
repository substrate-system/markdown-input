import * as gs from '@hegeldev/hegel/generators'
import type { Spec } from './page.ts'
import { probe } from './values.ts'

/**
 * Generators of child trees that hide a probe: as JSON that
 * `__ser.build` turns into DOM nodes without a parser, or as markup.
 */

type Gen<T> = gs.PrintableGenerator<T>

/** Text that tries to leave its container, then carries a probe. */
function breakout (closers:string[]):Gen<string> {
    return gs.composite(tc => {
        const lead = tc.draw(gs.fromRegex('[a-z ]{0,3}'))
        const close = tc.draw(gs.sampledFrom(['', ...closers]))
        return lead + close + probe('hidden')
    })
}

const RAW = [
    'style', 'xmp', 'iframe', 'noembed', 'noframes', 'noscript', 'script'
]

/** Raw-text elements filled through `textContent`. */
export const hiddenInRawText:Gen<Spec> = gs.composite(tc => {
    const tag = tc.draw(gs.sampledFrom(RAW))
    const kid:Spec = {
        k: 'text',
        text: tc.draw(breakout([`</${tag}>`, '-->', `</${tag} >`]))
    }
    return {
        k: 'el',
        ns: 'html',
        tag,
        // A data block: a script that never runs as authored.
        attrs: tag === 'script' ? [['type', 'application/json']] : [],
        kids: [kid]
    }
})

/** Comments made with `createComment`, inside an element child. */
export const hiddenInComment:Gen<Spec> = gs.composite(tc => {
    return {
        k: 'el',
        ns: 'html',
        tag: tc.draw(gs.sampledFrom(['div', 'span', 'p'])),
        attrs: [],
        kids: [{
            k: 'comment',
            text: tc.draw(breakout(['-->', '--!>', '>', '->', ']]>', '--']))
        }]
    }
})

/** The same text where serialization does escape it. */
export const hiddenInEscaped:Gen<Spec> = gs.composite(tc => {
    const tag = tc.draw(gs.sampledFrom([
        'div', 'span', 'textarea', 'title', 'pre', 'option', 'button'
    ]))
    const closers = [`</${tag}>`, '">', '\'>', '-->', '</li>', '</ul></div>']
    return {
        k: 'el',
        ns: 'html',
        tag,
        attrs: [
            ['title', tc.draw(breakout(closers))],
            ['data-x', tc.draw(breakout(closers))]
        ],
        kids: [{ k: 'text', text: tc.draw(breakout(closers)) }]
    }
})

/**
 * Markup that a parser may turn into a tree which serializes to
 * different markup: a foreign root, a point where HTML may appear
 * inside it, something that breaks the nesting, an element whose
 * namespace depends on its parent, raw text, and a probe.
 */
export const mutationMarkup:Gen<string> = gs.composite(tc => {
    const pick = (...from:string[]) => tc.draw(gs.sampledFrom(from))
    return pick('', '<div>', '<form>', '<p>', '<div><form>') +
        pick('<math>', '<svg>') +
        pick('<mtext>', '<mi>', '<ms>', '<foreignObject>', '<desc>',
            '<title>', '') +
        pick('', '</form><form>', '<table>', '<a><a>', '<p><p>') +
        pick('<mglyph>', '<malignmark>', '<svg>', '') +
        pick('<style>', '<!--', '<xmp>', '<noscript>', '<textarea>',
            '<title>') +
        pick('', '</math>', '</svg>', '-->', '</div>') +
        probe('hidden')
})
