import * as gs from '@hegeldev/hegel/generators'

/** An image that cannot load, whose error handler reports `id`. */
export function probe (id:number|string):string {
    return `<img src="/probe.png" onerror="__chaos.fire('${id}')">`
}

/** Pieces that mean something to an HTML parser. */
const markup = gs.sampledFrom([
    '<', '>', '&', '"', '\'', '</p>', '</div>', '<b>', '</b>', '<!--',
    '-->', '<p>', '<li>', '<table>', '<style>', '</style>', '<![CDATA[',
    probe('value')
])

const references = gs.sampledFrom([
    '&amp;', '&lt;', '&gt;b', '&copy', '&#65;', '&#x0;', '&notit;', '&nbsp;'
])

const controls = gs.sampledFrom([
    '\r', '\r\n', '\n', '\t', '\f', '\0', '\ud800', '\udc00', '\ufeff'
])

const words = gs.text({ maxSize: 8 })

function joined (
    piece:gs.PrintableGenerator<string>
):gs.PrintableGenerator<string> {
    return gs.composite(tc => {
        return tc.draw(gs.arrays(piece, { maxSize: 5 })).join('')
    })
}

/** Any attribute value: text, markup, references, control characters. */
export const anyValue = joined(gs.oneOf(words, markup, references, controls))
