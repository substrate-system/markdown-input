import { test } from '@substrate-system/tapzero'
import { waitFor } from '@substrate-system/dom'
import '../src/index.js'

test('example test', async t => {
    document.body.innerHTML += `
        <md-input class="test">
        </md-input>
    `

    const el = await waitFor('md-input')

    t.ok(el, 'should find an element')
})
