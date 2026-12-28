import assert from 'node:assert/strict'
import test from 'node:test'
import { checkRelease, publicationMode } from '../scripts/npm-release.mjs'

const run = {
    path: '.github/workflows/test.yml', head_sha: 'abc', event: 'push', head_branch: 'main',
    status: 'completed', conclusion: 'success',
}
const release = { published_at: '2026-01-01', tag_name: 'v1.0.0', draft: false, prerelease: false }
const manifest = { name: 'editorjs-callout', version: '1.0.0' }
const valid = {
    event: 'release', release, manifest, sha: 'abc', ref: 'refs/tags/v1.0.0', main: 'abc', tag: 'abc', runs: [run],
}

test('only a published stable release of the main commit is eligible', () => {
    checkRelease(valid)
    for (const change of [
        { event: 'push' }, { event: 'pull_request' }, { event: 'workflow_dispatch' },
        { release: { ...release, draft: true } }, { release: { ...release, prerelease: true } },
        { release: { ...release, published_at: null } },
        { manifest: { ...manifest, name: 'another-package' } },
        { manifest: { ...manifest, version: '1.0.1' } },
        { main: 'def' }, { tag: 'def' }, { ref: 'refs/heads/main' },
    ]) {
        assert.throws(() => checkRelease({ ...valid, ...change }), assert.AssertionError)
    }
    const version = '1.0.0-rc.1'
    assert.throws(() => checkRelease({
        ...valid, release: { ...release, tag_name: `v${version}` },
        manifest: { ...manifest, version }, ref: `refs/tags/v${version}`,
    }), /stable version/)
})

test('CI must be the latest successful Tests push on main at the release SHA', () => {
    for (const change of [
        { path: '.github/workflows/release.yml' }, { head_sha: 'other' },
        { event: 'pull_request' }, { head_branch: 'dev' }, { head_branch: 'v1.0.0' },
        { status: 'in_progress' }, { conclusion: 'failure' }, { conclusion: 'cancelled' },
    ]) {
        assert.throws(() => checkRelease({ ...valid, runs: [{ ...run, ...change }] }), /Tests must pass/)
    }
    assert.throws(() => checkRelease({ ...valid, runs: [] }), /Tests must pass/)
    assert.throws(() => checkRelease({ ...valid, runs: [{ ...run, conclusion: 'failure' }, run] }), /Tests must pass/)
})

test('only the first npm release can request manual setup when the package is missing', () => {
    assert.equal(publicationMode(null, '1.0.0', 'hash'), 'bootstrap')
    assert.throws(() => publicationMode(null, '1.0.1', 'hash'), /not found/)
    assert.throws(() => publicationMode({ name: manifest.name, versions: {} }, '1.0.1', 'hash'), /no published versions/)
})

test('publish only new versions and reject mismatched archives on retries', () => {
    const metadata = { name: manifest.name, versions: { '1.0.0': { dist: { integrity: 'hash' } } } }
    assert.equal(publicationMode(metadata, '1.0.1', 'new-hash'), 'publish')
    assert.equal(publicationMode(metadata, '1.0.0', 'hash'), 'verify')
    assert.throws(() => publicationMode(metadata, '1.0.0', 'other'), /differs/)
})
