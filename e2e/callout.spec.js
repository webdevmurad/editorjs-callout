import { expect, test } from '@playwright/test'

async function paste(body, browserName, data) {
    if (browserName === 'chromium') {
        const page = body.page()
        await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
        await page.evaluate((data) => {
            const items = Object.fromEntries(Object.entries(data).map(([type, value]) => [type, new Blob([value], { type })]))
            return navigator.clipboard.write([new ClipboardItem(items)])
        }, data)
        await body.press('ControlOrMeta+v')
        return
    }

    // Supply test data directly because Firefox exposes an empty clipboard on synthetic paste events.
    await body.evaluate((element, data) => {
        const clipboardData = new DataTransfer()
        for (const [type, value] of Object.entries(data)) {
            clipboardData.setData(type, value)
        }
        const event = new ClipboardEvent('paste', { bubbles: true, cancelable: true })
        Object.defineProperty(event, 'clipboardData', { value: clipboardData })
        element.dispatchEvent(event)
    }, data)
}

for (const [defaultVariant, expected] of [['warning', 'warning'], ['unknown', 'note']]) {
    test(`applies defaultVariant=${defaultVariant} only to new Callouts`, async ({ page }) => {
        await page.goto(`/e2e/fixtures/callout.html?defaultVariant=${defaultVariant}`)
        await page.evaluate(async () => {
            await window.editor.isReady
            await window.editor.blocks.render({
                blocks: [
                    { type: 'calloutBlock', data: { code: 'tip', text: 'Saved' } },
                    { type: 'calloutBlock', data: { text: 'Missing code' } },
                    { type: 'calloutBlock', data: { code: 'unknown', text: 'Unknown code' } },
                ],
            })
            window.editor.blocks.insert('calloutBlock', {}, undefined, 3)
        })

        const callouts = page.locator('#editorjs [id-code]')
        await expect(callouts).toHaveCount(4)
        await expect(callouts.last()).toHaveAttribute('id-code', expected)
        await callouts.last().getByRole('textbox', { name: 'Callout text' }).fill('New')

        const saved = await page.evaluate(async () => {
            const data = await window.editor.save()
            sessionStorage.setItem('saved-callout', JSON.stringify(data))
            return data.blocks
        })
        expect(saved.map((block) => block.data.code)).toEqual(['tip', 'note', 'note', expected])

        await page.goto('/e2e/fixtures/callout.html?defaultVariant=example')
        await page.evaluate(() => window.editor.isReady)
        expect(await page.evaluate(async () => (await window.editor.save()).blocks)).toEqual(saved)
    })
}

test('limits the settings menu without changing saved Callouts outside the list', async ({ page }) => {
    await page.goto('/e2e/fixtures/callout.html?variants=warning,tip&defaultVariant=example')
    const callouts = page.locator('#editorjs [id-code]')
    const original = callouts.first()
    const body = original.getByRole('textbox', { name: 'Callout text' })
    await expect(original).toHaveAttribute('id-code', 'note')
    await body.fill('Edited text')
    await body.click()
    await page.locator('.ce-toolbar__settings-btn').click()
    const choices = page.locator('[data-item-name^="colored-info-"]')
    await expect(choices).toHaveText(['Важно', 'Tip'])
    await page.keyboard.press('Escape')

    await page.evaluate(() => {
        window.editor.blocks.insert('calloutBlock', {}, undefined, 1)
    })
    await expect(callouts).toHaveCount(2)
    await expect(callouts.last()).toHaveAttribute('id-code', 'warning')
    await callouts.last().getByRole('textbox', { name: 'Callout text' }).fill('New block')
    const saved = await page.evaluate(async () => {
        const data = await window.editor.save()
        sessionStorage.setItem('saved-callout', JSON.stringify(data))
        return data.blocks
    })
    expect(saved).toMatchObject([
        { data: { code: 'note', title: 'Original title', text: 'Edited text' } },
        { data: { code: 'warning', text: 'New block' } },
    ])

    await page.goto('/e2e/fixtures/callout.html?variants=tip')
    await page.evaluate(async () => {
        await window.editor.isReady
        await window.editor.readOnly.toggle(true)
    })
    await expect(original).toHaveAttribute('id-code', 'note')
    await expect(callouts.last()).toHaveAttribute('id-code', 'warning')
    await expect(callouts.last().locator('h3')).toHaveText('Важно')
    await page.evaluate(() => window.editor.readOnly.toggle(false))
    expect(await page.evaluate(async () => (await window.editor.save()).blocks)).toEqual(saved)

    await body.click()
    await page.locator('.ce-toolbar__settings-btn').click()
    await expect(choices).toHaveText(['Tip'])
    await choices.click()
    await expect(original).toHaveAttribute('id-code', 'tip')
    await expect(body).toHaveText('Edited text')
})

test('exposes distinct localized accessible names for the title and body', async ({ page }) => {
    await page.goto('/e2e/fixtures/callout.html?lang=ru')
    const title = page.getByRole('textbox', { name: 'Заголовок Callout', exact: true })
    const body = page.getByRole('textbox', { name: 'Текст Callout', exact: true })

    await expect(title).toHaveValue('Заголовок примера')
    await expect(body).toHaveText('Текст примера')
    await expect(body).toHaveAttribute('aria-multiline', 'true')
})

for (const { scenario, selected, text } of [
    { scenario: 'in the middle', selected: '', text: 'x\ny' },
    { scenario: 'over a selection', selected: 'replace', text: 'x\n\ny' },
]) {
    test(`keeps the Callout title caret after multiline text inserted ${scenario}`, async ({ page, browserName }) => {
        await page.goto('/e2e/fixtures/callout.html')
        const title = page.getByRole('textbox', { name: 'Callout title', exact: true })
        await title.fill(`Ti${selected}tle`)
        await title.evaluate((input, end) => input.setSelectionRange(2, end), 2 + selected.length)

        if (browserName === 'chromium') {
            await paste(title, browserName, { 'text/plain': text })
        } else {
            // Synthetic paste events do not insert text into a native textarea.
            await page.keyboard.insertText(text)
        }
        await page.keyboard.type('!')

        await expect(title).toHaveValue('Tix y!tle')
        const saved = await page.evaluate(() => window.editor.save())
        expect(saved.blocks).toHaveLength(1)
        expect(saved.blocks[0].data.title).toBe('Tix y!tle')
    })
}

for (const { state, text, expected } of [
    { state: 'empty', text: '', expected: '123' },
    { state: 'populated', text: 'Existing text', expected: 'Existing text123' },
    { state: 'multiline', text: '<b>First</b><div>Last</div>', expected: '<b>First</b><div>Last123</div>' },
]) {
    test(`Enter in the title moves the caret to the end of the ${state} Callout body`, async ({ page }) => {
        await page.goto('/e2e/fixtures/callout.html')
        const title = page.getByRole('textbox', { name: 'Callout title', exact: true })
        const body = page.getByRole('textbox', { name: 'Callout text', exact: true })

        await page.evaluate(async (text) => {
            await window.editor.isReady
            await window.editor.blocks.render({ blocks: [{ type: 'calloutBlock', data: { text } }] })
        }, text)
        await body.press('ControlOrMeta+Home')
        await title.fill('Edited title')
        await title.press('Enter')
        await page.keyboard.type('123')

        await expect(body).toBeFocused()
        await expect(title).toHaveValue('Edited title')
        await expect(body).toHaveJSProperty('innerText', state === 'multiline' ? 'First\nLast123' : expected)
        const saved = await page.evaluate(() => window.editor.save())
        expect(saved.blocks).toHaveLength(1)
        expect(saved.blocks[0]).toMatchObject({
            type: 'calloutBlock',
            data: { code: 'note', title: 'Edited title', text: expected },
        })
    })
}

test('Enter during IME composition keeps focus in the Callout title', async ({ page }) => {
    await page.goto('/e2e/fixtures/callout.html')
    const title = page.getByRole('textbox', { name: 'Callout title', exact: true })
    await title.focus()
    const allowed = await title.evaluate((input) => input.dispatchEvent(new KeyboardEvent('keydown', {
        key: 'Enter',
        isComposing: true,
        bubbles: true,
        cancelable: true,
    })))

    expect(allowed).toBe(true)
    await expect(title).toBeFocused()
    await expect(page.getByRole('textbox', { name: 'Callout text', exact: true })).toHaveText('Original text')
})

test('keeps independent Callout copies and distinct DOM IDs after reloading', async ({ page }) => {
    await page.goto('/e2e/fixtures/callout.html')
    const original = await page.evaluate(async () => {
        await window.editor.isReady
        const { blocks } = await window.editor.save()
        const block = blocks[0]
        window.editor.blocks.insert(block.type, block.data, undefined, 1, false)
        return block
    })
    expect(original.data.id).toBe(original.id)

    const callouts = page.locator('#editorjs [id-code]')
    async function expectUniqueIds() {
        await expect(callouts).toHaveCount(2)
        const ids = await callouts.evaluateAll((elements) => elements.map((element) => element.id))
        expect(ids[0]).toBeTruthy()
        expect(ids[1]).toBeTruthy()
        expect(ids[0]).not.toBe(ids[1])
    }
    await expectUniqueIds()

    const edits = [
        { title: 'Edited original', text: 'First body' },
        { title: 'Edited copy', text: 'Second body' },
    ]
    for (const [index, edit] of edits.entries()) {
        await callouts.nth(index).getByRole('textbox', { name: 'Callout title' }).fill(edit.title)
        await callouts.nth(index).getByRole('textbox', { name: 'Callout text' }).fill(edit.text)
    }

    const saved = await page.evaluate(async () => {
        const data = await window.editor.save()
        sessionStorage.setItem('saved-callout', JSON.stringify(data))
        return data.blocks
    })
    expect(saved).toHaveLength(2)
    expect(saved[0].id).toBe(original.id)
    expect(saved[1].id).not.toBe(original.id)
    for (const [index, edit] of edits.entries()) {
        expect(saved[index]).toMatchObject({ type: 'calloutBlock', data: { id: original.data.id, ...edit } })
    }

    await page.reload()
    await page.evaluate(() => window.editor.isReady)
    await expectUniqueIds()
    for (const [index, edit] of edits.entries()) {
        await expect(callouts.nth(index).getByRole('textbox', { name: 'Callout title' })).toHaveValue(edit.title)
        await expect(callouts.nth(index).getByRole('textbox', { name: 'Callout text' })).toHaveText(edit.text)
    }
    expect(await page.evaluate(async () => (await window.editor.save()).blocks)).toEqual(saved)

    await page.evaluate(() => window.editor.readOnly.toggle(true))
    await expectUniqueIds()
})

test('selects Tip and dismisses the Callout settings with the keyboard', async ({ page }) => {
    await page.goto('/e2e/fixtures/callout.html')
    const content = { title: 'Keyboard shortcuts', text: 'Press <b>Enter</b> to <i>confirm</i>.' }
    await page.evaluate(async (content) => {
        await window.editor.isReady
        await window.editor.blocks.render({
            blocks: [{ type: 'calloutBlock', data: { code: 'note', ...content } }],
        })
    }, content)

    const block = page.locator('#editorjs [id-code]')
    const title = block.getByRole('textbox', { name: 'Callout title' })
    const body = block.getByRole('textbox', { name: 'Callout text' })
    const menu = page.locator('.ce-settings .ce-popover--opened')
    const note = menu.locator('[data-item-name="colored-info-note"]')
    const tip = menu.locator('[data-item-name="colored-info-tip"]')

    async function focusNoteInSettings() {
        await body.click()
        await expect(body).toBeFocused()
        await page.keyboard.press('ControlOrMeta+Slash')
        await expect(menu.getByRole('textbox')).toBeFocused()
        await page.keyboard.press('ArrowDown')
        await expect(note).toContainClass('ce-popover-item--focused')
    }

    async function expectTip() {
        await expect(menu).toHaveCount(0)
        await expect(block).toHaveAttribute('id-code', 'tip')
        await expect(title).toHaveValue(content.title)
        await expect(body).toHaveJSProperty('innerHTML', content.text)
    }

    await expect(block).toHaveAttribute('id-code', 'note')
    await focusNoteInSettings()
    await page.keyboard.press('ArrowDown')
    await expect(tip).toContainClass('ce-popover-item--focused')
    await page.keyboard.press('Enter')
    await expectTip()

    await focusNoteInSettings()
    await page.keyboard.press('Escape')
    await expectTip()

    const saved = await page.evaluate(async () => {
        const data = await window.editor.save()
        sessionStorage.setItem('saved-callout', JSON.stringify(data))
        return data.blocks
    })
    expect(saved).toMatchObject([{ type: 'calloutBlock', data: { code: 'tip', ...content } }])

    await page.reload()
    await page.evaluate(() => window.editor.isReady)
    await expectTip()
    expect(await page.evaluate(async () => (await window.editor.save()).blocks)).toEqual(saved)
})

test('saves and reloads a callout edited in Editor.js', async ({ page }) => {
    await page.goto('/e2e/fixtures/callout.html')
    const body = page.getByRole('textbox', { name: 'Callout text', exact: true })
    const title = page.getByRole('textbox', { name: 'Callout title', exact: true })

    await body.click()
    await page.locator('.ce-toolbar__settings-btn').click()
    await page.getByText('Tip', { exact: true }).click()
    await expect(title).toHaveAttribute('placeholder', 'Tip')

    await title.fill('Edited title')
    await body.fill('First line')
    await body.press('End')
    await body.press('Enter')
    await page.keyboard.insertText('Second line')
    await expect(body).toHaveJSProperty('innerText', 'First line\nSecond line')

    const saved = await page.evaluate(async () => {
        const data = await window.editor.save()
        sessionStorage.setItem('saved-callout', JSON.stringify(data))
        return data
    })
    expect(saved.blocks).toHaveLength(1)
    expect(saved.blocks[0]).toMatchObject({
        type: 'calloutBlock',
        data: {
            code: 'tip',
            title: 'Edited title',
        },
    })

    await page.reload()
    await expect(title).toHaveValue('Edited title')
    await expect(title).toHaveAttribute('placeholder', 'Tip')
    await expect(body).toHaveJSProperty('innerText', 'First line\nSecond line')
})

test('saves a cleared Callout just like an untouched empty one and keeps intentional breaks', async ({ page }) => {
    await page.goto('/e2e/fixtures/callout.html')
    const body = page.getByRole('textbox', { name: 'Callout text', exact: true })
    const title = page.getByRole('textbox', { name: 'Callout title', exact: true })
    const empty = await page.evaluate(async () => {
        await window.editor.isReady
        await window.editor.blocks.render({
            blocks: [{ type: 'calloutBlock', data: { code: 'warning', title: 'Keep this title', text: '' } }],
        })
        return (await window.editor.save()).blocks
    })
    expect(empty).toHaveLength(1)
    expect(empty[0]).toMatchObject({
        type: 'calloutBlock',
        data: { code: 'warning', title: 'Keep this title', text: '' },
    })

    async function saveAndReload() {
        const blocks = await page.evaluate(async () => {
            const data = await window.editor.save()
            sessionStorage.setItem('saved-callout', JSON.stringify(data))
            return data.blocks
        })
        await page.reload()
        await page.evaluate(() => window.editor.isReady)
        return blocks
    }

    await body.fill('First line')
    await body.press('End')
    await body.press('Enter')
    await body.press('Enter')
    await page.keyboard.insertText('Last line')
    // Browsers represent a blank editable line differently. Keep the exact breaks the user entered.
    const lines = await body.innerText()
    expect(lines).toMatch(/^First line\n{2,}Last line$/)
    await saveAndReload()
    await expect(body).toHaveJSProperty('innerText', lines)

    await body.click()
    await body.press('ControlOrMeta+a')
    await body.press('Backspace')
    expect(await saveAndReload()).toEqual(empty)
    await expect(body).toHaveJSProperty('innerHTML', '')
    await expect(title).toHaveValue('Keep this title')
    expect(await page.evaluate(async () => (await window.editor.save()).blocks)).toEqual(empty)
})

test('pastes multiline plain text at the caret and over a selection inside the callout', async ({ page, browserName }) => {
    await page.goto('/e2e/fixtures/callout.html')
    const body = page.getByRole('textbox', { name: 'Callout text', exact: true })

    await body.fill('Before[]after')
    await body.evaluate((element) => window.getSelection().collapse(element.firstChild, 'Before['.length))
    await paste(body, browserName, { 'text/plain': 'First line\n<Second line>' })
    await expect(body).toHaveJSProperty('innerText', 'Before[First line\n<Second line>]after')

    await body.fill('Before [replace me] after')
    await body.evaluate((element) => {
        window.getSelection().setBaseAndExtent(element.firstChild, 'Before ['.length, element.firstChild, 'Before [replace me'.length)
    })
    await paste(body, browserName, { 'text/plain': 'Replacement\n\nLast line' })
    const expectedText = 'Before [Replacement\n\nLast line] after'
    await expect(body).toHaveJSProperty('innerText', expectedText)

    const saved = await page.evaluate(async () => {
        const data = await window.editor.save()
        sessionStorage.setItem('saved-callout', JSON.stringify(data))
        return data
    })
    expect(saved.blocks).toHaveLength(1)
    expect(saved.blocks[0]).toMatchObject({
        type: 'calloutBlock',
        data: {
            code: 'note',
            title: 'Original title',
        },
    })

    await page.reload()
    await expect(body).toHaveJSProperty('innerText', expectedText)
})

test('keeps lists and table cells separate across two JSON reloads', async ({ page }) => {
    const html = 'Start<ul><li>Red</li><li>Blue<ol><li><b>Green</b></li></ol></li></ul>' +
        '<table><tr><th>A</th><th>B</th></tr><tr><td>12</td><td>34</td></tr></table>' +
        '<br><br><a href="/guide">End</a>'
    const expected = 'Start\nRed\nBlue\nGreen\nA · B\n12 · 34\n\nEnd'
    await page.goto('/e2e/fixtures/callout.html')
    await page.evaluate(async (text) => {
        await window.editor.isReady
        await window.editor.blocks.render({ blocks: [{ type: 'calloutBlock', data: { text } }] })
    }, html)

    const body = page.getByRole('textbox', { name: 'Callout text' })
    for (let cycle = 0; cycle < 2; cycle++) {
        await expect(body).toHaveJSProperty('innerText', expected)
        const saved = await page.evaluate(async () => {
            const data = await window.editor.save()
            sessionStorage.setItem('saved-callout', JSON.stringify(data))
            return data.blocks
        })
        expect(saved).toHaveLength(1)
        expect(saved[0].data.text).toBe('Start<br>Red<br>Blue<br><b>Green</b><br>A · B<br>12 · 34<br><br><a href="/guide">End</a>')
        await page.reload()
        await page.evaluate(() => window.editor.isReady)
    }

    await expect(body).toHaveJSProperty('innerText', expected)
    await page.evaluate(() => window.editor.readOnly.toggle(true))
    await expect(page.locator('[id-code] [contenteditable="false"]')).toHaveJSProperty('innerText', expected)
})

test('loads and pastes the same paragraph breaks across repeated saves and reloads', async ({ page, browserName }) => {
    const html = [
        '<p>First <strong style="color: red">line</strong></p>',
        '<p>Second</p>',
        '<p><br></p>',
        '<p><em>Third</em> <a href="https://example.com/" title="extra">line</a></p>',
        '<div>Fourth<br>Fifth</div>',
    ].join('\n')
    const expected = 'First line\nSecond\n\nThird line\nFourth\nFifth'
    await page.goto('/e2e/fixtures/callout.html')
    const body = page.getByRole('textbox', { name: 'Callout text', exact: true })
    // Start with an empty block because clearing a populated one can leave a browser-generated <br>.
    await page.evaluate(async () => {
        await window.editor.isReady
        await window.editor.blocks.render({ blocks: [{ type: 'calloutBlock', data: { text: '' } }] })
    })
    await body.focus()
    await paste(body, browserName, { 'text/html': html, 'text/plain': expected })
    await expect(body).toHaveJSProperty('innerText', expected)

    await page.evaluate((text) => {
        sessionStorage.setItem('saved-callout', JSON.stringify({ blocks: [{ type: 'calloutBlock', data: { text } }] }))
    }, html)
    for (let cycle = 0; cycle < 3; cycle++) {
        await page.reload()
        await page.evaluate(() => window.editor.isReady)
        await expect(body).toHaveJSProperty('innerText', expected)
        await expect(body.locator('strong')).toHaveText('line')
        await expect(body.locator('em')).toHaveText('Third')
        await expect(body.getByRole('link')).toHaveAttribute('href', 'https://example.com/')
        await expect(body.locator('p, [style], [title]')).toHaveCount(0)

        const saved = await page.evaluate(async () => {
            const data = await window.editor.save()
            sessionStorage.setItem('saved-callout', JSON.stringify(data))
            return data
        })
        expect(saved.blocks).toHaveLength(1)
        expect(saved.blocks[0].type).toBe('calloutBlock')
    }

    await page.evaluate(() => window.editor.readOnly.toggle(true))
    await expect(page.locator('[id-code] [contenteditable="false"]')).toHaveJSProperty('innerText', expected)
})

for (const { name, html, text, bold, italic, link } of [
    {
        name: 'formatted paragraphs',
        html: [
            '<p>First <strong style="color: red">line</strong></p>',
            '<p><br></p>',
            '<div><em>Second</em> <a href="https://example.com/" title="extra">line</a></div>',
        ].join('\n'),
        text: 'First line\n\nSecond line',
        bold: 'line',
        italic: 'Second',
        link: 'line',
    },
    {
        name: 'ordered and unordered lists',
        html: [
            '<ul>',
            '  <li><strong style="color: red">One</strong></li>',
            '  <li>Two<ol><li><em>Three</em></li><li>Four</li></ol></li>',
            '</ul>',
            '<ol><li>Five</li><li><a href="https://example.com/" title="extra">Six</a></li></ol>',
        ].join('\n'),
        text: 'One\nTwo\nThree\nFour\nFive\nSix',
        bold: 'One',
        italic: 'Three',
        link: 'Six',
    },
    {
        name: 'table rows and cells',
        html: [
            '<table>',
            '<thead><tr><th><strong style="color: red">One</strong></th>\n<th>Two</th></tr></thead>',
            '<tbody>',
            '  <tr><td><p><em>Three</em></p></td>\n<td>Four</td></tr>',
            '  <tr><td>Five</td><td><a href="https://example.com/" title="extra">Six</a></td></tr>',
            '</tbody>',
            '</table>',
        ].join('\n'),
        text: 'One · Two\nThree · Four\nFive · Six',
        bold: 'One',
        italic: 'Three',
        link: 'Six',
    },
]) {
    test(`pastes and reloads ${name} within one callout`, async ({ page, browserName }) => {
        await page.goto('/e2e/fixtures/callout.html')
        const body = page.getByRole('textbox', { name: 'Callout text', exact: true })
        const clipboard = { 'text/html': html, 'text/plain': text }
        const expected = `Start[${text}]End`

        await body.fill('Start[]End')
        await body.evaluate((element) => window.getSelection().collapse(element.firstChild, 'Start['.length))
        await paste(body, browserName, clipboard)
        await expect(body).toHaveJSProperty('innerText', expected)
        await body.press('ControlOrMeta+z')
        await expect(body).toHaveJSProperty('innerText', 'Start[]End')

        await body.fill('Start[replace me]End')
        await body.evaluate((element) => {
            window.getSelection().setBaseAndExtent(element.firstChild, 'Start['.length, element.firstChild, 'Start[replace me'.length)
        })
        await paste(body, browserName, clipboard)
        await expect(body).toHaveJSProperty('innerText', expected)
        await expect(body.locator('ul, ol, li, table, tr, th, td, [style], [title]')).toHaveCount(0)

        const pastedLink = body.getByRole('link', { name: link, exact: true })
        await expect(pastedLink).toHaveAttribute('href', 'https://example.com/')

        const saved = await page.evaluate(async () => {
            const data = await window.editor.save()
            sessionStorage.setItem('saved-callout', JSON.stringify(data))
            return data
        })
        expect(saved.blocks).toHaveLength(1)
        expect(saved.blocks[0]).toMatchObject({ type: 'calloutBlock', data: { code: 'note', title: 'Original title' } })
        await body.press('ControlOrMeta+z')
        await expect(body).toHaveJSProperty('innerText', 'Start[replace me]End')

        await page.reload()
        await expect(body).toHaveJSProperty('innerText', expected)
        await expect(body.locator('strong, b')).toHaveText(bold)
        await expect(body.locator('em, i')).toHaveText(italic)
        await expect(pastedLink).toHaveAttribute('href', 'https://example.com/')
    })
}
