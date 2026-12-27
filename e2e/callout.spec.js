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

test('exposes distinct localized accessible names for the title and body', async ({ page }) => {
    await page.goto('/e2e/fixtures/callout.html?lang=ru')
    const title = page.getByRole('textbox', { name: 'Заголовок Callout', exact: true })
    const body = page.getByRole('textbox', { name: 'Текст Callout', exact: true })

    await expect(title).toHaveValue('Заголовок примера')
    await expect(body).toHaveText('Текст примера')
    await expect(body).toHaveAttribute('aria-multiline', 'true')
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

test('pastes and reloads formatted paragraphs within one callout', async ({ page, browserName }) => {
    await page.goto('/e2e/fixtures/callout.html')
    const body = page.getByRole('textbox', { name: 'Callout text', exact: true })
    const expectedText = 'Start[First line\n\nSecond line]End'

    const formattedText = {
        'text/plain': 'First line\n\nSecond line',
        'text/html': [
            '<p>First <strong style="color: red">line</strong></p>',
            '<p><br></p>',
            '<div><em>Second</em> <a href="https://example.com/" title="extra">line</a></div>',
        ].join('\n'),
    }

    await body.fill('Start[]End')
    await body.evaluate((element) => window.getSelection().collapse(element.firstChild, 'Start['.length))
    await paste(body, browserName, formattedText)
    await expect(body).toHaveJSProperty('innerText', expectedText)
    await body.press('ControlOrMeta+z')
    await expect(body).toHaveJSProperty('innerText', 'Start[]End')

    await body.fill('Start[replace me]End')
    await body.evaluate((element) => {
        window.getSelection().setBaseAndExtent(element.firstChild, 'Start['.length, element.firstChild, 'Start[replace me'.length)
    })
    await paste(body, browserName, formattedText)
    await expect(body).toHaveJSProperty('innerText', expectedText)
    const link = body.getByRole('link', { name: 'line', exact: true })
    await expect(link).toHaveAttribute('href', 'https://example.com/')
    await expect(link).not.toHaveAttribute('title')
    await expect(body.locator('strong, b')).not.toHaveAttribute('style')

    const saved = await page.evaluate(async () => {
        const data = await window.editor.save()
        sessionStorage.setItem('saved-callout', JSON.stringify(data))
        return data
    })
    expect(saved.blocks).toHaveLength(1)
    expect(saved.blocks[0]).toMatchObject({ type: 'calloutBlock', data: { code: 'note', title: 'Original title' } })

    await page.reload()
    await expect(body).toHaveJSProperty('innerText', expectedText)
    await expect(body.locator('strong, b')).toHaveText('line')
    await expect(body.locator('em, i')).toHaveText('Second')
    await expect(link).toHaveAttribute('href', 'https://example.com/')
})
