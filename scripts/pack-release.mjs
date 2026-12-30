import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'

const [target, expected] = process.argv.slice(2)
const fromRegistry = target === '--from-npm'
assert(target, 'Usage: npm run pack:release -- <output-directory> [release-tag]')

const root = process.cwd()
const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
const npm = process.env.npm_execpath
assert(npm, 'Run this script with npm run pack:release or npm run verify:npm.')
if (fromRegistry) {
    assert.match(expected, /^sha512-[A-Za-z0-9+/]{86}==$/, 'Pass the verified archive integrity to npm run verify:npm.')
} else if (expected !== undefined) {
    assert.equal(expected, `v${manifest.version}`, 'Release tag must match the package version.')
}

const tempRoot = resolve(tmpdir())
const temporaryDirectory = mkdtempSync(join(tempRoot, 'editorjs-callout-release-'))
const archiveName = `${manifest.name}-${manifest.version}.tgz`
const archive = join(temporaryDirectory, archiveName)
const consumer = join(temporaryDirectory, 'consumer')

function runNode(args, cwd) {
    execFileSync(process.execPath, args, { cwd, stdio: 'inherit' })
}

try {
    if (!fromRegistry) {
        runNode([npm, 'pack', '--ignore-scripts', '--pack-destination', temporaryDirectory], root)
    }

    mkdirSync(consumer)
    writeFileSync(join(consumer, 'package.json'), JSON.stringify({ private: true, type: 'module' }))
    const editorJs = `@editorjs/editorjs@${manifest.devDependencies['@editorjs/editorjs']}`
    const source = fromRegistry ? `${manifest.name}@${manifest.version}` : archive
    const options = fromRegistry ? ['--prefer-online', '--package-lock=true'] : []
    runNode([npm, 'install', '--ignore-scripts', '--no-audit', '--no-fund', ...options, source], consumer)
    if (fromRegistry) {
        const lock = JSON.parse(readFileSync(join(consumer, 'package-lock.json'), 'utf8'))
        assert.equal(lock.packages[`node_modules/${manifest.name}`].integrity, expected, 'Installed npm archive differs from the release asset.')
    }

    const installedRoot = join(consumer, 'node_modules', manifest.name)
    const installed = JSON.parse(readFileSync(join(installedRoot, 'package.json'), 'utf8'))
    assert.equal(installed.name, manifest.name)
    assert.equal(installed.version, manifest.version, 'Installed package version differs from the release version.')
    for (const path of ['index.html', 'playground', 'dist-demo', 'vite.demo.config.js', 'assets/callout-block-demo.gif']) {
        assert(!existsSync(join(installedRoot, path)), `Unexpected demo files in the package: ${path}`)
    }
    const entries = {
        'JavaScript export': installed.exports?.['.']?.import,
        'TypeScript declaration': installed.types,
        'TypeScript export': installed.exports?.['.']?.types,
        'Node renderer': installed.exports?.['./renderer']?.import,
        'Browser renderer': installed.exports?.['./renderer']?.browser,
        'Renderer types': installed.exports?.['./renderer']?.types,
        'Stylesheet export': installed.exports?.['./style.css'],
    }
    for (const [label, path] of Object.entries(entries)) {
        assert(path && statSync(join(installedRoot, path), { throwIfNoEntry: false })?.isFile(), `Missing ${label}: ${path}`)
    }

    // Standalone consumers must not need the Editor.js package or DOM typings.
    const tsc = join(root, 'node_modules', 'typescript', 'bin', 'tsc')
    writeFileSync(join(consumer, 'renderer.mjs'), `
import assert from 'node:assert/strict'
import { renderCallout } from 'editorjs-callout/renderer'

assert.throws(() => import.meta.resolve('@editorjs/editorjs'), { code: 'ERR_MODULE_NOT_FOUND' })
const html = renderCallout({ code: 'tip', text: '<b>Saved</b><br>Text' }, { translations: { 'Совет': 'Tip' } })
assert(html.includes('>Tip</h3>') && html.includes('<b>Saved</b><br>Text'))
assert.equal(typeof window, 'undefined')
assert.equal(typeof document, 'undefined')
console.log('Verified standalone rendering without Editor.js or a DOM.')
`)
    runNode(['renderer.mjs'], consumer)
    writeFileSync(join(consumer, 'renderer.ts'), `
import { renderCallout, type CalloutBlockData, type RenderCalloutOptions } from 'editorjs-callout/renderer'

const data: CalloutBlockData = { code: 'homework', text: 'Read this' }
const options: RenderCalloutOptions = {
    appearance: 'card', customVariants: [{ code: 'homework', title: 'Homework', icon: '📚' }],
}
const html: string = renderCallout(data, options)
// @ts-expect-error Only the built-in layouts are supported.
renderCallout(data, { appearance: 'unknown' })
`)
    runNode([tsc, '--noEmit', '--strict', '--target', 'ES2022', '--lib', 'ES2022', '--module', 'NodeNext', 'renderer.ts'], consumer)

    runNode([npm, 'install', '--ignore-scripts', '--no-audit', '--no-fund', editorJs], consumer)
    writeFileSync(join(consumer, 'smoke.mjs'), `
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { CALLOUT_BLOCK_TYPE, CalloutBlock } from 'editorjs-callout'

assert.equal(CALLOUT_BLOCK_TYPE, 'calloutBlock')
assert.equal(typeof CalloutBlock, 'function')
const stylesheet = new URL(import.meta.resolve('editorjs-callout/style.css'))
assert(readFileSync(stylesheet, 'utf8').trim(), 'The exported stylesheet is empty.')
`)
    runNode(['smoke.mjs'], consumer)

    writeFileSync(join(consumer, 'smoke.ts'), `
import { renderCallout } from 'editorjs-callout/renderer'
import { CalloutBlock, type CalloutBlockConfig, type CalloutBlockData, type CalloutVariant } from 'editorjs-callout'

const tool: typeof CalloutBlock = CalloutBlock
const config: CalloutBlockConfig = {
    placeholder: 'Write a callout',
    collapsible: true,
    defaultCollapsed: false,
    appearance: 'card',
    defaultVariant: 'warning',
    variants: ['warning', 'tip'] as const,
}
const homework: CalloutVariant<'homework'> = {
    code: 'homework', title: 'Homework', icon: '📚', accent: '#6240ab', surface: '#faf5ff',
}
const custom: CalloutBlockConfig<'homework'> = {
    customVariants: [homework] as const,
    icons: { tip: '💡' },
    defaultVariant: 'homework',
    variants: ['tip', 'homework'],
}
const convertedCustom: CalloutBlockData = CalloutBlock.conversionConfig.import('Paragraph', custom)
// @ts-expect-error The configured union does not include this custom code.
const typo: CalloutBlockConfig<'homework'> = { ...custom, defaultVariant: 'homwork' }
// @ts-expect-error A custom variant needs a text icon.
const missingIcon: CalloutBlockConfig = { customVariants: [{ code: 'new', title: 'New' }] }
// @ts-expect-error Only built-in icons can be overridden here.
const unknownIcon: CalloutBlockConfig = { icons: { other: 'x' } }
// @ts-expect-error Only the built-in layouts are supported.
const invalidAppearance: CalloutBlockConfig = { appearance: 'unknown' }
// @ts-expect-error Collapse options are booleans.
const invalidCollapse: CalloutBlockConfig = { defaultCollapsed: 'yes' }
// @ts-expect-error Only the supported variant codes are valid defaults.
const invalidConfig: CalloutBlockConfig = { defaultVariant: 'unknown' }
// @ts-expect-error Without custom variants, only built-in codes are valid.
const invalidMenu: CalloutBlockConfig = { variants: ['tip', 'unknown'] }
const data: CalloutBlockData = { code: 'note', text: 'Installed from the archive' }
const converted: CalloutBlockData = CalloutBlock.conversionConfig.import('Paragraph', config)
const html: string = renderCallout(data, custom)
const paragraph: string = CalloutBlock.conversionConfig.export(data)
`)
    for (const [module, resolution] of [['ESNext', 'Bundler'], ['NodeNext', 'NodeNext']]) {
        console.log(`Checking TypeScript declarations with ${module}/${resolution}`)
        runNode([
            tsc, '--noEmit', '--strict', '--skipLibCheck', 'false', '--target', 'ES2022',
            '--module', module, '--moduleResolution', resolution, 'smoke.ts',
        ], consumer)
    }

    if (fromRegistry) {
        console.log(`Verified clean installation of ${source} from npm.`)
    } else {
        mkdirSync(target, { recursive: true })
        const destination = resolve(target, archiveName)
        copyFileSync(archive, destination)
        console.log(`Verified clean installation of ${archiveName}. Archive: ${destination}`)
    }
} finally {
    assert.equal(dirname(temporaryDirectory), tempRoot)
    rmSync(temporaryDirectory, { recursive: true, force: true })
}
