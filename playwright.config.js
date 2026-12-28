import { defineConfig } from '@playwright/test'

const baseURL = 'http://127.0.0.1:4173'
const deployedDemo = process.env.CALLOUT_DEMO_URL
const demoURL = deployedDemo || 'http://127.0.0.1:4174/editorjs-callout/'

export default defineConfig({
    testDir: './e2e',
    use: { baseURL },
    metadata: { demoURL },
    projects: [
        { name: 'chromium', use: { browserName: 'chromium' } },
        { name: 'firefox', use: { browserName: 'firefox' } },
        { name: 'webkit', use: { browserName: 'webkit' } },
    ],
    webServer: deployedDemo ? undefined : [
        {
            command: 'vite --mode e2e --host 127.0.0.1 --port 4173 --strictPort',
            url: `${baseURL}/e2e/fixtures/callout.html`,
        },
        {
            command: 'npm run build:demo && npm run preview:demo -- --port 4174 --strictPort',
            url: demoURL,
        },
    ],
})
