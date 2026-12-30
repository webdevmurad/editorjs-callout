import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { JSDOM } from 'jsdom'

const { window } = new JSDOM()
globalThis.window = window
globalThis.document = window.document

// jsdom does not reflect contentEditable assignments to the HTML attribute.
if (!('contentEditable' in window.HTMLElement.prototype)) {
    Object.defineProperty(window.HTMLElement.prototype, 'contentEditable', {
        configurable: true,
        get() { return this.getAttribute('contenteditable') ?? 'inherit' },
        set(value) { this.setAttribute('contenteditable', value) },
    })
}

// DOMPurify binds to the window when the package is imported.
const { CalloutBlock } = await import('editorjs-callout')

after(() => {
    window.close()
    delete globalThis.window
    delete globalThis.document
})

function createBlock(data = {}, { readOnly = false, translations = {}, tools, ...config } = {}) {
    return new CalloutBlock({
        data,
        config: { placeholder: 'Write a callout…', ...config },
        api: { tools, i18n: { t: (message) => translations[message] ?? message } },
        block: { id: 'editor-block-id' },
        readOnly,
    })
}

test('imports sanitized paragraph HTML using the configured choice for a new Callout', () => {
    const convert = CalloutBlock.conversionConfig
    const text = '<b class="bold">Save</b> <i>this</i><br><a href="/guide" title="Guide">link</a>' +
        '<img src="/extra.png"><a href="javascript:void(0)">unsafe</a>'
    const clean = '<b>Save</b> <i>this</i><br><a href="/guide">link</a><a>unsafe</a>'

    assert.deepEqual(convert.import(text), { code: 'note', text: clean })
    assert.deepEqual(convert.import(text, { variants: ['tip', 'warning'], defaultVariant: 'example' }), {
        code: 'tip',
        text: clean,
    })
    assert.deepEqual(convert.import('', { defaultVariant: 'warning' }), { code: 'warning', text: '' })
})

test('exports a sanitized paragraph with a plain-text custom title and no automatic label', () => {
    const convert = CalloutBlock.conversionConfig
    const text = '<strong class="accent">Bold</strong><div><em>Italic</em> <a href="/guide">link</a></div>' +
        '<div><a href="javascript:void(0)">unsafe</a><img src="/extra.png"></div>'
    const clean = '<b>Bold</b><br><i>Italic</i> <a href="/guide">link</a><br><a>unsafe</a>'

    assert.equal(convert.export({ code: 'tip', text }), clean)
    assert.equal(convert.export({ title: '   ', text }), clean)
    assert.equal(convert.export({ title: '  <i>A</i> & B  ', text }), '&lt;i&gt;A&lt;/i&gt; &amp; B<br>' + clean)
    assert.equal(convert.export({ title: 'Title only', text: '' }), 'Title only')
    assert.equal(convert.export({ code: 'warning' }), '')
})

test('respects disabled paragraph formatting and leaves other tools unchanged', () => {
    const text = { br: true, b: {}, a: { href: true } }
    const rules = { text, b: false }
    const other = { text }
    const tools = {
        getBlockTools: () => [
            { name: 'paragraph', isInternal: false, sanitizeConfig: other, conversionConfig: { import: 'text' } },
            { name: 'paragraph', isInternal: true, sanitizeConfig: rules, conversionConfig: { import: 'text' } },
        ],
    }
    createBlock({}, { tools })
    assert.deepEqual(other, { text })
    assert.equal(rules.b, false)
    assert.equal('i' in rules, false)
    assert.deepEqual(rules.br, {})
    const link = window.document.createElement('a')
    link.setAttribute('href', '/guide')
    assert.deepEqual(rules.a(link), { href: true })
    link.setAttribute('href', 'javascript:void(0)')
    assert.equal(rules.a(link), false)
})

test('saves the variant, legacy ID, and edited title and body', () => {
    const tool = createBlock({ id: ' legacy-id ', code: 'tip', title: 'Original title' })
    const block = tool.render()
    const title = block.querySelector('textarea')
    const body = block.querySelector('[contenteditable="true"]')

    assert.equal(title.value, 'Original title')
    title.value = '  Updated title  '
    body.innerHTML = 'Save a <b>backup</b>.'

    assert.deepEqual(tool.save(block), {
        id: 'legacy-id',
        code: 'tip',
        title: 'Updated title',
        text: 'Save a <b>backup</b>.',
    })
})

test('keeps the legacy ID separate from each rendered Callout ID', () => {
    const data = { id: 'legacy-id', text: 'Original text' }
    const original = createBlock(data)
    const preview = createBlock(data, { readOnly: true })
    const block = original.render()
    const other = preview.render()

    const domId = block.id
    assert.ok(domId)
    assert.ok(other.id)
    assert.notEqual(domId, other.id)
    assert.equal(original.render().id, domId)
    block.id = 'host-assigned-id'
    assert.equal(original.save(block).id, 'legacy-id')
    assert.equal(preview.save(other).id, 'legacy-id')
})

test('uses the configured default for new Callouts and saves the selected variant', () => {
    for (const defaultVariant of ['note', 'tip', 'warning', 'example', 'prohibition']) {
        const tool = createBlock({}, { defaultVariant })
        const block = tool.render()
        const active = tool.renderSettings().find((setting) => setting.isActive())

        assert.equal(active.name, `colored-info-${defaultVariant}`)
        assert.equal(block.querySelector('textarea').placeholder, active.title)
        assert.equal(tool.save(block).code, defaultVariant)
    }
})

test('falls back to note for a missing or invalid default variant', () => {
    for (const defaultVariant of [undefined, null, '', 'unknown', 42]) {
        const tool = createBlock({}, { defaultVariant })
        assert.equal(tool.save(tool.render()).code, 'note')
    }
})

const homework = { code: 'homework', title: 'Homework', icon: '📚', accent: '#6240ab', surface: '#faf5ff' }

test('adds valid custom variants once without replacing built-ins or changing another editor', () => {
    const customVariants = [
        null, { ...homework, code: 4 }, { ...homework, code: 'Bad value' },
        { ...homework, code: 'note' }, { ...homework, title: ' ' }, { ...homework, icon: null },
        homework, { ...homework, title: 'Duplicate' }, { code: 'extra_2-a', title: 'Bonus', icon: '⭐' },
    ]
    const tool = createBlock({}, { customVariants, icons: { note: '📝', tip: ' ' }, variants: ['missing'] })
    const menu = tool.renderSettings()
    assert.equal(menu.length, 7)
    assert.equal(menu[0].title, 'Заметка')
    assert.equal(menu[0].icon, '📝')
    assert.match(menu[1].icon, /^<svg/)
    assert.deepEqual(menu.slice(5).map((item) => item.title), ['Homework', 'Bonus'])
    assert.equal(tool.render().querySelector('span').textContent, '📝')
    const plain = createBlock({}, { customVariants: 'invalid' })
    assert.equal(plain.renderSettings().length, 5)
    assert.ok(plain.render().querySelector('svg'))
})

test('uses custom menu order, defaults and translations for new and converted blocks', () => {
    const options = {
        customVariants: [homework], variants: ['tip', 'homework', 'homework'], defaultVariant: 'homework',
        translations: { Homework: 'Задание' },
    }
    const tool = createBlock({}, options)
    assert.deepEqual(tool.renderSettings().map((item) => item.name), ['colored-info-tip', 'colored-info-homework'])
    assert.equal(tool.renderSettings()[1].isActive(), true)
    assert.equal(tool.renderSettings()[1].title, 'Задание')
    assert.equal(tool.render().querySelector('textarea').placeholder, 'Задание')
    assert.deepEqual(tool.save(tool.render()), { id: 'editor-block-id', code: 'homework', text: '' })
    assert.deepEqual(CalloutBlock.conversionConfig.import('<b>Read</b>', options), { code: 'homework', text: '<b>Read</b>' })
    const restricted = createBlock({}, { ...options, variants: ['tip'] })
    assert.equal(restricted.save(restricted.render()).code, 'tip')
})

test('escapes menu markup and renders configured icons and labels as text', () => {
    const label = 'A & <b>B</b>'
    const icon = '<i>icon</i>'
    const tool = createBlock({}, {
        customVariants: [{ ...homework, title: label, icon, accent: 'invalid', surface: 'red' }],
        icons: { note: icon }, defaultVariant: 'homework',
    })
    const block = tool.render()
    const menu = tool.renderSettings()
    assert.equal(menu[0].icon, '&lt;i&gt;icon&lt;/i&gt;')
    assert.equal(menu[5].icon, menu[0].icon)
    assert.equal(menu[5].title, 'A &amp; &lt;b&gt;B&lt;/b&gt;')
    assert.equal(block.querySelector('span').textContent, icon)
    assert.equal(block.querySelector('textarea').placeholder, label)
    assert.equal(block.querySelector('i, b'), null)
    assert.doesNotMatch(block.style.getPropertyValue('--accent'), /invalid/)
    assert.match(block.style.getPropertyValue('--surface'), /red/)
})

test('keeps saved custom variants outside the menu and falls back to Note without their definition', () => {
    const data = { id: 'saved', code: 'homework', title: 'Chapter 1', text: '<b>Read</b><br>Today' }
    for (const readOnly of [false, true]) {
        const tool = createBlock(data, { readOnly, customVariants: [homework], variants: ['warning'] })
        assert.deepEqual(tool.save(tool.render()), data)
        assert.equal(tool.render().querySelector('span').textContent, '📚')
        const fallback = createBlock(data, { readOnly, variants: ['warning'] })
        assert.deepEqual(fallback.save(fallback.render()), { ...data, code: 'note' })
        assert.ok(fallback.render().querySelector('svg'))
    }
})

test('offers unique built-in variants in the configured order and selects an available default', () => {
    const variants = ['warning', 'unknown', 'tip', 'warning', null]
    for (const [defaultVariant, expected] of [
        ['tip', 'tip'],
        ['example', 'warning'],
        ['unknown', 'warning'],
        [undefined, 'warning'],
    ]) {
        const tool = createBlock({}, { variants, defaultVariant })
        const block = tool.render()
        const settings = tool.renderSettings()

        assert.deepEqual(settings.map((item) => item.name), ['colored-info-warning', 'colored-info-tip'])
        assert.equal(settings.find((item) => item.isActive()).name, `colored-info-${expected}`)
        assert.equal(tool.save(block).code, expected)
    }
})

test('restores all choices for empty or invalid variant lists', () => {
    for (const variants of [undefined, null, [], ['unknown', 42], 'tip']) {
        const tool = createBlock({}, { variants, defaultVariant: 'example' })
        assert.equal(tool.renderSettings().length, 5)
        assert.equal(tool.save(tool.render()).code, 'example')
    }
})

test('keeps a saved variant outside the menu until the user picks a replacement', () => {
    const data = { id: 'existing', code: 'prohibition', title: 'Keep', text: '<b>Body</b>' }
    const options = { variants: ['tip'], translations: { 'Совет': 'Tip' } }
    const tool = createBlock(data, options)
    const block = tool.render()
    const settings = tool.renderSettings()

    assert.deepEqual(settings.map((item) => item.title), ['Tip'])
    assert.equal(settings[0].isActive(), false)
    assert.deepEqual(tool.save(block), data)
    const preview = createBlock(tool.save(block), { ...options, readOnly: true })
    assert.deepEqual(preview.renderSettings(), [])
    assert.deepEqual(preview.save(preview.render()), data)

    settings[0].onActivate()
    assert.equal(settings[0].isActive(), true)
    assert.equal(block.querySelector('textarea').placeholder, 'Tip')
    assert.deepEqual(tool.save(block), { ...data, code: 'tip' })
})

test('keeps saved codes and the legacy note fallback regardless of the configured default', () => {
    for (const defaultVariant of ['warning', 'unknown']) {
        for (const [data, expected] of [
            [{ code: 'tip' }, 'tip'],
            [{ code: 'unknown' }, 'note'],
            [{ code: null }, 'note'],
            [{ code: '' }, 'note'],
            [{ text: '' }, 'note'],
            [{ title: 'Legacy title' }, 'note'],
            [{ id: 'legacy-id' }, 'note'],
        ]) {
            for (const readOnly of [false, true]) {
                const tool = createBlock(data, { defaultVariant, readOnly, variants: ['warning'] })
                assert.equal(tool.save(tool.render()).code, expected)
            }
        }
    }
})

test('uses the editor ID and the note variant when stored values are invalid', () => {
    const tool = createBlock({ id: 'null', code: 'unknown', title: 'Original title' })
    const block = tool.render()
    block.querySelector('textarea').value = '   '

    assert.deepEqual(tool.save(block), {
        id: 'editor-block-id',
        code: 'note',
        text: '',
    })
})

test('stores a pasted title as one line while updating the wrapped field', () => {
    const tool = createBlock()
    const block = tool.render()
    const title = block.querySelector('textarea')

    title.value = 'A long title\nwith a pasted line break'
    title.dispatchEvent(new window.Event('input', { bubbles: true }))

    assert.equal(title.value, 'A long title with a pasted line break')
    assert.equal(block.querySelector('h3').dataset.title, title.value)
    assert.equal(tool.save(block).title, title.value)
})

test('cleans stored HTML when rendering and preserves supported formatting and links', () => {
    const tool = createBlock({
        text: '<strong class="accent" data-tone="warm">Note</strong> ' +
            '<a href="https://example.com/" title="Details">Details</a>' +
            '<img src="/decorative.png" alt="">',
    })
    const body = tool.render().querySelector('[contenteditable="true"]')

    assert.equal(body.innerHTML, '<strong>Note</strong> <a href="https://example.com/">Details</a>')
})

test('preserves paragraphs and blank lines in stored HTML in both editor modes', () => {
    const text = [
        '<p><strong class="accent">First</strong></p>',
        '<p>Second</p>',
        '<p><br></p>',
        '<p></p>',
        '<p><em>Last</em> <a href="/reference" title="extra">link</a></p>',
    ].join('\n')
    const expected = '<strong>First</strong><br>Second<br><br><br><em>Last</em> <a href="/reference">link</a>'

    for (const readOnly of [false, true]) {
        const tool = createBlock({ text }, { readOnly })
        const block = tool.render()
        assert.equal(block.querySelector('[contenteditable]').innerHTML, expected)
        assert.equal(tool.save(block).text, expected)
    }
})

test('keeps list items and table cells separate in stored HTML in both editor modes', () => {
    const cases = [
        ['<ul><li>Red</li><li>Blue</li></ul>', 'Red<br>Blue'],
        ['<table><tr><td>12</td><td>34</td></tr></table>', '12 · 34'],
        [
            'Start<ol><li>One<ul><li><em>Two</em></li></ul></li><li>Three</li></ol>' +
                '<table><thead><tr><th>A</th><th>B</th></tr></thead>' +
                '<tbody><tr><td><strong style="color:red">12</strong></td>' +
                '<td><a href="/guide" title="extra">34</a></td></tr></tbody></table><br><br>End',
            'Start<br>One<br><em>Two</em><br>Three<br>A · B<br>' +
                '<strong>12</strong> · <a href="/guide">34</a><br><br>End',
        ],
    ]

    for (const [text, expected] of cases) {
        for (const readOnly of [false, true]) {
            const tool = createBlock({ text }, { readOnly })
            const block = tool.render()
            assert.equal(block.querySelector('[contenteditable]').innerHTML, expected)
            assert.equal(tool.save(block).text, expected)
        }
    }
})

test('keeps existing line breaks stable when loading stored HTML', () => {
    for (const [text, expected] of [
        ['<p>First</p><p>Second</p>', 'First<br>Second'],
        ['<p>First</p><br><p>Second</p>', 'First<br>Second'],
        ['<p>First<br></p><p>Second</p>', 'First<br>Second'],
        ['<div><p>First</p><p>Second</p></div><div>Third</div>', 'First<br>Second<br>Third'],
        ['First<br><br>Second', 'First<br><br>Second'],
        ['First<div>Second<br>Third</div>', 'First<div>Second<br>Third</div>'],
    ]) {
        const tool = createBlock({ text })
        assert.equal(tool.save(tool.render()).text, expected)
    }
})

test('cleans newly edited HTML before saving', () => {
    const tool = createBlock()
    const block = tool.render()
    block.querySelector('[contenteditable="true"]').innerHTML =
        '<em style="color: red">New</em><u> text</u>' +
        '<a href="/reference" aria-label="Reference"> link</a>'

    assert.equal(tool.save(block).text, '<em>New</em> text<a href="/reference"> link</a>')
})

test('switches among all variants from the settings menu and preserves edits', () => {
    const tool = createBlock()
    const block = tool.render()
    const title = block.querySelector('textarea')
    const body = block.querySelector('[contenteditable="true"]')
    const settings = tool.renderSettings()
    const initialClasses = block.className

    assert.equal(settings.length, 5)
    assert.deepEqual(settings.filter((setting) => setting.isActive()).map((setting) => setting.name), [
        'colored-info-note',
    ])

    title.value = 'Edited title'
    body.innerHTML = '<i>Edited body</i>'

    for (const code of ['tip', 'warning', 'example', 'prohibition', 'note']) {
        const setting = settings.find(({ name }) => name === `colored-info-${code}`)
        assert.ok(setting)
        const previousClasses = block.className

        setting.onActivate()

        assert.equal(block.getAttribute('id-code'), code)
        assert.equal(title.placeholder, setting.title)
        assert.notEqual(block.className, previousClasses)
        assert.deepEqual(settings.filter((option) => option.isActive()), [setting])
        assert.deepEqual(tool.save(block), {
            id: 'editor-block-id',
            code,
            title: 'Edited title',
            text: '<i>Edited body</i>',
        })
    }

    assert.equal(block.className, initialClasses)
})

test('translates variant settings and title placeholders while preserving saved data', () => {
    const tool = createBlock({ code: 'tip', title: 'My title' }, {
        translations: { 'Заметка': 'Note', 'Совет': 'Tip' },
    })
    const block = tool.render()
    const title = block.querySelector('textarea')
    const settings = tool.renderSettings()

    assert.equal(title.placeholder, 'Tip')
    assert.deepEqual(settings.map((setting) => setting.title), ['Note', 'Tip', 'Важно', 'Пример', 'Запрет'])

    settings.find((setting) => setting.name === 'colored-info-note').onActivate()

    assert.equal(title.placeholder, 'Note')
    assert.equal(tool.save(block).code, 'note')
    assert.equal(tool.save(block).title, 'My title')
})

test('exposes the editable body as a named multiline textbox', () => {
    const body = createBlock().render().querySelector('[contenteditable="true"]')

    assert.equal(body.getAttribute('role'), 'textbox')
    assert.equal(body.getAttribute('aria-multiline'), 'true')
    assert.equal(body.getAttribute('aria-label'), 'Callout text')
})

test('saves an empty body without changing the editable markup or block metadata', () => {
    const tool = createBlock({ id: 'legacy-id', code: 'warning', title: 'Keep this title' })
    const block = tool.render()
    const body = block.querySelector('[contenteditable="true"]')

    for (const html of ['', '<br>', '<div><br></div>', '<b><span></span></b>']) {
        body.innerHTML = html
        assert.deepEqual(tool.save(block), {
            id: 'legacy-id',
            code: 'warning',
            title: 'Keep this title',
            text: '',
        })
        assert.equal(body.innerHTML, html)
    }
})

test('keeps leading, consecutive and trailing breaks around formatted text', () => {
    const text = '<br><strong>First</strong><br><br><em>Last</em><br>'
    const tool = createBlock({ text })
    assert.equal(tool.save(tool.render()).text, text)
})

test('allows line breaks and saves them in the callout body', () => {
    const tool = createBlock()
    const block = tool.render()
    const body = block.querySelector('[contenteditable="true"]')
    body.innerHTML = 'First line<div>Second line<br>Third line</div>'

    assert.equal(CalloutBlock.enableLineBreaks, true)
    assert.equal(tool.save(block).text, 'First line<div>Second line<br>Third line</div>')
})

test('keeps ordinary Callouts expanded even if only defaultCollapsed is enabled', () => {
    for (const readOnly of [false, true]) {
        for (const config of [{}, { defaultCollapsed: true }, { collapsible: false, defaultCollapsed: true }]) {
            const block = createBlock({ text: 'Visible' }, { readOnly, ...config }).render()
            assert.equal(block.querySelector('button, [hidden]'), null)
            assert.equal(block.lastChild.textContent, 'Visible')
        }
    }
})

test('applies the initial state per block and never saves it with the content', () => {
    const data = { id: 'legacy', code: 'warning', title: 'Details', text: '<b>One</b><br><i>Two</i>' }
    for (const readOnly of [false, true]) {
        for (const defaultCollapsed of [false, true]) {
            const config = { collapsible: true, defaultCollapsed, readOnly }
            const tool = createBlock(data, config)
            const block = tool.render()
            const button = block.querySelector('button')
            const body = block.lastChild
            assert.equal(button.type, 'button')
            assert.ok(body.id)
            assert.equal(button.getAttribute('aria-controls'), body.id)
            assert.equal(body.hidden, defaultCollapsed)
            assert.equal(button.getAttribute('aria-expanded'), String(!defaultCollapsed))
            button.click()
            assert.equal(body.hidden, !defaultCollapsed)
            assert.equal(button.getAttribute('aria-expanded'), String(defaultCollapsed))
            assert.deepEqual(tool.save(block), data)
            const restored = createBlock(tool.save(block), config).render()
            assert.equal(restored.lastChild.hidden, defaultCollapsed)
            assert.notEqual(restored.lastChild.id, body.id)
        }
    }
})

test('keeps a collapsed custom variant editable and returns focus from its link to the toggle', () => {
    const text = '<a href="/guide">Guide</a>'
    const tool = createBlock({ code: 'homework', text }, { collapsible: true, customVariants: [homework] })
    const block = tool.render()
    document.body.append(block)
    try {
        const button = block.querySelector('button')
        const title = block.querySelector('textarea')
        block.querySelector('a').focus()
        button.click()
        assert.equal(document.activeElement, button)
        title.value = 'Reading'
        assert.deepEqual(tool.save(block), { id: 'editor-block-id', code: 'homework', title: 'Reading', text })
        tool.selectedBlock('tip')
        assert.equal(block.lastChild.hidden, true)
        assert.equal(tool.save(block).code, 'tip')
        button.click()
        assert.equal(block.lastChild.hidden, false)
        assert.equal(block.querySelector('a').textContent, 'Guide')
    } finally {
        block.remove()
    }
})

test('renders a stored title and body as read-only and prevents variant changes', () => {
    const tool = createBlock({
        code: 'warning',
        title: '  Use <b>care</b>\nnow  ',
        text: '<strong>Read first.</strong>',
    }, { readOnly: true })
    const block = tool.render()
    const heading = block.querySelector('h3')
    const body = block.querySelector('[contenteditable="false"]')

    assert.equal(CalloutBlock.isReadOnlySupported, true)
    assert.equal(block.querySelector('input, textarea'), null)
    assert.equal(heading.textContent, 'Use <b>care</b> now')
    assert.equal(body.innerHTML, '<strong>Read first.</strong>')
    assert.equal(body.hasAttribute('data-placeholder'), false)
    assert.equal(body.hasAttribute('role'), false)
    assert.equal(body.hasAttribute('aria-multiline'), false)
    assert.equal(body.hasAttribute('aria-label'), false)
    assert.deepEqual(tool.renderSettings(), [])

    tool.selectedBlock('example')

    assert.equal(block.getAttribute('id-code'), 'warning')
    assert.equal(tool.save(block).title, 'Use <b>care</b> now')
})

test('shows the variant title in read-only mode when no custom title was saved', () => {
    const tool = createBlock({ code: 'tip' }, { readOnly: true })
    const block = tool.render()

    assert.equal(block.querySelector('h3').textContent, 'Совет')
    assert.equal(Object.hasOwn(tool.save(block), 'title'), false)
})

test('translates default titles in read-only mode and displays custom titles as entered', () => {
    const options = { readOnly: true, translations: { 'Совет': 'Tip' } }
    const defaultTitle = createBlock({ code: 'tip' }, options).render().querySelector('h3')
    const customTitle = createBlock({ code: 'tip', title: 'Совет' }, options).render().querySelector('h3')

    assert.equal(defaultTitle.textContent, 'Tip')
    assert.equal(customTitle.textContent, 'Совет')
})
