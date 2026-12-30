import { expect, test } from '@playwright/test'

const text = '<b>First</b><br><i>Second</i> <a href="/guide">Guide</a>'
const data = [
    { code: 'tip', title: 'Hint', text },
    { code: 'warning', title: 'Answer', text: '42' },
]

async function openBlocks(page, params) {
    await page.goto('/e2e/fixtures/callout.html?collapsible&' + params)
    await page.evaluate(async (data) => {
        await window.editor.isReady
        await window.editor.blocks.render({ blocks: data.map((data) => ({ type: 'calloutBlock', data })) })
    }, data)
    return page.locator('#editorjs [id-code]')
}

for (const appearance of ['minimal', 'card']) {
    test(`toggles each ${appearance} block independently in both themes and editor modes`, async ({ page }) => {
        const blocks = await openBlocks(page, 'lang=ru&appearance=' + appearance)
        const first = blocks.first()
        const button = first.getByRole('button')
        for (const readOnly of [false, true]) {
            if (readOnly) {
                await page.evaluate(() => window.editor.readOnly.toggle(true))
            }
            await expect(button).toHaveAccessibleName('Свернуть блок')
            const controls = await button.getAttribute('aria-controls')
            expect(controls).toBeTruthy()
            await expect(first.locator('#' + controls)).toBeVisible()
            await expect(blocks.last().getByRole('button')).not.toHaveAttribute('aria-controls', controls)
            for (const scheme of ['light', 'dark']) {
                await page.evaluate((scheme) => { document.body.style.colorScheme = scheme }, scheme)
                await button.click()
                await expect(button).toHaveAccessibleName('Развернуть блок')
                await expect(button).toHaveAttribute('aria-expanded', 'false')
                await expect(first.locator('#' + controls)).toBeHidden()
                await expect(first.locator('svg')).toBeVisible()
                await expect(first.locator(readOnly ? 'h3' : 'textarea')).toBeVisible()
                await expect(blocks.last().getByRole('button')).toHaveAttribute('aria-expanded', 'true')
                await expect(blocks.last().getByText('42')).toBeVisible()
                await button.press('Enter')
                await expect(button).toHaveAttribute('aria-expanded', 'true')
                await expect(first.getByRole('link')).toHaveAttribute('href', '/guide')
                await expect(blocks).toHaveCount(2)
            }
        }
    })
}

test('keeps focus on visible controls and skips the hidden body when tabbing', async ({ page }) => {
    const errors = []
    page.on('pageerror', (error) => errors.push(error.message))
    const blocks = await openBlocks(page, 'defaultCollapsed')
    const first = blocks.first()
    const title = first.locator('textarea')
    const button = first.getByRole('button')
    await title.click()
    await title.fill('New hint')
    await expect(button).toHaveAccessibleName('Expand callout')
    await title.press('Tab')
    await expect(button).toBeFocused()
    await page.keyboard.press('Shift+Tab')
    await expect(title).toBeFocused()
    await title.press('Enter')
    await expect(button).toBeFocused()
    await expect(button).toHaveAttribute('aria-expanded', 'false')
    await expect(button).toHaveCSS('outline-style', 'solid')
    await page.keyboard.press('Space')
    await expect(button).toHaveAccessibleName('Collapse callout')
    await expect(button).toHaveAttribute('aria-expanded', 'true')
    await page.keyboard.press('Tab')
    await expect(first.getByRole('textbox', { name: 'Callout text' })).toBeFocused()
    await page.keyboard.press('Shift+Tab')
    await expect(button).toBeFocused()
    await title.press('Enter')
    await expect(first.getByRole('textbox', { name: 'Callout text' })).toBeFocused()
    await button.evaluate((button) => button.click())
    await expect(button).toBeFocused()
    await expect(first.getByRole('link')).toHaveCount(0)
    await page.keyboard.press('Tab')
    await expect(blocks.last().locator('textarea')).toBeFocused()
    await expect(title).toHaveValue('New hint')
    expect(errors).toEqual([])
})

test('saves a collapsed block and restores the configured initial state on reload', async ({ page }) => {
    const blocks = await openBlocks(page, '')
    const first = blocks.first()
    const button = first.getByRole('button')
    await first.locator('textarea').fill('Edited hint')
    await button.click()
    await expect(button).toHaveAttribute('aria-expanded', 'false')
    const saved = await page.evaluate(async () => {
        const result = await window.editor.save()
        sessionStorage.setItem('saved-callout', JSON.stringify(result))
        return result.blocks
    })
    expect(saved).toHaveLength(2)
    expect(saved[0].data).toEqual({ ...data[0], id: saved[0].id, title: 'Edited hint' })
    await page.reload()
    await page.evaluate(() => window.editor.isReady)
    await expect(button).toHaveAttribute('aria-expanded', 'true')
    await expect(first.locator('textarea')).toHaveValue('Edited hint')
    await expect(first.locator('[contenteditable="true"]')).toHaveJSProperty('innerHTML', text)
})

test.describe('touch', () => {
    test.use({ hasTouch: true, viewport: { width: 360, height: 720 } })

    test('expands a collapsed card with one tap', async ({ page }) => {
        const blocks = await openBlocks(page, 'appearance=card&defaultCollapsed')
        const button = blocks.first().getByRole('button')
        await expect(button).toHaveAttribute('aria-expanded', 'false')
        await button.tap()
        await expect(page.locator('#editorjs .ce-toolbar--opened')).toHaveCount(0)
        await expect(button).toHaveAttribute('aria-expanded', 'true')
        await expect(blocks.first().getByRole('link')).toBeVisible()
        await expect(blocks.last().getByRole('button')).toHaveAttribute('aria-expanded', 'false')
    })
})
