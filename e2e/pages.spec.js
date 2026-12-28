import { expect, test } from '@playwright/test'

for (const width of [1280, 360]) {
    test(`static demo loads and keeps edits local at ${width}px`, async ({ page }, testInfo) => {
        const url = new URL(testInfo.config.metadata.demoURL)
        url.searchParams.set('lang', 'en')
        await page.setViewportSize({ width, height: 800 })
        const errors = []
        const requests = []
        page.on('pageerror', error => errors.push(error.message))
        page.on('console', message => {
            if (message.type() === 'error') errors.push(message.text())
        })
        page.on('requestfailed', request => errors.push(request.url()))
        page.on('response', response => {
            if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`)
        })
        page.on('request', request => requests.push({ method: request.method(), url: new URL(request.url()) }))

        const blocks = page.locator('#editor [id-code]')
        const tip = page.locator('#editor [id-code="tip"]')
        const json = page.locator('#json')
        const fitsScreen = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)
        const ready = async () => {
            await expect(page.getByRole('status')).toHaveText('Initial document')
            await expect(blocks.locator('svg')).toHaveCount(5)
            await expect(tip).toHaveCSS('border-inline-start-width', '3px')
            expect(JSON.parse(await json.textContent()).blocks.map(block => block.data.code))
                .toEqual(['note', 'tip', 'warning', 'example', 'prohibition'])
            expect(await fitsScreen()).toBe(true)
        }

        await page.goto(url.href)
        await ready()
        await page.reload()
        await ready()
        expect(errors).toEqual([])
        for (const request of requests) {
            expect(request.method).toBe('GET')
            expect(request.url.origin).toBe(url.origin)
            expect(request.url.pathname).toMatch(/^\/editorjs-callout\//)
        }

        requests.length = 0
        const body = tip.getByRole('textbox', { name: 'Callout text' })
        await body.fill('My local draft')
        await page.getByRole('button', { name: 'Card' }).click()
        await expect(tip).toHaveCSS('border-radius', '15px')
        await expect(body).toHaveText('My local draft')
        await page.getByRole('button', { name: 'Save JSON' }).click()
        await expect(json).toContainText('My local draft')
        await body.fill('Unsaved edit')
        await page.getByRole('button', { name: 'Load JSON' }).click()
        await expect(body).toHaveText('My local draft')

        await page.getByRole('button', { name: 'Dark theme' }).click()
        await expect(page.locator('html')).toHaveCSS('color-scheme', 'dark')
        await page.getByRole('button', { name: 'RU', exact: true }).click()
        await page.getByRole('button', { name: 'Чтение' }).click()
        await expect(tip.locator('h3')).toHaveText('Совет')
        await expect(tip.getByText('My local draft')).toBeVisible()
        await expect(page.locator('#save')).toBeDisabled()
        expect(await fitsScreen()).toBe(true)
        expect(requests).toEqual([])
        expect(errors).toEqual([])
    })
}
