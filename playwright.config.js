import { defineConfig } from '@playwright/test'

const baseURL = 'http://127.0.0.1:4173'

export default defineConfig({
    testDir: './e2e',
    use: { browserName: 'chromium', baseURL },
    webServer: {
        command: 'vite --mode e2e --host 127.0.0.1 --port 4173 --strictPort',
        url: `${baseURL}/e2e/fixtures/callout.html`,
    },
})
