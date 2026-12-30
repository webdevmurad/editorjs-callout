import assert from 'node:assert/strict'
import test from 'node:test'
import { renderCallout } from 'editorjs-callout/renderer'

// Node 20.19 and 22.12 must finish importing parse5 before jsdom requires it.
const { JSDOM } = await import('jsdom')

function render(data, options) {
    return JSDOM.fragment(renderCallout(data, options)).firstElementChild
}

test('renders saved data without globals, ids or editor controls', () => {
    assert.equal(typeof window, 'undefined')
    assert.equal(typeof document, 'undefined')
    const data = { id: 'legacy', code: 'tip', text: '<strong>One</strong><br><em>Two</em><div>Three</div>' }
    const result = JSDOM.fragment(renderCallout(data) + renderCallout(data, { appearance: 'card' }))
    assert.equal(result.querySelectorAll('[id-code="tip"]').length, 2)
    assert.equal(result.querySelector('[id], [contenteditable], [role="textbox"], textarea, button'), null)
    for (const block of result.children) {
        assert.equal(block.querySelector('h3').textContent, 'Совет')
        assert.equal(block.lastChild.firstChild.innerHTML, data.text)
    }
})

test('normalizes missing and malformed data, titles and definitions', () => {
    for (const data of [undefined, null, 23, {}, [], { code: 'missing', title: {}, text: ['x'] }]) {
        const block = render(data, { customVariants: [null, { code: 'missing' }], translations: { Заметка: 7 } })
        assert.equal(block.getAttribute('id-code'), 'note')
        assert.equal(block.querySelector('h3').textContent, 'Заметка')
        assert.equal(block.lastChild.textContent, '')
    }
    const data = { code: 'homework', title: '  A\r\n<b>B</b> & C  ', text: '<b>One' }
    const block = render(data)
    assert.equal(block.querySelector('h3').textContent, 'A <b>B</b> & C')
    assert.equal(block.querySelectorAll('b').length, 1)
    assert.equal(block.querySelector('b').textContent, 'One')
})

test('treats translations and icons as text, and keeps custom options local', () => {
    const variant = { code: 'new', title: 'New', icon: '<i>!</i>', accent: 'red; padding: 1px', surface: '"><b>' }
    const options = { customVariants: [variant], translations: { New: 'A & <b>B</b>' }, icons: { tip: '<b>' } }
    const data = { code: 'new', title: ' ' }
    const custom = render(data, options)
    assert.equal(custom.querySelector('h3').textContent, options.translations.New)
    assert.equal(custom.querySelector('span').textContent, variant.icon)
    assert.equal(custom.querySelector('i, b'), null)
    assert.doesNotMatch(custom.getAttribute('style'), /padding|[<>"]/)
    assert.equal(render({ code: 'tip' }, options).querySelector('span').textContent, '<b>')
    assert.equal(render(data).getAttribute('id-code'), 'note')
})

test('filters parsed markup and only keeps supported link targets', () => {
    const text = '<script>ignored</script><svg><title>hidden</title></svg><img src="x">' +
        '<span class="x"><b style="color:red">Text</b> <i>here</i></span>' +
        '<a href="java&#x09;script:void(0)">bad</a><a href="data:text/plain,x">bad</a>' +
        '<a href="/guide?a=1&amp;b=2" target="_blank">guide</a><a href="mailto:user@example.org">email</a>' +
        '<a href="https://example.org/&quot; id=&quot;x">site</a>'
    const block = render({ text })
    const body = block.lastChild.firstChild
    assert.equal(body.querySelector('img, svg, script, [class], [style], [target], [id]'), null)
    assert.equal(body.querySelector('span').innerHTML, '<b>Text</b> <i>here</i>')
    assert.deepEqual([...body.querySelectorAll('a')].map((link) => link.getAttribute('href')), [
        null, null, '/guide?a=1&b=2', 'mailto:user@example.org', 'https://example.org/" id="x',
    ])
})
