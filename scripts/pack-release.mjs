import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'

const [outputDirectory, releaseTag] = process.argv.slice(2)
assert(outputDirectory, 'Usage: npm run pack:release -- <output-directory> [release-tag]')

const root = process.cwd()
const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
const npm = process.env.npm_execpath
assert(npm, 'Run this script with npm run pack:release.')
if (releaseTag !== undefined) {
    assert.equal(releaseTag, `v${manifest.version}`, 'Release tag must match the package version.')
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
    runNode([npm, 'pack', '--ignore-scripts', '--pack-destination', temporaryDirectory], root)

    mkdirSync(consumer)
    writeFileSync(join(consumer, 'package.json'), JSON.stringify({ private: true, type: 'module' }))
    const editorJs = `@editorjs/editorjs@${manifest.devDependencies['@editorjs/editorjs']}`
    runNode([npm, 'install', '--ignore-scripts', '--no-audit', '--no-fund', editorJs, archive], consumer)

    const installedRoot = join(consumer, 'node_modules', manifest.name)
    const installed = JSON.parse(readFileSync(join(installedRoot, 'package.json'), 'utf8'))
    assert.equal(installed.version, manifest.version, 'Installed package version differs from the release version.')
    for (const path of ['index.html', 'playground']) {
        assert(!existsSync(join(installedRoot, path)), `Unexpected demo files in the package: ${path}`)
    }
    const entries = {
        'JavaScript export': installed.exports?.['.']?.import,
        'TypeScript declaration': installed.types,
        'TypeScript export': installed.exports?.['.']?.types,
        'Stylesheet export': installed.exports?.['./style.css'],
    }
    for (const [label, path] of Object.entries(entries)) {
        assert(path && statSync(join(installedRoot, path), { throwIfNoEntry: false })?.isFile(), `Missing ${label}: ${path}`)
    }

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
import { CalloutBlock, type CalloutBlockConfig, type CalloutBlockData } from 'editorjs-callout'

const tool: typeof CalloutBlock = CalloutBlock
const config: CalloutBlockConfig = {
    placeholder: 'Write a callout',
    appearance: 'card',
    defaultVariant: 'warning',
    variants: ['warning', 'tip'] as const,
}
// @ts-expect-error Only the built-in layouts are supported.
const invalidAppearance: CalloutBlockConfig = { appearance: 'unknown' }
// @ts-expect-error Only the supported variant codes are valid defaults.
const invalidConfig: CalloutBlockConfig = { defaultVariant: 'unknown' }
// @ts-expect-error The settings menu accepts only built-in variant codes.
const invalidMenu: CalloutBlockConfig = { variants: ['tip', 'unknown'] }
const data: CalloutBlockData = { code: 'note', text: 'Installed from the archive' }
const converted: CalloutBlockData = CalloutBlock.conversionConfig.import('Paragraph', config)
const paragraph: string = CalloutBlock.conversionConfig.export(data)
`)
    const tsc = join(root, 'node_modules', 'typescript', 'bin', 'tsc')
    runNode([tsc, '--noEmit', '--strict', '--module', 'ESNext', '--moduleResolution', 'Bundler', '--target', 'ES2022', 'smoke.ts'], consumer)

    mkdirSync(outputDirectory, { recursive: true })
    const destination = resolve(outputDirectory, archiveName)
    copyFileSync(archive, destination)
    console.log(`Verified clean installation of ${archiveName}. Archive: ${destination}`)
} finally {
    assert.equal(dirname(temporaryDirectory), tempRoot)
    rmSync(temporaryDirectory, { recursive: true, force: true })
}
