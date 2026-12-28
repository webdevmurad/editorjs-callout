import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { appendFileSync, readFileSync } from 'node:fs'

export function checkRelease({ event, release, manifest, sha, ref, main, tag, runs }) {
    assert.equal(event, 'release')
    assert(release.published_at && !release.draft && !release.prerelease, 'Expected a published stable release.')
    assert.equal(manifest.name, 'editorjs-callout')
    assert.match(manifest.version, /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/, 'Expected a stable version.')
    assert.equal(release.tag_name, `v${manifest.version}`)
    assert.equal(ref, `refs/tags/${release.tag_name}`)
    assert.equal(tag, sha, 'The release tag moved.')
    assert.equal(main, sha, 'The release must point to the current main commit.')
    const tests = runs.find(run => run.path === '.github/workflows/test.yml' &&
        run.head_sha === sha && run.event === 'push' && run.head_branch === 'main')
    assert(tests?.status === 'completed' && tests.conclusion === 'success', 'Tests must pass on this main commit.')
}

export function publicationMode(metadata, version, integrity) {
    if (metadata === null) {
        assert.equal(version, '1.0.0', 'The npm package was not found. Check the registry before retrying.')
        return 'bootstrap'
    }
    assert.equal(metadata.name, 'editorjs-callout')
    assert(metadata.versions && Object.keys(metadata.versions).length, 'npm returned no published versions.')
    const existing = metadata.versions[version]
    if (!existing) return 'publish'
    assert.equal(existing.dist.integrity, integrity, 'The npm archive differs from the GitHub release asset.')
    return 'verify'
}

async function prepare() {
    const { GITHUB_REPOSITORY, GITHUB_SHA, GITHUB_REF, GITHUB_EVENT_NAME, RELEASE_TAG, ARCHIVE_INTEGRITY } = process.env
    const manifest = JSON.parse(readFileSync('package.json', 'utf8'))
    const api = path => JSON.parse(execFileSync('gh', ['api', `repos/${GITHUB_REPOSITORY}/${path}`], { encoding: 'utf8' }))
    const release = api(`releases/tags/${encodeURIComponent(RELEASE_TAG)}`)
    checkRelease({
        event: GITHUB_EVENT_NAME, release, manifest, sha: GITHUB_SHA, ref: GITHUB_REF,
        main: api('branches/main').commit.sha,
        tag: api(`commits/${encodeURIComponent(RELEASE_TAG)}`).sha,
        runs: api(`actions/runs?branch=main&event=push&head_sha=${GITHUB_SHA}`).workflow_runs,
    })

    const archive = `editorjs-callout-${manifest.version}.tgz`
    execFileSync('gh', ['release', 'download', RELEASE_TAG, '--repo', GITHUB_REPOSITORY, '--pattern', archive])
    const integrity = 'sha512-' + createHash('sha512').update(readFileSync(archive)).digest('base64')
    assert.equal(integrity, ARCHIVE_INTEGRITY, 'Release asset changed after verification.')

    const response = await fetch('https://registry.npmjs.org/editorjs-callout', { signal: AbortSignal.timeout(30000) })
    assert(response.ok || response.status === 404, `npm registry returned HTTP ${response.status}`)
    const metadata = response.status === 404 ? null : await response.json()
    const mode = publicationMode(metadata, manifest.version, integrity)
    if (mode === 'bootstrap') {
        const message = `First publication required. Publish ${archive} from the release assets with 2FA, then re-run this release workflow to verify npm. See the README.`
        console.log(`::warning::${message}`)
        appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${message}\n\nIntegrity: \`${integrity}\`\n`)
    }
    appendFileSync(process.env.GITHUB_OUTPUT, `mode=${mode}\narchive=${archive}\n`)
}

if (import.meta.filename === process.argv[1]) await prepare()
