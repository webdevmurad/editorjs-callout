import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

export default defineConfig({
    build: {
        lib: {
            entry: fileURLToPath(new URL('./callout-block.ts', import.meta.url)),
            formats: ['es'],
            fileName: 'callout-block',
            cssFileName: 'style',
        },
        rolldownOptions: {
            external: ['@editorjs/editorjs', 'dompurify'],
        },
    },
})
