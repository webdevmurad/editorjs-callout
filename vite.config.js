import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

export default defineConfig({
    build: {
        lib: {
            entry: {
                'callout-block': fileURLToPath(new URL('./callout-block.ts', import.meta.url)),
                renderer: fileURLToPath(new URL('./renderer.ts', import.meta.url)),
                'renderer.browser': fileURLToPath(new URL('./renderer.browser.ts', import.meta.url)),
            },
            formats: ['es'],
            cssFileName: 'style',
        },
        rolldownOptions: {
            external: ['@editorjs/editorjs', 'dompurify', 'parse5'],
        },
    },
})
