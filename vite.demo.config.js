import { defineConfig } from 'vite'

export default defineConfig({
    base: '/editorjs-callout/',
    appType: 'mpa',
    publicDir: false,
    build: { outDir: 'dist-demo' },
    preview: { host: '127.0.0.1', port: 5187 },
})
