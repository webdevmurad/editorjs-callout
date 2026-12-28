import { expect, test } from '@playwright/test'

test.beforeEach(async ({ page }) => {
    await page.goto('/e2e/fixtures/readme.html')
    await page.evaluate(() => window.editor.isReady)
})

async function saveAndReload(page, text) {
    const saved = await page.evaluate(async () => {
        const data = await window.editor.save()
        sessionStorage.setItem('saved-callout', JSON.stringify(data))
        return data.blocks
    })
    expect(saved).toMatchObject([
        { type: 'paragraph', data: { text: 'Before' } },
        { type: 'calloutBlock', data: { code: 'tip', title: 'Before you publish', text } },
        { type: 'paragraph', data: { text: 'After' } },
    ])

    await page.reload()
    await page.evaluate(() => window.editor.isReady)
    expect(await page.evaluate(async () => (await window.editor.save()).blocks)).toEqual(saved)
}

test('shows the configured placeholder and supports keyboard navigation, undo and redo', async ({ page }) => {
    const before = page.getByText('Before', { exact: true })
    const after = page.getByText('After', { exact: true })
    const title = page.getByRole('textbox', { name: 'Callout title' })
    const body = page.getByRole('textbox', { name: 'Callout text' })
    const placeholder = () => body.evaluate((element) => getComputedStyle(element, '::before').content)
    await expect(body).toBeVisible()
    expect(await placeholder()).toBe('"Write a callout…"')

    await before.click()
    await page.keyboard.press('End')
    await page.keyboard.press('ArrowDown')
    await expect(title).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(body).toBeFocused()

    await page.keyboard.insertText('Save a backup')
    await expect(body).toHaveText('Save a backup')
    expect(await placeholder()).toBe('none')
    await page.keyboard.press('ControlOrMeta+z')
    await expect(body).toHaveText('')
    await page.keyboard.press('ControlOrMeta+Shift+z')
    await expect(body).toHaveText('Save a backup')

    await page.keyboard.press('End')
    await page.keyboard.press('ArrowDown')
    await expect(after).toBeFocused()
    await page.keyboard.press('ArrowUp')
    await expect(body).toBeFocused()
    await page.keyboard.press('Home')
    await page.keyboard.press('ArrowUp')
    await expect(title).toBeFocused()
    await page.keyboard.press('Home')
    await page.keyboard.press('ArrowUp')
    await expect(before).toBeFocused()

    await saveAndReload(page, 'Save a backup')
})

test('keeps inline toolbar formatting and links across read-only toggles and reload', async ({ page }) => {
    const callout = page.locator('[id-code="tip"]')
    const body = page.getByRole('textbox', { name: 'Callout text' })
    await body.fill('Save a backup of your draft.')

    async function applyTool(tool, word) {
        await body.evaluate((element, word) => {
            const node = Array.from(element.childNodes).find((child) =>
                child.nodeType === Node.TEXT_NODE && child.data.includes(word)
            )
            const start = node.data.indexOf(word)
            window.getSelection().setBaseAndExtent(node, start, node, start + word.length)
        }, word)
        await page.locator(`.ce-inline-toolbar [data-item-name="${tool}"]`).click()
    }

    await applyTool('bold', 'backup')
    await applyTool('italic', 'your')
    await applyTool('link', 'draft')
    const link = page.getByPlaceholder('Add a link')
    await link.fill('https://example.com/draft')
    await link.press('Enter')

    async function expectFormatting() {
        await expect(callout.locator('b')).toHaveText('backup')
        await expect(callout.locator('i')).toHaveText('your')
        await expect(callout.getByRole('link', { name: 'draft' })).toHaveAttribute('href', 'https://example.com/draft')
    }

    await expectFormatting()
    for (let cycle = 0; cycle < 2; cycle++) {
        await page.evaluate(() => window.editor.readOnly.toggle(true))
        await expect(callout.locator('h3')).toHaveText('Before you publish')
        await expect(callout.locator('[contenteditable="true"], textarea')).toHaveCount(0)
        await expectFormatting()

        await page.evaluate(() => window.editor.readOnly.toggle(false))
        await expect(body).toBeEditable()
        await expect(page.getByRole('textbox', { name: 'Callout title' })).toHaveValue('Before you publish')
        await expectFormatting()
    }

    await saveAndReload(page, 'Save a <b>backup</b> of <i>your</i> <a href="https://example.com/draft">draft</a>.')
    await expectFormatting()
})
